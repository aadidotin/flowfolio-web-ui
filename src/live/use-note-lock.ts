import { useEffect, useState } from "react"
import type { ID } from "@/domain/types"
import { useAuthStore } from "@/features/auth/auth-store"
import { toLocal } from "@/sync/ids"
import { waitUntilNoteIdle } from "@/sync/queue"
import { onLiveMessage, sendLive } from "./connection"
import {
  createNoteLock,
  useRefusedNotes,
  type LockHolder,
  type LockState,
  type NoteLock,
} from "./note-lock"
import { lockOn, usePresence } from "./presence"

/** The note editors open in this tab, by note id. */
const open = new Map<ID, Set<NoteLock>>()

onLiveMessage((message) => {
  if (message.type === "lock.result") {
    const r = message as unknown as {
      note_id: string
      ok: boolean
      holder: LockHolder
    }
    for (const lock of open.get(toLocal(r.note_id)) ?? [])
      lock.result(r.ok, r.holder)
  } else if (message.type === "ready") {
    for (const locks of open.values())
      for (const lock of locks) lock.reconnected()
  }
})

export type NoteLockView =
  | { kind: "free" }
  /** My typing was refused: someone else holds the note. */
  | { kind: "refused"; name: string }
  /** Someone else is editing it. */
  | { kind: "other"; name: string; color: number }
  /** I'm editing it in another tab (focusing here takes it over). */
  | { kind: "other-tab" }

/** The lock for one open note editor, and what to show about it. */
export function useNoteLock(noteId: ID): {
  view: NoteLockView
  lock: NoteLock
} {
  const [, setState] = useState<LockState>("idle")
  const [lock] = useState(() =>
    createNoteLock(noteId, {
      send: sendLive,
      now: Date.now,
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (id) => window.clearTimeout(id as number),
      // Let the editor flush its last keystrokes first (it saves on blur).
      waitForSaves: () =>
        new Promise<void>((r) => window.setTimeout(r, 0)).then(() =>
          waitUntilNoteIdle(noteId)
        ),
      onState: setState,
    })
  )
  useEffect(() => {
    const locks = open.get(noteId) ?? new Set()
    locks.add(lock)
    open.set(noteId, locks)
    return () => {
      lock.close()
      locks.delete(lock)
      if (!locks.size) open.delete(noteId)
    }
  }, [lock, noteId])

  const held = usePresence(() => lockOn(noteId))
  const me = usePresence((s) => s.me)
  const holder = usePresence((s) =>
    held ? (s.people[held.connectionId] ?? null) : null
  )
  const myUserId = useAuthStore((s) => s.user?.id)
  const refusedName = useRefusedNotes((s) => s.refused[noteId] ?? null)
  const other = held && held.connectionId !== me ? held : null

  // The refusal ended (the holder let go): my editor may ask again.
  useEffect(() => {
    if (!refusedName && lock.state === "refused") lock.freed()
  }, [refusedName, lock])

  let view: NoteLockView = { kind: "free" }
  if (refusedName) view = { kind: "refused", name: refusedName }
  else if (other?.userId === myUserId) view = { kind: "other-tab" }
  else if (other)
    view = {
      kind: "other",
      name: holder?.fullName ?? "Someone",
      color: holder?.color ?? 0,
    }
  return { view, lock }
}
