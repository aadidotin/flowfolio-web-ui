import { create } from "zustand"

import type { TopicClipboard } from "@/domain/topic-ops"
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
  /** Topic whose title is being edited inline; `isNew` cancels creation on Escape. */
  editing: { topicId: ID; isNew: boolean } | null
  /** Topic currently targeted by a drag-to-reparent. */
  dropTargetId: ID | null
  /** Topic whose quick-edit popover (description, icon, color) is open. */
  detailsEditorId: ID | null
  /** Topic awaiting a "Move to…" destination. */
  movingTopicId: ID | null
  hoveredTopicId: ID | null
  /** Source topic while picking a connection target (click-to-connect mode). */
  connectingFromId: ID | null
  /** Relationship whose editor is open. */
  editingRelationshipId: ID | null
  /** Whether the searchable "connect to…" picker is open. */
  connectPickerOpen: boolean
  /** Topic to briefly highlight after navigating to it (search). */
  flashTopicId: ID | null

  setSelection: (topicIds: ID[], edgeIds?: string[]) => void
  setActiveTopic: (id: ID | null) => void
  setPreviousViewport: (vp: SavedViewport | null) => void
  clearSelection: () => void
  startEditing: (topicId: ID, isNew?: boolean) => void
  stopEditing: () => void
  setDropTarget: (id: ID | null) => void
  openDetailsEditor: (id: ID | null) => void
  setMovingTopic: (id: ID | null) => void
  setHoveredTopic: (id: ID | null) => void
  startConnecting: (fromId: ID) => void
  stopConnecting: () => void
  setEditingRelationship: (id: ID | null) => void
  setConnectPickerOpen: (open: boolean) => void
  flashTopic: (id: ID) => void
  reset: () => void
}

/** Copied topics survive workspace switches (paste across workspaces). */
export const clipboard: { current: TopicClipboard | null } = { current: null }

const initial = {
  selectedTopicIds: [] as ID[],
  selectedEdgeIds: [] as string[],
  activeTopicId: null as ID | null,
  previousViewport: null as SavedViewport | null,
  editing: null as { topicId: ID; isNew: boolean } | null,
  dropTargetId: null as ID | null,
  detailsEditorId: null as ID | null,
  movingTopicId: null as ID | null,
  hoveredTopicId: null as ID | null,
  connectingFromId: null as ID | null,
  editingRelationshipId: null as ID | null,
  connectPickerOpen: false,
  flashTopicId: null as ID | null,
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
  clearSelection: () =>
    set({ selectedTopicIds: [], selectedEdgeIds: [], activeTopicId: null }),
  startEditing: (topicId, isNew = false) =>
    set({ editing: { topicId, isNew } }),
  stopEditing: () => set({ editing: null }),
  setDropTarget: (dropTargetId) => set({ dropTargetId }),
  openDetailsEditor: (detailsEditorId) => set({ detailsEditorId }),
  setMovingTopic: (movingTopicId) => set({ movingTopicId }),
  setHoveredTopic: (hoveredTopicId) => set({ hoveredTopicId }),
  startConnecting: (connectingFromId) =>
    set({
      connectingFromId,
      editingRelationshipId: null,
      detailsEditorId: null,
    }),
  stopConnecting: () =>
    set({ connectingFromId: null, connectPickerOpen: false }),
  setEditingRelationship: (editingRelationshipId) =>
    set({ editingRelationshipId }),
  setConnectPickerOpen: (connectPickerOpen) => set({ connectPickerOpen }),
  flashTopic: (flashTopicId) => {
    set({ flashTopicId })
    window.setTimeout(() => {
      if (useCanvasStore.getState().flashTopicId === flashTopicId)
        set({ flashTopicId: null })
    }, 1600)
  },
  // Keep a pending flash across the reset that happens when switching workspace.
  reset: () => set((s) => ({ ...initial, flashTopicId: s.flashTopicId })),
}))
