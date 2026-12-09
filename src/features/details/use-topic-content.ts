import { useShallow } from "zustand/react/shallow"

import { attachmentsOf, notesOf } from "@/domain/content-ops"
import type { ID } from "@/domain/types"
import { useKnowledgeStore } from "@/store/knowledge-store"

export function useTopicNotes(topicId: ID) {
  return useKnowledgeStore(useShallow((s) => notesOf(s, topicId)))
}

export function useTopicAttachments(topicId: ID) {
  return useKnowledgeStore(useShallow((s) => attachmentsOf(s, topicId)))
}

export function useTopicChildren(topicId: ID) {
  return useKnowledgeStore(
    useShallow((s) =>
      Object.values(s.topics)
        .filter((t) => t.parentId === topicId)
        .sort((a, b) => a.order - b.order)
    )
  )
}

/** Relationships touching a topic, oldest first. */
export function useTopicRelationships(topicId: ID) {
  return useKnowledgeStore(
    useShallow((s) =>
      Object.values(s.relationships)
        .filter((r) => r.sourceId === topicId || r.targetId === topicId)
        .sort((a, b) => a.createdAt - b.createdAt)
    )
  )
}

export function useTopicCounts(topicId: ID) {
  return useKnowledgeStore(
    useShallow((s) => {
      let notes = 0
      let attachments = 0
      let connections = 0
      for (const n of Object.values(s.notes)) if (n.topicId === topicId) notes++
      for (const a of Object.values(s.attachments))
        if (a.topicId === topicId) attachments++
      for (const r of Object.values(s.relationships))
        if (r.sourceId === topicId || r.targetId === topicId) connections++
      return { notes, attachments, connections }
    })
  )
}
