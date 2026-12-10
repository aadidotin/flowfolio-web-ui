import { useEffect, useState } from "react"
import { useShallow } from "zustand/react/shallow"

import {
  isTopicContentLoaded,
  loadTopicContent,
  useOpenWorkspace,
} from "@/data/loaders"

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
      let connections = 0
      for (const r of Object.values(s.relationships))
        if (r.sourceId === topicId || r.targetId === topicId) connections++
      const topic = s.topics[topicId]
      return {
        notes: topic?.noteCount ?? 0,
        attachments: topic?.attachmentCount ?? 0,
        connections,
      }
    })
  )
}

export type ContentStatus = "loading" | "ready" | "error"

/** Loads a topic's notes and attachments (once per workspace load). */
export function useTopicContentStatus(topicId: ID) {
  const generation = useOpenWorkspace((s) => s.generation)
  const [result, setResult] = useState<{
    key: string
    status: ContentStatus
  } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const key = `${topicId}:${generation}:${attempt}`

  useEffect(() => {
    let live = true
    loadTopicContent(topicId).then(
      () => live && setResult({ key, status: "ready" }),
      () => live && setResult({ key, status: "error" })
    )
    return () => {
      live = false
    }
  }, [topicId, key])

  const status: ContentStatus = isTopicContentLoaded(topicId)
    ? "ready"
    : result?.key === key
      ? result.status
      : "loading"
  return { status, retry: () => setAttempt((n) => n + 1) }
}
