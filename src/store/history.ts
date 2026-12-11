/**
 * Undo/redo as commands. Each undoable action records a pair of functions;
 * both call ordinary store actions, which send their own API calls. (Whole
 * snapshots can't work with a server: restoring one would change data the
 * change queue doesn't know about.)
 */
import { toast } from "sonner"
import { create } from "zustand"

export interface Command {
  label: string
  /** Returns a message instead when it can't (the step is then dropped). */
  undo: () => string | void
  redo: () => string | void
  /** Same key within 2 s → merged (typing in a note), keeping the first undo. */
  mergeKey?: string
  at: number
  /** False once undo is no longer possible (a delete that was sent). */
  canUndo?: () => boolean
}

const LIMIT = 100
const MERGE_WINDOW_MS = 2000

const past: Command[] = []
const future: Command[] = []
/** Actions run by undo/redo don't record new commands. */
let applying = false

export const useHistory = create<{ canUndo: boolean; canRedo: boolean }>(
  () => ({ canUndo: false, canRedo: false })
)

const sync = () =>
  useHistory.setState({ canUndo: past.length > 0, canRedo: future.length > 0 })

export function record(cmd: Omit<Command, "at">) {
  if (applying) return
  const last = past[past.length - 1]
  const now = Date.now()
  if (
    cmd.mergeKey &&
    last?.mergeKey === cmd.mergeKey &&
    now - last.at < MERGE_WINDOW_MS
  ) {
    last.redo = cmd.redo
    last.at = now
  } else {
    past.push({ ...cmd, at: now })
    if (past.length > LIMIT) past.shift()
  }
  future.length = 0
  sync()
}

/** Whether undo/redo is replaying a command (it then records nothing). */
export const isReplaying = () => applying

function run(fn: () => string | void): string | void {
  applying = true
  try {
    return fn()
  } finally {
    applying = false
  }
}

export function undo(): boolean {
  // Deletes that were already sent can't come back: skip them.
  while (past.length && past[past.length - 1].canUndo?.() === false) past.pop()
  const cmd = past.pop()
  if (!cmd) {
    sync()
    return false
  }
  const refused = run(cmd.undo)
  if (refused) {
    // Someone else changed it since: this step can't come back.
    toast(refused)
    sync()
    return false
  }
  future.push(cmd)
  sync()
  return true
}

export function redo(): boolean {
  const cmd = future.pop()
  if (!cmd) return false
  const refused = run(cmd.redo)
  if (refused) {
    toast(refused)
    sync()
    return false
  }
  past.push({ ...cmd, at: Date.now() })
  sync()
  return true
}

/** On workspace switch (commands refer to its records) and sign-out. */
export function clearHistory() {
  past.length = 0
  future.length = 0
  sync()
}
