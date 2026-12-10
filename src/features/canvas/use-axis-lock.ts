import type { XYPosition } from "@xyflow/react"
import { useEffect, useState } from "react"

import type { ID } from "@/domain/types"

type Positions = Record<ID, XYPosition>

interface Drag {
  /** Where each dragged card started. */
  start: Positions
  /** Where the pointer would put each card (before locking). */
  raw: Positions
}

/**
 * Keeps `moves` on a straight line from where the drag started: horizontal
 * or vertical, whichever way the cards have moved further.
 */
function lockToAxis(drag: Drag, moves: Positions): Positions {
  // Every dragged card moves by the same amount: measure it on one.
  const id = Object.keys(drag.raw).find((k) => drag.start[k])
  if (!id) return moves
  const dx = drag.raw[id].x - drag.start[id].x
  const dy = drag.raw[id].y - drag.start[id].y
  const horizontal = Math.abs(dx) >= Math.abs(dy)
  const out: Positions = {}
  for (const [k, p] of Object.entries(moves)) {
    const s = drag.start[k]
    out[k] = !s ? p : horizontal ? { x: p.x, y: s.y } : { x: s.x, y: p.y }
  }
  return out
}

function createAxisLock() {
  let drag: Drag | null = null
  let shift = false
  let show: (positions: Positions) => void = () => {}
  const shown = (moves: Positions) =>
    drag && shift ? lockToAxis(drag, moves) : moves

  return {
    setShow(fn: (positions: Positions) => void) {
      show = fn
    },
    /** Shift pressed or released: mid-drag, snap onto the line or free it. */
    setShift(down: boolean) {
      if (shift === down) return
      shift = down
      if (drag) show(shown(drag.raw))
    },
    /** Call when a drag starts, with the dragged cards' positions. */
    begin(
      nodes: { id: ID; position: XYPosition }[],
      event?: { shiftKey: boolean }
    ) {
      if (event) shift = event.shiftKey
      const start = Object.fromEntries(nodes.map((n) => [n.id, n.position]))
      drag = { start, raw: { ...start } }
    },
    /** Pointer positions from React Flow → the positions to show. */
    apply(moves: Positions): Positions {
      if (!drag) return moves
      Object.assign(drag.raw, moves)
      return shown(moves)
    },
    /** Where a dragged card is shown (React Flow reports the pointer's). */
    positionOf(id: ID, pointer: XYPosition): XYPosition {
      if (!drag) return pointer
      return shown({ [id]: drag.raw[id] ?? pointer })[id] ?? pointer
    },
    end() {
      drag = null
    },
  }
}

/**
 * Shift-drag: keeps dragged cards on a straight line from where the drag
 * started, horizontal or vertical, whichever way they've moved further (it
 * switches if the drag changes direction). Pressing or releasing Shift
 * mid-drag snaps onto the line or frees the cards right away; `show`
 * receives the positions to display then. The returned object is stable.
 */
export function useAxisLock(show: (positions: Positions) => void) {
  const [lock] = useState(createAxisLock)
  useEffect(() => lock.setShow(show), [lock, show])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Shift") lock.setShift(e.type === "keydown")
    }
    const onBlur = () => lock.setShift(false)
    window.addEventListener("keydown", onKey)
    window.addEventListener("keyup", onKey)
    window.addEventListener("blur", onBlur)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("keyup", onKey)
      window.removeEventListener("blur", onBlur)
    }
  }, [lock])
  return lock
}
