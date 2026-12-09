/**
 * Pure operations over `KnowledgeData`. The store calls these; they are kept
 * free of React/Zustand so they can be unit-tested and later replaced by
 * API calls without touching UI code.
 */
import {
  emptyData,
  instantiateTemplate,
  makeRootTopic,
  makeWorkspace,
  mergeData,
  newId,
  type NewWorkspaceInput,
} from "./factory"
import { layoutTree } from "./layout"
import { getTemplate } from "./templates"
import type { ID, KnowledgeData } from "./types"

export function buildWorkspace(input: NewWorkspaceInput, now = Date.now()) {
  const workspace = makeWorkspace(input, now)
  const template = getTemplate(input.templateId)
  const content = template
    ? instantiateTemplate(workspace.id, template, now)
    : (() => {
        const data = emptyData()
        const root = makeRootTopic(workspace, now)
        data.topics[root.id] = root
        return data
      })()
  const data: KnowledgeData = {
    ...content,
    workspaces: { [workspace.id]: workspace },
  }
  return { workspace, data }
}

/** Removes a workspace and everything scoped to it. */
export function removeWorkspace(
  data: KnowledgeData,
  workspaceId: ID
): KnowledgeData {
  const topicIds = new Set(
    Object.values(data.topics)
      .filter((t) => t.workspaceId === workspaceId)
      .map((t) => t.id)
  )
  const filter = <T>(rec: Record<ID, T>, keep: (v: T) => boolean) =>
    Object.fromEntries(
      Object.entries(rec).filter(([, v]) => keep(v))
    ) as Record<ID, T>

  return {
    workspaces: filter(data.workspaces, (w) => w.id !== workspaceId),
    topics: filter(data.topics, (t) => !topicIds.has(t.id)),
    relationships: filter(
      data.relationships,
      (r) => r.workspaceId !== workspaceId
    ),
    notes: filter(data.notes, (n) => !topicIds.has(n.topicId)),
    tags: filter(data.tags, (t) => t.workspaceId !== workspaceId),
    attachments: filter(data.attachments, (a) => !topicIds.has(a.topicId)),
  }
}

/** Deep-copies a workspace with fresh ids throughout. */
export function cloneWorkspace(
  data: KnowledgeData,
  workspaceId: ID,
  now = Date.now()
): { id: ID; data: KnowledgeData } | null {
  const source = data.workspaces[workspaceId]
  if (!source) return null

  const wsId = newId("ws")
  const remap = new Map<ID, ID>()
  const mapId = (oldId: ID, prefix: string) => {
    const id = newId(prefix)
    remap.set(oldId, id)
    return id
  }
  const out = emptyData()
  out.workspaces[wsId] = {
    ...source,
    id: wsId,
    name: `${source.name} (copy)`,
    starred: false,
    archived: false,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: null,
  }

  const tags = Object.values(data.tags).filter(
    (t) => t.workspaceId === workspaceId
  )
  for (const tag of tags) {
    const id = mapId(tag.id, "tag")
    out.tags[id] = { ...tag, id, workspaceId: wsId }
  }

  const topics = Object.values(data.topics).filter(
    (t) => t.workspaceId === workspaceId
  )
  for (const t of topics) mapId(t.id, "tp")
  for (const t of topics) {
    const id = remap.get(t.id)!
    out.topics[id] = {
      ...t,
      id,
      workspaceId: wsId,
      parentId: t.parentId ? (remap.get(t.parentId) ?? null) : null,
      tagIds: t.tagIds.map((tid) => remap.get(tid) ?? tid),
    }
  }

  for (const r of Object.values(data.relationships)) {
    if (r.workspaceId !== workspaceId) continue
    const id = newId("rl")
    out.relationships[id] = {
      ...r,
      id,
      workspaceId: wsId,
      sourceId: remap.get(r.sourceId)!,
      targetId: remap.get(r.targetId)!,
    }
  }
  for (const n of Object.values(data.notes)) {
    const topicId = remap.get(n.topicId)
    if (!topicId) continue
    const id = newId("nt")
    out.notes[id] = { ...n, id, topicId }
  }
  for (const a of Object.values(data.attachments)) {
    const topicId = remap.get(a.topicId)
    if (!topicId) continue
    const id = newId("at")
    out.attachments[id] = { ...a, id, topicId }
  }

  return { id: wsId, data: mergeData(data, out) }
}

/** Recomputes tidy-tree positions for every topic in every workspace. */
export function relayoutAll(data: KnowledgeData): KnowledgeData {
  const topics = { ...data.topics }
  for (const wsId of Object.keys(data.workspaces)) {
    const list = Object.values(topics).filter((t) => t.workspaceId === wsId)
    const positions = layoutTree(list)
    for (const t of list)
      topics[t.id] = { ...t, position: positions[t.id] ?? t.position }
  }
  return { ...data, topics }
}
