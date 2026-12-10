import { useReactFlow } from "@xyflow/react"
import { useEffect } from "react"

import { useCanvasStore } from "@/store/canvas-store"
import { useUIStore } from "@/store/ui-store"
import {
  relationshipIdFromEdge,
  type TopicCommands,
} from "./use-topic-commands"

function isEditableTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      !!target.closest(
        "input, textarea, select, [contenteditable='true'], [data-shortcuts-off]"
      ))
  )
}

/**
 * Canvas keyboard shortcuts. Ignored while typing or when a dialog/menu is
 * open, so they never interfere with text editing.
 */
export function useCanvasShortcuts(
  commands: TopicCommands,
  onFitView: () => void
) {
  const rf = useReactFlow()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isEditableTarget(e.target)) return
      if (
        document.querySelector(
          "[role='dialog'], [role='menu'], [role='alertdialog']"
        )
      )
        return

      const canvas = useCanvasStore.getState()
      // While a title is being edited, keys belong to the editor.
      if (canvas.editing) return
      const selected = canvas.selectedTopicIds
      const active =
        canvas.activeTopicId ?? (selected.length === 1 ? selected[0] : null)
      const mod = e.metaKey || e.ctrlKey
      const key = e.key

      const run = (fn: () => void) => {
        e.preventDefault()
        fn()
      }

      if (mod) {
        if (key.toLowerCase() === "a") return run(commands.selectAll)
        if (key.toLowerCase() === "c" && selected.length)
          return run(() => commands.copy(selected))
        if (key.toLowerCase() === "v" && commands.canPaste())
          return run(() => commands.paste(active ? { parentId: active } : {}))
        if (key.toLowerCase() === "d" && active)
          return run(() => commands.duplicate(active))
        if (key === "ArrowUp" && active)
          return run(() => commands.shiftOrder(active, -1))
        if (key === "ArrowDown" && active)
          return run(() => commands.shiftOrder(active, 1))
        return
      }
      if (e.altKey) return

      if (e.shiftKey && e.code === "Digit1") return run(onFitView)
      if (e.shiftKey && e.code === "Digit2" && selected.length)
        return run(() => commands.zoomToSelection(selected))
      if (key === "=" || key === "+")
        return run(() => void rf.zoomIn({ duration: 150 }))
      if (key === "-" || key === "_")
        return run(() => void rf.zoomOut({ duration: 150 }))
      if (key === "Escape") {
        if (canvas.connectingFromId) return run(canvas.stopConnecting)
        if (canvas.editingRelationshipId)
          return run(() => canvas.setEditingRelationship(null))
        return run(canvas.clearSelection)
      }
      // Selected connections (and no topics): Delete removes them.
      if (
        (key === "Delete" || key === "Backspace") &&
        !selected.length &&
        canvas.selectedEdgeIds.length
      ) {
        const ids = canvas.selectedEdgeIds
          .map(relationshipIdFromEdge)
          .filter((x): x is string => !!x)
        return run(() => commands.removeRelationships(ids))
      }
      if (key === "n" || key === "N")
        return run(() => commands.createIndependent())

      if (!active) return
      switch (key) {
        case "Tab":
          return run(() =>
            e.shiftKey
              ? commands.createSibling(active)
              : commands.createChild(active)
          )
        case "Enter":
          return run(() =>
            commands.createSibling(active, { before: e.shiftKey })
          )
        case "F2":
          return run(() => commands.edit(active))
        case "e":
        case "E":
          return run(() => canvas.openDetailsEditor(active))
        case "i":
        case "I": {
          const ui = useUIStore.getState()
          return run(() => ui.setDetailsPanelOpen(!ui.detailsPanelOpen))
        }
        case "c":
        case "C":
          return run(() => commands.startConnect(active))
        case "m":
        case "M":
          return run(() => canvas.setMovingTopic(active))
        case " ":
          // Space is reserved for panning; only toggle when a single topic is selected.
          return
        case "Delete":
        case "Backspace":
          return run(() =>
            commands.remove(selected.length ? selected : [active])
          )
        case "ArrowLeft":
          return run(() => commands.navigate(active, "parent"))
        case "ArrowRight":
          return run(() => commands.navigate(active, "child"))
        case "ArrowUp":
          return run(() => commands.navigate(active, "prev"))
        case "ArrowDown":
          return run(() => commands.navigate(active, "next"))
        case ".":
          return run(() => commands.toggleCollapsed(active))
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [commands, onFitView, rf])
}
