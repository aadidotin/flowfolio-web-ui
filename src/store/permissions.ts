import type { ID, KnowledgeData, Role, Topic, Workspace } from "@/domain/types"

/** Owners and editors change a workspace; viewers (and unknown roles) only look. */
export function canEdit(role: Role | null): boolean {
  return role === "owner" || role === "editor"
}

/** Someone else's workspace that I'm a member of. */
export function isShared(w: Pick<Workspace, "role">): boolean {
  return w.role === "editor" || w.role === "viewer"
}

/** Fields of a viewer's own that a viewer may still change. */
const VIEWER_WORKSPACE_FIELDS = new Set<keyof Workspace>([
  "starred",
  "archived",
  "lastOpenedAt",
])
const VIEWER_TOPIC_FIELDS = new Set<keyof Topic>(["collapsed"])

type Collection = keyof KnowledgeData

/** The workspace a record belongs to (notes and attachments via their topic). */
function workspaceOf(
  data: KnowledgeData,
  collection: Collection,
  record: unknown
): ID | null {
  const r = record as { id: ID; workspaceId?: ID; topicId?: ID }
  if (collection === "workspaces") return r.id
  if (r.workspaceId) return r.workspaceId
  if (r.topicId) return data.topics[r.topicId]?.workspaceId ?? null
  return null
}

/** Ids of records that differ between the two states, by collection. */
function* changedRecords(prev: KnowledgeData, next: KnowledgeData) {
  for (const collection of Object.keys(next) as Collection[]) {
    const a = prev[collection] as Record<ID, unknown>
    const b = next[collection] as Record<ID, unknown>
    if (a === b) continue
    for (const id of new Set([...Object.keys(a), ...Object.keys(b)]))
      if (a[id] !== b[id]) yield { collection, before: a[id], after: b[id] }
  }
}

/** Workspaces a change touches. */
export function touchedWorkspaces(
  prev: KnowledgeData,
  next: KnowledgeData
): Set<ID> {
  const found = new Set<ID>()
  for (const { collection, before, after } of changedRecords(prev, next)) {
    const ws =
      workspaceOf(next, collection, after ?? before) ??
      workspaceOf(prev, collection, after ?? before)
    if (ws) found.add(ws)
  }
  return found
}

function onlyFields(before: object, after: object, allowed: Set<string>) {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  for (const key of keys)
    if (
      !allowed.has(key) &&
      (before as Record<string, unknown>)[key] !==
        (after as Record<string, unknown>)[key]
    )
      return false
  return true
}

/**
 * True when, within `workspaceId`, the change only stars, archives, opens or
 * folds: the things a viewer does for themselves. Nothing added or removed.
 */
export function viewerMayCommit(
  prev: KnowledgeData,
  next: KnowledgeData,
  workspaceId: ID
): boolean {
  for (const { collection, before, after } of changedRecords(prev, next)) {
    const ws =
      workspaceOf(next, collection, after ?? before) ??
      workspaceOf(prev, collection, after ?? before)
    if (ws !== workspaceId) continue
    if (!before || !after) return false
    const allowed =
      collection === "workspaces"
        ? VIEWER_WORKSPACE_FIELDS
        : collection === "topics"
          ? VIEWER_TOPIC_FIELDS
          : null
    if (!allowed || !onlyFields(before, after, allowed as Set<string>))
      return false
  }
  return true
}
