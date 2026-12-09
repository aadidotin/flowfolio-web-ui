import { create } from "zustand"
import { persist } from "zustand/middleware"

import { mergeData, type NewWorkspaceInput } from "@/domain/factory"
import { buildWorkspace, cloneWorkspace, removeWorkspace } from "@/domain/operations"
import { createSeedData } from "@/domain/seed"
import type { ID, KnowledgeData, Workspace } from "@/domain/types"

export type WorkspacePatch = Partial<
  Pick<Workspace, "name" | "description" | "icon" | "color">
>

interface KnowledgeActions {
  createWorkspace: (input: NewWorkspaceInput) => ID
  updateWorkspace: (id: ID, patch: WorkspacePatch) => void
  toggleStar: (id: ID) => void
  setArchived: (id: ID, archived: boolean) => void
  duplicateWorkspace: (id: ID) => ID | null
  deleteWorkspace: (id: ID) => void
  markOpened: (id: ID) => void
  resetDemoData: () => void
}

export type KnowledgeState = KnowledgeData & KnowledgeActions

const pickData = (s: KnowledgeState): KnowledgeData => ({
  workspaces: s.workspaces,
  topics: s.topics,
  relationships: s.relationships,
  notes: s.notes,
  tags: s.tags,
  attachments: s.attachments,
})

/**
 * Single source of truth for workspace content. Both the visual map and the
 * outline view read from (and write to) this store, which keeps them in sync.
 */
export const useKnowledgeStore = create<KnowledgeState>()(
  persist(
    (set, get) => ({
      ...createSeedData(),

      createWorkspace: (input) => {
        const { workspace, data } = buildWorkspace(input)
        workspace.lastOpenedAt = Date.now()
        set((s) => mergeData(pickData(s), data))
        return workspace.id
      },

      updateWorkspace: (id, patch) =>
        set((s) => {
          const ws = s.workspaces[id]
          if (!ws) return s
          return {
            workspaces: { ...s.workspaces, [id]: { ...ws, ...patch, updatedAt: Date.now() } },
          }
        }),

      toggleStar: (id) =>
        set((s) => {
          const ws = s.workspaces[id]
          if (!ws) return s
          return { workspaces: { ...s.workspaces, [id]: { ...ws, starred: !ws.starred } } }
        }),

      setArchived: (id, archived) =>
        set((s) => {
          const ws = s.workspaces[id]
          if (!ws) return s
          return { workspaces: { ...s.workspaces, [id]: { ...ws, archived } } }
        }),

      duplicateWorkspace: (id) => {
        const result = cloneWorkspace(pickData(get()), id)
        if (!result) return null
        set(result.data)
        return result.id
      },

      deleteWorkspace: (id) => set((s) => removeWorkspace(pickData(s), id)),

      markOpened: (id) =>
        set((s) => {
          const ws = s.workspaces[id]
          if (!ws) return s
          return { workspaces: { ...s.workspaces, [id]: { ...ws, lastOpenedAt: Date.now() } } }
        }),

      resetDemoData: () => set(createSeedData()),
    }),
    {
      name: "lattice:knowledge",
      version: 1,
      partialize: pickData,
    }
  )
)
