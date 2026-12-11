/**
 * Field-level differences between two versions of the store, for undo.
 *
 * Undo restores only the fields an action changed (a rename's undo doesn't
 * put back a position that was changed afterwards), and only on records
 * that still exist.
 */
import type { ID, KnowledgeData } from "@/domain/types"

type Collection = keyof KnowledgeData
/** Per collection, per record: the fields to set. */
export type FieldOverlay = {
  [K in Collection]?: Record<ID, Partial<KnowledgeData[K][ID]>>
}

const COLLECTIONS: Collection[] = [
  "workspaces",
  "topics",
  "relationships",
  "notes",
  "tags",
  "attachments",
]
/** Bookkeeping that undo shouldn't restore. */
const IGNORED = new Set(["updatedAt", "createdAt", "lastOpenedAt"])

const same = (a: unknown, b: unknown) =>
  a === b ||
  (typeof a === "object" &&
    typeof b === "object" &&
    JSON.stringify(a) === JSON.stringify(b))

export function diffFields(
  prev: KnowledgeData,
  next: KnowledgeData
): { before: FieldOverlay; after: FieldOverlay } | null {
  const before: Record<string, Record<ID, Record<string, unknown>>> = {}
  const after: Record<string, Record<ID, Record<string, unknown>>> = {}
  let any = false
  for (const c of COLLECTIONS) {
    if (prev[c] === next[c]) continue
    const a = prev[c] as unknown as Record<ID, Record<string, unknown>>
    const b = next[c] as unknown as Record<ID, Record<string, unknown>>
    for (const id of Object.keys(b)) {
      const x = a[id]
      const y = b[id]
      if (!x || x === y) continue
      for (const key of Object.keys(y)) {
        if (IGNORED.has(key) || same(x[key], y[key])) continue
        ;((before[c] ??= {})[id] ??= {})[key] = x[key]
        ;((after[c] ??= {})[id] ??= {})[key] = y[key]
        any = true
      }
    }
  }
  return any
    ? { before: before as FieldOverlay, after: after as FieldOverlay }
    : null
}

/** Sets the overlay's fields on records that still exist. */
export function applyFields(
  data: KnowledgeData,
  overlay: FieldOverlay
): KnowledgeData {
  const next = { ...data } as Record<Collection, Record<ID, object>>
  for (const c of COLLECTIONS) {
    const fields = overlay[c] as Record<ID, object> | undefined
    if (!fields) continue
    let copy: Record<ID, object> | null = null
    for (const [id, patch] of Object.entries(fields)) {
      const record = next[c][id]
      if (!record) continue
      copy ??= { ...next[c] }
      copy[id] = { ...record, ...patch }
    }
    if (copy) next[c] = copy
  }
  return next as unknown as KnowledgeData
}

/**
 * Like `applyFields`, but sets a field only if it still holds `expected`'s
 * value: undo and redo restore only what nobody else has changed since.
 */
export function applyFieldsIfUnchanged(
  data: KnowledgeData,
  target: FieldOverlay,
  expected: FieldOverlay
): {
  data: KnowledgeData
  applied: number
  skipped: { collection: Collection; id: ID }[]
} {
  const next = { ...data } as Record<Collection, Record<ID, object>>
  let applied = 0
  const skipped: { collection: Collection; id: ID }[] = []
  for (const c of COLLECTIONS) {
    const fields = target[c] as Record<ID, Record<string, unknown>> | undefined
    if (!fields) continue
    const want = (expected[c] ?? {}) as Record<ID, Record<string, unknown>>
    let copy: Record<ID, object> | null = null
    for (const [id, patch] of Object.entries(fields)) {
      const record = next[c][id] as Record<string, unknown> | undefined
      if (!record) continue
      const allowed: Record<string, unknown> = {}
      let any = false
      for (const [key, value] of Object.entries(patch)) {
        if (same(record[key], want[id]?.[key])) {
          allowed[key] = value
          any = true
          applied++
        }
      }
      if (Object.keys(allowed).length < Object.keys(patch).length)
        skipped.push({ collection: c, id })
      if (!any) continue
      copy ??= { ...next[c] }
      copy[id] = { ...record, ...allowed }
    }
    if (copy) next[c] = copy
  }
  return { data: next as unknown as KnowledgeData, applied, skipped }
}
