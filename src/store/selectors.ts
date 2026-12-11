import { useMemo } from "react"
import { useShallow } from "zustand/react/shallow"

import type { ID, Topic, Workspace } from "@/domain/types"
import { useKnowledgeStore } from "./knowledge-store"
import { isShared } from "./permissions"

const byRecent = (a: Workspace, b: Workspace) =>
  (b.lastOpenedAt ?? b.updatedAt) - (a.lastOpenedAt ?? a.updatedAt)

export function useWorkspaceList() {
  const workspaces = useKnowledgeStore((s) => s.workspaces)
  return useMemo(() => {
    const all = Object.values(workspaces)
    const active = all.filter((w) => !w.archived)
    const byUpdated = (a: Workspace, b: Workspace) => b.updatedAt - a.updatedAt
    return {
      all,
      /** Mine (not archived). */
      active: active.filter((w) => !isShared(w)).sort(byUpdated),
      /** Others' workspaces I'm a member of (not archived). */
      shared: active.filter(isShared).sort(byUpdated),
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
