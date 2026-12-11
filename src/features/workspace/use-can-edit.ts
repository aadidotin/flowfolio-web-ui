import type { ID } from "@/domain/types"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { canEdit } from "@/store/permissions"

/** Whether the signed-in user may change this workspace (not just view it). */
export function useCanEdit(workspaceId: ID | undefined): boolean {
  return useKnowledgeStore((s) =>
    workspaceId ? canEdit(s.workspaces[workspaceId]?.role ?? null) : false
  )
}
