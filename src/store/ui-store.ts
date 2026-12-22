import { create } from "zustand"
import { persist } from "zustand/middleware"

import type { ID } from "@/domain/types"

export interface SavedViewport {
  x: number
  y: number
  zoom: number
}

export type ViewMode = "map" | "outline"

export interface ConfirmRequest {
  title: string
  description?: string
  confirmLabel?: string
  destructive?: boolean
  /** Focused when the dialog closes (e.g. the open menu it came from). */
  returnFocus?: HTMLElement | null
  onConfirm: () => void
}

interface UIState {
  sidebarCollapsed: boolean
  mobileSidebarOpen: boolean
  commandOpen: boolean
  shortcutsOpen: boolean
  /** First-visit canvas tips dismissed. */
  canvasTipsDismissed: boolean
  createWorkspace: { open: boolean; templateId: string | null }
  viewModes: Record<ID, ViewMode>
  confirm: ConfirmRequest | null
  onboardingDismissed: boolean
  /** Last canvas viewport per workspace (from the server, kept in memory). */
  viewports: Record<ID, SavedViewport>
  showMinimap: boolean
  /** Show independent relationships on the canvas (hide to declutter). */
  showRelationships: boolean
  /** Whether the topic details panel follows the selection. */
  detailsPanelOpen: boolean
  detailsPanelWidth: number
  detailsTab: DetailsTab

  toggleSidebar: () => void
  setMobileSidebarOpen: (open: boolean) => void
  setCommandOpen: (open: boolean) => void
  setShortcutsOpen: (open: boolean) => void
  dismissCanvasTips: () => void
  openCreateWorkspace: (templateId?: string | null) => void
  closeCreateWorkspace: () => void
  setViewMode: (workspaceId: ID, mode: ViewMode) => void
  requestConfirm: (req: ConfirmRequest) => void
  closeConfirm: () => void
  dismissOnboarding: () => void
  saveViewport: (workspaceId: ID, viewport: SavedViewport) => void
  toggleMinimap: () => void
  toggleRelationships: () => void
  setDetailsPanelOpen: (open: boolean) => void
  setDetailsPanelWidth: (width: number) => void
  setDetailsTab: (tab: DetailsTab) => void
}

export type DetailsTab = "overview" | "notes" | "connections" | "resources"

/** Ephemeral + preference UI state, kept separate from workspace content. */
export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      mobileSidebarOpen: false,
      commandOpen: false,
      shortcutsOpen: false,
      canvasTipsDismissed: false,
      createWorkspace: { open: false, templateId: null },
      viewModes: {},
      confirm: null,
      onboardingDismissed: false,
      viewports: {},
      showMinimap: true,
      showRelationships: true,
      detailsPanelOpen: true,
      detailsPanelWidth: 400,
      detailsTab: "overview",

      toggleSidebar: () =>
        set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setMobileSidebarOpen: (mobileSidebarOpen) => set({ mobileSidebarOpen }),
      setCommandOpen: (commandOpen) => set({ commandOpen }),
      setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
      dismissCanvasTips: () => set({ canvasTipsDismissed: true }),
      openCreateWorkspace: (templateId = null) =>
        set({
          createWorkspace: { open: true, templateId },
          commandOpen: false,
        }),
      closeCreateWorkspace: () =>
        set((s) => ({
          createWorkspace: { ...s.createWorkspace, open: false },
        })),
      setViewMode: (workspaceId, mode) =>
        set((s) => ({ viewModes: { ...s.viewModes, [workspaceId]: mode } })),
      requestConfirm: (confirm) => set({ confirm }),
      closeConfirm: () => set({ confirm: null }),
      dismissOnboarding: () => set({ onboardingDismissed: true }),
      saveViewport: (workspaceId, viewport) =>
        set((s) => ({
          viewports: { ...s.viewports, [workspaceId]: viewport },
        })),
      toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),
      setDetailsPanelOpen: (detailsPanelOpen) => set({ detailsPanelOpen }),
      setDetailsPanelWidth: (w) =>
        set({ detailsPanelWidth: Math.round(Math.min(720, Math.max(320, w))) }),
      setDetailsTab: (detailsTab) => set({ detailsTab }),
      toggleRelationships: () =>
        set((s) => ({ showRelationships: !s.showRelationships })),
    }),
    {
      name: "flowfolio:ui",
      version: 1,
      partialize: (s) => ({
        sidebarCollapsed: s.sidebarCollapsed,
        viewModes: s.viewModes,
        onboardingDismissed: s.onboardingDismissed,
        showMinimap: s.showMinimap,
        showRelationships: s.showRelationships,
        detailsPanelOpen: s.detailsPanelOpen,
        detailsPanelWidth: s.detailsPanelWidth,
        detailsTab: s.detailsTab,
        canvasTipsDismissed: s.canvasTipsDismissed,
      }),
    }
  )
)
