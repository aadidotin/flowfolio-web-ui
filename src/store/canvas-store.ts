import { create } from "zustand"

import type { ID } from "@/domain/types"
import type { SavedViewport } from "./ui-store"

/**
 * Transient selection/focus state for the open workspace. Shared by the
 * canvas, outline and (later) the details panel; never persisted.
 */
interface CanvasState {
  selectedTopicIds: ID[]
  selectedEdgeIds: string[]
  /** The focused topic: last clicked, or navigated to via search. */
  activeTopicId: ID | null
  /** Viewport before the last programmatic jump, for "go back". */
  previousViewport: SavedViewport | null

  setSelection: (topicIds: ID[], edgeIds?: string[]) => void
  setActiveTopic: (id: ID | null) => void
  setPreviousViewport: (vp: SavedViewport | null) => void
  clearSelection: () => void
  reset: () => void
}

const initial = {
  selectedTopicIds: [] as ID[],
  selectedEdgeIds: [] as string[],
  activeTopicId: null as ID | null,
  previousViewport: null as SavedViewport | null,
}

export const useCanvasStore = create<CanvasState>()((set) => ({
  ...initial,
  setSelection: (selectedTopicIds, selectedEdgeIds = []) =>
    set((s) => ({
      selectedTopicIds,
      selectedEdgeIds,
      activeTopicId:
        s.activeTopicId && selectedTopicIds.includes(s.activeTopicId)
          ? s.activeTopicId
          : (selectedTopicIds[selectedTopicIds.length - 1] ?? null),
    })),
  setActiveTopic: (activeTopicId) => set({ activeTopicId }),
  setPreviousViewport: (previousViewport) => set({ previousViewport }),
  clearSelection: () => set({ selectedTopicIds: [], selectedEdgeIds: [], activeTopicId: null }),
  reset: () => set(initial),
}))
