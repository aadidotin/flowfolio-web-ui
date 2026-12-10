import type { KnowledgeData } from "./types"

export function emptyData(): KnowledgeData {
  return {
    workspaces: {},
    topics: {},
    relationships: {},
    notes: {},
    tags: {},
    attachments: {},
  }
}

export function mergeData(
  target: KnowledgeData,
  source: Partial<KnowledgeData>
): KnowledgeData {
  return {
    workspaces: { ...target.workspaces, ...source.workspaces },
    topics: { ...target.topics, ...source.topics },
    relationships: { ...target.relationships, ...source.relationships },
    notes: { ...target.notes, ...source.notes },
    tags: { ...target.tags, ...source.tags },
    attachments: { ...target.attachments, ...source.attachments },
  }
}
