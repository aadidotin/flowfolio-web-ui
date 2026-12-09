import type { ID, Point } from "./types"

export const LAYOUT = {
  /** Matches the rendered topic card width on the canvas. */
  cardWidth: 232,
  columnGap: 300,
  /** Leaves room for a card with a two-line description and tags. */
  rowGap: 124,
  rootGap: 64,
}

interface LayoutInput {
  id: ID
  parentId: ID | null
  order: number
}

/**
 * Simple left-to-right tidy tree layout used to give new / templated
 * topics sensible initial positions. Leaves are stacked vertically and each
 * parent is centred on its children. Positions are stored on topics, so
 * users can freely move cards afterwards.
 */
export function layoutTree(
  items: LayoutInput[],
  origin: Point = { x: 0, y: 0 }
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

  const place = (node: LayoutInput, depth: number): number => {
    const kids = children.get(node.id) ?? []
    const x = origin.x + depth * LAYOUT.columnGap
    if (kids.length === 0) {
      const y = cursorY
      cursorY += LAYOUT.rowGap
      positions[node.id] = { x, y }
      return y
    }
    const ys = kids.map((kid) => place(kid, depth + 1))
    const y = (ys[0] + ys[ys.length - 1]) / 2
    positions[node.id] = { x, y }
    return y
  }

  for (const root of children.get(null) ?? []) {
    place(root, 0)
    cursorY += LAYOUT.rootGap
  }
  return positions
}
