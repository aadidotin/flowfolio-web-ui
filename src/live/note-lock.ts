/**
 * One editor per note. Focusing or typing in a note asks for its lock; the
 * lock is renewed while typing and given back when I stop (after my saves
 * are sent). Refused: my typing stays on screen, unsaved, until the holder
 * is done.
 */
import { create } from "zustand"
import type { JSONContent } from "@tiptap/react"
import type { ID } from "@/domain/types"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { toServer } from "@/sync/ids"
import { fromApi } from "@/data/mappers"
import { request } from "@/lib/api/client"
import type { NoteRead } from "@/lib/api/types"
import { useLiveStatus } from "./connection"
import { lockOn, usePresence } from "./presence"

/** Renew while typing (a keystroke in the last 10 s). */
const RENEW_MS = 10_000
/** Give the lock back after this long without typing. */
const IDLE_MS = 20_000

export type LockState = "idle" | "asking" | "held" | "refused"

/** Who holds the lock, as `lock.result` or a 409 `note_locked` gives it. */
export type LockHolder = {
  user_id: string
  connection_id?: string
  full_name?: string
} | null

export interface NoteLockDeps {
  send(msg: { type: string; note_id: string }): boolean
  now(): number
  setTimer(fn: () => void, ms: number): unknown
  clearTimer(id: unknown): void
  /** Resolves once this note's saves are sent. */
  waitForSaves(): Promise<void>
  onState?(state: LockState): void
}

// ---- Notes whose save was refused (lock or 409), with the holder's name ----

export const useRefusedNotes = create<{ refused: Record<ID, string> }>()(
  () => ({ refused: {} })
)

export const refusedBy = (noteId: ID): string | null =>
  useRefusedNotes.getState().refused[noteId] ?? null

export function refuse(noteId: ID, holder: LockHolder) {
  const name =
    holder?.full_name ??
    (holder?.connection_id &&
      usePresence.getState().people[holder.connection_id]?.fullName) ??
    "Someone"
  useRefusedNotes.setState((s) => ({
    refused: { ...s.refused, [noteId]: name },
  }))
  watchRefusal(noteId)
}

/** If no holder shows up at all, give the note back after this long. */
const UNSEEN_HOLDER_MS = 35_000

/**
 * Refused notes waiting for their holder to let go. A refusal ends once the
 * holder was seen holding it and no longer does (never on "no lock known":
 * the holder's lock message may simply not have arrived yet).
 */
const watched = new Map<ID, { seen: boolean; timer?: number }>()

const live = () => useLiveStatus.getState().state === "live"
function otherHolds(noteId: ID) {
  const l = lockOn(noteId)
  return l !== null && l.connectionId !== usePresence.getState().me
}

function watchRefusal(noteId: ID) {
  const entry = watched.get(noteId) ?? { seen: false }
  window.clearTimeout(entry.timer)
  entry.seen ||= otherHolds(noteId)
  const check = () => {
    if (!watched.has(noteId) || entry.seen) return
    if (!live()) entry.timer = window.setTimeout(check, UNSEEN_HOLDER_MS)
    else if (!otherHolds(noteId)) release(noteId)
  }
  entry.timer = window.setTimeout(check, UNSEEN_HOLDER_MS)
  watched.set(noteId, entry)
}

usePresence.subscribe(() => {
  for (const [noteId, entry] of watched) {
    if (otherHolds(noteId)) entry.seen = true
    else if (entry.seen && live()) release(noteId)
  }
})

/** The holder let go: editable again, with the note as it is now. */
function release(noteId: ID) {
  clearRefusal(noteId)
  void reloadNote(noteId)
}

/** The note as the server has it now (after someone else's edit). */
async function reloadNote(noteId: ID) {
  const id = toServer(noteId)
  if (!id) return
  try {
    const n = await request<NoteRead>(`/v1/notes/${id}`)
    useKnowledgeStore.getState().replaceNoteSilently(fromApi.note(n))
  } catch {
    // Gone or unreachable: the live updates will say.
  }
}

export function clearRefusal(noteId: ID) {
  const entry = watched.get(noteId)
  if (entry) window.clearTimeout(entry.timer)
  watched.delete(noteId)
  if (!(noteId in useRefusedNotes.getState().refused)) return
  useRefusedNotes.setState((s) => {
    const refused = { ...s.refused }
    delete refused[noteId]
    return { refused }
  })
}

/**
 * Saves a note's text unless someone else holds it (my typing then stays on
 * screen only). Returns whether it was saved.
 */
export function saveNoteContent(noteId: ID, content: JSONContent): boolean {
  if (refusedBy(noteId)) return false
  useKnowledgeStore.getState().updateNote(noteId, { content })
  return true
}

// ---- The controller ---------------------------------------------------------

export function createNoteLock(noteId: ID, deps: NoteLockDeps) {
  let state: LockState = "idle"
  let focused = false
  let lastKey = 0
  let renewTimer: unknown
  let idleTimer: unknown
  /** Bumped by any activity: a pending give-back that sees it change stops. */
  let activity = 0

  const message = (type: string) => ({
    type,
    note_id: toServer(noteId) ?? noteId,
  })
  const set = (next: LockState) => {
    if (next === state) return
    state = next
    deps.onState?.(next)
  }
  const stopTimers = () => {
    if (renewTimer !== undefined) deps.clearTimer(renewTimer)
    if (idleTimer !== undefined) deps.clearTimer(idleTimer)
    renewTimer = idleTimer = undefined
  }
  const armIdle = () => {
    if (idleTimer !== undefined) deps.clearTimer(idleTimer)
    idleTimer = deps.setTimer(() => {
      idleTimer = undefined
      giveBack()
    }, IDLE_MS)
  }
  const armRenew = () => {
    renewTimer = deps.setTimer(() => {
      if (deps.now() - lastKey < RENEW_MS) deps.send(message("renew"))
      armRenew()
    }, RENEW_MS)
  }
  const startHolding = () => {
    stopTimers()
    armIdle()
    armRenew()
  }
  const ask = () => {
    if (state !== "idle") return
    // A note not yet on the server can't be locked (nobody else sees it).
    if (!toServer(noteId)) return
    // No socket: typing is allowed; saves carry the version as before.
    if (deps.send(message("lock"))) set("asking")
  }
  /** Gives the lock back once my saves are sent (unless I carry on). */
  const giveBack = () => {
    stopTimers()
    if (state !== "asking" && state !== "held") return
    const mark = ++activity
    void deps.waitForSaves().then(() => {
      if (mark !== activity) {
        // Typing resumed meanwhile: keep the lock.
        if (state === "held") startHolding()
        return
      }
      deps.send(message("unlock"))
      set("idle")
    })
  }

  return {
    get state() {
      return state
    },
    focus() {
      focused = true
      activity++
      lastKey = deps.now()
      if (state === "held") startHolding()
      else ask()
    },
    keystroke() {
      lastKey = deps.now()
      activity++
      if (state === "held") armIdle()
      else ask()
    },
    blur() {
      focused = false
      giveBack()
    },
    close() {
      focused = false
      giveBack()
    },
    result(ok: boolean, holder: LockHolder) {
      if (state !== "asking") return
      if (ok) {
        set("held")
        startHolding()
      } else {
        stopTimers()
        set("refused")
        refuse(noteId, holder)
      }
    },
    /** The holder let go: my note can be edited again. */
    freed() {
      if (state !== "refused") return
      clearRefusal(noteId)
      set("idle")
    },
    /** The socket is back: my old lock may be gone, ask again. */
    reconnected() {
      if (!focused || state === "refused") return
      stopTimers()
      state = "idle"
      ask()
    },
  }
}

export type NoteLock = ReturnType<typeof createNoteLock>
