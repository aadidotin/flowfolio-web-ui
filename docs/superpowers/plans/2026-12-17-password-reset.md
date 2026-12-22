# Password Reset Implementation Plan

**Goal:** Let someone who forgot their password set a new one from an emailed link.

**Spec:** `docs/superpowers/specs/2026-12-17-password-reset-design.md`

**Constraints:** no commits until asked; tests first; the copy and limits are the spec's.

## Review focus

1. Two uses of one link at once: one succeeds, the other gets `reset_expired`.
2. A sign-in with the old password racing the reset must not leave a session.
3. Same answer, limits included, for addresses with and without an account.
4. A disabled account: no email, and an older link stops working.
5. The browser doing the reset is itself signed in (same or another account).

## Task 1: Backend

- [ ] `tests/test_password_reset.py`, `test_permissions.py` (two public routes); see them fail
- [ ] `auth/model.py`: `PasswordReset`; `password_reset` attempt kind and revoke reason; migration
- [ ] `email/messages.py`: `password_reset_email`, `password_changed_email`
- [ ] `auth/v1`: `ForgotPasswordRequest`, `ResetPasswordRequest`, `PasswordResetDone`;
      `AuthService.request_password_reset(email, client_ip)`, `.reset_password(token, password) -> str`; routes
- [ ] `maintenance.py`: `purge_password_resets`; settings and `api.env.example`
- [ ] Full suite green; docs

## Task 2: Web

- [ ] Browser test for the whole flow; see it fail
- [ ] `features/auth/password.ts` (rules shared with sign-up), `auth-api.ts`, two pages, routes, sign-in link
- [ ] Browser test, tsc, eslint and prettier green; docs

## Task 3: Review

- [ ] Independent review of both diffs; fix what matters
