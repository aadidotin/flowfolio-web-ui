# Locking cards on the canvas

Date: 2026-12-18. Repos: `backend/` and `web-UI/`. Approved in conversation.

## Why

Cards get moved by accident (a stray drag, Tidy layout). A lock keeps a card
where it is. It is a guard against mistakes, not a permission: any editor can
unlock it.

## Goals, non-goals

- Lock or unlock one card or the selected cards; each card is locked on its own.
- Shared: everyone sees the lock, live. Viewers see it but can't change it.
- Non-goals: groups or frames, locking text or deletion, per-person locks.
- Anti-goal: a lock that someone else's ordinary action silently undoes.

## Approaches

- **A. An `is_locked` field on each card, stored on the server (chosen).**
  Shared and live like any other card field.
- B. Locks kept in each browser: no server work, but invisible to teammates.
- C. One "lock the canvas" switch: too blunt; cards are locked one by one.

## Design

**Backend:** `topics.is_locked` (boolean, default false; migration). In
`TopicRead` and the live events, settable by editors with `PATCH /topics/{id}`
and on create. It is layout, like position: it doesn't change `updated_at`.
Copies (duplicate, paste) start unlocked. The server doesn't refuse moves of
locked cards (accepted gap: a move made offline before someone else locked the
card still lands when it syncs).

**Web:**

- "Lock" / "Unlock" in the card's right-click menu, for one card or the
  selection, and the shortcut **L**. A mixed selection offers "Lock" (locks
  all); an all-locked one offers "Unlock". Undoable ("Lock", "Unlock").
- A lock icon on locked cards.
- A locked card can't be dragged; in a dragged selection, it stays put while
  the others move. Trying to drag it shows "This card is locked".
- Every local change goes through the store's `commit`: there, locked cards
  keep their position and side, and a change that would give one a new parent
  is refused with the same message. So Tidy layout, re-parenting a parent and
  any future layout code leave locked cards in place.
- Tidy layout arranges the rest, and places the children of a locked card
  around where the locked card really is.
- "Move to…", "Detach from parent", "Move up/down" and the outline's drag are
  refused for a locked card. Renaming, tags, notes, folding, connecting and
  deleting work as before.
