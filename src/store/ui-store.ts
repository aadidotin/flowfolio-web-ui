import { create } from "zustand"
import { persist } from "zustand/middleware"

import type { ID } from "@/domain/types"

export type ViewMode = "map" | "outline"

export interface ConfirmRequest {
  title: string
  description?: string
  confirmLabel?: string
  destructive?: boolean
  onConfirm: () => void
}

interface UIState {
  sidebarCollapsed: boolean
  mobileSidebarOpen: boolean
  commandOpen: boolean
  createWorkspace: { open: boolean; templateId: string | null }
  viewModes: Record<ID, ViewMode>
  confirm: ConfirmRequest | null
  onboardingDismissed: boolean

  toggleSidebar: () => void
  setMobileSidebarOpen: (open: boolean) => void
  setCommandOpen: (open: boolean) => void
  openCreateWorkspace: (templateId?: string | null) => void
  closeCreateWorkspace: () => void
  setViewMode: (workspaceId: ID, mode: ViewMode) => void
  requestConfirm: (req: ConfirmRequest) => void
  closeConfirm: () => void
  dismissOnboarding: () => void
}

/** Ephemeral + preference UI state, kept separate from workspace content. */
export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      mobileSidebarOpen: false,
      commandOpen: false,
      createWorkspace: { open: false, templateId: null },
      viewModes: {},
      confirm: null,
      onboardingDismissed: false,

      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setMobileSidebarOpen: (mobileSidebarOpen) => set({ mobileSidebarOpen }),
      setCommandOpen: (commandOpen) => set({ commandOpen }),
      openCreateWorkspace: (templateId = null) =>
        set({ createWorkspace: { open: true, templateId }, commandOpen: false }),
      closeCreateWorkspace: () =>
        set((s) => ({ createWorkspace: { ...s.createWorkspace, open: false } })),
      setViewMode: (workspaceId, mode) =>
        set((s) => ({ viewModes: { ...s.viewModes, [workspaceId]: mode } })),
      requestConfirm: (confirm) => set({ confirm }),
      closeConfirm: () => set({ confirm: null }),
      dismissOnboarding: () => set({ onboardingDismissed: true }),
    }),
    {
      name: "lattice:ui",
      version: 1,
      partialize: (s) => ({
        sidebarCollapsed: s.sidebarCollapsed,
        viewModes: s.viewModes,
        onboardingDismissed: s.onboardingDismissed,
      }),
    }
  )
)
