import {
  BaseEdge,
  EdgeLabelRenderer,
  EdgeToolbar,
  getBezierPath,
  Position,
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
import type { HierarchyFlowEdge, RelationshipFlowEdge } from "./graph"
import { RelationshipEditor } from "./relationship-editor"
import { useTopicCommands } from "./use-topic-commands"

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

/** Point where the line from `a`'s centre towards `b`'s centre leaves `a`. */
function intersection(a: Rect, b: Rect) {
  const w = a.w / 2
  const h = a.h / 2
  const x2 = a.x + w
  const y2 = a.y + h
  const x1 = b.x + b.w / 2
  const y1 = b.y + b.h / 2
  const xx1 = (x1 - x2) / (2 * w) - (y1 - y2) / (2 * h)
  const yy1 = (x1 - x2) / (2 * w) + (y1 - y2) / (2 * h)
  const k = 1 / (Math.abs(xx1) + Math.abs(yy1) || 1)
  const xx3 = k * xx1
  const yy3 = k * yy1
  return { x: w * (xx3 + yy3) + x2, y: h * (-xx3 + yy3) + y2 }
}

function sideOf(r: Rect, p: { x: number; y: number }): Position {
  const nx = Math.round(r.x)
  const ny = Math.round(r.y)
  const px = Math.round(p.x)
  const py = Math.round(p.y)
  if (px <= nx + 1) return Position.Left
  if (px >= nx + Math.round(r.w) - 1) return Position.Right
  if (py <= ny + 1) return Position.Top
  return Position.Bottom
}

/**
 * Path between two cards. Cards that overlap horizontally (typically
 * siblings in the same column) are joined by an arc that bows out to the
 * right, so the line never runs through the cards stacked between them.
 * Otherwise a floating bezier connects the nearest sides.
 */
function relationshipPath(a: Rect, b: Rect) {
  const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  if (overlapX > Math.min(a.w, b.w) * 0.4) {
    const sx = a.x + a.w
    const sy = a.y + a.h / 2
    const tx = b.x + b.w
    const ty = b.y + b.h / 2
    // The curve peaks at ~0.75 × bulge past the cards; keep that inside the
    // gutter between columns so the arc never crosses the next column.
    const gutter = LAYOUT.columnGap - LAYOUT.cardWidth
    const bulge = Math.min(36 + Math.abs(ty - sy) * 0.08, gutter * 0.85)
    const cx = Math.max(sx, tx) + bulge
    const path = `M${sx},${sy} C${cx},${sy} ${cx},${ty} ${tx},${ty}`
    // Midpoint of the cubic at t = 0.5.
    return {
      path,
      labelX: 0.125 * sx + 0.75 * cx + 0.125 * tx,
      labelY: (sy + ty) / 2,
    }
  }
  const sp = intersection(a, b)
  const tp = intersection(b, a)
  const [path, labelX, labelY] = getBezierPath({
    sourceX: sp.x,
    sourceY: sp.y,
    sourcePosition: sideOf(a, sp),
    targetX: tp.x,
    targetY: tp.y,
    targetPosition: sideOf(b, tp),
  })
  return { path, labelX, labelY }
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

  if (!sourceNode || !targetNode || !data) return null
  const a = rectOf(sourceNode)
  const b = rectOf(targetNode)

  const { path, labelX, labelY } = relationshipPath(a, b)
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
            "nodrag nopan pointer-events-auto absolute cursor-pointer rounded-full border bg-background text-[11px] leading-4 whitespace-nowrap text-muted-foreground shadow-xs transition-[opacity,border-color,color] hover:border-foreground/30 hover:text-foreground",
            data.label
              ? "px-2 py-0.5"
              : "size-2.5 p-0 opacity-0 hover:opacity-100",
            dimmed && !active && "opacity-25",
            (active || emphasized) && "border-foreground/20 text-foreground",
            active && "border-primary/50 ring-2 ring-primary/20",
            !data.label && active && "opacity-100"
          )}
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
          }}
        >
          {data.label}
        </button>
      </EdgeLabelRenderer>
      {editing && relationship && (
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
