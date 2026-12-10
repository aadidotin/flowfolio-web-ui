/**
 * Pure operations for independent (non-hierarchical) relationships.
 * Kept separate from topic hierarchy: removing a relationship never
 * affects parent/child structure and vice versa.
 */
import { newLocalId } from "@/sync/ids"
import { emptyData } from "./factory"
import type {
  ColorToken,
  ID,
  KnowledgeData,
  LineStyle,
  Relationship,
  RelationshipDirection,
  RelationshipType,
} from "./types"

export const RELATIONSHIP_TYPES: {
  value: RelationshipType
  label: string
  hint: string
}[] = [
  { value: "related", label: "Related to", hint: "A general association" },
  { value: "depends-on", label: "Depends on", hint: "Needs the other to work" },
  { value: "uses", label: "Uses", hint: "Makes use of the other" },
  { value: "references", label: "References", hint: "Cites or points to" },
  { value: "prerequisite", label: "Prerequisite for", hint: "Must come first" },
  {
    value: "implements",
    label: "Implements",
    hint: "Realises a concept or spec",
  },
  { value: "custom", label: "Custom", hint: "Your own label" },
]

export const DIRECTIONS: { value: RelationshipDirection; label: string }[] = [
  { value: "forward", label: "One way (→)" },
  { value: "backward", label: "Reverse (←)" },
  { value: "both", label: "Both ways (↔)" },
  { value: "none", label: "No arrows (—)" },
]

export const LINE_STYLES: { value: LineStyle; label: string }[] = [
  { value: "dashed", label: "Dashed" },
  { value: "dotted", label: "Dotted" },
  { value: "solid", label: "Solid" },
]

function touch(data: KnowledgeData, workspaceId: ID, now: number) {
  const ws = data.workspaces[workspaceId]
  return ws
    ? { ...data.workspaces, [workspaceId]: { ...ws, updatedAt: now } }
    : data.workspaces
}

export interface AddRelationshipInput {
  sourceId: ID
  targetId: ID
  type?: RelationshipType
  label?: string
  direction?: RelationshipDirection
}

export type AddRelationshipResult =
  | { ok: true; id: ID; data: KnowledgeData }
  | {
      ok: false
      reason: "same-topic" | "missing" | "different-workspace" | "duplicate"
      existingId?: ID
    }

export function addRelationship(
  data: KnowledgeData,
  input: AddRelationshipInput,
  now = Date.now()
): AddRelationshipResult {
  const a = data.topics[input.sourceId]
  const b = data.topics[input.targetId]
  if (!a || !b) return { ok: false, reason: "missing" }
  if (a.id === b.id) return { ok: false, reason: "same-topic" }
  if (a.workspaceId !== b.workspaceId)
    return { ok: false, reason: "different-workspace" }
  const type = input.type ?? "related"
  const existing = Object.values(data.relationships).find(
    (r) =>
      r.type === type &&
      ((r.sourceId === a.id && r.targetId === b.id) ||
        (r.sourceId === b.id && r.targetId === a.id))
  )
  if (existing)
    return { ok: false, reason: "duplicate", existingId: existing.id }

  const rel: Relationship = {
    id: newLocalId(),
    workspaceId: a.workspaceId,
    sourceId: a.id,
    targetId: b.id,
    type,
    label: input.label ?? "",
    direction: input.direction ?? "forward",
    lineStyle: "dashed",
    color: null,
    createdAt: now,
    updatedAt: now,
  }
  const next = {
    ...data,
    relationships: { ...data.relationships, [rel.id]: rel },
  }
  return {
    ok: true,
    id: rel.id,
    data: { ...next, workspaces: touch(next, a.workspaceId, now) },
  }
}

export type RelationshipPatch = Partial<
  Pick<
    Relationship,
    | "type"
    | "label"
    | "direction"
    | "lineStyle"
    | "color"
    | "sourceId"
    | "targetId"
  >
> & { color?: ColorToken | null }

export function updateRelationships(
  data: KnowledgeData,
  ids: ID[],
  patch: RelationshipPatch,
  now = Date.now()
): KnowledgeData {
  const relationships = { ...data.relationships }
  let workspaces = data.workspaces
  for (const id of ids) {
    const r = relationships[id]
    if (!r) continue
    relationships[id] = { ...r, ...patch, updatedAt: now }
    workspaces = touch({ ...data, workspaces }, r.workspaceId, now)
  }
  return { ...data, relationships, workspaces }
}

/** Swaps source and target, keeping the arrow pointing the same way visually reversed. */
export function reverseRelationship(
  data: KnowledgeData,
  id: ID,
  now = Date.now()
) {
  const r = data.relationships[id]
  if (!r) return data
  return updateRelationships(
    data,
    [id],
    { sourceId: r.targetId, targetId: r.sourceId },
    now
  )
}

export function deleteRelationships(
  data: KnowledgeData,
  ids: ID[],
  now = Date.now()
) {
  const removed = emptyData()
  const relationships = { ...data.relationships }
  let workspaces = data.workspaces
  for (const id of ids) {
    const r = relationships[id]
    if (!r) continue
    removed.relationships[id] = r
    delete relationships[id]
    workspaces = touch({ ...data, workspaces }, r.workspaceId, now)
  }
  return {
    data: { ...data, relationships, workspaces },
    removed,
    count: Object.keys(removed.relationships).length,
  }
}

/** All relationships touching a topic, split by direction relative to it. */
export function relationshipsOf(data: KnowledgeData, topicId: ID) {
  const rels = Object.values(data.relationships)
  return {
    outgoing: rels.filter((r) => r.sourceId === topicId),
    incoming: rels.filter((r) => r.targetId === topicId),
  }
}
