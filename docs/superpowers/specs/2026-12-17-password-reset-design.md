# Password reset by emailed link

Date: 2026-12-17. Repos: `backend/` (FastAPI) and `web-UI/` (React).
Approved in conversation on 2026-12-17.

## Why

Someone who forgets their password has no way back into their account.

## Goals

- From the sign-in page, ask for a link by email, open it on any device, set a
  new password, and sign in with it.
- The forgot-password page never reveals whether an address has an account.
- Whoever was signed in before the reset is signed out everywhere.

## Non-goals

Changing the password from Settings, changing the email, two-step sign-in.
The invite someone came from is kept up to the email, not through it (they
reopen the invite email after resetting).

## Anti-goals

- Anyone taking over an account by guessing, or keeping access after a reset.
- Someone being able to stop the owner from resetting (by asking for links in
  their name).

## Approaches

- **A. Emailed link with a 256-bit token (chosen).** Can't be guessed; works on
  any device; same mechanism as invite links.
- B. A 6-digit code, as at sign-up. Same look, but a code can be guessed over
  many requests, and here a lucky guess takes over an account. Tied to the
  browser that asked.

## Design

**Table `password_resets`:** `id`, `user_id` (cascade), `token_hash` (SHA-256,
unique), `expires_at`, `created_at`. The token itself is only in the email (so
also in its `email_outbox` row, like invite links, where it is useless once used
or expired).

**`POST /auth/forgot-password`** `{email}` → `204`, always the same. Every
request counts, account or not: once a minute and 3 in 30 minutes (the life
of a link) per address, 20 an hour per IP; over that, `429` with `Retry-After` (also the same either way).
An active account gets an email with `FRONTEND_URL/reset-password#<token>`,
valid `PASSWORD_RESET_EXPIRE_MINUTES` (30). The token is in the fragment, so
it never reaches a server log or a referrer. Earlier links keep working: using
up someone's requests can't lock them out, because while the limit holds, the
links it counts are still valid. (Changed in review from 3 an hour, which left
30 minutes of every hour without a working link.)

**`POST /auth/reset-password`** `{token, password}` → `200 {email}`. An unknown,
used or expired token, or a disabled account → `400` `reset_expired`. In one
transaction, under the same per-email lock sign-in takes (so a sign-in with the
old password can't slip in behind it): set the password, revoke every session
(`revoke_reason = 'password_reset'`), delete all the account's reset links,
clear its failed sign-ins and its count of reset requests, queue a "Your password was changed" email. It does
not sign in.

**Web:** "Forgot password?" on the sign-in page → `/forgot-password` (email,
then a "Check your email" state with "Send again"). `/reset-password` works
signed in or out: new password twice, then a success state with "Sign in". If
this browser was signed in to that account, its session ends too (unsent
changes are kept for the next sign-in, as when a session expires).

**Maintenance** deletes expired links.
