import "@xyflow/react/dist/style.css"

import {
  Background,
  ConnectionMode,
  Panel,
  BackgroundVariant,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type EdgeChangeset,
  type EdgeTypes,
  type NodeChangeset,
  type NodeTypes,
  type OnNodeDrag,
  type XYPosition,
} from "@xyflow/react"
import { Link2Icon, NetworkIcon, PlusIcon, SearchIcon } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "react-router"
import { useShallow } from "zustand/react/shallow"

import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import { colorValue } from "@/domain/colors"
import { canReparent } from "@/domain/topic-ops"
import { LAYOUT } from "@/domain/layout"
import type { ID } from "@/domain/types"
import { useResolvedTheme } from "@/hooks/use-resolved-theme"
import { useCanvasStore } from "@/store/canvas-store"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { useWorkspaceTopics } from "@/store/selectors"
import { useUIStore } from "@/store/ui-store"
import { sendViewport } from "@/sync/changes"
import { CanvasContextMenu } from "./canvas-context-menu"
import { CanvasToolbar, MAX_ZOOM, MIN_ZOOM } from "./canvas-toolbar"
import { HierarchyEdge, RelationshipEdge } from "./edges"
import { buildGraph, type CanvasEdge, type TopicFlowNode } from "./graph"
import { TopicNode } from "./topic-node"
import { useCanvasShortcuts } from "./use-canvas-shortcuts"
import { useCanEdit } from "@/features/workspace/use-can-edit"
import { useAxisLock } from "./use-axis-lock"
import { relationshipIdFromEdge, useTopicCommands } from "./use-topic-commands"
import { dragEnded, dragging } from "@/live/apply"

const nodeTypes: NodeTypes = { topic: TopicNode as NodeTypes[string] }
const edgeTypes: EdgeTypes = {
  hierarchy: HierarchyEdge as EdgeTypes[string],
  relationship: RelationshipEdge as EdgeTypes[string],
}

const FIT_OPTIONS = { padding: 0.15, maxZoom: 1, duration: 300 }

/** The map view. Must be rendered inside a ReactFlowProvider (see WorkspaceView). */
export function WorkspaceCanvas({ workspaceId }: { workspaceId: ID }) {
  return <CanvasInner workspaceId={workspaceId} />
}

function CanvasInner({ workspaceId }: { workspaceId: ID }) {
  const rf = useReactFlow<TopicFlowNode, CanvasEdge>()
  const commands = useTopicCommands(workspaceId)
  const editable = useCanEdit(workspaceId)
  const theme = useResolvedTheme()

  // ---- Domain data -------------------------------------------------------
  const topics = useWorkspaceTopics(workspaceId)
  const relationships = useKnowledgeStore(
    useShallow((s) =>
      Object.values(s.relationships).filter(
        (r) => r.workspaceId === workspaceId
      )
    )
  )
  const tags = useKnowledgeStore((s) => s.tags)
  const moveTopics = useKnowledgeStore((s) => s.moveTopics)
  const setCollapsed = useKnowledgeStore((s) => s.setCollapsed)

  const showRelationships = useUIStore((s) => s.showRelationships)
  const graph = useMemo(
    () =>
      buildGraph({
        topics,
        relationships,
        tags,
        showRelationships,
      }),
    [topics, relationships, tags, showRelationships]
  )

  // ---- Canvas-only state ------------------------------------------------
  // Nodes are derived from the store; React Flow's transient changes
  // (measured size, in-flight drag positions, selection) are layered on top.
  const [measured, setMeasured] = useState<
    Record<ID, { width: number; height: number }>
  >({})
  const [dragPositions, setDragPositions] = useState<Record<ID, XYPosition>>({})
  const selectedTopicIds = useCanvasStore((s) => s.selectedTopicIds)
  const selectedEdgeIds = useCanvasStore((s) => s.selectedEdgeIds)
  const setSelection = useCanvasStore((s) => s.setSelection)
  const setActiveTopic = useCanvasStore((s) => s.setActiveTopic)
  const setPreviousViewport = useCanvasStore((s) => s.setPreviousViewport)

  const nodes = useMemo(() => {
    const selected = new Set(selectedTopicIds)
    return graph.nodes.map((n) => {
      const drag = dragPositions[n.id]
      return {
        ...n,
        position: drag ?? n.position,
        measured: measured[n.id],
        selected: selected.has(n.id),
        // A dragged card isn't selected by the drag, so raise it ourselves:
        // above every card, including the one it's dropped onto.
        ...(drag && { zIndex: 2000 }),
      }
    })
  }, [graph.nodes, dragPositions, measured, selectedTopicIds])

  const edges = useMemo(() => {
    const selected = new Set(selectedEdgeIds)
    return graph.edges.map((e) =>
      selected.has(e.id) ? { ...e, selected: true } : e
    )
  }, [graph.edges, selectedEdgeIds])

  // Shift-drag moves cards in a straight line (see use-axis-lock).
  const showDragPositions = useCallback(
    (positions: Record<ID, XYPosition>) =>
      setDragPositions((p) => ({ ...p, ...positions })),
    []
  )
  const axisLock = useAxisLock(showDragPositions)

  const onNodesChange = useCallback(
    (changes: NodeChangeset<TopicFlowNode>) => {
      const sizes: Record<ID, { width: number; height: number }> = {}
      const moves: Record<ID, XYPosition> = {}
      const select: Record<ID, boolean> = {}
      for (const c of changes.toArray()) {
        if (c.type === "dimensions" && c.dimensions) sizes[c.id] = c.dimensions
        else if (c.type === "position" && c.position) moves[c.id] = c.position
        else if (c.type === "select") select[c.id] = c.selected
      }
      if (Object.keys(sizes).length) setMeasured((m) => ({ ...m, ...sizes }))
      if (Object.keys(moves).length) {
        const shown = axisLock.apply(moves)
        setDragPositions((p) => ({ ...p, ...shown }))
      }
      if (Object.keys(select).length) {
        const { selectedTopicIds: current, selectedEdgeIds: edgeIds } =
          useCanvasStore.getState()
        const next = current.filter((id) => select[id] !== false)
        for (const [id, on] of Object.entries(select))
          if (on && !next.includes(id)) next.push(id)
        setSelection(next, edgeIds)
      }
    },
    [setSelection, axisLock]
  )

  const onEdgesChange = useCallback(
    (changes: EdgeChangeset<CanvasEdge>) => {
      const select = changes.getByType("select")
      if (!select.length) return
      const { selectedTopicIds: topicIds, selectedEdgeIds: current } =
        useCanvasStore.getState()
      const next = new Set(current)
      for (const c of select) {
        if (c.selected) next.add(c.id)
        else next.delete(c.id)
      }
      setSelection(topicIds, [...next])
    },
    [setSelection]
  )

  // Dragging a single card onto another card makes it a subtopic.
  const setDropTarget = useCanvasStore((s) => s.setDropTarget)
  const findDropTarget = useCallback(
    (node: TopicFlowNode): ID | null => {
      const data = useKnowledgeStore.getState()
      const candidates = rf
        .getIntersectingNodes(node)
        .filter((n) => n.id !== node.id && canReparent(data, node.id, n.id))
      if (!candidates.length) return null
      // Prefer the card under the dragged card's centre.
      const cx =
        node.position.x + (node.measured?.width ?? LAYOUT.cardWidth) / 2
      const cy = node.position.y + (node.measured?.height ?? 56) / 2
      const under = candidates.find((n) => {
        const w = n.measured?.width ?? LAYOUT.cardWidth
        const h = n.measured?.height ?? 56
        return (
          cx >= n.position.x &&
          cx <= n.position.x + w &&
          cy >= n.position.y &&
          cy <= n.position.y + h
        )
      })
      const target = under ?? null
      if (target && data.topics[node.id]?.parentId === target.id) return null
      return target?.id ?? null
    },
    [rf]
  )

  const onNodeDragStart: OnNodeDrag<TopicFlowNode> = useCallback(
    (event, _node, dragged) => {
      // Live updates leave these cards where the pointer has them.
      for (const n of dragged) dragging.add(n.id)
      axisLock.begin(dragged, event)
    },
    [axisLock]
  )

  /** A dragged card where it's shown (Shift-drag locks it to a line). */
  const shownNode = useCallback(
    (node: TopicFlowNode): TopicFlowNode => ({
      ...node,
      position: axisLock.positionOf(node.id, node.position),
    }),
    [axisLock]
  )

  const onNodeDrag: OnNodeDrag<TopicFlowNode> = useCallback(
    (_event, node, dragged) => {
      const next = dragged.length === 1 ? findDropTarget(shownNode(node)) : null
      if (useCanvasStore.getState().dropTargetId !== next) setDropTarget(next)
    },
    [findDropTarget, setDropTarget, shownNode]
  )

  const onNodeDragStop: OnNodeDrag<TopicFlowNode> = useCallback(
    (_event, node, dragged) => {
      const dropTarget =
        dragged.length === 1 ? findDropTarget(shownNode(node)) : null
      setDropTarget(null)
      if (dropTarget) {
        commands.moveTo(node.id, dropTarget)
      } else {
        moveTopics(
          Object.fromEntries(dragged.map((n) => [n.id, shownNode(n).position])),
          (id) => rf.getInternalNode(id)?.measured.height
        )
      }
      axisLock.end()
      // After the drop is queued: a position someone set meanwhile applies
      // only to cards that didn't move.
      for (const n of dragged) dragging.delete(n.id)
      dragEnded(dragged.map((n) => n.id))
      setDragPositions((p) => {
        const next = { ...p }
        for (const n of dragged) delete next[n.id]
        return next
      })
    },
    [
      moveTopics,
      findDropTarget,
      setDropTarget,
      commands,
      rf,
      shownNode,
      axisLock,
    ]
  )

  // ---- Viewport ----------------------------------------------------------
  const [params, setParams] = useSearchParams()
  const focusTopicId = params.get("topic")
  const savedViewport = useUIStore((s) => s.viewports[workspaceId])
  const saveViewport = useUIStore((s) => s.saveViewport)
  const showMinimap = useUIStore((s) => s.showMinimap)

  // Decide the initial camera once, on mount.
  const [initialCamera] = useState(() =>
    focusTopicId
      ? ("focus" as const)
      : savedViewport
        ? ("saved" as const)
        : ("fit" as const)
  )

  const fitView = useCallback(() => {
    setPreviousViewport(rf.getViewport())
    void rf.fitView(FIT_OPTIONS)
  }, [rf, setPreviousViewport])

  // Navigate to a topic requested via `?topic=` (search, dashboard links).
  const firstFocus = useRef(true)
  useEffect(() => {
    if (!focusTopicId) return
    const state = useKnowledgeStore.getState()
    const topic = state.topics[focusTopicId]
    if (!topic || topic.workspaceId !== workspaceId) return

    // Reveal the topic if it sits inside a collapsed branch.
    const collapsedAncestors: ID[] = []
    for (let p = topic.parentId; p; p = state.topics[p]?.parentId ?? null) {
      if (state.topics[p]?.collapsed) collapsedAncestors.push(p)
    }
    if (collapsedAncestors.length) setCollapsed(collapsedAncestors, false)

    if (!firstFocus.current) setPreviousViewport(rf.getViewport())
    const cx = topic.position.x + LAYOUT.cardWidth / 2
    const cy = topic.position.y + 32
    void rf.setCenter(cx, cy, {
      zoom: Math.max(rf.getZoom(), 1),
      duration: firstFocus.current ? 0 : 400,
    })
    firstFocus.current = false
    setSelection([focusTopicId])
    setActiveTopic(focusTopicId)
    setParams(
      (p) => {
        p.delete("topic")
        return p
      },
      { replace: true }
    )
  }, [
    focusTopicId,
    workspaceId,
    rf,
    setCollapsed,
    setSelection,
    setActiveTopic,
    setPreviousViewport,
    setParams,
  ])

  useCanvasShortcuts(commands, fitView, editable)

  // The details panel narrows the canvas: keep the topic it shows in view
  // (otherwise a card clicked near the right edge ends up under the panel).
  const panelTopicId = useCanvasStore((s) =>
    s.selectedTopicIds.length > 1 ? null : s.activeTopicId
  )
  const panelOpen = useUIStore((s) => s.detailsPanelOpen)
  useEffect(() => {
    if (!panelOpen || !panelTopicId) return
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => commands.reveal(panelTopicId))
    })
    return () => {
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
    }
  }, [panelOpen, panelTopicId, commands])

  const minimapNeutral =
    theme === "dark" ? "oklch(0.45 0.025 264)" : "oklch(0.82 0.015 264)"

  return (
    <CanvasContextMenu
      commands={commands}
      onFitView={fitView}
      editable={editable}
    >
      <div className="workspace-canvas absolute inset-0">
        <ReactFlow<TopicFlowNode, CanvasEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStart={onNodeDragStart}
          onNodeDrag={onNodeDrag}
          onNodeDragStop={onNodeDragStop}
          onNodeClick={(_e, node) => {
            const from = useCanvasStore.getState().connectingFromId
            if (from) {
              if (from !== node.id) commands.connect(from, node.id)
              return
            }
            setActiveTopic(node.id)
          }}
          onPaneClick={() => {
            const canvas = useCanvasStore.getState()
            if (canvas.connectingFromId) canvas.stopConnecting()
            canvas.setEditingRelationship(null)
          }}
          onEdgeClick={(_e, edge) => {
            const relId = editable ? relationshipIdFromEdge(edge.id) : null
            if (relId) useCanvasStore.getState().setEditingRelationship(relId)
          }}
          onConnect={(c) => {
            if (editable) commands.connect(c.source, c.target)
          }}
          isValidConnection={(c) => c.source !== c.target}
          connectionMode={ConnectionMode.Loose}
          connectionRadius={24}
          connectionLineStyle={{
            stroke: "var(--primary)",
            strokeWidth: 2,
            strokeDasharray: "6 5",
          }}
          onMoveEnd={(_e, viewport) => {
            saveViewport(workspaceId, viewport)
            sendViewport(workspaceId, viewport)
          }}
          defaultViewport={
            initialCamera === "saved" ? savedViewport : undefined
          }
          fitView={initialCamera === "fit"}
          fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          forceColorMode={theme}
          panOnDrag
          selectionKeyCode="Shift"
          multiSelectionKeyCode={["Meta", "Control", "Shift"]}
          deleteKeyCode={null}
          nodesDraggable={editable}
          nodesConnectable={editable}
          elevateEdgesOnSelect={false}
          zoomOnDoubleClick={false}
          nodeDragThreshold={2}
          // Only a click selects a card (and shows it in the details panel).
          // Selecting on drag would open the panel mid-drag and pan the
          // canvas out from under the pointer.
          selectNodesOnDrag={false}
          elevateNodesOnSelect
          disableKeyboardA11y
          onlyRenderVisibleElements
          aria-label="Topic map"
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1.3} />
          <ConnectBanner onCancel={commands.cancelConnect} />
          {topics.length > 0 && <CanvasTips editable={editable} />}
          <CanvasToolbar
            onFitView={fitView}
            onAddTopic={
              editable ? () => commands.createIndependent() : undefined
            }
            onTidy={editable ? commands.tidy : undefined}
          />
          {showMinimap && (
            <MiniMap<TopicFlowNode>
              position="bottom-right"
              pannable
              zoomable
              nodeBorderRadius={8}
              nodeColor={(n) =>
                n.data.topic.color
                  ? colorValue(n.data.topic.color)
                  : minimapNeutral
              }
              ariaLabel="Minimap"
              className="glass m-3! overflow-hidden rounded-xl max-sm:hidden!"
            />
          )}
        </ReactFlow>
        {topics.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <div className="glass corner-marks pointer-events-auto max-w-xs rounded-xl p-6 text-center">
              <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-[5px] bg-ink text-primary">
                <NetworkIcon className="size-5" />
              </div>
              <h2 className="font-display text-base font-semibold tracking-wide uppercase">
                This map is empty
              </h2>
              {editable ? (
                <>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Add your first topic, then press Tab to add subtopics or
                    Enter for siblings. Right-click anywhere for more options.
                  </p>
                  <Button
                    size="sm"
                    className="mt-4"
                    onClick={() => commands.createIndependent()}
                  >
                    <PlusIcon /> Add topic
                  </Button>
                </>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">
                  Nobody has added a topic yet.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </CanvasContextMenu>
  )
}

/** Shown while choosing the target of a new connection. */
function ConnectBanner({ onCancel }: { onCancel: () => void }) {
  const fromId = useCanvasStore((s) => s.connectingFromId)
  const from = useKnowledgeStore((s) => (fromId ? s.topics[fromId] : undefined))
  if (!from) return null
  return (
    <Panel position="top-center" className="mt-3!">
      <div
        role="status"
        className="glass flex animate-in items-center gap-2 rounded-full py-1 pr-1 pl-3 text-sm fade-in-0 slide-in-from-top-2"
      >
        <Link2Icon className="size-4 text-primary" />
        <span>
          Click a topic to connect{" "}
          <span className="font-medium">“{from.title || "Untitled"}”</span>
        </span>
        <Button
          size="xs"
          variant="ghost"
          onClick={() => useCanvasStore.getState().setConnectPickerOpen(true)}
        >
          <SearchIcon /> Search
        </Button>
        <Button size="xs" variant="secondary" onClick={onCancel}>
          Cancel <span className="text-muted-foreground">Esc</span>
        </Button>
      </div>
    </Panel>
  )
}

/** A short stroke matching how hierarchy / relationship edges are drawn. */
function LineSample({ dashed = false }: { dashed?: boolean }) {
  return (
    <svg width="44" height="8" aria-hidden className="overflow-visible">
      <line
        x1="1"
        y1="4"
        x2="43"
        y2="4"
        strokeLinecap="round"
        style={
          dashed
            ? {
                stroke: "var(--muted-foreground)",
                strokeWidth: 1.5,
                strokeDasharray: "6 5",
              }
            : { stroke: "var(--hierarchy-edge)", strokeWidth: 2 }
        }
      />
    </svg>
  )
}

/** First-visit guidance; dismissed for good with "Got it". */
function CanvasTips({ editable }: { editable: boolean }) {
  const dismissed = useUIStore((s) => s.canvasTipsDismissed)
  const dismiss = useUIStore((s) => s.dismissCanvasTips)
  const connecting = useCanvasStore((s) => s.connectingFromId !== null)
  if (dismissed || connecting) return null
  // [keys, what they do]: keys render as key caps, words as plain text.
  const tips: [string[], string][] = editable
    ? [
        [["Click"], "a card to open its details and notes"],
        [["Tab"], "add a subtopic"],
        [["+"], "on a card's side: add a subtopic that way"],
        [["Enter"], "add a sibling topic"],
        [["Double-click"], "rename a card"],
        [["Drag", "•"], "from the dot under a card to connect it"],
        [["Right-click"], "see every action"],
      ]
    : [
        [["Click"], "a card to open its details and notes"],
        [["Drag"], "the map to move around"],
        [["."], "fold or unfold the selected branch"],
      ]
  return (
    <Panel position="top-left" className="m-3! max-sm:hidden">
      <div
        role="note"
        aria-label="Map tips"
        className="glass w-72 animate-in rounded-xl p-3.5 text-xs fade-in-0 slide-in-from-top-2"
      >
        <p className="label-mono flex items-center gap-2 text-[11px] text-foreground">
          <span aria-hidden className="size-1.5 bg-primary" />
          Getting around the map
        </p>
        <ul className="mt-2.5 flex flex-col gap-2">
          {tips.map(([keys, v]) => (
            <li
              key={keys.join()}
              className="grid grid-cols-[5.5rem_1fr] items-center gap-2 text-muted-foreground"
            >
              <span className="flex gap-1">
                {keys.map((k) => (
                  <Kbd key={k} className="text-foreground">
                    {k}
                  </Kbd>
                ))}
              </span>
              {v}
            </li>
          ))}
        </ul>

        <p className="mt-3.5 mb-2 font-medium text-foreground">
          Reading the lines
        </p>
        <ul className="flex flex-col gap-1.5 text-muted-foreground">
          <li className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
            <LineSample />
            Topic and its subtopic
          </li>
          <li className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
            <LineSample dashed />
            Connection between any two topics
          </li>
        </ul>

        <div className="mt-3.5 flex items-center gap-1.5">
          <Button size="xs" onClick={dismiss}>
            Got it
          </Button>
          <Button
            size="xs"
            variant="ghost"
            onClick={() => useUIStore.getState().setShortcutsOpen(true)}
          >
            All shortcuts <span className="text-muted-foreground">?</span>
          </Button>
        </div>
      </div>
    </Panel>
  )
}
