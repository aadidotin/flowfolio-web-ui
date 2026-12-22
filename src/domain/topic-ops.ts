/**
 * Pure topic operations over `KnowledgeData`. No React, no canvas library.
 * Each returns the next data (and any ids the caller needs).
 */
import { newLocalId } from "@/sync/ids"
import { ensureTag } from "./content-ops"
import { emptyData } from "./factory"
import {
  boxOf,
  growthOf,
  isVertical,
  sideAfterMove,
  sideOf,
  stored,
  type Direction,
} from "./direction"
import { LAYOUT, layoutTree } from "./layout"
import type { ColorToken, ID, KnowledgeData, Point, Tag, Topic } from "./types"

// ---------------------------------------------------------------------------
// Queries

export function childrenOf(
  data: KnowledgeData,
  parentId: ID | null,
  workspaceId: ID
): Topic[] {
  return Object.values(data.topics)
    .filter((t) => t.workspaceId === workspaceId && t.parentId === parentId)
    .sort((a, b) => a.order - b.order)
}

export function descendantIds(data: KnowledgeData, id: ID): ID[] {
  const byParent = new Map<ID, ID[]>()
  for (const t of Object.values(data.topics)) {
    if (!t.parentId) continue
    const list = byParent.get(t.parentId) ?? []
    list.push(t.id)
    byParent.set(t.parentId, list)
  }
  const out: ID[] = []
  const stack = [...(byParent.get(id) ?? [])]
  while (stack.length) {
    const next = stack.pop()!
    out.push(next)
    stack.push(...(byParent.get(next) ?? []))
  }
  return out
}

export function ancestorIds(data: KnowledgeData, id: ID): ID[] {
  const out: ID[] = []
  for (
    let p = data.topics[id]?.parentId;
    p;
    p = data.topics[p]?.parentId ?? null
  )
    out.push(p)
  return out
}

/** Whether `candidateParent` may become the parent of `id` (no cycles). */
export function canReparent(
  data: KnowledgeData,
  id: ID,
  candidateParent: ID | null
) {
  if (candidateParent === null) return true
  if (candidateParent === id) return false
  return !ancestorIds(data, candidateParent).includes(id)
}

// ---------------------------------------------------------------------------
// Placement

const CARD_H = 64

const STEP_DOWN: Point = { x: 0, y: CARD_H + 24 }

/**
 * Moves a point by `step` (downward by default) until it no longer overlaps
 * an existing card.
 */
export function findFreeSpot(
  topics: Topic[],
  start: Point,
  ignore = new Set<ID>(),
  step: Point = STEP_DOWN
): Point {
  const p = { ...start }
  for (let i = 0; i < 200; i++) {
    const hit = topics.some(
      (t) =>
        !ignore.has(t.id) &&
        Math.abs(t.position.x - p.x) < LAYOUT.cardWidth - 8 &&
        Math.abs(t.position.y - p.y) < CARD_H + 8
    )
    if (!hit) return p
    p.x += step.x
    p.y += step.y
  }
  return p
}

function workspaceTopics(data: KnowledgeData, workspaceId: ID) {
  return Object.values(data.topics).filter((t) => t.workspaceId === workspaceId)
}

/**
 * Position for a new subtopic of `parent` on its `direction` side: after the
 * subtopics already on that side (below them in a column on the left or
 * right, to their right in a row above or below), else facing the parent.
 */
export function placeChild(
  data: KnowledgeData,
  parent: Topic,
  direction: Direction = growthOf(data, parent),
  ignore = new Set<ID>()
): Point {
  const onSide = childrenOf(data, parent.id, parent.workspaceId).filter(
    (t) => sideOf(t) === direction && !ignore.has(t.id)
  )
  const row = isVertical(direction)
  const p = parent.position
  let start: Point
  if (onSide.length) {
    const far = onSide.reduce((a, b) =>
      (row ? b.position.x > a.position.x : b.position.y > a.position.y) ? b : a
    )
    start = row
      ? { x: far.position.x + LAYOUT.rowStepX, y: far.position.y }
      : { x: far.position.x, y: far.position.y + LAYOUT.rowGap }
  } else {
    start = {
      up: { x: p.x, y: p.y - LAYOUT.levelGapY },
      down: { x: p.x, y: p.y + LAYOUT.levelGapY },
      left: { x: p.x - LAYOUT.columnGap, y: p.y },
      right: { x: p.x + LAYOUT.columnGap, y: p.y },
    }[direction]
  }
  return findFreeSpot(
    workspaceTopics(data, parent.workspaceId),
    start,
    ignore,
    row ? { x: LAYOUT.rowStepX, y: 0 } : STEP_DOWN
  )
}

/**
 * Position for a new sibling right after (or `before`) `ref`: beside it for
 * a subtopic above or below its parent, below (above) it otherwise.
 */
export function placeSibling(
  data: KnowledgeData,
  ref: Topic,
  before = false
): Point {
  const sign = before ? -1 : 1
  const row = !!ref.parentId && isVertical(sideOf(ref))
  const step = row
    ? { x: sign * LAYOUT.rowStepX, y: 0 }
    : { x: 0, y: sign * (CARD_H + 24) }
  const start = row
    ? { x: ref.position.x + step.x, y: ref.position.y }
    : { x: ref.position.x, y: ref.position.y + sign * LAYOUT.rowGap }
  return findFreeSpot(
    workspaceTopics(data, ref.workspaceId),
    start,
    undefined,
    step
  )
}

// ---------------------------------------------------------------------------
// Mutations

function touch(
  data: KnowledgeData,
  workspaceId: ID,
  now: number
): KnowledgeData["workspaces"] {
  const ws = data.workspaces[workspaceId]
  return ws
    ? { ...data.workspaces, [workspaceId]: { ...ws, updatedAt: now } }
    : data.workspaces
}

/** Shifts sibling orders so that a topic can be inserted at `order`. */
function makeRoomAt(
  topics: Record<ID, Topic>,
  workspaceId: ID,
  parentId: ID | null,
  order: number
) {
  for (const t of Object.values(topics)) {
    if (
      t.workspaceId === workspaceId &&
      t.parentId === parentId &&
      t.order >= order
    ) {
      topics[t.id] = { ...t, order: t.order + 1 }
    }
  }
}

export interface AddTopicInput {
  workspaceId: ID
  parentId: ID | null
  title?: string
  position?: Point
  /** Insert directly after this sibling (otherwise appended). */
  afterId?: ID
  /** Insert directly before this sibling. */
  beforeId?: ID
  /** Side of the parent to grow on (default: the parent's own direction). */
  direction?: Direction
  icon?: string | null
  color?: ColorToken | null
}

export function addTopic(
  data: KnowledgeData,
  input: AddTopicInput,
  now = Date.now()
) {
  const topics = { ...data.topics }
  const siblings = childrenOf(data, input.parentId, input.workspaceId)
  let order = siblings.length ? siblings[siblings.length - 1].order + 1 : 0
  const after = input.afterId ? topics[input.afterId] : undefined
  const before = input.beforeId ? topics[input.beforeId] : undefined
  const ref = [after, before].find((r) => r?.parentId === input.parentId)
  if (ref) {
    order = ref === after ? ref.order + 1 : ref.order
    makeRoomAt(topics, input.workspaceId, input.parentId, order)
  }

  const parent = input.parentId ? data.topics[input.parentId] : undefined
  // A sibling grows on its reference's side; a new subtopic on the side asked
  // for, or the way its parent grows.
  const direction: Direction = ref
    ? sideOf(ref)
    : (input.direction ?? (parent ? growthOf(data, parent) : "right"))
  const position =
    input.position ??
    (ref
      ? placeSibling(data, ref, ref === before)
      : parent
        ? placeChild(data, parent, direction)
        : { x: 0, y: 0 })

  const topic: Topic = {
    id: newLocalId(),
    workspaceId: input.workspaceId,
    parentId: input.parentId,
    order,
    title: input.title ?? "",
    description: "",
    icon: input.icon ?? null,
    color: input.color ?? null,
    tagIds: [],
    position,
    direction: parent ? stored(direction) : null,
    collapsed: false,
    locked: false,
    noteCount: 0,
    attachmentCount: 0,
    createdAt: now,
    updatedAt: now,
    updatedBy: null, // filled in from the server's copy
  }
  topics[topic.id] = topic
  // Expanding the parent so the new child is visible.
  if (parent?.collapsed) topics[parent.id] = { ...parent, collapsed: false }

  const next = {
    ...data,
    topics,
    workspaces: touch(data, input.workspaceId, now),
  }
  return { id: topic.id, index: siblingIndex(next, topic.id), data: next }
}

/** A topic's position among its siblings (0-based), as the server counts. */
export function siblingIndex(data: KnowledgeData, id: ID): number {
  const t = data.topics[id]
  if (!t) return 0
  return childrenOf(data, t.parentId, t.workspaceId).findIndex(
    (s) => s.id === id
  )
}

export type TopicPatch = Partial<
  Pick<Topic, "title" | "description" | "icon" | "color" | "tagIds">
>

export function updateTopics(
  data: KnowledgeData,
  ids: ID[],
  patch: TopicPatch,
  now = Date.now()
) {
  const topics = { ...data.topics }
  let workspaces = data.workspaces
  for (const id of ids) {
    const t = topics[id]
    if (!t) continue
    topics[id] = { ...t, ...patch, updatedAt: now }
    workspaces = touch({ ...data, workspaces }, t.workspaceId, now)
  }
  return { ...data, topics, workspaces }
}

/** Locks or unlocks topics (layout, like position: not an edit of the content). */
export function setLocked(
  data: KnowledgeData,
  ids: ID[],
  locked: boolean,
  now = Date.now()
): KnowledgeData {
  const topics = { ...data.topics }
  let workspaces = data.workspaces
  for (const id of ids) {
    const t = topics[id]
    if (!t || t.locked === locked) continue
    topics[id] = { ...t, locked }
    workspaces = touch({ ...data, workspaces }, t.workspaceId, now)
  }
  return workspaces === data.workspaces ? data : { ...data, topics, workspaces }
}

/**
 * Locked cards stay where they are: in `next`, every topic locked before and
 * after the change keeps its position and side from `prev`, whatever moved
 * it (a dragged selection, Tidy layout, a parent moved with its subtree).
 * Returns null when the change would give a locked card a new parent.
 */
export function keepLockedInPlace(
  prev: KnowledgeData,
  next: KnowledgeData
): KnowledgeData | null {
  if (prev.topics === next.topics) return next
  let topics: Record<ID, Topic> | null = null
  for (const b of Object.values(next.topics)) {
    const a = prev.topics[b.id]
    if (!a || a === b || !a.locked || !b.locked) continue
    if (a.parentId !== b.parentId) return null
    if (
      a.position.x !== b.position.x ||
      a.position.y !== b.position.y ||
      a.direction !== b.direction
    ) {
      topics ??= { ...next.topics }
      topics[b.id] = { ...b, position: a.position, direction: a.direction }
    }
  }
  return topics ? { ...next, topics } : next
}

/** Records removed by a delete, so the deletion can be undone. */
export type RemovedRecords = Omit<KnowledgeData, "workspaces">

/** Deletes topics together with their subtrees and everything attached. */
export function deleteTopics(data: KnowledgeData, ids: ID[], now = Date.now()) {
  const doomed = new Set<ID>()
  for (const id of ids) {
    if (!data.topics[id]) continue
    doomed.add(id)
    for (const d of descendantIds(data, id)) doomed.add(d)
  }
  const removed: RemovedRecords = emptyData()
  const next: KnowledgeData = {
    ...data,
    topics: { ...data.topics },
    relationships: { ...data.relationships },
    notes: { ...data.notes },
    attachments: { ...data.attachments },
  }
  const workspaceIds = new Set<ID>()
  for (const id of doomed) {
    removed.topics[id] = data.topics[id]
    workspaceIds.add(data.topics[id].workspaceId)
    delete next.topics[id]
  }
  for (const r of Object.values(data.relationships)) {
    if (doomed.has(r.sourceId) || doomed.has(r.targetId)) {
      removed.relationships[r.id] = r
      delete next.relationships[r.id]
    }
  }
  for (const n of Object.values(data.notes)) {
    if (doomed.has(n.topicId)) {
      removed.notes[n.id] = n
      delete next.notes[n.id]
    }
  }
  for (const a of Object.values(data.attachments)) {
    if (doomed.has(a.topicId)) {
      removed.attachments[a.id] = a
      delete next.attachments[a.id]
    }
  }
  for (const ws of workspaceIds) next.workspaces = touch(next, ws, now)
  return { data: next, removed, count: doomed.size }
}

export function restoreRecords(
  data: KnowledgeData,
  removed: RemovedRecords
): KnowledgeData {
  return {
    ...data,
    topics: { ...data.topics, ...removed.topics },
    relationships: { ...data.relationships, ...removed.relationships },
    notes: { ...data.notes, ...removed.notes },
    tags: { ...data.tags, ...removed.tags },
    attachments: { ...data.attachments, ...removed.attachments },
  }
}

/**
 * A detached copy of topic subtrees (with internal relationships, notes and
 * attachments) that can be pasted anywhere — used by duplicate and paste.
 */
export interface TopicClipboard {
  rootIds: ID[]
  records: RemovedRecords
  /** The copied topics' tags, so a paste elsewhere can match them by name. */
  tags: Record<ID, Tag>
}

export function copyTopics(data: KnowledgeData, ids: ID[]): TopicClipboard {
  // Skip ids whose ancestor is also copied; they come along with it.
  const set = new Set(ids)
  const rootIds = ids.filter(
    (id) => data.topics[id] && !ancestorIds(data, id).some((a) => set.has(a))
  )
  const all = new Set<ID>()
  for (const id of rootIds) {
    all.add(id)
    for (const d of descendantIds(data, id)) all.add(d)
  }
  const records: RemovedRecords = emptyData()
  for (const id of all) records.topics[id] = data.topics[id]
  for (const r of Object.values(data.relationships))
    if (all.has(r.sourceId) && all.has(r.targetId))
      records.relationships[r.id] = r
  for (const n of Object.values(data.notes))
    if (all.has(n.topicId)) records.notes[n.id] = n
  for (const a of Object.values(data.attachments))
    if (all.has(a.topicId)) records.attachments[a.id] = a
  const tags: Record<ID, Tag> = {}
  for (const id of all)
    for (const tagId of data.topics[id].tagIds)
      if (data.tags[tagId]) tags[tagId] = data.tags[tagId]
  return { rootIds, records, tags }
}

export interface PasteOptions {
  workspaceId: ID
  /** Parent for the pasted roots (null = independent topics). */
  parentId: ID | null
  /** Where the first pasted root should land. Others keep relative offsets. */
  anchor: Point
  afterId?: ID
}

export function pasteTopics(
  data: KnowledgeData,
  clip: TopicClipboard,
  opts: PasteOptions,
  now = Date.now()
) {
  /** Source ID → the copy's ID, for every copied record (and tag). */
  const remap = new Map<ID, ID>()
  for (const id of Object.keys(clip.records.topics)) remap.set(id, newLocalId())
  const first = clip.records.topics[clip.rootIds[0]]
  if (!first)
    return { data, rootIds: [] as ID[], copyMap: {} as Record<ID, ID> }
  const dx = opts.anchor.x - first.position.x
  const dy = opts.anchor.y - first.position.y

  const topics = { ...data.topics }
  const siblings = childrenOf(data, opts.parentId, opts.workspaceId)
  let order = siblings.length ? siblings[siblings.length - 1].order + 1 : 0
  const after = opts.afterId ? topics[opts.afterId] : undefined
  if (after && after.parentId === opts.parentId) {
    order = after.order + 1
    for (let i = 0; i < clip.rootIds.length; i++)
      makeRoomAt(topics, opts.workspaceId, opts.parentId, order)
  }

  // Tags are workspace-scoped: match the target's tags by name and create
  // missing ones (as the server does), so the preview matches the result.
  let tagged: KnowledgeData = data
  const tagFor = (tagId: ID): ID | null => {
    if (remap.has(tagId)) return remap.get(tagId)!
    const source = clip.tags[tagId] ?? data.tags[tagId]
    if (!source) return null
    if (source.workspaceId === opts.workspaceId) return tagId
    const ensured = ensureTag(
      tagged,
      opts.workspaceId,
      source.name,
      source.color
    )
    tagged = ensured.data
    remap.set(tagId, ensured.id)
    return ensured.id
  }

  for (const [oldId, t] of Object.entries(clip.records.topics)) {
    const isRoot = clip.rootIds.includes(oldId)
    const id = remap.get(oldId)!
    topics[id] = {
      ...t,
      id,
      workspaceId: opts.workspaceId,
      parentId: isRoot ? opts.parentId : (remap.get(t.parentId!) ?? null),
      order: isRoot ? order + clip.rootIds.indexOf(oldId) : t.order,
      tagIds: t.tagIds.map(tagFor).filter((x): x is ID => x !== null),
      position: { x: t.position.x + dx, y: t.position.y + dy },
      locked: false, // copies are placed anew, like on the server
      createdAt: now,
      updatedAt: now,
    }
  }
  const relationships = { ...data.relationships }
  for (const r of Object.values(clip.records.relationships)) {
    const id = newLocalId()
    remap.set(r.id, id)
    relationships[id] = {
      ...r,
      id,
      workspaceId: opts.workspaceId,
      sourceId: remap.get(r.sourceId)!,
      targetId: remap.get(r.targetId)!,
      createdAt: now,
      updatedAt: now,
    }
  }
  const notes = { ...data.notes }
  for (const n of Object.values(clip.records.notes)) {
    const id = newLocalId()
    remap.set(n.id, id)
    notes[id] = {
      ...n,
      id,
      topicId: remap.get(n.topicId)!,
      createdAt: now,
      updatedAt: now,
    }
  }
  const attachments = { ...data.attachments }
  for (const a of Object.values(clip.records.attachments)) {
    const id = newLocalId()
    remap.set(a.id, id)
    attachments[id] = {
      ...a,
      id,
      topicId: remap.get(a.topicId)!,
      createdAt: now,
      updatedAt: now,
    }
  }

  const next = {
    ...data,
    tags: tagged.tags,
    topics,
    relationships,
    notes,
    attachments,
  }
  return {
    data: { ...next, workspaces: touch(next, opts.workspaceId, now) },
    rootIds: clip.rootIds.map((id) => remap.get(id)!),
    copyMap: Object.fromEntries(remap),
  }
}

/** Duplicates a topic subtree as the next sibling, placed below the original subtree. */
export function duplicateTopic(data: KnowledgeData, id: ID, now = Date.now()) {
  const t = data.topics[id]
  if (!t) return { data, rootIds: [] as ID[], copyMap: {} as Record<ID, ID> }
  const clip = copyTopics(data, [id])
  const subtree = Object.values(clip.records.topics)
  const maxY = Math.max(...subtree.map((s) => s.position.y))
  const anchor = findFreeSpot(
    Object.values(data.topics).filter((x) => x.workspaceId === t.workspaceId),
    {
      x: t.position.x,
      y: maxY + LAYOUT.rowGap,
    }
  )
  const result = pasteTopics(
    data,
    clip,
    { workspaceId: t.workspaceId, parentId: t.parentId, anchor, afterId: id },
    now
  )
  const copy = result.rootIds[0]
  if (copy)
    result.data.topics[copy] = {
      ...result.data.topics[copy],
      title: `${t.title} (copy)`,
    }
  return result
}

/**
 * Moves a topic under a new parent (or to the root level). Rejects cycles.
 * The moved subtree is repositioned next to its new parent.
 */
export function reparentTopic(
  data: KnowledgeData,
  id: ID,
  newParentId: ID | null,
  opts: { position?: Point; keepPosition?: boolean } = {},
  now = Date.now()
): KnowledgeData {
  const t = data.topics[id]
  if (!t || t.parentId === newParentId || !canReparent(data, id, newParentId))
    return data
  const parent = newParentId ? data.topics[newParentId] : undefined
  if (newParentId && (!parent || parent.workspaceId !== t.workspaceId))
    return data

  const siblings = childrenOf(data, newParentId, t.workspaceId)
  const order = siblings.length ? siblings[siblings.length - 1].order + 1 : 0

  const subtree = [id, ...descendantIds(data, id)]
  const ignore = new Set(subtree)
  let target = opts.position ?? t.position
  // Placed beside the new parent: on the side it grows on. Kept where it is:
  // on the side it's on.
  let direction: Direction | null = null
  if (parent) {
    direction = growthOf(data, parent)
    if (!opts.keepPosition && !opts.position)
      target = placeChild(data, parent, direction, ignore)
    else
      direction = sideAfterMove(
        boxOf(parent.position),
        boxOf(target),
        direction
      )
  }
  const dx = target.x - t.position.x
  const dy = target.y - t.position.y

  const topics = { ...data.topics }
  for (const sid of subtree) {
    const s = topics[sid]
    topics[sid] = {
      ...s,
      position: { x: s.position.x + dx, y: s.position.y + dy },
    }
  }
  topics[id] = {
    ...topics[id],
    parentId: newParentId,
    order,
    direction: direction && stored(direction),
    updatedAt: now,
  }
  if (parent?.collapsed) topics[parent.id] = { ...parent, collapsed: false }
  return { ...data, topics, workspaces: touch(data, t.workspaceId, now) }
}

/**
 * After cards were moved by hand: each moved subtopic, and each subtopic of
 * a moved card, takes the side of its parent it's now clearly on (see
 * `sideAfterMove`). `heightOf` gives a card's real height when known.
 */
export function updateSides(
  data: KnowledgeData,
  movedIds: ID[],
  heightOf: (id: ID) => number | undefined = () => undefined
): KnowledgeData {
  const moved = new Set(movedIds)
  const box = (t: Topic) => boxOf(t.position, heightOf(t.id))
  let topics: Record<ID, Topic> | null = null
  for (const t of Object.values(data.topics)) {
    const parent = t.parentId ? data.topics[t.parentId] : undefined
    if (!parent || (!moved.has(t.id) && !moved.has(parent.id))) continue
    const side = sideAfterMove(box(parent), box(t), sideOf(t))
    if (side === sideOf(t)) continue
    topics ??= { ...data.topics }
    topics[t.id] = { ...t, direction: stored(side) }
  }
  return topics ? { ...data, topics } : data
}

/** Moves a topic one step up or down among its siblings. */
export function shiftOrder(
  data: KnowledgeData,
  id: ID,
  delta: -1 | 1,
  now = Date.now()
) {
  const t = data.topics[id]
  if (!t) return data
  const siblings = childrenOf(data, t.parentId, t.workspaceId)
  const i = siblings.findIndex((s) => s.id === id)
  const j = i + delta
  if (i < 0 || j < 0 || j >= siblings.length) return data
  return reorderTopic(data, id, t.parentId, j, now)
}

/**
 * Places a topic at `index` among the children of `parentId` (reparenting
 * if needed), renumbers the siblings, and — when the siblings are stacked in
 * a column on the map — re-stacks their subtrees so the map shows the same
 * order as the outline.
 */
export function reorderTopic(
  data: KnowledgeData,
  id: ID,
  parentId: ID | null,
  index: number,
  now = Date.now()
): KnowledgeData {
  const t = data.topics[id]
  if (!t) return data
  if (t.parentId !== parentId) {
    if (!canReparent(data, id, parentId)) return data
    data = reparentTopic(data, id, parentId, {}, now)
    if (data.topics[id].parentId !== parentId) return data
  }
  const before = childrenOf(data, parentId, t.workspaceId)
  const rest = before.filter((s) => s.id !== id)
  const clamped = Math.max(0, Math.min(index, rest.length))
  const ordered = [
    ...rest.slice(0, clamped),
    data.topics[id],
    ...rest.slice(clamped),
  ]
  if (ordered.every((s, i) => before[i]?.id === s.id)) return data

  const topics = { ...data.topics }
  ordered.forEach((s, i) => {
    if (topics[s.id].order !== i) topics[s.id] = { ...topics[s.id], order: i }
  })
  topics[id] = { ...topics[id], updatedAt: now }
  const next = { ...data, topics, workspaces: touch(data, t.workspaceId, now) }
  // Re-space only the siblings on the moved topic's side of the parent.
  const side = sideOf(topics[id])
  return restackSiblings(
    next,
    ordered
      .filter((s) => !parentId || sideOf(topics[s.id]) === side)
      .map((s) => s.id)
  )
}

/** Extent of a topic's subtree on the map along one axis. */
function subtreeExtent(data: KnowledgeData, id: ID, axis: "x" | "y") {
  const ids = [id, ...descendantIds(data, id)]
  const size = axis === "y" ? CARD_H : LAYOUT.cardWidth
  let top = Infinity
  let bottom = -Infinity
  for (const sid of ids) {
    const p = data.topics[sid].position[axis]
    top = Math.min(top, p)
    bottom = Math.max(bottom, p + size)
  }
  return { ids, top, bottom }
}

/**
 * Re-stacks sibling subtrees in the given order, reusing the original start
 * and gaps: top-to-bottom for siblings in a column, left-to-right for
 * siblings in a row (above or below their parent). Skipped otherwise.
 */
function restackSiblings(data: KnowledgeData, orderedIds: ID[]): KnowledgeData {
  if (orderedIds.length < 2) return data
  const spread = (axis: "x" | "y") => {
    const v = orderedIds.map((id) => data.topics[id].position[axis])
    return Math.max(...v) - Math.min(...v)
  }
  const axis =
    spread("x") <= LAYOUT.cardWidth / 2
      ? "y"
      : spread("y") <= CARD_H / 2
        ? "x"
        : null
  if (!axis) return data
  const minGap =
    axis === "y" ? LAYOUT.rowGap - CARD_H : LAYOUT.rowStepX - LAYOUT.cardWidth

  const extents = new Map(
    orderedIds.map((id) => [id, subtreeExtent(data, id, axis)])
  )
  const visual = [...orderedIds].sort(
    (a, b) => extents.get(a)!.top - extents.get(b)!.top
  )
  const gaps: number[] = []
  for (let i = 1; i < visual.length; i++) {
    const g = extents.get(visual[i])!.top - extents.get(visual[i - 1])!.bottom
    gaps.push(Math.max(g, minGap))
  }
  let cursor = extents.get(visual[0])!.top
  const topics = { ...data.topics }
  orderedIds.forEach((id, i) => {
    const ext = extents.get(id)!
    const d = cursor - ext.top
    if (d !== 0) {
      for (const sid of ext.ids) {
        const s = topics[sid]
        topics[sid] = {
          ...s,
          position: { ...s.position, [axis]: s.position[axis] + d },
        }
      }
    }
    cursor += ext.bottom - ext.top + (gaps[i] ?? 0)
  })
  return { ...data, topics }
}

/** Re-runs the tidy tree layout for one workspace. */
export function tidyLayout(
  data: KnowledgeData,
  workspaceId: ID,
  now = Date.now()
): KnowledgeData {
  const list = Object.values(data.topics).filter(
    (t) => t.workspaceId === workspaceId
  )
  if (!list.length) return data
  // Keep the first root roughly where it is so the camera doesn't jump.
  const firstRoot = list
    .filter((t) => !t.parentId)
    .sort((a, b) => a.order - b.order)[0]
  // Each branch off a top-level topic keeps its side; everything in the
  // branch grows that way (and its stored side is updated to match).
  const branchSide = new Map<ID, Direction>()
  const sideIn = (t: Topic): Direction | undefined => {
    if (!t.parentId) return undefined
    const parent = data.topics[t.parentId]
    if (!parent) return undefined
    if (!parent.parentId) return sideOf(t)
    if (!branchSide.has(parent.id)) {
      const s = sideIn(parent)
      if (s) branchSide.set(parent.id, s)
    }
    return branchSide.get(parent.id)
  }
  const sides: Record<ID, Direction> = {}
  for (const t of list) {
    const s = sideIn(t)
    if (s) sides[t.id] = s
  }
  const raw = layoutTree(list, undefined, sides)
  const dx = firstRoot ? firstRoot.position.x - raw[firstRoot.id].x : 0
  const dy = firstRoot ? firstRoot.position.y - raw[firstRoot.id].y : 0
  // A locked card stays put; what grows from it is laid out around where it
  // really is (shifted by the locked card's offset from its tidy place).
  const offsets = new Map<ID, Point>()
  const offsetOf = (t: Topic): Point => {
    let o = offsets.get(t.id)
    if (o) return o
    const p = raw[t.id]
    const parent = t.parentId ? data.topics[t.parentId] : undefined
    if (t.locked && p)
      o = { x: t.position.x - p.x - dx, y: t.position.y - p.y - dy }
    else if (parent && parent.workspaceId === workspaceId) o = offsetOf(parent)
    else o = { x: 0, y: 0 }
    offsets.set(t.id, o)
    return o
  }
  const topics = { ...data.topics }
  for (const t of list) {
    const p = raw[t.id]
    const side = sides[t.id]
    if (p && !t.locked) {
      const o = offsetOf(t)
      topics[t.id] = {
        ...t,
        position: { x: p.x + dx + o.x, y: p.y + dy + o.y },
        ...(side && side !== sideOf(t) ? { direction: stored(side) } : {}),
      }
    }
  }
  return { ...data, topics, workspaces: touch(data, workspaceId, now) }
}
