# Create the account only after the sign-up code is confirmed

Date: 2026-12-11. Repos: `backend/` (FastAPI) and `web-UI/` (React).

## Why

Today `POST /auth/register` creates the account (and its sample workspace)
at once; the emailed 6-digit code only marks it confirmed. Someone who signs
up and never enters the code leaves an unused, unconfirmed account behind
until maintenance deletes it after 7 days. The account should exist only once
the code has been accepted. The person asked for this for sign-up only; sign
in, invites and everything else behave as before. Existing unconfirmed
accounts were already removed by hand.

## Goals

- Signing up stores a **pending sign-up**, not an account. Entering the right
  code creates the account, confirmed, and signs the person in.
- An abandoned sign-up leaves no account, no workspace, no session.
- Same protections as today: 6-digit code stored only as an HMAC, 15-minute
  codes, 5 wrong tries per code, resend at most once a minute and 5 codes an
  hour per email, the per-IP sign-up limit (10 an hour).
- Invites keep working: a new invitee signs up from the invite link, enters
  the code, and lands back on the invite (the `next` link survives).

## Non-goals

- No change to sign-in for existing accounts, password rules, tokens,
  sessions or invites (beyond the redirect after the code).
- No "change email" or "forgot password" flows.

## Anti-goals (a failure even if it technically works)

- Anyone other than the person who signed up being able to guess codes for,
  resend codes to, or learn about a pending sign-up through its ticket.
- A person being locked out of their own address for more than an hour
  (someone else signing up first with it must not block them).
- Losing the invite the person came from.

## Approaches considered

- **A. Identify the pending sign-up by email.** Simple; the code screen works
  from anywhere the email is known. But anyone knowing a pending email could
  burn the person's code with 5 wrong guesses or trigger code emails.
- **B. A private sign-up ticket (chosen by the person).** Sign-up returns a
  random ticket that only that browser holds; confirming and resending need
  it. Nobody else can touch or detect the pending sign-up. Cost: the code
  screen only works in the browser that signed up; signing in with the same
  email and password gives the ticket back (covers a closed tab).
- C. Everything in a signed token held by the browser, no table. Dropped:
  counting wrong tries still needs server state, and the password hash would
  leave the server.

## Design

### Backend

**Table `pending_signups`** (new; Alembic migration):

| column            | notes                                                                                  |
| ----------------- | -------------------------------------------------------------------------------------- |
| `id`              | UUID primary key                                                                       |
| `email`           | normalised as today; **unique** (one pending sign-up per email)                        |
| `full_name`       |                                                                                        |
| `password_hash`   | hashed exactly as accounts are                                                         |
| `ticket_hash`     | SHA-256 of the ticket; unique. The ticket itself is never stored                       |
| `code_hash`       | HMAC of the code, as today (keyed with the pending `id`)                               |
| `code_expires_at` | now + `EMAIL_CODE_EXPIRE_MINUTES` (15)                                                 |
| `attempts`        | wrong tries on the current code                                                        |
| `code_sent_at`    | for the once-a-minute resend rule                                                      |
| `expires_at`      | now + `PENDING_SIGNUP_HOURS` (new setting, default 24) from the last sign-up or resend |
| `created_at`      |                                                                                        |

The ticket is 32 random bytes, URL-safe base64, as refresh tokens are made.

**Endpoints** (all without a bearer token):

- `POST /auth/register` `{email, password, full_name}` → **`202`**
  `{signup_ticket, email, resend_in}`. Per-IP limit first, as today. An existing account
  with that email → `409` as today. An existing pending sign-up for that email
  is **updated in place** (same row and id; new name, password and ticket, so
  the old ticket stops working; a new code emailed), so nobody can block the
  address's owner by signing up first. The 5-codes-an-hour limit per email
  still applies across replacements; when it's reached the pending sign-up is
  still updated but no new code is made or sent, and **the code already sent
  stays valid** (its expiry and wrong-try count unchanged). The response
  always carries `resend_in` (seconds until "Resend" is allowed: up to 60
  after a code went out, or until the hour's budget frees up when it didn't),
  and the code screen starts its countdown from it.
- `POST /auth/register/confirm` `{signup_ticket, code}` → **`201`** with the
  usual `TokenResponse` (signed in). Creates the user with
  `email_verified_at = now`, the sample workspace (when
  `SAMPLE_DATA_ON_REGISTER`), the login session, and deletes the pending row,
  in one transaction. Errors:
  - unknown or expired ticket → `400`, `data.code = "signup_expired"`
    ("This sign-up has expired. Please sign up again.");
  - wrong code → `422` on field `code` ("That code isn't right"), counting a
    try; the 5th wrong try → `400 code_spent`;
  - code past its 15 minutes → `400 code_expired`;
  - an account with that email appeared meanwhile → `409`.
- `POST /auth/register/resend` `{signup_ticket}` → `204`. Same rules as
  today's resend: `429` with `Retry-After` within a minute of the last code,
  at most 5 codes an hour per email. Pushes `expires_at` out again. Unknown or
  expired ticket → `400 signup_expired`.
- `POST /auth/login`: when there is **no account** for the email but a
  pending sign-up whose password matches, answer `403` with
  `data.code = "signup_pending"`, `data.signup_ticket` (a **new** ticket; the
  old one stops working) and `data.email`. A wrong password is an ordinary
  failed login (`401`, counted), so this reveals nothing to someone without
  the password. No code is sent by this; the code screen offers "Resend"
  (the response carries `resend_in` too).

**Removed** (dead once every account is confirmed at creation):

- `POST /auth/verify-email`, `POST /auth/verify-email/resend`,
  `UnverifiedUser`, the `403 email_unverified` refusal in `CurrentUser` and in
  the live socket's auth, the `email_verification_codes` table, and the
  maintenance purge of unconfirmed accounts (replaced by a purge of pending
  sign-ups past `expires_at`). `UNVERIFIED_ACCOUNT_DAYS` goes.
- `users.email_verified_at` and `UserRead.email_verified` **stay** (set at
  creation; always true for new accounts).
- The migration drops `email_verification_codes` and **deletes any account
  whose email was never confirmed** (with what hangs off it, as the purge
  does today). None exist now; this only makes sure no account is left that
  could no longer be confirmed.

**Docs** in `backend/docs/` (Frontend_Auth_Integration, Frontend_API
Integration, Backend_Architecture_Blueprint, Operations, Collaboration_Design)
are updated to the new flow.

### Web app

- **Register page:** on `202`, keep `{ticket, email}` and the resend time
  from `resend_in` in
  `sessionStorage` (`flowfolio:signup`) and go to `/verify-email` with the
  page's `next` (and the invite's) carried over. No sign-in attempt.
- **Code screen (`/verify-email`):** now a public page (inside
  `RedirectIfAuthenticated`). No ticket in this tab → go to `/register`.
  Shows "We sent a code to {email}", the 6-digit input, Resend with the
  one-minute countdown, and "Use a different email" (back to `/register`, the
  ticket forgotten). Right code → store the tokens (the normal sign-in path),
  forget the ticket, go to `next`. `signup_expired` → "This sign-up has
  expired. Please sign up again." with a button to `/register` (email kept).
  Wrong / expired / spent codes behave as today.
- **Login page:** `403 signup_pending` → keep the returned ticket and go to
  the code screen with "Finish signing up: enter the code we sent to
  {email}." (`next` kept).
- **Removed:** `RequireVerified`, the `email_unverified` handling (API client
  hook, auth store, the save queue's branch), the invite page's redirect for
  unconfirmed accounts. The invite flow works through `next`.

## Accepted risk (decided by the person)

Anyone can sign up with someone else's email. They can never confirm it (the
code goes to the owner), but each attempt replaces the pending sign-up (the
owner's open code screen stops working), emails the owner a code, and uses one
of the address's 5 codes for the hour. Repeated, the owner may get no new code
for up to an hour. Today's flow has the same exposure. Accepted: it is bounded
to an hour and slowed by the per-IP sign-up limit; the alternatives are worse
("first sign-up wins" lets a stranger hold the address for a day; keeping the
owner's ticket alive would let the stranger's password become the account's).

## Testing

- Backend pytest: rewrite `tests/test_email_confirmation.py` as
  `tests/test_signup.py` — pending sign-up creates no user; right code creates
  the confirmed user, its sample workspace and a session; wrong code / 5 tries
  / expired code / expired sign-up; resend limits; re-registering replaces the
  pending sign-up and kills the old ticket; the accepted risk above (a
  sixth re-registration in an hour sends no code, the code already sent still
  confirms, `resend_in` gives the wait); register over an existing account
  → 409; login with a pending sign-up (right password → ticket, wrong → 401);
  maintenance purges expired pending sign-ups; the migration (drops the codes
  table, removes unconfirmed users). Update `conftest.py` fixtures
  (`register`, `auth_headers`) and every test that used `confirm_email`,
  `email_unverified` or the old endpoints (`test_permissions`, `test_live`,
  `test_members`, `test_users`, `test_auth`, `test_migrations`).
- Web app: the browser checks for sign-up (`t2-verify`) and invites
  (`t6-invite`) rewritten to the new flow, plus: closed tab → sign in →
  code screen → confirmed; expired ticket message; nothing created before the
  code (checked through the API).

## Calls I made (the person can overrule)

- Pending sign-ups last 24 h from the last sign-up or resend
  (`PENDING_SIGNUP_HOURS`), then are purged.
- Sign-up answers `202` with the ticket; confirming answers `201` and signs in.
- Signing in with a pending sign-up issues a new ticket (the old tab's stops
  working) and doesn't send a code by itself.
- The old "unconfirmed account" machinery is removed rather than kept as a
  safety net, and the migration deletes any unconfirmed account left.
- The code screen keeps its URL `/verify-email`.
- Re-registering updates the pending row in place; when the hour's code
  budget is used up, the code already in the inbox keeps working, and
  `resend_in` tells the code screen how long to wait.

## Left to the builder

Names of service methods and schemas, the migration's exact SQL, how the
ticket is passed into the code screen's state, copy beyond the strings above.
