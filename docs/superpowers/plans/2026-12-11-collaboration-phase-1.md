# Collaboration Phase 1 (web app) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The web app half of collaboration phase 1. It covers:

- confirming email at sign-up;
- roles and view-only mode;
- "Shared with me";
- a real Share dialog;
- the invite page;
- "last edited by";
- note version conflicts.

It does not include live updates.

**Architecture:** Everything talks to the existing REST API through `src/lib/api/client.ts` and the change queue (`src/sync/queue.ts`).

- **Roles:** the server sends each workspace with the caller's `role`. A single `useCanEdit` hook and a store-level guard keep viewers from changing anything except their personal fields.
- **Members and invites:** they live in a small zustand store loaded per open workspace.
- **Note saves:** they carry a version, and a refused save hands the text back to the editor instead of discarding it.

**Tech Stack:** React 19, TypeScript, Zustand 5, React Router, @xyflow/react, TipTap 3, Tailwind v4, shadcn/radix, sonner.

**Spec:** `docs/superpowers/specs/2026-12-11-collaboration-design.md` (web app). The API contract is `../backend/docs/Collaboration_Design.md`, cited as "backend §N"; read the sections each task cites.

## Global Constraints

- **Backend first.** Each task names the backend sections it needs. Don't start a task until those endpoints run on the dev server (`http://localhost:8000`). Check with `curl -s localhost:8000/api/v1/openapi.json | grep <path>`.
- **No new npm dependencies.** The 6-digit code input is built from plain inputs.
- **Error codes** are matched exactly on `ApiError.data.code`: `email_unverified`, `code_spent`, `code_expired`, `role_required`, `workspace_full`, `already_member`, `owner_role_fixed`, `owner_cannot_leave`, `invite_expired`, `invite_revoked`, `invite_email_mismatch`, `note_conflict`.
- **Member limit** comes from the server (`limit`, currently 3); never hard-code 3 in logic.
- **Colour slots** 0/1/2 map to the palette tokens `violet` / `amber` / `cyan`.
- **Fail closed:** a workspace whose `role` is unknown is treated as view-only.
- **No test runner in this repo.** Tests are:
  - scratch scripts bundled with `npx esbuild <file> --bundle --platform=node --format=esm --alias:@=./src --outfile=<scratch>/out.mjs && node <scratch>/out.mjs`;
  - Playwright scripts in the session scratchpad, against `npm run dev` and the dev backend with `EMAIL_BACKEND=console`. Read codes and links from the backend log.
- **Every task ends with all three checks green:** `npx tsc -p tsconfig.app.json --noEmit`, `npx eslint src`, `npx prettier --check src docs/superpowers`.
- **Commits:** only when the user asks. The trailer is exactly `Co-Authored-By: Claude <noreply@anthropic.com>`.

## Review Focus

1. **Opening a shared workspace from a link before the list has loaded.** There is no `role` yet, so edit controls must stay hidden until `POST /open` returns the role. Test: Task 3, "unknown role is view-only".
2. **Role downgraded while edits are queued.** A former editor's queued change is refused with `role_required`. The app must switch to view-only and say so, not loop on retries. Test: Task 7, "downgrade with a pending change".
3. **An unconfirmed account restored on page load.** Bootstrap must land on `/verify-email`, not on an error screen. A `?next=/invite/…` must survive the whole trip: sign-up → code → invite. Test: Task 2, "bootstrap unconfirmed" and "next survives".
4. **The same person editing one note in two tabs.** Tab B's save conflicts with tab A's. The banner must say "You changed this note in another tab", not show the person's own name as someone else. Test: Task 8, "self conflict".
5. **Uploads bypass `client.ts`.** The upload XMLHttpRequest must also send `X-Client-Id`, and a viewer's upload button must not exist. Tests: Task 1, "upload header"; Task 3, "viewer has no upload".

---

### Task 1: API contract: types, mappers, client id

**Needs backend:** none to build; the new fields just stay absent until backend §4.3 / §3.4 / §3.4a ship. The mappers must tolerate missing fields.

**Files:**

- Modify: `src/lib/api/types.ts`, `src/data/mappers.ts`, `src/domain/types.ts`, `src/features/auth/user.ts`, `src/lib/api/client.ts`, `src/lib/api/endpoints.ts`, `src/sync/queue.ts`
- Test: `<scratch>/collab-t1.ts`

**Interfaces:**

- Produces:
  - `export type Role = "owner" | "editor" | "viewer"` in `src/domain/types.ts`.
  - `Workspace` gains `role: Role | null` (null = unknown), `owner: { id: ID; fullName: string } | null`, `memberCount: number`, `myColor: 0 | 1 | 2 | null`.
  - `Topic` gains `updatedBy: ID | null`.
  - `Note` gains `updatedBy: ID | null` and `version: number` (0 when unknown).
  - `CurrentUser` gains `emailVerified: boolean`. A missing field maps to `true`, so it works before backend §7.3 ships.
  - `export function getTabId(): Promise<string>` exported from `src/sync/queue.ts`; it reuses `claimTabId`, memoised in the existing `tabId`.
  - Every request from `send()` in `client.ts`, and the upload XHR in `endpoints.ts`, sets the header `X-Client-Id: <tab id>`.
  - The member and invite API types from backend §5:
    - `MemberRead`, `InviteRead`, `MembersResponse`, `InviteCreated`, `InvitePreview`;
    - `UserRead.email_verified`;
    - `WorkspaceRead.role/owner/member_count/my_color`;
    - `TopicRead.updated_by`, `NoteRead.updated_by/version`.

- [ ] **Step 1: Write the failing scratch check `<scratch>/collab-t1.ts`**

```ts
import { fromApi } from "@/data/mappers"
import { toCurrentUser } from "@/features/auth/user"
const ws = fromApi.workspace({
  ...baseWorkspaceRead,
  role: "viewer",
  owner: { id: "u1", full_name: "Aditya" },
  member_count: 2,
  my_color: 1,
})
assert(
  ws.role === "viewer" &&
    ws.owner?.fullName === "Aditya" &&
    ws.memberCount === 2 &&
    ws.myColor === 1
)
const old = fromApi.workspace(baseWorkspaceRead) // no new fields
assert(old.role === null && old.memberCount === 1 && old.myColor === null)
assert(toCurrentUser({ ...baseUserRead }).emailVerified === true)
assert(
  toCurrentUser({ ...baseUserRead, email_verified: false }).emailVerified ===
    false
)
const note = fromApi.note({ ...baseNoteRead, version: 4, updated_by: "u2" })
assert(note.version === 4 && note.updatedBy === "u2")
assert(fromApi.note(baseNoteRead).version === 0)
```

- [ ] **Step 2: Run the check and confirm it fails.** Run the esbuild command from Global Constraints. Expected: a TypeScript/esbuild error or a failed assert about `role`.
- [ ] **Step 3: Add the types, mappers and `getTabId`, and set `X-Client-Id` in `send()` and in the upload XHR.** Missing fields map to `role: null`, `owner: null`, `memberCount: 1`, `myColor: null`, `updatedBy: null`, `version: 0`. Server ids go through `toLocal` as other ids do.
- [ ] **Step 4: Run the check and confirm it passes.** Then run a Playwright check, "upload header": open a workspace, upload a file, and assert that both the upload request and a PATCH request carry `x-client-id` with the same value. Use `page.on("request")`.
- [ ] **Step 5: Typecheck, lint and prettier; commit when asked.**

---

### Task 2: Confirming email at sign-up

**Needs backend:** §7.1–7.3 (`email_verified` on `/users/me`, `POST /auth/verify-email`, `POST /auth/verify-email/resend`, 403 `email_unverified`).

**Files:**

- Create: `src/pages/verify-email-page.tsx`, `src/features/auth/code-input.tsx`
- Modify:
  - `src/features/auth/auth-api.ts` (add `verifyEmail(code)` and `resendCode()`);
  - `src/features/auth/auth-store.ts` (`setUser` after verifying);
  - `src/features/auth/guards.tsx`;
  - `src/router.tsx`;
  - `src/data/sync-wiring.ts` (don't start the queue or load lists while unconfirmed);
  - `src/lib/api/client.ts` (route on `email_unverified`).
- Test: `<scratch>/collab-t2.mjs` (Playwright)

**Interfaces:**

- Consumes: `CurrentUser.emailVerified` (Task 1).
- Produces:
  - `authApi.verifyEmail(code: string): Promise<UserRead>` and `authApi.resendCode(): Promise<void>`;
  - the route `/verify-email`;
  - a new guard `RequireVerified` inside `RequireAuth`. It sends unconfirmed users to `/verify-email?next=<here>`. `/verify-email` itself sits under `RequireAuth` but outside `RequireVerified`.

**Behaviour:**

- **The screen:** exact copy and layout from spec §2.3a.
- **The code input:**
  - Six single-digit inputs. Typing moves focus forward, Backspace moves it back, and pasting 6 digits fills all of them.
  - It auto-submits on the 6th digit.
- **Sending the code:**
  - On mount, call `resendCode()` unless a code was sent in the last 60 s. Track this in `sessionStorage` key `flowfolio:code-sent-at`; `register-page` sets it after a successful register.
  - Ignore a 429 here; the countdown shows it instead.
- **Resend:** "Resend code (in 0:42)" counts down from 60 s, or from `Retry-After` on a 429.
- **Errors:**
  - A wrong code (422 on `code`) shows "That code isn't right" and clears the boxes.
  - `code_spent` or `code_expired` shows "That code has expired. Get a new code" (a link that resends).
- **Success:** `setUser(toCurrentUser(result))`, start the queue and lists (the same call `sync-wiring` makes after sign-in), then navigate to `safeNext(next)`.
- **Wrong email:** "Sign out and create the account again" signs out with reason `user` and goes to `/register`.
- **A 403 `email_unverified` from any request:** `client.ts` calls a registered handler that sets `user.emailVerified = false`. The guard then redirects.

- [ ] **Step 1: Write the Playwright scenarios in `<scratch>/collab-t2.mjs`.** Each prints PASS/FAIL:
  1. "register lands on code screen": register a new account; the URL is `/verify-email` and the email is shown.
  2. "wrong code": type `000000`; you see "That code isn't right" and the boxes are empty.
  3. "right code": read the code from the backend log; you land on `/`.
  4. "bootstrap unconfirmed": sign in to a second, unconfirmed account and reload; the URL is `/verify-email`, with no error screen.
  5. "next survives": signed out, open `/w/<some id>`, register, enter the code; the URL is `/w/<some id>` (that shows not-found, which is fine).
  6. "resend countdown": click Resend; the button is disabled and shows a countdown.
- [ ] **Step 2: Run it and confirm the scenarios fail** (there's no `/verify-email` route yet).
- [ ] **Step 3: Build the page, the code input, the guard and the routing as described above.**
- [ ] **Step 4: Run it and confirm all 6 pass.** Also take screenshots in light and dark mode and look at them.
- [ ] **Step 5: Typecheck, lint and prettier; commit when asked.**

---

### Task 3: Roles, view-only mode and personal folding

**Needs backend:** §4 (`role` on `WorkspaceRead`, 403 `role_required`, viewer PATCH `{is_collapsed}` only, §3.3a).

**Files:**

- Create: `src/store/permissions.ts`, `src/features/workspace/use-can-edit.ts`
- Modify: `src/store/knowledge-store.ts`, plus every edit surface in the spec §2.5 table:
  - `workspace-canvas.tsx`, `topic-node.tsx`, `topic-node-parts.tsx`, `canvas-context-menu.tsx`, `canvas-toolbar.tsx`, `use-canvas-shortcuts.ts`;
  - `components/app/global-shortcuts.tsx`, `command-palette.tsx`;
  - `details/overview-tab.tsx`, `notes-tab.tsx`, `note-editor.tsx`, `resources-tab.tsx`;
  - `outline/outline-view.tsx`, `workspace/workspace-header.tsx`.
- Test: `<scratch>/collab-t3.ts` (logic) and `<scratch>/collab-t3.mjs` (Playwright)

**Interfaces:**

- Produces:
  - `export function canEdit(role: Role | null): boolean` (true only for owner and editor) in `permissions.ts`.
  - `export function viewerMayCommit(prev: KnowledgeData, next: KnowledgeData, workspaceId: ID): boolean` in `permissions.ts`. It is true when, within that workspace, the only differences are `workspaces[id].starred | archived | lastOpenedAt` and `topics[*].collapsed`; no record is added or removed.
  - `export function useCanEdit(workspaceId: ID | undefined): boolean` in `use-can-edit.ts`. It is a selector on `workspaces[id]?.role`.
- **The store guard.** `commit()` finds the workspace of the change: the workspace record that changed, or the `workspaceId` of changed topics, notes and so on. If that workspace's role is not editable and `viewerMayCommit` is false, it refuses the change with `toast("You can only view this workspace")` and returns.
  - `addTopic`, `deleteTopics`, `pasteTopics`, `duplicateTopic`, `addNote`, `addAttachment`, `addRelationship`, `addTagToTopic` check `canEdit` up front and return without changing anything. Where they must return an id, they return `""` or `null`, matching each signature's existing "nothing happened" value.

- [ ] **Step 1: Write the failing logic check `<scratch>/collab-t3.ts`:**

```ts
assert(
  canEdit("owner") && canEdit("editor") && !canEdit("viewer") && !canEdit(null)
) // "unknown role is view-only"
assert(viewerMayCommit(d, withStar(d, ws), ws))
assert(viewerMayCommit(d, withCollapsed(d, topicId, true), ws))
assert(!viewerMayCommit(d, withTitle(d, topicId, "x"), ws))
assert(!viewerMayCommit(d, withNewTopic(d, ws), ws))
assert(!viewerMayCommit(d, withCollapsedAndTitle(d, topicId), ws))
// store: viewer workspace → updateTopics changes nothing; setCollapsed works
```

- [ ] **Step 2: Run it and confirm it fails** (no `permissions.ts` yet).
- [ ] **Step 3: Write `permissions.ts`, the hook and the store guard.**
- [ ] **Step 4: Run the logic check and confirm it passes.**
- [ ] **Step 5: Gate every surface in spec §2.5 with `useCanEdit`.**
  - On the canvas: `nodesDraggable={canEdit}` and `nodesConnectable={canEdit}`. Hide the "+" buttons, the quick actions and the connect dot.
  - The context menu and the command palette drop their edit items.
  - The shortcuts hook ignores edit keys. `global-shortcuts.tsx` skips undo and redo while a view-only workspace is open.
  - The note editor sets `editable: false`; the details fields become read-only; resources hide their add and remove controls.
  - The outline stays foldable but nothing else is editable.
  - The header shows a "View only" badge next to Share, and its name, description and icon can't be edited.
- [ ] **Step 6: Write and run the Playwright check `<scratch>/collab-t3.mjs`.** Use the owner account plus a second, confirmed account added as a viewer. The script seeds this through the API: the owner invites (`POST /invites`), the link comes from the console email, and the second account accepts. This needs backend §5 running too; if it isn't yet, build Steps 1–5 now and run this step later.
  - "viewer has no edit controls": counts are 0 for "+" buttons, the quick-actions toolbar and the upload button; dragging a card leaves its position unchanged; Tab and Enter create nothing; the "View only" badge is visible.
  - "viewer can fold": collapse a branch and reload; it stays collapsed for the viewer and not for the owner.
  - "viewer can star".
  - "editor sees everything".
- [ ] **Step 7: Typecheck, lint and prettier; commit when asked.**

---

### Task 4: Workspace lists: "Shared with me"

**Needs backend:** §4.3 (`role`, `owner`, `member_count` in the list).

**Files:**

- Modify: `src/store/selectors.ts`, `src/pages/workspace-list-page.tsx`, `src/router.tsx`, `src/components/app/app-sidebar.tsx`, the workspace card component used by the list and dashboard, `src/pages/dashboard-page.tsx`
- Test: `<scratch>/collab-t4.mjs`

**Interfaces:**

- `useWorkspaceList()` returns:
  - `active`: only workspaces I own (`role === "owner"`), not archived;
  - `shared`: `role` is editor or viewer, not archived;
  - `starred` and `recent`: owned and shared mixed;
  - `archived`: both kinds.

  The loader is unchanged; it already loads everything, which the server now scopes to "all".

- `Filter` adds `"shared"`. Its route is `/shared`, with the sidebar item "Shared with me" (lucide `UsersIcon`) placed under My Workspaces. Empty state: "Nothing shared with you yet. When someone invites you, the workspace appears here."
- **Cards:**
  - Shared workspaces show "Shared by {owner.fullName}" and a small people icon.
  - My workspaces that have members show "{memberCount} members".
  - Shared rows in the sidebar's Recent and Starred show the same icon.

- [ ] **Step 1: Write the Playwright scenarios.** "My Workspaces excludes shared"; "Shared with me lists it with Shared by Aditya"; "starred shared appears in Starred".
- [ ] **Step 2: Run them and confirm they fail.**
- [ ] **Step 3: Build the selectors, route, sidebar and card changes.**
- [ ] **Step 4: Run them and confirm they pass,** with screenshots.
- [ ] **Step 5: Typecheck, lint and prettier; commit when asked.**

---

### Task 5: Share dialog, leaving, delete warning

**Needs backend:** §5.1–5.2.

**Files:**

- Create:
  - `src/features/members/members-store.ts`;
  - `src/features/members/members-api.ts`;
  - `src/features/workspace/share-dialog.tsx`, which replaces `share-popover.tsx` (delete the old file).
- Modify: `src/features/workspace/workspace-header.tsx`, `src/components/app/workspace-actions-menu.tsx`, `src/data/loaders.ts` (load members in `openWorkspace`)
- Test: `<scratch>/collab-t5.mjs`

**Interfaces:**

- Produces:
  - **`members-api.ts`:** `listMembers(wsId)`, `inviteMember(wsId, email, role)` (returns `InviteCreated`), `resendInvite(wsId, inviteId)`, `cancelInvite(wsId, inviteId)`, `changeRole(wsId, userId, role)`, `removeMember(wsId, userId)`, `leaveWorkspace(wsId)` (this calls `removeMember` with my own id).
  - **`members-store.ts`:** `useMembers(wsId) → { members, invites, limit, status }`, `loadMembers(wsId)`, and `inviteLinks: Map<inviteId, url>`. The map is in memory only and holds the `invite_url` from create or resend responses, so "Copy invite link" works for the rest of the session.
- **Behaviour:** per spec §2.3, including the sketch, the error messages for `workspace_full`, `already_member` and 429, and the read-only list plus "Leave workspace" for non-owners.
  - Every action reloads the members list and then the workspace record, which updates `memberCount`.
- **Leaving:** the actions menu shows "Leave workspace" instead of "Delete" for non-owners. Confirm with "Leave “{name}”? You'll lose access until you're invited again." After leaving, remove the workspace from the store and navigate to `/shared`.
- **Delete warning:** for an owner whose workspace has other members, the delete confirm description becomes "This deletes it for {names} too. …".

- [ ] **Step 1: Write the Playwright scenarios:**
  1. "invite shows pending with expiry".
  2. "copy link copies an /invite/ URL": read the clipboard through `page.evaluate(navigator.clipboard.readText)` with permission granted.
  3. "full at limit disables Invite": the owner, plus 1 member, plus 1 pending invite makes 3.
  4. "change role updates the row".
  5. "remove member".
  6. "viewer sees read-only list + Leave".
  7. "leave removes it from Shared with me".
  8. "delete warning names members".
- [ ] **Step 2: Run them and confirm they fail.**
- [ ] **Step 3: Build the store, the API, the dialog and the menu changes.**
- [ ] **Step 4: Run them and confirm they pass,** with screenshots of the owner's and a viewer's dialog.
- [ ] **Step 5: Typecheck, lint and prettier; commit when asked.**

---

### Task 6: Invite page

**Needs backend:** §5.3 (and §7.3 for new accounts).

**Files:**

- Create: `src/pages/invite-page.tsx`
- Modify: `src/router.tsx` (public route `/invite/:token`, outside both guards), `src/pages/login-page.tsx` and `src/pages/register-page.tsx` (lock the email field when `?invite=1` is present)
- Test: `<scratch>/collab-t6.mjs`

**Interfaces:**

- Consumes: `GET /v1/invites/{token}` (no auth: pass `auth: false` to `request`) and `POST /v1/invites/{token}/accept`.
- **States:** exactly the spec §2.4 table.
  - The sign-in and create-account buttons link to `/login?invite=1&email=<email>&next=/invite/<token>` and the `/register` equivalent.
  - Back on the page, signed in with the matching email, it accepts automatically once and navigates to `/w/<workspace id>` with `toast.success("You joined “{name}”")`.
  - If the email doesn't match, it does not accept; it shows the mismatch state with "Sign out and switch".
  - `invite_expired`, `invite_revoked` and `workspace_full` from accept show the same messages as the preview states.

- [ ] **Step 1: Write the Playwright scenarios.** Read the link from the backend's console email.
  1. "signed-out invitee with an account → sign in → joined".
  2. "new invitee → register (email locked) → code → joined".
  3. "wrong account → mismatch, no join".
  4. "expired invite → message".
  5. "already a member → Open workspace".
- [ ] **Step 2: Run them and confirm they fail.**
- [ ] **Step 3: Build the page and the locked-email handling.**
- [ ] **Step 4: Run them and confirm they pass.**
- [ ] **Step 5: Typecheck, lint and prettier; commit when asked.**

---

### Task 7: "Last edited by" and losing access

**Needs backend:** §3.4 (`updated_by`) and §4.1 (`role_required`).

**Files:**

- Create: `src/features/members/person-name.ts`
- Modify: `src/features/details/overview-tab.tsx`, `src/features/details/notes-tab.tsx`, `src/data/sync-wiring.ts`, `src/data/loaders.ts`
- Test: `<scratch>/collab-t7.mjs`

**Interfaces:**

- Produces:
  - `export function personName(wsId: ID, userId: ID | null): string | null`. It returns "you" for me, the member's name, "a former member" for an unknown id, and null for null.
  - `export function refreshWorkspaceRecord(wsId: ID): Promise<void>` in `loaders.ts`. It calls `GET /v1/workspaces/{id}`, then `upsertWorkspace`. A 404 calls `lostAccess(wsId)`.
  - `export function lostAccess(wsId: ID): void`. If that workspace is open, it navigates to `/`, shows `toast("You no longer have access to “{name}”")`, removes the workspace from the store and drops its queued ops (a new `dropWorkspaceOps(wsId)` in `queue.ts`).
- **Display:** Overview shows "Edited by {name} · {relative time}" under the details when `updatedBy` is set; "you" renders as "Edited by you · …". Each note's header shows the same.
- **`onOpRejected`:**
  - `role_required` → `refreshWorkspaceRecord`, which switches the screen to view-only, plus `toast("You can only view this workspace")`. Show it once per workspace per 10 s.
  - 404 on any op whose workspace is open → `refreshWorkspaceRecord`, which turns into `lostAccess` if the workspace is really gone.

- [ ] **Step 1: Write the Playwright scenarios:**
  1. "edited by shows the other member's name".
  2. "downgrade with a pending change": go offline in the editor's tab, edit a title, have the owner change the role to viewer, go back online. Expect the toast, the "View only" badge, the old title restored, and no retry loop (count requests for 5 s).
  3. "removed while open → kicked to / with toast".
- [ ] **Step 2: Run them and confirm they fail.**
- [ ] **Step 3: Build the helpers and wiring.**
- [ ] **Step 4: Run them and confirm they pass.**
- [ ] **Step 5: Typecheck, lint and prettier; commit when asked.**

---

### Task 8: Note versions and conflicts

**Needs backend:** §3.4a (`version`, `base_version`, 409 `note_conflict`).

**Files:**

- Create: `src/features/details/note-conflicts.ts`, `src/features/details/note-conflict-banner.tsx`
- Modify: `src/sync/queue.ts`, `src/sync/changes.ts`, `src/data/sync-wiring.ts`, `src/store/knowledge-store.ts`, `src/features/details/note-editor.tsx`
- Test: `<scratch>/collab-t8.ts` (logic) and `<scratch>/collab-t8.mjs` (Playwright)

**Interfaces:**

- Produces:
  - **`queue.ts`:** `export function setBeforeSend(fn: (op: Op) => Op): void`, applied to each op immediately before it is sent. It is needed because `base_version` must be the version **at send time**: an op enqueued before the previous note save returned would otherwise carry a stale version and conflict with itself.
  - **`knowledge-store`:** `setNoteVersion(id: ID, version: number)` and `replaceNoteSilently(note: Note)`. Neither sends anything nor records undo.
  - **`note-conflicts.ts`:** a zustand store `useNoteConflicts` of the form `{ [noteId]: { mine: { title: string; content: JSONContent }, theirs: NoteRead } }`, with `resolve(noteId, "theirs" | "mine")`.
- **Wiring:**
  - Note PATCHes from `changes.ts` are tagged `{ noteId }`, a new optional `Op.meta`.
  - `beforeSend` sets `body.base_version = store.notes[noteId].version`.
  - `onOpResult` for those ops calls `setNoteVersion(noteId, result.version)`.
  - `onOpRejected` with `note_conflict` records the conflict, taking `mine` from the store and `theirs` from `error.data.note`. It does **not** reload the workspace for that op.
- **Resolving:**
  - "Use theirs" → `replaceNoteSilently(fromApi.note(theirs))` and clear the conflict.
  - "Keep mine" → `replaceNoteSilently(theirs)`, then `updateNote(id, mine)`, which produces a normal PATCH based on their version. Then clear the conflict.
  - "Copy my text" → `navigator.clipboard.writeText(plain text of mine)`.
- **Banner text:**
  - "{name} changed this note while you were editing", with `name = personName(wsId, theirs.updated_by)`;
  - when that's "you": "You changed this note in another tab".
  - While a conflict is shown, the editor shows **my** text and stays editable; any further typing updates `mine`.

- [ ] **Step 1: Write the failing logic check `<scratch>/collab-t8.ts`:**

```ts
// "base_version at send time": enqueue two content saves; the first returns version 5;
// the second, when sent, carries base_version 5 (not the version at enqueue time).
// "conflict keeps my text": a rejected op with note_conflict → useNoteConflicts has mine === store content;
// store content unchanged; no reloadWorkspace call.
// "keep mine": resolve("mine") → one PATCH with base_version === theirs.version and content === mine.
```

Stub `request` with an esbuild alias to a fake client that records calls.

- [ ] **Step 2: Run it and confirm it fails.**
- [ ] **Step 3: Build the hook, the store actions, the conflict store and the banner.**
- [ ] **Step 4: Run it and confirm it passes.**
- [ ] **Step 5: Write and run the Playwright scenarios:**
  - "two members, same note, both typing offline then online": the second sees the banner with the first's name, and "Keep mine" wins after a reload.
  - "self conflict": the same person in two tabs sees "You changed this note in another tab".
- [ ] **Step 6: Typecheck, lint and prettier; commit when asked.**

---

## After phase 1

Before phase 2 (live updates), write a separate plan from spec §3 once backend §6 is running.
