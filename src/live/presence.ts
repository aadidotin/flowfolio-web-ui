/**
 * Who else is in the open workspace, what they have selected, and which
 * notes they're editing (from the live connection's ready / presence / lock
 * messages). Cleared when the connection closes.
 */
import { useMemo } from "react"
import { create } from "zustand"
import type { ID } from "@/domain/types"
import { useAuthStore } from "@/features/auth/auth-store"
import { useCanvasStore } from "@/store/canvas-store"
import { toLocal, toServer } from "@/sync/ids"
import {
  onLiveMessage,
  sendLive,
  useLiveStatus,
  type ReadyMessage,
} from "./connection"

export interface Person {
  userId: string
  fullName: string
  /** Colour slot 0–2 (MEMBER_COLORS). */
  color: number
  selectedTopicId: ID | null
}

export interface NoteLock {
  topicId: ID
  userId: string
  connectionId: string
  /** Epoch ms. */
  expiresAt: number
}

interface PresenceState {
  /** By connection id (a person has one per tab). */
  people: Record<string, Person>
  /** By note id. */
  locks: Record<ID, NoteLock>
  /** This tab's connection id. */
  me: string | null
  /** Bumped each second while locks exist (expiry re-checks). */
  tick: number
}

/** How long a lock lasts after its last take or renew (backend §6.7). */
const LOCK_TTL_MS = 30_000

export const usePresence = create<PresenceState>()(() => ({
  people: {},
  locks: {},
  me: null,
  tick: 0,
}))

type PersonMessage = {
  connection_id: string
  user_id: string
  full_name: string
  color: number
  selected_topic_id: string | null
}
type LockHolder = { user_id: string; connection_id: string; expires_at: string }

const person = (p: PersonMessage): Person => ({
  userId: p.user_id,
  fullName: p.full_name,
  color: p.color,
  selectedTopicId: p.selected_topic_id ? toLocal(p.selected_topic_id) : null,
})

const lock = (topicId: string, holder: LockHolder): NoteLock => ({
  topicId: toLocal(topicId),
  userId: holder.user_id,
  connectionId: holder.connection_id,
  // Counted from receipt, not the server's clock (the two may differ): a
  // lock lasts 30 s from its last take or renew, which is when it's sent.
  expiresAt: Date.now() + LOCK_TTL_MS,
})

onLiveMessage((message) => {
  if (message.type === "ready") {
    const ready = message as ReadyMessage
    usePresence.setState({
      me: ready.connection_id,
      people: Object.fromEntries(
        (ready.presence as PersonMessage[]).map((p) => [
          p.connection_id,
          person(p),
        ])
      ),
      locks: Object.fromEntries(
        (
          ready.locks as ({ note_id: string; topic_id: string } & LockHolder)[]
        ).map((l) => [toLocal(l.note_id), lock(l.topic_id, l)])
      ),
    })
    sendSelectionNow()
  } else if (message.type === "presence") {
    const p = message as unknown as PersonMessage & { action: string }
    usePresence.setState((s) => {
      const people = { ...s.people }
      if (p.action === "leave") delete people[p.connection_id]
      else people[p.connection_id] = person(p)
      return { people }
    })
  } else if (message.type === "lock") {
    const l = message as unknown as {
      note_id: string
      topic_id: string
      holder: LockHolder | null
    }
    usePresence.setState((s) => {
      const locks = { ...s.locks }
      const noteId = toLocal(l.note_id)
      if (l.holder) locks[noteId] = lock(l.topic_id, l.holder)
      else delete locks[noteId]
      return { locks }
    })
  }
})

// The connection closed: nobody is known to be here any more.
useLiveStatus.subscribe((s, prev) => {
  if (s.state !== "live" && prev.state === "live")
    usePresence.setState({ people: {}, locks: {}, me: null })
})

const myUserId = () => useAuthStore.getState().user?.id

/** A lock that hasn't expired (a crashed holder's lock lapses by itself). */
export function lockOn(noteId: ID): NoteLock | null {
  const l = usePresence.getState().locks[noteId]
  return l && l.expiresAt > Date.now() ? l : null
}

const personOf = (connectionId: string) =>
  usePresence.getState().people[connectionId]

/** Everyone else online here, once each (several tabs count once). */
export function peopleOnline(): {
  userId: string
  fullName: string
  color: number
  editing: boolean
}[] {
  const { people, locks } = usePresence.getState()
  const me = myUserId()
  const editors = new Set(
    Object.keys(locks)
      .map(lockOn)
      .filter((l) => l !== null)
      .map((l) => l.userId)
  )
  const byUser = new Map<string, Person>()
  for (const p of Object.values(people))
    if (p.userId !== me && !byUser.has(p.userId)) byUser.set(p.userId, p)
  return [...byUser.values()].map((p) => ({
    userId: p.userId,
    fullName: p.fullName,
    color: p.color,
    editing: editors.has(p.userId),
  }))
}

/** Others who have this card selected (my own tabs aren't shown). */
export function selectionsOn(
  topicId: ID
): { fullName: string; color: number }[] {
  const me = myUserId()
  const seen = new Set<string>()
  const out: { fullName: string; color: number }[] = []
  for (const p of Object.values(usePresence.getState().people)) {
    if (p.userId === me || p.selectedTopicId !== topicId || seen.has(p.userId))
      continue
    seen.add(p.userId)
    out.push({ fullName: p.fullName, color: p.color })
  }
  return out
}

/** Who is editing one of this card's notes, if anyone. */
export function topicBeingEdited(
  topicId: ID
): { fullName: string; color: number } | null {
  for (const [noteId, l] of Object.entries(usePresence.getState().locks)) {
    if (l.topicId !== topicId || !lockOn(noteId)) continue
    const holder = personOf(l.connectionId)
    if (holder) return { fullName: holder.fullName, color: holder.color }
  }
  return null
}

// ---- My selection, for others (at most 4 a second) -------------------------

const SELECT_INTERVAL_MS = 250
let lastSentAt = 0
let lastSent: string | null | undefined
let selectTimer: ReturnType<typeof setTimeout> | undefined

function currentSelection(): string | null {
  const id = useCanvasStore.getState().activeTopicId
  return id ? (toServer(id) ?? null) : null
}

function sendSelectionNow() {
  window.clearTimeout(selectTimer)
  selectTimer = undefined
  const topicId = currentSelection()
  lastSentAt = Date.now()
  if (sendLive({ type: "select", topic_id: topicId })) lastSent = topicId
}

function selectionChanged() {
  if (currentSelection() === lastSent || selectTimer !== undefined) return
  const wait = lastSentAt + SELECT_INTERVAL_MS - Date.now()
  if (wait <= 0) sendSelectionNow()
  else selectTimer = window.setTimeout(sendSelectionNow, wait)
}

/** Shares my selected card with the others (once, from sync-wiring). */
export function startSelectionSync() {
  useCanvasStore.subscribe((s, prev) => {
    if (s.activeTopicId !== prev.activeTopicId) selectionChanged()
  })
}

// One clock for everyone: while any note lock exists, the state ticks once a
// second so selectors re-check expiry (a crashed holder's lock lapses).
let lockClock: ReturnType<typeof setInterval> | undefined
usePresence.subscribe((s) => {
  const anyLock = Object.keys(s.locks).length > 0
  if (anyLock && lockClock === undefined)
    lockClock = setInterval(
      () => usePresence.setState({ tick: Date.now() }),
      1000
    )
  else if (!anyLock && lockClock !== undefined) {
    clearInterval(lockClock)
    lockClock = undefined
  }
})

/** The presence state, re-rendering on every change (header avatars). */
export const usePresenceClock = () => usePresence()

/**
 * What a card shows about others: who has it selected and who is editing
 * its notes. Re-renders only when that changes for this card.
 */
export function useCardPresence(topicId: ID) {
  const key = usePresence(() => {
    const watchers = selectionsOn(topicId)
    const editor = topicBeingEdited(topicId)
    return JSON.stringify([watchers[0] ?? null, watchers.length, editor])
  })
  return useMemo(() => {
    const [watcher, count, editor] = JSON.parse(key) as [
      { fullName: string; color: number } | null,
      number,
      { fullName: string; color: number } | null,
    ]
    return { watcher, others: Math.max(0, count - 1), editor }
  }, [key])
}
