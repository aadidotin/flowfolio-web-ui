/**
 * Maps the application data model to React Flow nodes and edges.
 *
 * This is the only place that knows about the canvas library's shapes; the
 * domain model never depends on it. Pure and memoisable.
 */
import { MarkerType, type Edge, type Node } from "@xyflow/react"

import { colorValue } from "@/domain/colors"
import { opposite, sideOf } from "@/domain/direction"
import { LAYOUT } from "@/domain/layout"
import { relationshipPath } from "./edge-geometry"
import type {
  ColorToken,
  ID,
  LineStyle,
  Relationship,
  RelationshipDirection,
  RelationshipType,
  Tag,
  Topic,
} from "@/domain/types"

export const RELATIONSHIP_LABELS: Record<RelationshipType, string> = {
  related: "related to",
  "depends-on": "depends on",
  uses: "uses",
  references: "references",
  prerequisite: "prerequisite for",
  implements: "implements",
  custom: "",
}

export interface TopicNodeData extends Record<string, unknown> {
  topic: Topic
  tags: Pick<Tag, "id" | "name" | "color">[]
  childCount: number
  /** All descendants, shown on the collapse badge. */
  descendantCount: number
  noteCount: number
  depth: number
}

export type TopicFlowNode = Node<TopicNodeData, "topic">

export interface RelationshipEdgeData extends Record<string, unknown> {
  relationship: Relationship
  label: string
  lineStyle: LineStyle
  direction: RelationshipDirection
  color: ColorToken | null
  /** True when an endpoint is hidden inside a collapsed branch. */
  rerouted: boolean
  /** Vertical nudge so this label doesn't sit on top of another one. */
  labelOffsetY?: number
}

export type HierarchyFlowEdge = Edge<Record<string, never>, "hierarchy">
export type RelationshipFlowEdge = Edge<RelationshipEdgeData, "relationship">
export type CanvasEdge = HierarchyFlowEdge | RelationshipFlowEdge

export interface GraphInput {
  topics: Topic[]
  relationships: Relationship[]
  tags: Record<ID, Tag>
  /** When false, independent relationships are omitted (declutter). */
  showRelationships?: boolean
}

export function buildGraph({
  topics,
  relationships,
  tags,
  showRelationships = true,
}: GraphInput) {
  const byId = new Map(topics.map((t) => [t.id, t]))
  const children = new Map<ID | null, Topic[]>()
  for (const t of topics) {
    // Orphans (parent missing) are treated as roots so they never vanish.
    const key = t.parentId && byId.has(t.parentId) ? t.parentId : null
    const list = children.get(key) ?? []
    list.push(t)
    children.set(key, list)
  }
  for (const list of children.values()) list.sort((a, b) => a.order - b.order)

  const descendantCount = new Map<ID, number>()
  const countDescendants = (id: ID): number => {
    const cached = descendantCount.get(id)
    if (cached != null) return cached
    const n = (children.get(id) ?? []).reduce(
      (sum, c) => sum + 1 + countDescendants(c.id),
      0
    )
    descendantCount.set(id, n)
    return n
  }

  // Walk visible topics; remember the nearest visible ancestor of hidden ones.
  const nodes: TopicFlowNode[] = []
  const hierarchyEdges: HierarchyFlowEdge[] = []
  const visibleAnchor = new Map<ID, ID>()

  const visit = (t: Topic, depth: number, hiddenUnder: ID | null) => {
    if (hiddenUnder) {
      visibleAnchor.set(t.id, hiddenUnder)
    } else {
      visibleAnchor.set(t.id, t.id)
      const kids = children.get(t.id) ?? []
      nodes.push({
        id: t.id,
        type: "topic",
        position: t.position,
        // Locked: never dragged, alone or in a selection (unset = the canvas default).
        draggable: t.locked ? false : undefined,
        data: {
          topic: t,
          tags: t.tagIds.map((id) => tags[id]).filter(Boolean),
          childCount: kids.length,
          descendantCount: countDescendants(t.id),
          noteCount: t.noteCount,
          depth,
        },
      })
      if (t.parentId && byId.has(t.parentId)) {
        hierarchyEdges.push({
          id: `h:${t.parentId}->${t.id}`,
          type: "hierarchy",
          source: t.parentId,
          target: t.id,
          // Leave the parent on the subtopic's side; enter facing the parent.
          sourceHandle: `out-${sideOf(t)}`,
          targetHandle: `in-${opposite[sideOf(t)]}`,
          selectable: false,
          focusable: false,
          deletable: false,
        })
      }
    }
    const nextHidden = hiddenUnder ?? (t.collapsed ? t.id : null)
    for (const kid of children.get(t.id) ?? [])
      visit(kid, depth + 1, nextHidden)
  }
  for (const root of children.get(null) ?? []) visit(root, 0, null)

  const relationshipEdges: RelationshipFlowEdge[] = []
  const seen = new Set<string>()
  for (const r of showRelationships ? relationships : []) {
    const source = visibleAnchor.get(r.sourceId)
    const target = visibleAnchor.get(r.targetId)
    if (!source || !target || source === target) continue
    const rerouted = source !== r.sourceId || target !== r.targetId
    // Collapse duplicate rerouted edges into one to avoid clutter.
    const key = rerouted ? `${source}|${target}` : r.id
    if (seen.has(key)) continue
    seen.add(key)

    const color = r.color ? colorValue(r.color) : colorValue("slate")
    const marker = {
      type: MarkerType.ArrowClosed,
      color,
      width: 16,
      height: 16,
    }
    relationshipEdges.push({
      id: `r:${r.id}`,
      type: "relationship",
      source,
      target,
      markerEnd:
        r.direction === "forward" || r.direction === "both"
          ? marker
          : undefined,
      markerStart:
        r.direction === "backward" || r.direction === "both"
          ? marker
          : undefined,
      data: {
        relationship: r,
        label: r.label || RELATIONSHIP_LABELS[r.type],
        lineStyle: r.lineStyle,
        direction: r.direction,
        color: r.color,
        rerouted,
      },
    })
  }

  spreadLabels(relationshipEdges, byId)

  return {
    nodes,
    edges: [...hierarchyEdges, ...relationshipEdges] as CanvasEdge[],
  }
}

const LABEL_H = 20
const CARD_H = 64

/**
 * Greedy de-overlap of relationship labels: estimate where each label lands
 * (from stored positions) and push later ones down until they clear.
 */
function spreadLabels(edges: RelationshipFlowEdge[], byId: Map<ID, Topic>) {
  const placed: { x: number; y: number; w: number }[] = []
  const items = edges
    .map((e) => {
      const a = byId.get(e.source)
      const b = byId.get(e.target)
      if (!a || !b || !e.data) return null
      const rect = (t: Topic) => ({
        x: t.position.x,
        y: t.position.y,
        w: LAYOUT.cardWidth,
        h: CARD_H,
      })
      const { labelX, labelY } = relationshipPath(rect(a), rect(b))
      return { e, x: labelX, y: labelY, w: e.data.label.length * 6 + 18 }
    })
    .filter((x) => !!x)
    .sort((p, q) => p.y - q.y || p.x - q.x)
  for (const it of items) {
    let y = it.y
    for (let tries = 0; tries < 6; tries++) {
      const hit = placed.find(
        (p) =>
          Math.abs(p.x - it.x) < (p.w + it.w) / 2 && Math.abs(p.y - y) < LABEL_H
      )
      if (!hit) break
      y = hit.y + LABEL_H
    }
    placed.push({ x: it.x, y, w: it.w })
    if (y !== it.y && it.e.data) it.e.data.labelOffsetY = y - it.y
  }
}
