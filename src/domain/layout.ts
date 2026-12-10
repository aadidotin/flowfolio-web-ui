import type { ID, Point } from "./types"

export const LAYOUT = {
  /** Matches the rendered topic card width on the canvas. */
  cardWidth: 232,
  columnGap: 300,
  /** Leaves room for a card with a two-line description and tags. */
  rowGap: 124,
  rootGap: 64,
  /** Nominal card height, for placement when the real size isn't known. */
  cardHeight: 64,
  /** Vertical distance from a topic to its subtopics above or below. */
  levelGapY: 180,
  /** Horizontal distance between subtopics in a row (above / below). */
  rowStepX: 232 + 32,
  /** Room kept for a tall card (description and tags) plus a gap. */
  clearance: 110 + 24,
}

interface LayoutInput {
  id: ID
  parentId: ID | null
  order: number
}

type Side = "up" | "down" | "left" | "right"

/** Per side: depth step (main axis) and leaf spacing (cross axis). */
const AXES: Record<Side, { main: number; cross: number; sign: 1 | -1 }> = {
  right: { main: LAYOUT.columnGap, cross: LAYOUT.rowGap, sign: 1 },
  left: { main: LAYOUT.columnGap, cross: LAYOUT.rowGap, sign: -1 },
  down: { main: LAYOUT.levelGapY, cross: LAYOUT.rowStepX, sign: 1 },
  up: { main: LAYOUT.levelGapY, cross: LAYOUT.rowStepX, sign: -1 },
}

/**
 * Tidy mind-map layout used by "Tidy layout". Each subtopic of a top-level
 * topic grows on its side (`sides`, default right) and its whole branch
 * follows: leaves are spaced along the side, each parent is centred on its
 * children, and each side's branches are centred on the top-level topic.
 * Top-level topics are stacked vertically. Positions are stored on topics,
 * so users can freely move cards afterwards.
 */
export function layoutTree(
  items: LayoutInput[],
  origin: Point = { x: 0, y: 0 },
  sides: Record<ID, Side> = {}
): Record<ID, Point> {
  const children = new Map<ID | null, LayoutInput[]>()
  for (const item of items) {
    const list = children.get(item.parentId) ?? []
    list.push(item)
    children.set(item.parentId, list)
  }
  for (const list of children.values()) list.sort((a, b) => a.order - b.order)

  const positions: Record<ID, Point> = {}
  let cursorY = origin.y

  for (const root of children.get(null) ?? []) {
    // Lay the root out at (0, 0); `main`/`cross` are distances along a side.
    const local: Record<ID, Point> = { [root.id]: { x: 0, y: 0 } }
    const kids = children.get(root.id) ?? []
    // Left/right first: rows above and below are then pushed clear of them.
    for (const side of ["right", "left", "down", "up"] as Side[]) {
      const branch = kids.filter((k) => (sides[k.id] ?? "right") === side)
      if (!branch.length) continue
      const { main, cross, sign } = AXES[side]
      const at: Record<ID, { m: number; c: number }> = {}
      let cursor = 0
      const place = (node: LayoutInput, depth: number): number => {
        const sub = children.get(node.id) ?? []
        let c: number
        if (!sub.length) {
          c = cursor
          cursor += cross
        } else {
          const cs = sub.map((kid) => place(kid, depth + 1))
          c = (cs[0] + cs[cs.length - 1]) / 2
        }
        at[node.id] = { m: depth * main, c }
        return c
      }
      const cs = branch.map((b) => place(b, 1))
      // Centre the side's subtopics on the root.
      const shift = -(cs[0] + cs[cs.length - 1]) / 2
      const vertical = side === "up" || side === "down"
      // A row above/below moves further out if it would overlap the
      // left/right columns laid out already.
      let push = 0
      if (vertical) {
        const xs = Object.values(at).map((p) => p.c + shift)
        const lo = Math.min(...xs) - LAYOUT.cardWidth
        const hi = Math.max(...xs) + LAYOUT.cardWidth
        const near = Object.entries(local)
          .filter(([id, p]) => id !== root.id && p.x > lo && p.x < hi)
          .map(([, p]) => p.y)
        if (near.length) {
          // Nearest row edge must clear the farthest column card.
          const far = sign < 0 ? -Math.min(...near) : Math.max(...near)
          push = Math.max(0, far + LAYOUT.clearance - main)
        }
      }
      for (const [id, { m, c }] of Object.entries(at)) {
        local[id] = vertical
          ? { x: c + shift, y: sign * (m + push) }
          : { x: sign * m, y: c + shift }
      }
    }
    // Stack roots: this root's top-most card starts at the cursor.
    const ys = Object.values(local).map((p) => p.y)
    const top = Math.min(...ys)
    const dy = cursorY - top
    for (const [id, p] of Object.entries(local))
      positions[id] = { x: origin.x + p.x, y: p.y + dy }
    cursorY = Math.max(...ys) + dy + LAYOUT.rowGap + LAYOUT.rootGap
  }
  return positions
}
