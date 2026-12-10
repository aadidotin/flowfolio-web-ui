# Subtopics in any direction

## Why

The map only grows to the right: new subtopics are placed to the right of
their parent, lines always leave a card's right edge and enter the next
card's left edge, and "Tidy layout" arranges everything left to right.
People want to build maps that spread around a topic: subtopics above,
below, left or right.

## Goals

- Add a subtopic in any of the four directions from a card.
- Lines between a parent and its subtopics connect the sides that face
  each other, whichever side the subtopic is on.
- New siblings continue the branch sideways when the branch goes up or
  down, and downward when it goes left or right.
- "Tidy layout" keeps each branch on its side.

## Non-goals

- No new endpoints: one new nullable field on topics (see Approaches).
- Outline view, templates, search and relationships are unchanged.

## Anti-goals

- A child placed by hand must never jump back to the right on its own.
- No loops: a line must never wrap around a card to reach its far side.

## Approaches

- **A. Direction comes from where cards sit.** Nothing stored. Dropped
  after a closer look: position can't tell a tall column of right-hand
  subtopics (outer cards sit far above/below the parent) from a wide row of
  upper subtopics (outer cards sit far left/right). Either rule misplaces one.
- **B. Store a direction per topic (chosen).** A nullable `direction` on
  topics (`left|right|up|down`; null means right, so existing maps are
  unchanged). Set by the "+" used, inherited by Tab/Enter, and updated when a
  card is dragged clearly onto another side of its parent, so the stored
  value follows what the user sees. Backend: column + migration, create /
  update / read fields, copier; prompt given to the user.
- (Dropped) A per-workspace "grow right / mind map" switch: doesn't let you
  choose per subtopic.

## Design

**Direction of a subtopic.** Its stored `direction`, or right when unset.
Roots have no direction; Tab on a root adds to the right.

**After a drag.** A moved subtopic keeps its direction while its card is
still entirely on that side of its parent (e.g. anywhere fully above the
parent for "up"). Otherwise it takes the side it's now fully on (the larger
gap wins if two); if it overlaps the parent, it's unchanged. The same rule
gives a direction to a card dropped onto a new parent.

**Adding.**

- A selected or hovered card shows a **+** just outside each of its four
  sides (clear of the connect dot on the bottom edge). Clicking one adds a
  subtopic in that direction.
- Tab and the "Add subtopic" action add a subtopic in the card's own
  direction (away from its parent; right for a root).
- Placement in a direction: beside the subtopics already on that side.
  Left/right subtopics stack in a column (as today, mirrored for left).
  Up/down subtopics line up in a row, one card width plus a gap apart. If
  the spot is taken, keep moving along the column/row until it's free.

**Siblings** (Enter, Shift+Tab, and the sibling actions):

- For a subtopic above or below its parent: Enter adds the new sibling to
  its **right**, Shift+Enter to its **left**.
- For a subtopic left or right of its parent: Enter adds below (as today),
  Shift+Enter above.
- The new sibling goes right after (Enter) or right before (Shift+Enter)
  the card in the sibling order.
- Top-level topics behave as today.

**Lines.** Each card gets a hidden handle on each side. A parent-to-child
line leaves the parent on the child's side and enters the child on the
side facing the parent (child to the left: parent's left edge to the
child's right edge; above: parent's top edge to the child's bottom edge).
Relationship lines are unchanged.

**Tidy layout** becomes a mind-map layout. Each subtopic of a root keeps its
stored side, and its whole branch is laid out in that direction:

- Left/right branches use today's tree layout, mirrored for the left.
- Up/down branches use the same tree layout turned sideways: children
  spread in a row and grow away from the root.
- Branches on the same side are stacked without overlapping.
- Within a branch, descendants follow the branch's direction (their stored
  direction is updated to match), so a sideways sub-branch is straightened.

**Reordering** (Ctrl+Arrow): siblings in a row are re-spaced
left-to-right the way a column is re-spaced top-to-bottom today.

## Calls I made (check these)

1. Enter adds a sibling to the right of an up/down subtopic and
   Shift+Enter to its left. (Shift+Tab keeps adding a sibling after.)
2. Tab follows the card's own direction, so it keeps a branch growing the
   same way.
3. Tidy layout keeps each root branch on its side but straightens
   directions inside a branch.

## Left to the builder

Exact gaps for rows (card width plus about 32 px), the "+" button styling,
and when a card counts as "selected or hovered" (reuse the quick-actions
rule).
