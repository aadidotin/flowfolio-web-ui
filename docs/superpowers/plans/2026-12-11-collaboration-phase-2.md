# Collaboration Phase 2 (Live) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Everyone in a shared workspace sees each other's changes, presence and note locks live, over one WebSocket per open workspace.

**Architecture:** A new `src/live/` module owns the socket (`connection.ts`), turns server events into store changes (`apply.ts`), and keeps presence and locks (`presence.ts`). Remote changes go through a new `applyRemote` store action that never sends anything and never records undo. Undo learns to skip fields someone else has changed since. The note editor takes a lock while typing.

**Tech Stack:** React 19, TypeScript, Zustand 5, @xyflow/react, TipTap 3, sonner; the browser's `WebSocket`. The backend is FastAPI with LISTEN/NOTIFY; its protocol is in backend `docs/Collaboration_Design.md` §6.

**Spec:** `docs/superpowers/specs/2026-12-11-collaboration-design.md` §3 (phase 2) and §4 (testing). The backend protocol is backend `docs/Collaboration_Design.md` §6, which is running on the dev server (checked: `ready` arrives with `last_event_id`, `presence` and `locks`).

## Global Constraints

- **No test runner in the repo.**
  - Logic checks are esbuild-bundled scratch scripts run in Node, using `<scratch>/collab/run8.mjs` (fake API client) and `shim.mjs`.
  - Browser checks are Playwright scripts in `<scratch>/shot/`, against the dev backend on :8000 and Vite on :5173.
  - Each task ends with typecheck, ESLint and Prettier.
- **Commits:** only when the user asks. The trailer is exactly `Co-Authored-By: Claude <noreply@anthropic.com>`.
- **Socket URL:** `API_BASE_URL` (`src/lib/api/config.ts`) with `http` changed to `ws` (`https` to `wss`), plus `/v1/workspaces/{serverId}/live`. Nothing goes in the URL query: the token travels only in the `auth` message.
- **Messages, close codes and event kinds** are exactly as backend §6.2–6.4. Close codes:
  - 1000: nothing.
  - 1012 and 1013: reconnect.
  - 4401: refresh the token, reconnect once.
  - 4403 and 4404: leave the workspace with a toast.
  - 4409: don't reconnect.
- **Reconnect delays:** 1, 2, 5, 10, 30 s (then 30 s), each multiplied by a random factor in [0.7, 1.3]. Reconnect immediately on `online` and when the tab becomes visible.
- **Presence colours:** slots 0, 1, 2 map to `MEMBER_COLORS` (violet, amber, cyan) in `src/domain/colors.ts`.
- **Copy, verbatim from the spec:**
  - Status: "Live", "Reconnecting…".
  - Deletes: "{name} deleted this topic".
  - Undo: "Can't undo: {name} changed this since", "Can't undo: others have added to it".
  - Header tooltip: "{name} · viewing" (or "· editing" while holding a note lock).
  - Note locks:
    - The person refused the lock: "{name} is editing this note. Your typing wasn't saved."
    - Everyone else: "{name} is editing…".
  - Catch-up: "Updated with changes made while you were away."
  - Removed: "You were removed from “{workspace}”".
- **Note lock timings:**
  - Renew every 10 s while typing (a keystroke in the last 10 s).
  - Unlock after 20 s with no typing, on blur, or when the note closes, but only after that note's pending saves are sent.
  - Selection updates go out at most 4 per second.

## Review Focus

1. **My own create echoed before its REST response returns.** The `topic.upserted` echo (`mine: true`) carries a server id that `toLocal` can't map yet. Applying it would add a duplicate card. Events must wait while an op is in flight and be applied after its response has mapped the id. Test: Task 2, "own create doesn't duplicate".
2. **Replayed or repeated events after a reconnect.** `since` catch-up can resend events already applied. Events with `id <= lastAppliedId` are ignored, and the rest are applied strictly in id order. Test: Task 1, "events apply once, in order".
3. **An idle viewer's token expires.** Without a timer, an idle viewer is cut off every 15 minutes (close 4401). The connection must refresh about 1 min before expiry and send a new `auth`. Test: Task 1, "re-auth before expiry" (fake clock).
4. **A remote change to the field I'm typing in, or the card I'm dragging.** My pending value must win on screen until it's saved, and a remote fold must never fold my tree. Tests: Task 2, "pending field wins", "drag keeps position", "remote fold ignored".
5. **The lock holder's socket drops mid-typing.** Typing continues, saves carry `base_version`, and the lock is asked for again once the socket is back. A refused lock keeps my typed text with [Copy my text]. Tests: Task 5, "refused lock keeps my text" and "reconnect re-locks".

---

### Task 1: The live connection

**Files:**

- Create: `src/live/connection.ts`, `src/live/backoff.ts`
- Modify:
  - `src/lib/api/types.ts`: add `last_event_id: number | null` to `WorkspaceRead`.
  - `src/data/loaders.ts`: open, close and order of loading.
  - `src/features/auth/session.ts`: add `onTokenRefreshed` and `accessTokenExpiry()`.
  - `src/sync/queue.ts`: add `isSending()` and `onSendSettled`.
  - `src/features/workspace/save-indicator.tsx`: show "Live" and "Reconnecting…".
  - `src/features/auth/sign-out-cleanup.ts`: close the socket.
- Test: `<scratch>/collab/live-t1.ts` (logic, with a `FakeWebSocket` added to `shim.mjs`) and `<scratch>/shot/l1-connect.mjs` (Playwright).

**Interfaces (produces):**

- **`backoff.ts`:** `export function reconnectDelay(attempt: number, random: () => number): number`. The value is the ms for that attempt (0-based): `[1000, 2000, 5000, 10000, 30000][min(attempt, 4)] * (0.7 + 0.6 * random())`.
- **`connection.ts`:**
  - `export type LiveState = "off" | "connecting" | "live" | "reconnecting" | "stopped"`.
  - `export const useLiveStatus` is a zustand store `{ state: LiveState; workspaceId: ID | null }`.
  - `export function connectLive(workspaceId: ID, since: number | null): void`.
  - `export function disconnectLive(): void`.
  - `export function sendLive(message: object): boolean`. It returns false when not open.
  - `export function onLiveMessage(fn: (msg: LiveMessage) => void): () => void`, for non-event messages: `ready`, `presence`, `lock`, `lock.result`, `access`.
  - `export function onLiveEvent(fn: (ev: LiveEvent, ctx: { catchUp: boolean }) => void): () => void`.
  - `export type LiveEvent = { id: number; kind: string; by: string | null; mine: boolean; data: unknown }`.
- **`session.ts`:**
  - `export function onTokenRefreshed(fn: (token: string) => void): () => void`, called from `storeTokens`.
  - `export function accessTokenExpiry(): number`, in epoch ms, 0 if none.
- **`queue.ts`:**
  - `export const isSending = () => inFlight !== null`.
  - `export function onSendSettled(fn: () => void): () => void`, called after each op's success or failure handling, once `inFlight` is null again.

**Behaviour:**

- **Opening a workspace:**
  1. `openWorkspace` first awaits `POST /open` and reads `last_event_id`.
  2. Then it loads the contents.
  3. Then it calls `connectLive(workspaceId, last_event_id)`. If `/open` fails, it connects with `since: null`.
  4. `closeWorkspace` and sign-out call `disconnectLive()`.
- **Connecting:** on `open`, send `{type:"auth", token: await getAccessToken(), client_id: await getTabId(), since}`. The state becomes `live` on `ready`.
- **Ordering:**
  - Each event goes into a buffer. The buffer drains in id order, but only when `!isSending()`; `onSendSettled` triggers a drain.
  - Events with `id <= lastAppliedId` are dropped.
  - `lastAppliedId` starts at `since` (or `ready.last_event_id` when `since` is null) and becomes the `since` for reconnects.
  - Events arriving between `ready` and the first event newer than `ready.last_event_id` are flagged `catchUp: true`.
- **`ready.resync === true`:** call `reloadWorkspace` and set `lastAppliedId = ready.last_event_id`.
- **Re-auth:** while connected, set a timer for `accessTokenExpiry() - 60_000`. When it fires, call `refreshAccessToken()`. `onTokenRefreshed` sends `{type:"auth", token, client_id, since: lastAppliedId}`.
- **Close codes:** as in Global Constraints.
  - 4401: `refreshAccessToken()`, then one reconnect. A second 4401 in a row stops the socket; the session code handles signing out.
  - 4403: `lostAccess(id)`, with the toast text changed to "You were removed from “{name}”" (add a `reason` parameter to `lostAccess`).
  - 4404: `lostAccess(id)`.
  - 4409: state becomes `stopped`, with the toast "Open in too many tabs: live updates are paused here".
- **Save indicator:** when `useSyncStatus` is `saved` and the live state is `live`, show "Live". When the live state is `reconnecting`, show "Reconnecting…". Every other state shows the same as today.

- [ ] **Step 1: Write `live-t1.ts`:**
  - "reconnectDelay sequence": attempts 0–6 with `random = () => 0.5` give `[1000, 2000, 5000, 10000, 30000, 30000, 30000]`; with `random = () => 0` the first is 700; with `random = () => 1` it is 1300.
  - "auth first, token not in URL": the fake socket's URL has no `?`, and the first sent message has type `auth`, the token, the client id and `since`.
  - "events apply once, in order": deliver ids 5, 7, 6, 7, 4 with `since = 4`. Handlers see 5, 6, 7 in that order.
  - "held while a save is in flight": with `isSending()` true, nothing is applied. After `onSendSettled` fires, everything held is applied.
  - "re-auth before expiry": with a fake clock and expiry = now + 15 min, advancing 14 min sends a new `auth` with the refreshed token.
  - "close 4403 leaves with toast": the workspace is forgotten and the toast says "You were removed from “W”".
  - "close 4409 doesn't reconnect": no new socket within 60 s of fake time.
  - "1012 reconnects with since": the new socket's `auth.since` equals `lastAppliedId`.
- [ ] **Step 2: Run it and confirm it fails.** Expected: it fails to build because `src/live/connection.ts` doesn't exist yet.
- [ ] **Step 3: Implement the files above.**
- [ ] **Step 4: Run it and confirm it passes.** Expected: ALL PASS.
- [ ] **Step 5: Write `l1-connect.mjs`:**
  - "indicator says Live": open a workspace and wait for the header to show "Live".
  - "reconnecting after offline": `setOffline(true)` shows "Reconnecting…". Going back online shows "Live" within 5 s.
  - "socket URL has no token": capture `page.on("websocket")`; the URL contains no `token`.
- [ ] **Step 6: Run it and confirm it passes**, then typecheck, lint and Prettier.

---

### Task 2: Applying other people's changes

**Files:**

- Create: `src/live/apply.ts`
- Modify:
  - `src/store/knowledge-store.ts`: add `applyRemote`.
  - `src/sync/queue.ts`: add `pendingFields`.
  - `src/sync/changes.ts`: the field-name tables.
  - `src/features/canvas/workspace-canvas.tsx`: drag hold.
  - `src/data/sync-wiring.ts`: register the handlers.
  - `src/features/details/details-panel.tsx`: close on delete.
- Test: `<scratch>/collab/live-t2.ts` and `<scratch>/shot/l2-two-browsers.mjs`.

**Interfaces (produces):**

- **`queue.ts`:** `export function pendingFields(recordId: string): Set<string>`. It returns the **local** field names that waiting or in-flight ops will send for that record:
  - From `PATCH /v1/{collection}/{id}` bodies, mapped through `SERVER_TO_LOCAL`.
  - `"position"` for a record listed in a waiting `canvas/positions` op.
  - `"*"` for a record with a waiting DELETE.
- **`changes.ts`:** `export const SERVER_TO_LOCAL: Record<string, string>`. This is the inverse of the body keys `syncChanges` writes, for example `is_collapsed → collapsed`, `relationship_type → type` and `line_style → lineStyle`.
- **`knowledge-store`:** `applyRemote(change: RemoteChange): void`, where:

  ```ts
  type RemoteChange =
    | { upsert: Partial<KnowledgeData> }
    | {
        remove: {
          topics?: ID[]
          notes?: ID[]
          attachments?: ID[]
          relationships?: ID[]
          tags?: ID[]
        }
      }
  ```

  It calls `set` directly: no `commit()`, no `syncChanges`, no undo history.

- **`apply.ts`:**
  - `export function applyEvent(ev: LiveEvent): void`, which maps each event kind to `applyRemote` (or another action).
  - `export function registerLiveApply(): void`, which wires it to `onLiveEvent`.
  - `export const dragging: Set<ID>`, written by the canvas.

**Rules (spec §3.2):**

- **Upserts:** map with `fromApi`. For each record, keep the local value of every field in `pendingFields(id)`. If it contains `"*"`, ignore the upsert.
- **Topics:**
  - Drop `collapsed` from every incoming topic and keep mine.
  - For topics in `dragging`, keep the local position and store the remote one in `heldPositions`. On drag stop, if the topic's position wasn't changed locally, apply the held one; otherwise the local drop is saved as today.
- **`topic.deleted`:** remove the ids and their notes, attachments and relationships. If the details panel shows one of them, close it with `toast("{name} deleted this topic")`, where name is `personName(ws, ev.by)`.
- **Other deletes:** `note.deleted`, `attachment.deleted`, `relationship.deleted` and `tag.deleted` remove the record.
- **`workspace.updated`:** merge the shared fields only.
- **`workspace.deleted`:** `lostAccess(id)`.
- **`resync`:** `reloadWorkspace`.
- **`member.added`, `member.updated`, `member.removed`:** `refreshMembers(ws)`. `access`, a non-event message, upserts `role` on the workspace record, which switches view-only on or off live.
- **Catch-up toast:** when a catch-up applied at least one event with `mine: false`, show one `toast("Updated with changes made while you were away.")`.

- [ ] **Step 1: Write `live-t2.ts`:**
  - "remote rename applies": the title changes, and no op is queued.
  - "no undo recorded": `useHistory.canUndo` stays false.
  - "pending field wins": with a queued title PATCH, a remote title and colour change keeps my title and takes their colour.
  - "remote fold ignored": `is_collapsed: true` arrives and my topic stays unfolded.
  - "drag keeps position, then takes the held one": while dragging, the position isn't applied. After a stop without a local move, it is.
  - "topic.deleted cascades": the topic's notes, attachments and relationships are gone.
  - "pending delete ignores upserts".
  - "own create doesn't duplicate": a POST is in flight, and the `mine` echo with the server id arrives before the response. After the response there is one topic, under the mapped id.
  - "catch-up toast once": two `mine: false` catch-up events give one toast; `mine: true` only gives none.
- [ ] **Step 2: Run it and confirm it fails.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run it and confirm it passes.**
- [ ] **Step 5: Write `l2-two-browsers.mjs`.** Owner in browser A and editor in browser B, on the same workspace:
  - "rename in A appears in B within 3 s".
  - "B drags while A renames → both survive", checked in both browsers and through the API.
  - "A deletes the topic B has open → B's panel closes with '{owner name} deleted this topic'".
  - "A changes B to viewer → B shows View only without reload".
  - "offline B catches up with the toast".
- [ ] **Step 6: Run it and confirm it passes**, then typecheck, lint and Prettier.

---

### Task 3: Undo only undoes my own changes

**Files:**

- Modify:
  - `src/store/field-changes.ts`: conditional apply.
  - `src/store/knowledge-store.ts`: the commit replay, create steps and delete undo.
  - `src/store/history.ts`: let `undo` and `redo` report a refusal.
- Test: `<scratch>/collab/live-t3.ts`.

**Interfaces (produces):**

- **`field-changes.ts`:** `export function applyFieldsIfUnchanged(data, target: FieldOverlay, expected: FieldOverlay): { data: KnowledgeData; applied: number; skipped: { collection; id }[] }`. A field is set only if its current value equals `expected`, compared with the existing `same()`.
  - Undo calls it with `target = before` and `expected = after`.
  - Redo calls it with `target = after` and `expected = before`.
- **`history.ts`:** `Command.undo` and `Command.redo` may return `string | void`. A string is the refusal message. The command is then dropped, the message is shown with `toast`, and `undo()` returns false.
- **Create steps:** `addTopic`, `pasteTopics`, `duplicateTopic` and `addNote` record the ids they created. Undo refuses with "Can't undo: others have added to it" when the subtree, or a created topic's notes, attachments or relationships, contain an id not in that list.
- **Delete undo:** within the existing 6 s window, restore the records as today, then `reloadWorkspace(ws)` once the queue is idle for that workspace.

**Message:** when every field of a step was skipped, the message is "Can't undo: {name} changed this since". The name comes from `personName(ws, record.updatedBy)` of the first skipped record; if that's null, use "someone".

- [ ] **Step 1: Write `live-t3.ts`:**
  - "undo restores my field": rename, then undo; the title is back.
  - "undo skips a field changed remotely": I rename and recolour, a remote change renames again, I undo. The colour is restored and the title is not.
  - "all skipped → refused with name": I rename, a remote rename comes from Sam, I undo. The toast says "Can't undo: Sam changed this since", and the history step is gone.
  - "redo mirrors it".
  - "undo of add refused when a teammate added a child".
  - "undo of add works when untouched".
  - "undo of delete reloads after the restore": `GET` of the workspace contents is called after the queue is idle.
- [ ] **Step 2: Run it and confirm it fails.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run it and confirm it passes**, with the phase 1 checks `collab-t3.ts` and `collab-t8.ts` still passing, then typecheck, lint and Prettier.

---

### Task 4: Presence and colours

**Files:**

- Create:
  - `src/live/presence.ts`
  - `src/features/workspace/presence-avatars.tsx`
- Modify:
  - `src/features/workspace/workspace-header.tsx`: avatars to the left of Share.
  - `src/features/canvas/topic-node.tsx`: outline, name tag and pencil badge.
  - `src/features/canvas/workspace-canvas.tsx`: send `select`.
- Test: `<scratch>/collab/live-t4.ts` and `<scratch>/shot/l4-presence.mjs`.

**Interfaces (produces):**

- **`presence.ts`:**
  - `usePresence`, a zustand store:

    ```ts
    {
      people: Record<connectionId, { userId; fullName; color; selectedTopicId }>
      locks: Record<
        noteId,
        { topicId; userId; connectionId; expiresAt: number }
      >
      me: string | null // my connection id
    }
    ```

    It is filled from `ready`, `presence` and `lock` messages, and cleared on disconnect.

  - `export function peopleOnline(): { userId; fullName; color; editing: boolean }[]`. Each user appears once, me excluded; `editing` is true if they hold an unexpired lock.
  - `export function selectionsOn(topicId): { fullName; color }[]`, excluding my own connections.
  - `export function lockOn(noteId): Lock | null`, which returns null once `expiresAt` has passed (checked against `Date.now()`, with a 1 s timer re-render while any lock exists).
  - `export function topicBeingEdited(topicId): { fullName; color } | null`.
- **Throttle:** `select` goes out at most 4 per second, only when my primary selected topic (`activeTopicId`) changes, including to null.

**Display:**

- **Header avatars:**
  - An avatar stack of `peopleOnline()`.
  - Each has a ring in `MEMBER_COLORS[color]` and the tooltip "{name} · viewing" or "{name} · editing".
  - At most 3 avatars, then "+n".
- **Topic card:**
  - When `selectionsOn(id)` isn't empty, the card gets a 2 px outline in the first one's colour, plus a name tag above it with the first person's name (more: "Sam +1").
  - My own selection looks as today.
  - `topicBeingEdited(id)` shows a small pencil badge in the editor's colour.

- [ ] **Step 1: Write `live-t4.ts`:**
  - "two tabs of one person count once".
  - "my own connection excluded".
  - "select throttled to 4/s": 10 changes in 1 s of fake time send at most 4, and the last value is sent.
  - "expired lock disappears".
- [ ] **Step 2: Run it and confirm it fails.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run it and confirm it passes.**
- [ ] **Step 5: Write `l4-presence.mjs`:**
  - "B appears in A's header with tooltip '{name} · viewing'".
  - "B selects a card → A sees the outline and name tag".
  - "B closes the tab → A's avatar disappears within 5 s".
- [ ] **Step 6: Run it and confirm it passes**, then typecheck, lint and Prettier.

---

### Task 5: Note editing lock

**Files:**

- Create:
  - `src/live/note-lock.ts`: a pure lock controller with injected clock and send.
  - `src/features/details/note-lock-banner.tsx`
- Modify:
  - `src/features/details/note-editor.tsx`: focus and keystroke hooks, read-only while someone else holds the lock.
  - `src/features/details/notes-tab.tsx`: the banner.
  - `src/data/sync-wiring.ts`: 409 `note_locked`.
  - `src/sync/queue.ts`: `waitUntilNoteIdle`.
- Test: `<scratch>/collab/live-t5.ts` and `<scratch>/shot/l5-lock.mjs`.

**Interfaces (produces):**

- **`note-lock.ts`:**
  - `export function createNoteLock(noteId, deps: { send(msg): boolean; now(): number; setTimer; clearTimer; waitForSaves(): Promise<void> }): { focus(): void; keystroke(): void; blur(): void; close(): void; result(ok: boolean, holder): void; reconnected(): void; state: "idle" | "asking" | "held" | "refused" }`.
  - Timings are as in Global Constraints. `unlock` is sent after `waitForSaves()` resolves.
- **`queue.ts`:** `export function waitUntilNoteIdle(noteId): Promise<void>`, resolved when no op with `meta.noteId === noteId` is waiting or in flight.
- **Refused lock:**
  - The editor keeps my typed text but doesn't save it: the editor's `onChange` isn't called while refused.
  - The editor turns read-only and shows "{name} is editing this note. Your typing wasn't saved." with [Copy my text].
  - When the lock frees, the editor reloads the note's current content and becomes editable again.
- **Others:** the editor is read-only, with the banner "{name} is editing…" in the holder's colour, and the content updates from `note.upserted`.
  - When the holder is me in another tab, the banner says "You're editing this note in another tab".
- **409 `note_locked` from REST:** do the same as a refused lock: keep the text, show the banner, and return `true` from the reject listener so there is no generic toast. `data` carries the holder's name.
- **No socket (offline or reconnecting):** typing is allowed and saves carry `base_version`. `reconnected()` asks for the lock again if the editor is focused.

- [ ] **Step 1: Write `live-t5.ts`, with a fake clock:**
  - "focus asks once".
  - "renew every 10 s while typing".
  - "unlock 20 s after the last keystroke, after saves".
  - "blur unlocks after saves".
  - "refused lock keeps my text": no `updateNote` is called after a refusal.
  - "reconnect re-locks when focused".
  - "409 note_locked keeps text and no generic toast".
- [ ] **Step 2: Run it and confirm it fails.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run it and confirm it passes.**
- [ ] **Step 5: Write `l5-lock.mjs`.** A types in a note, and then:
  - B sees "{A} is editing…" and a read-only editor, and the text updates live.
  - B's card shows the pencil badge.
  - A blurs; within 25 s B's editor is editable.
  - B starts typing while A holds the lock. B's banner says "… Your typing wasn't saved.", and Copy works.
- [ ] **Step 6: Run it and confirm it passes**, then run every phase 1 and phase 2 check, typecheck, lint and Prettier.

---

## After phase 2

Deployment (nginx WebSocket upgrade, backend §8) is done on the backend side. Make sure `VITE_API_URL` points to the same host the socket uses.
