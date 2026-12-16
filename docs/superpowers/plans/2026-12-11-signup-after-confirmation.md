# Account Created Only After the Sign-up Code Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Signing up stores a pending sign-up behind a private ticket; only the right emailed code creates the (confirmed) account and signs the person in.

**Architecture:** The backend gets a `pending_signups` table and three ticket-based endpoints (`register` → 202 with a ticket, `register/confirm` → 201 with tokens, `register/resend`), and login answers `403 signup_pending` with a fresh ticket for a pending sign-up. Every "unconfirmed account" path is then removed. The web app keeps the ticket in `sessionStorage`, makes the code screen a public page, and drops its unconfirmed-account handling.

**Tech Stack:** Backend: FastAPI, SQLModel, Alembic, PostgreSQL, pytest (`uv run pytest`). Web: React 19, TypeScript, React Router, Vite; checks are scratch scripts (esbuild logic checks, Playwright) as in the collaboration plans.

**Spec:** `docs/superpowers/specs/2026-12-11-signup-after-confirmation-design.md` (web-UI repo).

## Global Constraints

- Code: 6 digits, stored only as `hash_code(pending.id, code)`; valid `EMAIL_CODE_EXPIRE_MINUTES` (15); `MAX_CODE_ATTEMPTS` = 5 wrong tries; resend at most once a minute (`CODE_RESEND_INTERVAL` 60 s) and `MAX_CODES_PER_HOUR` = 5 per email (counted in `auth_attempts` kind `email_code`, as today).
- Ticket: `new_url_token()`; only `hash_token(ticket)` is stored.
- Pending sign-up lifetime: `PENDING_SIGNUP_HOURS` (new setting, default 24) from the last register or resend.
- Per-IP sign-up limit unchanged: `REGISTER_MAX_PER_IP_PER_HOUR` (10), checked first, every attempt counted.
- Error codes (`data.code`): `signup_expired`, `code_expired`, `code_spent`, `signup_pending`. Wrong code: `422` on field `code`.
- Copy:
  - "This sign-up has expired. Please sign up again."
  - "That code isn't right" (backend field error, unchanged).
  - Code screen: "We sent a 6-digit code to {email}."
  - After sign-in finds a pending sign-up: "Finish signing up: enter the code we sent to {email}."
- `users.email_verified_at` and `UserRead.email_verified` stay (set at creation).
- Accepted risk (spec): a stranger re-registering an email replaces its pending sign-up; bounded to an hour by the code budget. Tested as documented behaviour, not prevented.
- No commits in either repo until the person asks. The backend's other work is committed; touch only what this plan names.
- Never read `backend/.env`.

## Review Focus

1. **Two confirms with the same ticket at once** (double click, two tabs): exactly one account; the other gets `400 signup_expired`. Test: Task 1, "concurrent confirms create one account".
2. **Email written differently** (case, spaces) for register over an existing account or a pending one: normalised exactly as accounts are, so `409` / replace still apply. Test: Task 1, "register normalises the email".
3. **An account for the email appears between register and confirm** (another tab finished first): confirm answers `409`, deletes the pending row, creates nothing. Test: Task 1, "confirm after the email got an account".
4. **The code screen opened without a ticket** (new tab, after confirming, after "Use a different email"): goes to `/register`, never shows a dead form. Test: Task 3, "no ticket → register".
5. **Signing in while a pending sign-up exists, with the wrong password**: an ordinary `401` that counts toward the login limit, revealing nothing. Test: Task 1, "login with a pending sign-up and a wrong password".

---

### Task 1: Backend — pending sign-ups

**Files:**

- Modify: `backend/app/modules/auth/model.py` (add `PendingSignup`), `backend/app/modules/auth/v1/schema.py`, `backend/app/modules/auth/v1/service.py`, `backend/app/modules/auth/v1/router.py`, `backend/app/core/config.py` (`PENDING_SIGNUP_HOURS`), `backend/deploy/api.env.example`, `backend/tests/conftest.py`
- Create: `backend/alembic/versions/<generated>_pending_signups.py`, `backend/tests/test_signup.py`

**Interfaces (produces):**

- `PendingSignup` table `pending_signups`: `id: UUID pk`, `email: str unique`, `full_name`, `password_hash`, `ticket_hash: str unique`, `code_hash`, `code_expires_at`, `attempts: int = 0`, `code_sent_at`, `expires_at`, `created_at`.
- Schemas: `SignupStarted {signup_ticket: str, email: str, resend_in: int}`; `ConfirmSignupRequest {signup_ticket: str (min 1), code: str (^[0-9]{6}$)}`; `ResendSignupRequest {signup_ticket: str}`.
- `AuthService.start_signup(data: RegisterRequest, client_ip) -> SignupStarted`; `confirm_signup(ticket, code) -> TokenResponse`; `resend_signup_code(ticket) -> None`; `login` raises `ForbiddenError(..., data={"code": "signup_pending", "signup_ticket", "email", "resend_in"})`.
- Routes: `POST /auth/register` → 202 `SignupStarted`; `POST /auth/register/confirm` → 201 `TokenResponse`; `POST /auth/register/resend` → 204. All unauthenticated.
- Test fixtures: `register(...)` keeps its signature and still returns the `UserRead` JSON of a **confirmed** account (it registers, reads the code from `email.console_messages`, confirms, then `GET /users/me`). New `start_signup(...)` returns the raw 202 JSON. `last_code(to)` moves into `conftest.py`.

- [ ] **Step 1: Write `tests/test_signup.py`** (each test's assertions, exact values):
  - `test_register_creates_no_account`: 202; body has `signup_ticket`, `email == "ada@example.com"`, `resend_in == 60`; no `User` row; one `PendingSignup`; a code email went out.
  - `test_ticket_and_code_stored_only_as_hashes`: `ticket_hash == hash_token(ticket)`, `code_hash == hash_code(pending.id, code)`; the ticket and code appear in no column.
  - `test_right_code_creates_the_account_and_signs_in`: confirm → 201 with `access_token`, `refresh_token`; `GET /users/me` with it → `email_verified is True`, `full_name == "Ada Lovelace"`; the pending row is gone; the sample workspace exists when `SAMPLE_DATA_ON_REGISTER`; logging in with the password works.
  - `test_wrong_code_then_spent_after_five_tries`: 4 × 422 (`field code`), 5th → 400 `code_spent`, then the right code → 400 `code_spent`.
  - `test_expired_code`: `code_expires_at` in the past → 400 `code_expired`.
  - `test_unknown_or_expired_ticket`: random ticket → 400 `signup_expired`; `expires_at` in the past → 400 `signup_expired`.
  - `test_resend_waits_a_minute_and_replaces_the_code`: resend at once → 429 with `Retry-After`; after moving `code_sent_at` back 61 s → 204, the old code → 422, the new one confirms; `expires_at` moved out.
  - `test_resend_at_most_five_codes_an_hour`: the 6th code in an hour → 429.
  - `test_reregistering_replaces_the_pending_signup`: register twice (second with name "Ada B" and another password) → same row id; the first ticket → 400 `signup_expired`; confirming with the second ticket creates "Ada B" with the second password.
  - `test_accepted_risk_reregistering_after_the_code_budget`: 5 registrations of one email in an hour send 5 codes; the 6th → 202 with `resend_in > 60`, no new email, and the 5th code still confirms with the 6th ticket.
  - `test_register_over_an_existing_account`: 409, no pending row.
  - `test_register_normalises_the_email`: `" Ada@Example.com "` over an existing `ada@example.com` → 409; over a pending one → replaces it (one row).
  - `test_confirm_after_the_email_got_an_account`: create the account another way between register and confirm → 409; the pending row is gone.
  - `test_concurrent_confirms_create_one_account`: two threads confirm the same ticket → one 201, one 400 `signup_expired`; exactly one `User`.
  - `test_login_with_a_pending_signup`: right password → 403 `signup_pending` with a new `signup_ticket` (the old one → `signup_expired`), `email`, `resend_in`; no session created.
  - `test_login_with_a_pending_signup_and_a_wrong_password`: 401 "Incorrect email or password"; a login-failure attempt recorded.
  - `test_per_ip_signup_limit_still_applies`: the 11th register from one IP in an hour → 429.
- [ ] **Step 2: Run** `cd backend && uv run pytest tests/test_signup.py -q`. Expected: FAIL (no `PendingSignup`, register returns 201).
- [ ] **Step 3: Implement** the model, settings, schemas, service methods and routes.
  - `start_signup`: per-IP limit as today; `409` if `users.get_by_email`; lock `email_code:{email}` (`attempts.lock`) so registrations of one email run one after another; upsert the pending row (update in place); new ticket always; new code only if `_send_code`-style budget allows, else keep the current code; `resend_in` = seconds until `code_sent_at + 60 s`, or until the hour's oldest `email_code` attempt ages out when the budget is used.
  - `confirm_signup`: `SELECT … FOR UPDATE` the row by `ticket_hash`; missing or `expires_at <= now` → `signup_expired`; then the code rules as in today's `verify_email`; on success create `User(email_verified_at=now)`, sample workspaces, an `AuthSession` and tokens via `_issue_tokens`, delete the row, commit once. `IntegrityError` on the user insert → delete the row, `409`.
  - `login`: when `get_by_email` is `None`, look up a pending row by email; if the password verifies, replace its `ticket_hash` and raise `signup_pending`; otherwise the existing burn-and-record path.
  - Migration: create `pending_signups` only (removals are Task 2). `tests/test_migrations.py::test_models_and_migrations_are_in_sync` must pass.
  - `conftest.py`: the `register` and `start_signup` fixtures as in Interfaces; `confirm_email` and `auth_headers` keep working for now (Task 2 removes `confirm_email`).
- [ ] **Step 4: Run** `uv run pytest tests/test_signup.py -q`. Expected: all pass.
- [ ] **Step 5: Run** `uv run pytest -q`. Expected: everything passes except tests that exercise the old unconfirmed-account flow (`test_email_confirmation.py`, the unconfirmed walk in `test_permissions.py`, and any other test that registers and expects an unconfirmed account). List each failing test by name in the ledger; Task 2 removes or rewrites them. No other failure is acceptable.

### Task 2: Backend — remove the unconfirmed-account machinery, update the docs

**Files:**

- Modify: `backend/app/modules/auth/v1/router.py`, `service.py`, `dependency.py`, `backend/app/modules/auth/model.py`, `backend/app/modules/user/v1/router.py`, `backend/app/modules/live/hub.py`, `backend/app/maintenance.py`, `backend/app/core/config.py`, `backend/deploy/api.env.example`, tests (`conftest.py`, `test_permissions.py`, `test_live.py`, `test_members.py`, `test_users.py`, `test_auth.py`, `test_migrations.py`), docs (`Frontend_Auth_Integration.md`, `Frontend_API_Integration.md`, `Backend_Architecture_Blueprint.md`, `Operations.md`, `Collaboration_Design.md`)
- Create: `backend/alembic/versions/<generated>_drop_unconfirmed_accounts.py`
- Delete: `backend/tests/test_email_confirmation.py`

**Interfaces:**

- Consumes: Task 1's endpoints and fixtures.
- Produces: no `UnverifiedUser`, `get_current_user_unverified`, `require_verified`, `EMAIL_UNVERIFIED`, `/auth/verify-email*`, `EmailVerificationCode`, `UNVERIFIED_ACCOUNT_DAYS`, `purge_unconfirmed_accounts`. New `purge_pending_signups(session) -> {"pending_signups": n}` (rows with `expires_at < now`), run by `app.maintenance` in its place. `GET /users/me` uses `CurrentUser`.

- [ ] **Step 1: Write the failing tests:**
  - `tests/test_signup.py::test_old_confirmation_endpoints_are_gone`: `POST /auth/verify-email` and `/auth/verify-email/resend` → 404 (or 405).
  - `tests/test_signup.py::test_maintenance_purges_expired_pending_signups`: one row expired, one not → `purge_pending_signups(...) == {"pending_signups": 1}`.
  - `tests/test_migrations.py::test_unconfirmed_accounts_migration`: at the previous head insert a confirmed and an unconfirmed user (plus a code row); upgrade → only the confirmed user remains and `email_verification_codes` doesn't exist; downgrade recreates the table.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the removals and the migration (drop `email_verification_codes`; `DELETE FROM users WHERE email_verified_at IS NULL`, cascading as the old purge did; downgrade recreates the empty table). Remove `confirm_email` and the unconfirmed walk in `test_permissions.py`; rewrite any test that registered an unconfirmed account to use `start_signup` or the confirmed `register`. Delete `test_email_confirmation.py` (its cases live in `test_signup.py`). Update the docs: the new endpoints, the 202 / 201 bodies, `signup_pending`, the removed `email_unverified`, the maintenance line, the accepted risk; `api.env.example` gets `# PENDING_SIGNUP_HOURS=24` instead of `UNVERIFIED_ACCOUNT_DAYS`.
- [ ] **Step 4: Run** `uv run pytest -q`. Expected: all pass. Also `grep -rn "email_unverified\|verify-email\|UnverifiedUser\|UNVERIFIED_ACCOUNT_DAYS\|EmailVerificationCode" app tests deploy docs` → only intended mentions (a doc note that `email_unverified` no longer exists).
- [ ] **Step 5: Apply to the dev database:** `uv run alembic upgrade head`. Expected: upgrades without error; the running dev server keeps serving (it auto-reloads).

### Task 3: Web app — the new sign-up flow

**Files:**

- Modify: `web-UI/src/features/auth/auth-api.ts`, `web-UI/src/features/auth/code-sent.ts` (deleted; replaced by `web-UI/src/features/auth/pending-signup.ts`), `web-UI/src/pages/register-page.tsx`, `web-UI/src/pages/verify-email-page.tsx`, `web-UI/src/pages/login-page.tsx`, `web-UI/src/router.tsx`, `web-UI/src/features/auth/guards.tsx`, `web-UI/src/features/auth/auth-store.ts`, `web-UI/src/lib/api/client.ts`, `web-UI/src/sync/queue.ts`, `web-UI/src/data/sync-wiring.ts`, `web-UI/src/pages/invite-page.tsx`, `web-UI/src/lib/api/types.ts`
- Test (scratch): `<scratch>/shot/login.mjs` (helpers), `<scratch>/shot/t2-verify.mjs` (rewritten), `<scratch>/shot/s1-signup.mjs` (new), `<scratch>/shot/t6-invite.mjs`, `<scratch>/collab/signup-store.ts` (logic check)

**Interfaces:**

- Consumes: Task 1's endpoints and bodies.
- Produces:
  - `authApi.register(input) -> Promise<{signup_ticket, email, resend_in}>`, `authApi.confirmSignup(ticket, code) -> Promise<TokenResponse>`, `authApi.resendSignupCode(ticket) -> Promise<void>`; `verifyEmail` and `resendCode` removed.
  - `pending-signup.ts`: `savePendingSignup({ticket, email, resendAt})`, `pendingSignup(): {ticket, email, resendAt} | null`, `forgetPendingSignup()`, `resendWait(): number` (seconds until `resendAt`), all on `sessionStorage` key `flowfolio:signup`.
  - `/verify-email` sits under `RedirectIfAuthenticated` next to `/login` and `/register`; `RequireVerified` removed.

- [ ] **Step 1: Write the checks:**
  - `signup-store.ts` (logic): save → read back; `resendWait()` counts down from `resend_in`; forget → `null`.
  - `t2-verify.mjs` (rewrite): register → on the code screen with "We sent a 6-digit code to {email}."; nothing exists yet (`POST /auth/login` → 403 `signup_pending`); wrong code → "That code isn't right"; Resend shows the countdown; right code → signed in at `/`; reload of `/verify-email` afterwards → `/`.
  - `s1-signup.mjs` (new): "closed tab → sign in → code screen": register in context A, close it; in context B sign in with the same email and password → code screen with "Finish signing up: enter the code we sent to {email}."; Resend, read the new code, confirm → signed in. "no ticket → register": fresh tab at `/verify-email` → `/register`. "expired sign-up": confirm after expiring the row (backend helper) → "This sign-up has expired. Please sign up again." with a button to `/register` keeping the email. "use a different email" → `/register`, ticket gone.
  - `t6-invite.mjs`: "new invitee → register (email locked) → code → joined" still passes through the new code screen.
  - Update `login.mjs` helpers (`newAccount`, `confirmAccount`) to register → confirm with the ticket.
- [ ] **Step 2: Run** them against the dev servers. Expected: FAIL (old flow).
- [ ] **Step 3: Implement.** Register page: on 202 save the pending sign-up and go to `/verify-email` keeping `next` (and the invite query); 409/422/429 as today. Code screen: no pending sign-up → `<Navigate to="/register">`; confirm → `completeSignIn(tokens)`, forget the pending sign-up, go to `next`; `signup_expired` → the expired message and button; wrong/expired/spent codes as today; Resend uses the ticket and `Retry-After`; "Use a different email" forgets it and goes to `/register`. Login page: 403 with `data.code === "signup_pending"` → save its ticket/email/resend_in, go to `/verify-email` with `next` and show the "Finish signing up…" line; other 403s stay "This account is disabled." Remove `RequireVerified`, `onEmailUnverified` and its listener, the queue's `email_unverified` branch, the invite page's unconfirmed redirect; `sync-wiring` starts for any authenticated user.
- [ ] **Step 4: Run** the checks. Expected: all pass. Then the full web suite (`<scratch>/collab/p2-all.sh`, with the sign-up checks), `npx tsc -p tsconfig.app.json --noEmit`, `npx eslint src`, `npx prettier --check src docs/superpowers`. Expected: all green. Mind the dev backend's 10 sign-ups an hour: reuse pooled accounts wherever a check doesn't test sign-up itself.
