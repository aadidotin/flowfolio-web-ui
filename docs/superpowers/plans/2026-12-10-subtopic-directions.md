# Subtopics in Any Direction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Subtopics can be added above, below, left or right of a card; lines, siblings, Tidy layout and reordering follow each subtopic's side.

**Architecture:** A subtopic's direction is derived from its position relative to its parent (`domain/direction.ts`); nothing new is stored. Placement, hierarchy-line handles and the tidy layout all read that derived direction.

**Tech Stack:** React 19, @xyflow/react, Zustand, TypeScript. No test runner in the project: pure functions are checked with a throwaway script (esbuild bundle run in Node), the UI with Playwright against the running app.

**Spec:** `docs/superpowers/specs/2026-12-10-subtopic-directions-design.md`

## Global Constraints

- No backend, API or database change.
- Row gap for up/down siblings: `LAYOUT.cardWidth + 32`.
- Keys: Tab = subtopic in the card's own direction; Enter = sibling after; Shift+Enter = sibling before; Shift+Tab = sibling after (unchanged).
- Commit only when the user asks.

## Review Focus

1. A child exactly diagonal to its parent (|dx/columnGap| == |dy/rowGap|): must pick one direction deterministically (horizontal wins).
2. Adding several up/down children in a row when cards already occupy the row: the new card must not overlap (free-spot search along the row).
3. Tidy layout on an existing right-only workspace must produce the same layout as before (all branches "right").
4. A root with children on all four sides: Tidy must not overlap branches on different sides.
5. Undo of an add in any direction removes the card and its line (existing undo; verify in the browser).

---

### Task 1: Direction helpers

**Files:** Create `src/domain/direction.ts`

**Produces:**

- `type Direction = "up" | "down" | "left" | "right"`
- `directionOf(parent: Point, child: Point): Direction`: compare `dx / LAYOUT.columnGap` with `dy / LAYOUT.rowGap` (top-left positions are fine: all cards share a width); larger magnitude wins, ties go horizontal; dx = 0 and dy = 0 → "right".
- `branchDirection(data: KnowledgeData, topic: Topic): Direction`: direction of `topic` from its parent; "right" for roots or a missing parent.
- `isVertical(d: Direction): boolean`

- [ ] Write; check with the scratch script: `directionOf({0,0},{300,0})` → right, `{-300,0}` → left, `{0,-124}` → up, `{0,124}` → down, `{300,124}` → right (tie), `{0,0}` → right.

### Task 2: Placement in a direction, siblings before/after

**Files:** Modify `src/domain/topic-ops.ts` (`findFreeSpot`, `placeChild`, `placeSibling`, `addTopic`, `AddTopicInput`)

**Consumes:** Task 1.
**Produces:**

- `findFreeSpot(topics, start, ignore?, step: Point = { x: 0, y: CARD_H + 24 })`
- `placeChild(data, parent, direction?: Direction)`: default `branchDirection(data, parent)`. Start beside the last existing child on that side (column below it for left/right, row to the right of it for up/down); else at `parent ± columnGap` (x) or `parent ± (CARD_H + 60)` (y). Step: down for left/right, right for up/down.
- `placeSibling(data, ref, before = false)`: vertical branch → `ref.x ± (cardWidth + 32)`, step ±x; otherwise `ref.y ± rowGap`, step ±y.
- `AddTopicInput` gains `direction?: Direction` and `beforeId?: ID` (inserted at `before.order`, after `makeRoomAt`).

- [ ] Implement; scratch-check that four children added up/down/left/right of a parent land on the right sides, and two "up" children don't overlap.

### Task 3: Commands, keys and the four "+" buttons

**Files:** Modify `src/features/canvas/use-topic-commands.ts`, `use-canvas-shortcuts.ts`, `topic-node-parts.tsx` (inline editor Tab/Enter), `topic-node.tsx`

**Consumes:** Task 2.

- `createChild(parentId: ID, direction?: Direction)`; `createSibling(refId: ID, opts?: { before?: boolean })`.
- Shortcuts: Shift+Enter → `createSibling(active, { before: true })` on the canvas and in the inline title editor.
- `topic-node.tsx`: four `+` buttons (aria-label `Add subtopic above|below|left|right`) about 22 px outside each side, shown with the quick actions (`showActions`), click → `commands.createChild(id, dir)`. The bottom one sits beyond the connect dot.

- [ ] Implement; in the browser, each "+" adds a card on that side.

### Task 4: Lines between facing sides

**Files:** Modify `src/features/canvas/topic-node.tsx` (handles), `src/features/canvas/graph.ts`

- Each card: hidden target handles `in-top|in-right|in-bottom|in-left` and source handles `out-top|out-right|out-bottom|out-left` (non-connectable, like today's `in`/`out`).
- `buildGraph` hierarchy edge: `d = directionOf(parent.position, child.position)`; `sourceHandle = out-<side d>`, `targetHandle = in-<opposite side>` (up → out-top / in-bottom).

- [ ] Implement; browser: a left child's line runs from the parent's left edge to the child's right edge.

### Task 5: Mind-map Tidy layout and row reordering

**Files:** Modify `src/domain/layout.ts` (`layoutTree`), `src/domain/topic-ops.ts` (`tidyLayout`, `restackSiblings`)

- `layoutTree(items, origin?, directions?: Record<ID, Direction>)`: `directions` gives the side of each root's direct child (default right). For each root: lay each side's branches with today's algorithm along the side's axis: main axis step `columnGap` (left/right) or `CARD_H + 60` (up/down); cross axis step `rowGap` (left/right) or `cardWidth + 32` (up/down); flip sign for left/up; centre the root on its right/left children (as today) and keep up/down branches centred on the root's x. Roots stack as today using the max extent of all sides.
- `tidyLayout` passes `directionOf(root.position, child.position)` for each root's children.
- `restackSiblings`: siblings in a row (y spread < CARD_H) re-space left-to-right like a column does top-to-bottom.

- [ ] Scratch-check: an all-right tree gives the same positions as before the change; a root with one child per side gives no overlapping cards.
- [ ] Final: `npx tsc -p tsconfig.app.json --noEmit`, `npx eslint src`, `npx prettier --check src`; Playwright pass over add/sibling/tidy/undo with screenshots.
