import { useEffect } from "react"
import { useMatch } from "react-router"
import { toast } from "sonner"

import { redo, undo } from "@/store/history"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { canEdit } from "@/store/permissions"
import { useUIStore } from "@/store/ui-store"

const isEditable = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable ||
    !!t.closest("input, textarea, select, [contenteditable='true']"))

export function runUndo() {
  if (undo()) toast("Undone", { id: "history", duration: 1200 })
}
export function runRedo() {
  if (redo()) toast("Redone", { id: "history", duration: 1200 })
}

/** App-wide keys: undo/redo and the shortcuts help. */
export function GlobalShortcuts() {
  const workspaceId = useMatch("/w/:workspaceId")?.params.workspaceId
  // Undo would change a workspace this person can only view.
  const viewOnly = useKnowledgeStore(
    (s) => !!workspaceId && !canEdit(s.workspaces[workspaceId]?.role ?? null)
  )
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isEditable(e.target)) return
      const mod = e.metaKey || e.ctrlKey
      const key = e.key.toLowerCase()
      if (mod && (key === "z" || key === "y") && viewOnly) return
      if (mod && key === "z") {
        e.preventDefault()
        return e.shiftKey ? runRedo() : runUndo()
      }
      if (mod && key === "y") {
        e.preventDefault()
        return runRedo()
      }
      if (
        e.key === "?" &&
        !mod &&
        !document.querySelector("[role='dialog'], [role='menu']")
      ) {
        e.preventDefault()
        useUIStore.getState().setShortcutsOpen(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [viewOnly])
  return null
}
