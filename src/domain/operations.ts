/**
 * Pure operations over `KnowledgeData` that span a whole workspace.
 */
import type { ID, KnowledgeData } from "./types"

/** Removes a workspace and everything scoped to it. */
export function removeWorkspace(
  data: KnowledgeData,
  workspaceId: ID
): KnowledgeData {
  return keepWorkspaceContent(
    {
      ...data,
      workspaces: Object.fromEntries(
        Object.entries(data.workspaces).filter(([id]) => id !== workspaceId)
      ),
    },
    (ws) => ws !== workspaceId
  )
}

/** Keeps only the content (topics, notes…) of workspaces that pass `keep`. */
export function keepWorkspaceContent(
  data: KnowledgeData,
  keep: (workspaceId: ID) => boolean
): KnowledgeData {
  const topicIds = new Set(
    Object.values(data.topics)
      .filter((t) => keep(t.workspaceId))
      .map((t) => t.id)
  )
  const filter = <T>(rec: Record<ID, T>, test: (v: T) => boolean) =>
    Object.fromEntries(
      Object.entries(rec).filter(([, v]) => test(v))
    ) as Record<ID, T>
  return {
    workspaces: data.workspaces,
    topics: filter(data.topics, (t) => topicIds.has(t.id)),
    relationships: filter(data.relationships, (r) => keep(r.workspaceId)),
    notes: filter(data.notes, (n) => topicIds.has(n.topicId)),
    tags: filter(data.tags, (t) => keep(t.workspaceId)),
    attachments: filter(data.attachments, (a) => topicIds.has(a.topicId)),
  }
}
