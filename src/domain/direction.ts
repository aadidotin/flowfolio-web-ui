/**
 * Which side of its parent a subtopic grows on. Stored on the topic
 * (`direction`); unset means "right", how every map grew before directions.
 */
import { LAYOUT } from "./layout"
import type { Direction, KnowledgeData, Point, Topic } from "./types"

export type { Direction }

export const DIRECTIONS: Direction[] = ["up", "right", "down", "left"]

export const isVertical = (d: Direction) => d === "up" || d === "down"

export const opposite: Record<Direction, Direction> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
}

/** The value to store: right is the default, so it's stored as null. */
export const stored = (d: Direction): Direction | null =>
  d === "right" ? null : d

/** The side a subtopic is on (right when unset). */
export const sideOf = (t: Pick<Topic, "direction">): Direction =>
  t.direction ?? "right"

/**
 * The way a topic's own subtopics grow by default: away from its parent,
 * i.e. its own side; right for a top-level topic.
 */
export function growthOf(data: KnowledgeData, t: Topic): Direction {
  return t.parentId && data.topics[t.parentId] ? sideOf(t) : "right"
}

/** A card's box on the map. */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** A card's box from its position, with the nominal card size. */
export const boxOf = (p: Point, h = LAYOUT.cardHeight): Box => ({
  x: p.x,
  y: p.y,
  w: LAYOUT.cardWidth,
  h,
})

/**
 * The side a card is on after being moved, relative to its parent: it keeps
 * `current` while it's still entirely on that side, otherwise takes the side
 * it's now entirely on (the larger gap wins when it's on two, e.g. above and
 * to the left). Overlapping the parent on both axes keeps `current`.
 */
export function sideAfterMove(
  parent: Box,
  child: Box,
  current: Direction
): Direction {
  const gap: Record<Direction, number> = {
    up: parent.y - (child.y + child.h),
    down: child.y - (parent.y + parent.h),
    left: parent.x - (child.x + child.w),
    right: child.x - (parent.x + parent.w),
  }
  if (gap[current] >= 0) return current
  const clear = DIRECTIONS.filter((d) => gap[d] >= 0)
  if (!clear.length) return current
  return clear.reduce((a, b) => (gap[b] > gap[a] ? b : a))
}
