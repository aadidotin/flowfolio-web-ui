import { useReactFlow } from "@xyflow/react"
import { useMemo } from "react"
import { toast } from "sonner"

import type { Direction } from "@/domain/direction"
import { LAYOUT } from "@/domain/layout"
import {
  childrenOf,
  copyTopics,
  descendantIds,
  findFreeSpot,
} from "@/domain/topic-ops"
import type { RelationshipPatch } from "@/domain/relationship-ops"
import type {
  ColorToken,
  ID,
  KnowledgeData,
  Point,
  RelationshipType,
} from "@/domain/types"
import { clipboard, useCanvasStore } from "@/store/canvas-store"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { DELETE_UNDO_MS } from "@/sync/queue"
import { useUIStore, type DetailsTab } from "@/store/ui-store"

const data = (): KnowledgeData => useKnowledgeStore.getState()
const canvas = () => useCanvasStore.getState()

/** Canvas edge id for a relationship record (and back). */
export const relationshipEdgeId = (id: ID) => `r:${id}`
export const relationshipIdFromEdge = (edgeId: string) =>
  edgeId.startsWith("r:") ? edgeId.slice(2) : null

export type NavDirection = "parent" | "child" | "prev" | "next"

/**
 * High-level topic commands shared by the context menus, keyboard
 * shortcuts and card quick actions. Must be used inside a ReactFlowProvider.
 */
export function useTopicCommands(workspaceId: ID) {
  const rf = useReactFlow()

  return useMemo(() => {
    const store = () => useKnowledgeStore.getState()

    /** Pans just enough to bring a topic on screen, keeping the zoom. */
    const reveal = (id: ID) => {
      const t = data().topics[id]
      const pane = document
        .querySelector(".workspace-canvas")
        ?.getBoundingClientRect()
      if (!t || !pane) return
      const topLeft = rf.flowToScreenPosition(t.position)
      const bottomRight = rf.flowToScreenPosition({
        x: t.position.x + LAYOUT.cardWidth,
        y: t.position.y + 70,
      })
      const margin = 48
      const visible =
        topLeft.x >= pane.left + margin &&
        topLeft.y >= pane.top + margin &&
        bottomRight.x <= pane.right - margin &&
        bottomRight.y <= pane.bottom - margin - 56
      if (!visible) {
        void rf.setCenter(
          t.position.x + LAYOUT.cardWidth / 2,
          t.position.y + 32,
          {
            zoom: rf.getZoom(),
            duration: 250,
          }
        )
      }
    }

    const focusNew = (id: ID) => {
      canvas().setSelection([id])
      canvas().setActiveTopic(id)
      canvas().startEditing(id, true)
      // Wait a frame so the node exists before panning to it.
      requestAnimationFrame(() => reveal(id))
    }

    /** Centre of the visible canvas in flow coordinates. */
    const viewportCenter = (): Point => {
      const pane = document
        .querySelector(".workspace-canvas")
        ?.getBoundingClientRect()
      if (!pane) return { x: 0, y: 0 }
      const p = rf.screenToFlowPosition({
        x: pane.left + pane.width / 2,
        y: pane.top + pane.height / 2,
      })
      return { x: p.x - LAYOUT.cardWidth / 2, y: p.y - 28 }
    }

    const wsTopics = () =>
      Object.values(data().topics).filter((t) => t.workspaceId === workspaceId)

    const commands = {
      reveal,

      /**
       * Selects a topic and brings it into view, expanding any collapsed
       * ancestors. Optionally opens the details panel.
       */
      focusTopic(id: ID, opts: { openDetails?: boolean } = {}) {
        const d = data()
        const t = d.topics[id]
        if (!t) return
        const collapsed: ID[] = []
        for (let p = t.parentId; p; p = d.topics[p]?.parentId ?? null)
          if (d.topics[p]?.collapsed) collapsed.push(p)
        if (collapsed.length) store().setCollapsed(collapsed, false)
        canvas().setSelection([id])
        canvas().setActiveTopic(id)
        if (opts.openDetails) useUIStore.getState().setDetailsPanelOpen(true)
        requestAnimationFrame(() => reveal(id))
      },

      /** Centers the map on a topic (remembering where we were). */
      centerOn(id: ID) {
        const t = data().topics[id]
        if (!t || !document.querySelector(".workspace-canvas")) return
        canvas().setPreviousViewport(rf.getViewport())
        void rf.setCenter(
          t.position.x + LAYOUT.cardWidth / 2,
          t.position.y + 32,
          {
            zoom: Math.max(rf.getZoom(), 0.9),
            duration: 350,
          }
        )
      },

      zoomToSelection(ids: ID[]) {
        if (!document.querySelector(".workspace-canvas")) return
        canvas().setPreviousViewport(rf.getViewport())
        void rf.fitView({
          nodes: ids.map((id) => ({ id })),
          padding: 0.3,
          maxZoom: 1.25,
          duration: 350,
        })
      },

      openDetails(id: ID, tab?: DetailsTab) {
        canvas().setSelection([id])
        canvas().setActiveTopic(id)
        useUIStore.getState().setDetailsPanelOpen(true)
        if (tab) useUIStore.getState().setDetailsTab(tab)
      },

      /** Adds a subtopic without entering inline editing (panel, outline). */
      addChildQuietly(parentId: ID, title: string) {
        return store().addTopic({ workspaceId, parentId, title })
      },

      reorder(id: ID, parentId: ID | null, index: number) {
        store().reorderTopic(id, parentId, index)
      },

      /** Adds a subtopic on `direction`'s side (default: the way the parent grows). */
      createChild(parentId: ID, direction?: Direction) {
        const id = store().addTopic({ workspaceId, parentId, direction })
        focusNew(id)
        return id
      },

      /** Adds a sibling right after `refId` (or before, which is left/above). */
      createSibling(refId: ID, opts: { before?: boolean } = {}) {
        const ref = data().topics[refId]
        if (!ref) return null
        const id = store().addTopic({
          workspaceId,
          parentId: ref.parentId,
          ...(opts.before ? { beforeId: refId } : { afterId: refId }),
        })
        focusNew(id)
        return id
      },

      /** A new topic with no parent, at a canvas point (default: view centre). */
      createIndependent(at?: Point) {
        const position = findFreeSpot(wsTopics(), at ?? viewportCenter())
        const id = store().addTopic({ workspaceId, parentId: null, position })
        focusNew(id)
        return id
      },

      edit(id: ID) {
        canvas().setSelection([id])
        canvas().startEditing(id)
      },

      remove(ids: ID[]) {
        const d = data()
        const valid = ids.filter((id) => d.topics[id])
        if (!valid.length) return
        const subtree = new Set(
          valid.flatMap((id) => [id, ...descendantIds(d, id)])
        )
        let noteCount = 0
        for (const id of subtree) noteCount += d.topics[id]?.noteCount ?? 0
        const first = d.topics[valid[0]]

        const run = () => {
          const { count, restore } = store().deleteTopics(valid)
          canvas().clearSelection()
          toast(
            count === 1
              ? `Deleted “${first.title || "Untitled"}”`
              : `Deleted ${count} topics`,
            {
              duration: DELETE_UNDO_MS,
              action: {
                label: "Undo",
                onClick: () => {
                  if (restore()) canvas().setSelection(valid)
                  else toast("Too late to undo: it was already deleted")
                },
              },
            }
          )
        }

        const extra = subtree.size - valid.length
        if (extra > 0 || noteCount > 0) {
          const parts = []
          if (extra > 0)
            parts.push(`${extra} subtopic${extra === 1 ? "" : "s"}`)
          if (noteCount > 0)
            parts.push(`${noteCount} note${noteCount === 1 ? "" : "s"}`)
          useUIStore.getState().requestConfirm({
            title:
              valid.length === 1
                ? `Delete “${first.title || "Untitled"}”?`
                : `Delete ${valid.length} topics?`,
            description: `This also deletes ${parts.join(" and ")}, along with their connections.`,
            confirmLabel: "Delete",
            destructive: true,
            onConfirm: run,
          })
        } else {
          run()
        }
      },

      duplicate(id: ID) {
        const copy = store().duplicateTopic(id)
        if (!copy) return
        canvas().setSelection([copy])
        canvas().setActiveTopic(copy)
        requestAnimationFrame(() => reveal(copy))
      },

      copy(ids: ID[]) {
        if (!ids.length) return
        clipboard.current = copyTopics(data(), ids)
        const n = Object.keys(clipboard.current.records.topics).length
        toast(`Copied ${n} topic${n === 1 ? "" : "s"}`)
      },

      canPaste: () => !!clipboard.current?.rootIds.length,

      /** Pastes as children of `parentId`, or as independent topics at `at`. */
      paste(target: { parentId?: ID | null; at?: Point } = {}) {
        const clip = clipboard.current
        if (!clip?.rootIds.length) return
        const d = data()
        const parent = target.parentId ? d.topics[target.parentId] : undefined
        let anchor: Point
        if (parent) {
          const kids = childrenOf(d, parent.id, workspaceId)
          const last = kids[kids.length - 1]
          anchor = last
            ? { x: last.position.x, y: last.position.y + LAYOUT.rowGap }
            : { x: parent.position.x + LAYOUT.columnGap, y: parent.position.y }
        } else {
          anchor = target.at ?? viewportCenter()
        }
        anchor = findFreeSpot(wsTopics(), anchor)
        const ids = store().pasteTopics(clip, {
          workspaceId,
          parentId: parent?.id ?? null,
          anchor,
        })
        canvas().setSelection(ids)
        if (ids[0]) requestAnimationFrame(() => reveal(ids[0]))
      },

      setColor(ids: ID[], color: ColorToken | null) {
        store().updateTopics(ids, { color })
      },

      setIcon(ids: ID[], icon: string | null) {
        store().updateTopics(ids, { icon })
      },

      rename(id: ID, title: string) {
        store().updateTopics([id], { title })
      },

      /** Locks the cards, or unlocks them when all are locked already. */
      toggleLock(ids: ID[]) {
        const topics = data().topics
        store().setLocked(
          ids,
          ids.some((id) => topics[id] && !topics[id].locked)
        )
      },

      setLocked(ids: ID[], locked: boolean) {
        store().setLocked(ids, locked)
      },

      moveTo(id: ID, parentId: ID | null) {
        const before = data().topics[id]?.parentId
        store().reparentTopic(id, parentId)
        const after = data().topics[id]?.parentId
        if (before === after) return
        const parentTitle = parentId
          ? data().topics[parentId]?.title || "Untitled"
          : null
        toast(
          parentTitle
            ? `Moved under “${parentTitle}”`
            : "Detached to an independent topic",
          {
            action: {
              label: "Undo",
              onClick: () => store().reparentTopic(id, before ?? null),
            },
          }
        )
        requestAnimationFrame(() => reveal(id))
      },

      shiftOrder(id: ID, delta: -1 | 1) {
        store().shiftTopicOrder(id, delta)
      },

      selectAll() {
        canvas().setSelection(wsTopics().map((t) => t.id))
      },

      tidy() {
        const before = Object.fromEntries(
          wsTopics().map((t) => [t.id, t.position])
        )
        store().tidyLayout(workspaceId)
        toast("Layout tidied", {
          action: { label: "Undo", onClick: () => store().moveTopics(before) },
        })
      },

      toggleCollapsed(id: ID) {
        store().toggleCollapsed(id)
      },

      /** Keyboard navigation through the hierarchy. */
      // ---- Independent relationships -------------------------------------

      /** Enter click-to-connect mode from a topic. */
      startConnect(fromId: ID) {
        canvas().startConnecting(fromId)
        canvas().setSelection([fromId])
      },

      cancelConnect() {
        canvas().stopConnecting()
      },

      /** Creates a relationship and opens its editor. */
      connect(sourceId: ID, targetId: ID, type?: RelationshipType) {
        canvas().stopConnecting()
        const result = store().addRelationship({ sourceId, targetId, type })
        if (!result.ok) {
          if (result.reason === "duplicate" && result.existingId) {
            toast("These topics are already connected")
            canvas().setSelection([], [relationshipEdgeId(result.existingId)])
            canvas().setEditingRelationship(result.existingId)
          } else if (result.reason === "same-topic") {
            toast("A topic can't be connected to itself")
          }
          return null
        }
        canvas().setSelection([], [relationshipEdgeId(result.id)])
        canvas().setEditingRelationship(result.id)
        // Make sure the relationship is visible.
        if (!useUIStore.getState().showRelationships)
          useUIStore.getState().toggleRelationships()
        return result.id
      },

      updateRelationship(ids: ID[], patch: RelationshipPatch) {
        store().updateRelationships(ids, patch)
      },

      reverseRelationship(id: ID) {
        store().reverseRelationship(id)
      },

      removeRelationships(ids: ID[]) {
        if (!ids.length) return
        const { count, restore } = store().deleteRelationships(ids)
        canvas().setEditingRelationship(null)
        canvas().setSelection(canvas().selectedTopicIds, [])
        toast(
          count === 1 ? "Connection removed" : `${count} connections removed`,
          {
            duration: DELETE_UNDO_MS,
            action: {
              label: "Undo",
              onClick: () => {
                if (!restore())
                  toast("Too late to undo: it was already deleted")
              },
            },
          }
        )
      },

      navigate(from: ID, dir: NavDirection) {
        const d = data()
        const t = d.topics[from]
        if (!t) return
        let next: ID | undefined
        if (dir === "parent") next = t.parentId ?? undefined
        else if (dir === "child") {
          if (t.collapsed) store().toggleCollapsed(t.id)
          next = childrenOf(d, t.id, workspaceId)[0]?.id
        } else {
          const sibs = childrenOf(d, t.parentId, workspaceId)
          const i = sibs.findIndex((s) => s.id === from)
          next = sibs[i + (dir === "next" ? 1 : -1)]?.id
        }
        if (!next) return
        canvas().setSelection([next])
        canvas().setActiveTopic(next)
        reveal(next)
      },
    }
    return commands
  }, [rf, workspaceId])
}

export type TopicCommands = ReturnType<typeof useTopicCommands>
