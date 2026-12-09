/** Geometry for floating relationship edges, shared by the edge and graph. */
import { getBezierPath, Position } from "@xyflow/react"

import { LAYOUT } from "@/domain/layout"

export type Rect = { x: number; y: number; w: number; h: number }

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
export function relationshipPath(a: Rect, b: Rect) {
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
