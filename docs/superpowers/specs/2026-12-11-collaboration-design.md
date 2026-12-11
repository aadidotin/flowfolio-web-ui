# Workspace collaboration: web app design

**Date:** 2026-12-11
**Status:** proposed, for review
**Backend half:** `docs/Collaboration_Design.md` in the backend repo
(`../backend/docs/Collaboration_Design.md` from here). That document is the **contract**: endpoints,
fields, error codes (`data.code`), the live protocol, close codes. This document
only covers what the web app does with it, and refers to it as "backend §N".

---

## 1. Intent

Workspaces become shared, collaborative spaces: the owner invites up to two
other people by email as **editor** or **viewer**; everyone with the workspace
open sees changes live, sees who's there and what they've selected; a note is
edited by one person at a time while the others watch it update.

**Decided:** max 3 members incl. owner; owner-only invites/roles/removal;
email-bound invites expiring in 7 days; per-person colours; "last edited by";
removal takes effect immediately; undo only undoes your own changes; clear
warning when deleting a shared workspace; members can leave. Transport is a
WebSocket to our API (approach A; B = one-way SSE and C = hosted service were
rejected; see backend §1).

**Non-goals:** typing together in one note, ownership transfer, comments,
activity history, public links, viewers duplicating.

**Anti-goals:** a viewer seeing edit controls that then fail; losing typed note
text; the map jumping under your cursor while you drag; undo wiping a
teammate's change.

---

## 2. Phase 1: sharing (works without live updates)

### 2.1 Data layer

- `src/lib/api/types.ts`, `endpoints.ts`, `src/data/mappers.ts`: the new fields
  (`role`, `owner`, `member_count`, `my_color` on workspaces; `updated_by` on
  topics and notes) and the members/invites endpoints (backend §4.3, §5).
- `Workspace` gains `role: "owner" | "editor" | "viewer"`, `owner`, `memberCount`,
  `myColor`. `Topic`/`Note` gain `updatedBy: ID | null`.
- A small `members` slice per open workspace (loaded with the workspace, and
  refreshed after any members/invite action): `{ members, invites, limit }`.
- Every API request sends `X-Client-Id: <tab id>`, reusing the stable per-tab id
  the save queue already keeps (`src/sync/queue.ts`), from `client.ts` **and**
  the upload XMLHttpRequest in `endpoints.ts`. Phase 2 uses it to mark a tab's
  own events (`mine`). Changes adopted from a closed tab go out under this tab's
  id, which is fine. CORS already allows any header; the backend deploys first.

### 2.2 Where shared workspaces show up

- Sidebar: a new **"Shared with me"** item under My Workspaces → route `/shared`
  (`WorkspaceListPage filter="shared"`, `scope=shared`).
- **My Workspaces** lists `scope=owned`. Starred and Archived, and the
  dashboard's Recent section, use `scope=all` (they're personal views).
- Workspace cards and sidebar rows of shared workspaces show a small people icon;
  the card footer says "Shared by Aditya" (for workspaces I don't own) or the
  member avatars (for mine with members).

### 2.3 The Share dialog (replaces the mock `share-popover.tsx`)

Owner view:

```
┌ Share "Product roadmap" ─────────────────────────── 2 of 3 members ┐
│ [ priya@example.com            ] [Can edit ▾] [Invite]              │
│                                                                     │
│ ● Aditya (you)            aditya@…                       Owner      │
│ ● Sam Lee                 sam@…                  [Can view ▾]  [⋯] │  ⋯ = Remove
│ ✉ priya@example.com      Invited · expires 18 Dec    [Resend] [✕]  │
│   Couldn't send the email. [Copy invite link]                      │
└─────────────────────────────────────────────────────────────────────┘
```

- Coloured dot = that person's colour (§3.4).
- Invite button disabled at 3 (members + pending), with "This workspace is full
  (3 of 3)". Server errors map from `data.code`: `workspace_full`,
  `already_member`, 429 → "You've sent a lot of invites today. Try again later."
- After inviting, the response's `invite_url` is kept in memory for that
  session so **Copy invite link** works (the server can't show it again; after a
  reload the owner uses Resend, which issues a new link).
- Editors and viewers see the same list read-only, plus **Leave workspace**.

### 2.3a Confirming email at sign-up (built first)

Backend §7.3. Every account confirms its email with a 6-digit code before it can
use the app.

- **Code screen** `/verify-email` (signed in, unconfirmed):

  ```
  Check your email
  We sent a 6-digit code to priya@example.com.
  [ _ _ _ _ _ _ ]            ← 6 boxes, paste fills all, auto-submits on the 6th digit
  Didn't get it? Resend code (in 0:42)
  Wrong email? Sign out and create the account again.
  ```

- **Routing:** `RequireAuth` sends an unconfirmed user (`emailVerified` false
  on `/users/me`) to `/verify-email`, keeping `?next=` so they continue where
  they were going (e.g. an invite). A 403 `email_unverified` from any request
  does the same. After confirming → `next` or the dashboard.
- **After sign-up** the app signs in as today, then lands on the code screen.
- **Existing accounts** see the code screen once at their next sign-in; the
  screen requests a code on open if none was sent in the last minute.
- **Errors:** wrong code → "That code isn't right" (boxes cleared); spent or
  expired → "Get a new code"; 429 → the countdown.
- The save queue and live connection don't start until the account is
  confirmed (nothing to send anyway, every route would refuse).

### 2.4 The invite page `/invite/:token`

Public route (outside `RequireAuth`), states from `GET /invites/{token}`:

| State                                 | Shows                                                                                                                                                                                                                               |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| pending, signed out                   | "Aditya invited you to **Product roadmap** (can edit)". [Sign in] / [Create account] with the email **pre-filled and locked**; after sign-in/up (and the code screen for a new or unconfirmed account) it returns here and accepts. |
| pending, signed in with that email    | [Join workspace] → accept → open the workspace                                                                                                                                                                                      |
| pending, signed in with another email | "This invite is for priya@…. You're signed in as sam@…." [Sign out and switch]                                                                                                                                                      |
| expired / revoked / full / accepted   | a plain message (+ "Open workspace" when already a member)                                                                                                                                                                          |

The guards and the login/register pages already honour `?next=` and `?email=`;
new here: the email field is **locked** when coming from an invite, and the
invite page accepts automatically on return.

### 2.5 View-only mode

One hook, `useCanEdit(workspaceId)` = `role !== "viewer"`, applied to every
place that changes data:

| Place                                                                          | Viewer sees                                                                                                                            |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Map (`workspace-canvas.tsx`)                                                   | `nodesDraggable`, `nodesConnectable` off; "+" buttons, quick actions and connect dot hidden; edit items gone from the right-click menu |
| Shortcuts (`use-canvas-shortcuts.ts`, and undo/redo in `global-shortcuts.tsx`) | edit shortcuts (Tab, Enter, Delete, rename, tidy, undo/redo) off; navigation/zoom stay                                                 |
| Canvas toolbar                                                                 | add / tidy hidden                                                                                                                      |
| Details panel (overview, notes, resources)                                     | fields read-only; tag/colour/add/remove controls hidden; note editor `editable: false`                                                 |
| Outline view                                                                   | read-only (folding still works; it is personal)                                                                                        |
| Header                                                                         | name/description/icon not editable; a **"View only"** badge next to Share                                                              |
| Command palette                                                                | edit commands hidden                                                                                                                   |

**Defence in depth:** `commit()` in `knowledge-store.ts` (and the create/remove
helpers) refuse changes to a viewer's workspace **except personal fields**
(star, archive, last opened, and folding branches, which is per person:
backend §3.3a), which viewers
may change. A missed button then can't make an optimistic change the server
would reject.

### 2.6 Other phase-1 pieces

- **Last edited by:** Overview tab "Edited by Priya · 5 min ago" (topic), and
  under each note's header (note). Names come from the members slice; a user no
  longer in it shows as "a former member"; `null` shows nothing.
- **Delete warning:** for a workspace with other members the confirm says
  "This deletes it for Priya and Sam too." Delete is only offered to the owner;
  others get **Leave workspace** instead (confirm, then go to the list).
- **Note versions (backend §3.4a):** every note save sends `base_version` (the
  version this tab last loaded or saved). On **409 `note_conflict`** the editor
  keeps what you typed on screen, shows "Sam changed this note while you were
  editing" with the other version from `data.note`, and offers [Use theirs]
  / [Keep mine] (keep mine re-saves on top of their version) plus [Copy my text].
  Nothing is overwritten silently, in phase 1 (no locks yet) or later.
- **Refused saves:** the queue already drops 4xx changes and reloads the
  workspace's contents, but that reload doesn't refetch the workspace record and
  swallows errors. So, explicitly: `role_required` → refetch the workspace
  (new role → view-only mode) and say "You can only view this workspace"; a 404
  for the open workspace → leave it with "You no longer have access to …".

---

## 3. Phase 2: live collaboration

### 3.1 The live connection (`src/live/`)

- `connection.ts`: one socket per open workspace (opened in
  `openWorkspace`, closed in `closeWorkspace` and on sign-out).
  - **Order on open:** load the workspace record first (it carries
    `last_event_id`), then its contents, then connect to
    `wss://<api>/api/v1/workspaces/{id}/live` and send `auth` with
    `getAccessToken()`, the tab's client id and `since` = that `last_event_id`
    (or the last id applied, on reconnect). Changes made in between are
    replayed; re-applying an upsert is harmless.
  - **Re-auth:** today tokens refresh only when a request needs one. While a
    socket is open, add a timer that refreshes ~1 min before expiry, plus a
    small "token refreshed" listener in `session.ts`; send a new `auth` message
    on each refresh (otherwise an idle viewer is cut off every 15 min).
  - **Reconnect** on drop with backoff + jitter: 1, 2, 5, 10, 30 s (random
    ±30 %), immediately on `online` and when the tab becomes visible. React to
    close codes per backend §6.1 (4401 → refresh then one retry; 4403/4404 →
    leave the workspace with a toast; 4409 → stop).
  - Connection state feeds the existing save indicator: "Live" / "Reconnecting…".
- `apply.ts`: turns server events into store changes (§3.2).
- `presence.ts`: a small zustand store `{ people, locks }` per workspace from
  `ready` / `presence` / `lock` messages; locks are dropped locally once
  `expires_at` passes.

### 3.2 Applying other people's changes

`knowledge-store` gets an `applyRemote(kind, data)` action that changes the
store **without** sending anything and **without** recording undo (it doesn't go
through `commit()`):

- `*.upserted`: map each DTO with the existing mappers and merge it in, **except
  fields this tab still has unsent changes for**: if `hasPendingFor(recordId)`
  in the save queue, keep the local values of the fields that queue op is
  sending (they're about to be saved and will win anyway; this stops a stale
  event from snapping a field back mid-edit).
- **Cards being dragged** keep their drag position; the remote position is
  applied when the drag ends (if the local drop doesn't override it).
- A topic open in the details panel whose title/description is being typed in:
  same pending-field rule; the input keeps what you're typing.
- **Folding is personal:** ignore `is_collapsed` in incoming topic events; keep
  this person's own value. (Search reveal, outline arrows and "expand" keep
  saving it as today; it now only affects this person.)
- `*.deleted`: remove the records (a deleted topic also removes its subtree's
  notes, attachments, relationships). If the details panel shows a deleted
  topic, close it with "Sam deleted this topic".
- `resync`: `reloadWorkspace(id)`.
- `member.*`: refresh the members slice; `access` → update my role (view-only
  mode switches on/off live).
- **My own changes come back too** (`mine: true`), in order with everyone
  else's. Apply them like any other event (subject to the pending-field rule).
  This is what keeps my screen right when a teammate's _older_ event arrives
  after my save returned: their event is followed by mine, so the screen ends
  on the server's value. Apply events strictly in id order.

### 3.3 Undo only undoes my own changes

Today an undo step restores the `before` values of the fields it changed
(`field-changes.ts`). New rule: **a field is restored only if it still holds the
value this step set** (`after`). If someone else changed it since, that field is
skipped. If every field of the step was skipped, the step is dropped with a toast
"Can't undo: Sam changed this since". Redo mirrors it. Remote changes are never
recorded in history.

**Creates and deletes:**

- _Undo of a create_ (add topic, paste, duplicate) deletes what that step
  created. Each step remembers the ids it created; if the subtree now contains
  anything else (a teammate's child topic, note, file or connection), the undo
  is refused: "Can't undo: others have added to it". No "created by" field is
  needed: anything not in the step's own list counts as someone else's.
- _Undo of a delete_ (within the existing 6 s window, before the DELETE is sent)
  restores the records and then reloads the workspace's contents, so the
  restored records match the server (a teammate may have edited them meanwhile).
  Remote upserts for records waiting to be deleted are ignored until then.

### 3.4 Presence and colours

- **Colours:** slot 0 / 1 / 2 (from the server) → three fixed, distinct colours
  that work in light and dark mode and aren't the selection blue (proposal:
  violet, amber, cyan from the existing palette tokens).
- **Header:** avatar stack of the people online (ring in their colour, tooltip
  "Sam · viewing"), left of Share. Several tabs of one person count once.
- **On the map:** the card someone has selected gets a 2 px outline in their
  colour and a small name tag above it ("Sam"). My own selection stays as
  today. Sent with `select` messages, throttled to ≤ 4/s, only when my
  selection's primary topic changes.

### 3.5 Note editing lock

In `note-editor.tsx`:

0. **No live connection** (offline, reconnecting): typing is allowed as today;
   saves carry `base_version`, so a clash with someone else's edit becomes the
   `note_conflict` choice instead of an overwrite. The lock is requested once
   the socket is back.
1. On **focus or first keystroke**, send `lock`. Until `lock.result` arrives (a
   few ms) typing is allowed locally; if the answer is **no**, the typed text is
   kept in the editor _but not saved_, the editor turns read-only and shows
   "Priya is editing this note. Your typing wasn't saved." with [Copy my text]
   so nothing is lost silently.
2. While holding the lock: `renew` every 10 s **while typing** (any keystroke in
   the last 10 s); `unlock` after 20 s with no typing, on blur, or when the note
   closes, but only **after this note's pending saves have been sent** (so the
   last words are saved under the lock). Server expiry is 30 s, and a dropped
   socket keeps the lock 10 s more, so a crashed tab frees it by itself.
3. Others see the editor read-only with a banner in the holder's colour:
   "Priya is editing…", and the content updates live from `note.upserted`
   events (the note saves every 1.5–5 s while typing, as today). When the lock
   frees, the editor becomes editable again.
4. A card whose notes are being edited shows a small pencil badge in the
   editor's colour (lock messages carry `topic_id`).
5. A REST `409 note_locked` or `409 note_conflict` never throws away what I
   typed: the editor keeps my text, shows the banner / conflict choice, and
   offers [Copy my text]. The queue's usual "drop and reload" is replaced, for
   notes, by handing the refused text back to the editor.

### 3.6 Coming back after being away

On reconnect the server replays missed events (`since`), or asks for a reload.
If any events from other people were applied during catch-up, show one quiet
toast: "Updated with changes made while you were away." Changes queued offline
are sent as today; the later save wins per field (stated limitation).

---

## 4. Testing

No test runner in this repo; same approach as previous features:

- **Scratch checks** (esbuild-bundled scripts): `applyRemote` merging with
  pending fields; undo skip rule (`field-changes`); lock timers (fake clock);
  reconnect backoff/jitter sequence.
- **Sign-up confirmation** (Playwright): register → code screen; the code is
  read from the dev server log (console email backend); wrong code, resend
  countdown, success → dashboard; an existing unconfirmed account is sent to the
  code screen at sign-in; invite → register → code → back on the invite →
  joined.
- **Two-browser Playwright runs** against the dev backend: two accounts, owner
  invites (console email backend → read the link from the server log), invitee
  accepts; then: edit in A → appears in B; drag in B while A renames → both
  survive; viewer sees no edit controls and API refuses writes; note lock
  banner both ways; remove member while open → B is kicked out; reconnect after
  `setOffline` catches up; delete shared workspace → B leaves.
- Typecheck, ESLint, Prettier as usual.

## 5. Left to the builder

Component structure, exact copy (within the wording above), avatar stack
layout, toast timing, how the members slice is stored.

## 6. Calls I made (please check)

1. "My Workspaces" shows only workspaces I own; shared ones live under "Shared
   with me"; Starred, Archived and the dashboard's Recent mix both.
2. Typed text is kept (not saved) with a copy button if a lock is refused.
3. Remote changes never snap a field you're editing or a card you're dragging.
4. Presence colours: violet, amber, cyan.
5. `X-Client-Id` is sent from phase 1 already.
6. A tab receives its own changes back and applies everything in order (keeps
   screens in step with the server; replaces "skip my own events").
7. Undo of a create is refused if others have added to it; undo of a delete
   reloads afterwards.
8. Notes stay editable offline; version checks turn clashes into a choice.
9. Sign-up confirmation is a 6-box code screen that auto-submits; existing
   accounts confirm once at their next sign-in.
