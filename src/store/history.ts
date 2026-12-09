/**
 * Undo/redo for workspace content. Every change to the knowledge store is
 * recorded as a snapshot of the previous data (cheap: records are shared
 * structurally). Rapid edits to the same note are merged into one step, and
 * bookkeeping such as "last opened" is not recorded.
 */
import { create } from "zustand"

import type { ID, KnowledgeData } from "@/domain/types"
import { useKnowledgeStore } from "./knowledge-store"

const LIMIT = 100
const MERGE_WINDOW = 2000
const KEYS = [
  "workspaces",
  "topics",
  "relationships",
  "notes",
  "tags",
  "attachments",
] as const

interface Entry {
  data: KnowledgeData
  /** Edits with the same key in quick succession merge into one step. */
  mergeKey: string | null
  at: number
}

let past: Entry[] = []
let future: Entry[] = []
let applying = false

export const useHistory = create<{ canUndo: boolean; canRedo: boolean }>(
  () => ({
    canUndo: false,
    canRedo: false,
  })
)

const sync = () =>
  useHistory.setState({ canUndo: past.length > 0, canRedo: future.length > 0 })

const snapshot = (s: KnowledgeData): KnowledgeData => ({
  workspaces: s.workspaces,
  topics: s.topics,
  relationships: s.relationships,
  notes: s.notes,
  tags: s.tags,
  attachments: s.attachments,
})

/** Changes that only touch `lastOpenedAt` aren't edits. */
function onlyOpened(next: KnowledgeData, prev: KnowledgeData) {
  if (KEYS.some((k) => k !== "workspaces" && next[k] !== prev[k])) return false
  const ids = new Set([
    ...Object.keys(next.workspaces),
    ...Object.keys(prev.workspaces),
  ])
  for (const id of ids) {
    const a = next.workspaces[id]
    const b = prev.workspaces[id]
    if (a === b) continue
    if (!a || !b) return false
    for (const key of Object.keys(a) as (keyof typeof a)[])
      if (key !== "lastOpenedAt" && a[key] !== b[key]) return false
  }
  return true
}

/** A key for edits that should merge (typing into one note). */
function mergeKeyOf(next: KnowledgeData, prev: KnowledgeData): string | null {
  if (next.notes === prev.notes) return null
  if (
    next.relationships !== prev.relationships ||
    next.tags !== prev.tags ||
    next.attachments !== prev.attachments
  )
    return null
  const changed: ID[] = []
  for (const id of Object.keys(next.notes))
    if (next.notes[id] !== prev.notes[id]) changed.push(id)
  if (changed.length !== 1 || !prev.notes[changed[0]]) return null
  if (Object.keys(next.notes).length !== Object.keys(prev.notes).length)
    return null
  return `note:${changed[0]}`
}

useKnowledgeStore.subscribe((next, prev) => {
  if (applying) return
  if (KEYS.every((k) => next[k] === prev[k])) return
  if (onlyOpened(next, prev)) return
  const now = Date.now()
  const key = mergeKeyOf(next, prev)
  const last = past[past.length - 1]
  if (key && last?.mergeKey === key && now - last.at < MERGE_WINDOW) {
    last.at = now
  } else {
    past.push({ data: snapshot(prev), mergeKey: key, at: now })
    if (past.length > LIMIT) past = past.slice(-LIMIT)
  }
  future = []
  sync()
})

function apply(entry: Entry) {
  applying = true
  try {
    useKnowledgeStore.setState(entry.data)
  } finally {
    applying = false
  }
}

export function undo() {
  const entry = past.pop()
  if (!entry) return false
  future.push({
    data: snapshot(useKnowledgeStore.getState()),
    mergeKey: null,
    at: Date.now(),
  })
  apply(entry)
  sync()
  return true
}

export function redo() {
  const entry = future.pop()
  if (!entry) return false
  past.push({
    data: snapshot(useKnowledgeStore.getState()),
    mergeKey: null,
    at: Date.now(),
  })
  apply(entry)
  sync()
  return true
}

/** Forget history (e.g. after resetting demo data). */
export function clearHistory() {
  past = []
  future = []
  sync()
}
