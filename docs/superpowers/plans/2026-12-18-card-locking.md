# Card Locking Implementation Plan

**Goal:** Lock cards on the canvas against accidental moves.
**Spec:** `docs/superpowers/specs/2026-12-18-card-locking-design.md`
**Constraints:** no commits until asked; tests first.

## Review focus

1. A dragged selection that includes locked cards: only the unlocked ones move.
2. Tidy layout with a locked card that has children.
3. Undo of a move made before the card was locked.
4. A lock arriving live while someone else is dragging that card.
5. Viewers: see the icon, can't lock or unlock.

## Task 1: Backend

- [ ] Tests (`test_topics.py`, `test_copy.py`, `test_live.py`); see them fail
- [ ] `Topic.is_locked` + migration; `TopicCreate`, `TopicUpdate`, `TopicRead`; copier and templates leave it false
- [ ] Topic tests green, full suite green; docs (`Frontend_API_Integration.md`)

## Task 2: Web

- [ ] Browser test of the whole behaviour; see it fail
- [ ] `Topic.locked`, mappers, change sync; `ops.setLocked`, `ops.keepLockedInPlace`; tidy around locked cards
- [ ] Store: guard in `commit`, `setLocked`, refuse reorder; canvas `draggable`, card icon and drag hint; menu, shortcut **L**
- [ ] Browser test, tsc, eslint, prettier green
