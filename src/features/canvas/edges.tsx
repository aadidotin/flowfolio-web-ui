import {
  BaseEdge,
  EdgeLabelRenderer,
  EdgeToolbar,
  getBezierPath,
  useInternalNode,
  type EdgeProps,
  type InternalNode,
} from "@xyflow/react"
import { memo } from "react"
import { cn } from "cn"

import { colorValue } from "@/domain/colors"
import { LAYOUT } from "@/domain/layout"
import { useCanvasStore } from "@/store/canvas-store"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { relationshipPath } from "./edge-geometry"
import type { HierarchyFlowEdge, RelationshipFlowEdge } from "./graph"
import { RelationshipEditor } from "./relationship-editor"
import { useTopicCommands } from "./use-topic-commands"
import { useCanEdit } from "@/features/workspace/use-can-edit"

/** Parent → child connector: a subtle solid curve. */
export const HierarchyEdge = memo(function HierarchyEdge(
  props: EdgeProps<HierarchyFlowEdge>
) {
  const {
    id,
    source,
    target,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  } = props
  const highlighted = useCanvasStore(
    (s) =>
      s.selectedTopicIds.includes(source) || s.selectedTopicIds.includes(target)
  )
  const [path] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  })
  return (
    <BaseEdge
      id={id}
      path={path}
      className={cn("hierarchy-edge", highlighted && "is-highlighted")}
    />
  )
})

// ---------------------------------------------------------------------------
// Floating geometry: relationship edges attach to the nearest side of each
// card instead of fixed handles, which keeps cross-branch links readable.

type Rect = { x: number; y: number; w: number; h: number }

/** Node bounds; falls back to a nominal card size for unmeasured nodes. */
function rectOf(node: InternalNode): Rect {
  const { x, y } = node.internals.positionAbsolute
  return {
    x,
    y,
    w: node.measured.width || LAYOUT.cardWidth,
    h: node.measured.height || 56,
  }
}

const DASH: Record<string, string | undefined> = {
  dashed: "6 5",
  dotted: "1.5 4.5",
  solid: undefined,
}

/** Independent relationship: dashed, labelled, optionally directional. */
export const RelationshipEdge = memo(function RelationshipEdge(
  props: EdgeProps<RelationshipFlowEdge>
) {
  const { id, source, target, data, markerEnd, markerStart, selected } = props
  const sourceNode = useInternalNode(source)
  const targetNode = useInternalNode(target)
  const dimmed = useCanvasStore((s) => {
    if (s.selectedTopicIds.length === 0 || selected) return false
    return (
      !s.selectedTopicIds.includes(source) &&
      !s.selectedTopicIds.includes(target)
    )
  })
  const emphasized = useCanvasStore(
    (s) =>
      s.selectedTopicIds.includes(source) || s.selectedTopicIds.includes(target)
  )

  const relId = data?.relationship.id
  const editing = useCanvasStore(
    (s) => !!relId && s.editingRelationshipId === relId
  )
  const relationship = useKnowledgeStore((s) =>
    relId ? s.relationships[relId] : undefined
  )
  const commands = useTopicCommands(data?.relationship.workspaceId ?? "")
  const editable = useCanEdit(data?.relationship.workspaceId)

  if (!sourceNode || !targetNode || !data) return null
  const a = rectOf(sourceNode)
  const b = rectOf(targetNode)

  const geo = relationshipPath(a, b)
  const { path, labelX } = geo
  // Nudged apart in buildGraph when labels would overlap.
  const labelY = geo.labelY + (data.labelOffsetY ?? 0)
  const color = colorValue(data.color ?? "slate")
  const active = selected || editing

  const openEditor = (e: React.MouseEvent) => {
    e.stopPropagation()
    const canvas = useCanvasStore.getState()
    canvas.setSelection([], [id])
    canvas.setEditingRelationship(data.relationship.id)
  }

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        markerStart={markerStart}
        interactionWidth={18}
        className={cn(
          "relationship-edge",
          dimmed && !active && "is-dimmed",
          (active || emphasized) && "is-emphasized",
          active && "is-selected"
        )}
        style={{
          stroke: color,
          strokeDasharray: DASH[data.lineStyle],
          opacity: data.rerouted ? 0.55 : undefined,
        }}
      />
      <EdgeLabelRenderer>
        <button
          type="button"
          data-relationship-id={data.relationship.id}
          onClick={openEditor}
          title={
            data.rerouted
              ? "Connected to a topic inside this collapsed branch"
              : "Edit connection"
          }
          className={cn(
            "nodrag nopan pointer-events-auto absolute cursor-pointer rounded-[3px] border bg-background font-mono text-[10px] leading-4 tracking-wide whitespace-nowrap text-muted-foreground uppercase shadow-xs transition-[opacity,border-color,color] hover:border-foreground/30 hover:text-foreground",
            data.label
              ? "px-2 py-0.5"
              : "size-2.5 p-0 opacity-0 hover:opacity-100",
            dimmed && !active && "opacity-25",
            (active || emphasized) && "border-foreground/20 text-foreground",
            active && "border-primary text-primary ring-2 ring-primary/20",
            !data.label && active && "opacity-100"
          )}
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
          }}
        >
          {data.label}
        </button>
      </EdgeLabelRenderer>
      {editing && editable && relationship && (
        <EdgeToolbar
          edgeId={id}
          style={{ zIndex: 2000 }}
          x={labelX}
          y={labelY + 14}
          isVisible
          alignX="center"
          alignY="top"
        >
          <RelationshipEditor relationship={relationship} commands={commands} />
        </EdgeToolbar>
      )}
    </>
  )
})
