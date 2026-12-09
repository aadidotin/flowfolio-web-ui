import { useMemo } from "react"
import { useShallow } from "zustand/react/shallow"

import type { ID, Topic, Workspace } from "@/domain/types"
import { useKnowledgeStore } from "./knowledge-store"

const byRecent = (a: Workspace, b: Workspace) =>
  (b.lastOpenedAt ?? b.updatedAt) - (a.lastOpenedAt ?? a.updatedAt)

export function useWorkspaceList() {
  const workspaces = useKnowledgeStore((s) => s.workspaces)
  return useMemo(() => {
    const all = Object.values(workspaces)
    const active = all.filter((w) => !w.archived)
    return {
      all,
      active: [...active].sort((a, b) => b.updatedAt - a.updatedAt),
      recent: active.filter((w) => w.lastOpenedAt != null).sort(byRecent),
      starred: active.filter((w) => w.starred).sort(byRecent),
      archived: all
        .filter((w) => w.archived)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    }
  }, [workspaces])
}

export function useWorkspace(id: ID | undefined) {
  return useKnowledgeStore((s) => (id ? s.workspaces[id] : undefined))
}

export function useWorkspaceTopics(workspaceId: ID | undefined): Topic[] {
  return useKnowledgeStore(
    useShallow((s) =>
      workspaceId
        ? Object.values(s.topics).filter((t) => t.workspaceId === workspaceId)
        : []
    )
  )
}

/** Topic counts per workspace, computed once per topics change. */
export function useTopicCounts() {
  const topics = useKnowledgeStore((s) => s.topics)
  return useMemo(() => {
    const counts: Record<ID, number> = {}
    for (const t of Object.values(topics))
      counts[t.workspaceId] = (counts[t.workspaceId] ?? 0) + 1
    return counts
  }, [topics])
}

export function useRecentTopics(limit = 6) {
  const topics = useKnowledgeStore((s) => s.topics)
  const workspaces = useKnowledgeStore((s) => s.workspaces)
  return useMemo(
    () =>
      Object.values(topics)
        .filter(
          (t) =>
            workspaces[t.workspaceId] && !workspaces[t.workspaceId].archived
        )
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, limit)
        .map((topic) => ({ topic, workspace: workspaces[topic.workspaceId] })),
    [topics, workspaces, limit]
  )
}
