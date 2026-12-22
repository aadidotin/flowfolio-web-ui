import { request } from "@/lib/api/client"
import type { SignupStarted, TokenResponse, UserRead } from "@/lib/api/types"

export const authApi = {
  /** Starts a sign-up: emails a code. No account exists until it's entered. */
  register: (input: { email: string; password: string; fullName: string }) =>
    request<SignupStarted>("/v1/auth/register", {
      method: "POST",
      json: {
        email: input.email.trim(),
        password: input.password, // never trim passwords
        full_name: input.fullName.trim(),
      },
      auth: false,
    }),

  /** OAuth2 password flow: a form, with the email in `username`. */
  login: (email: string, password: string) =>
    request<TokenResponse>("/v1/auth/login", {
      method: "POST",
      form: new URLSearchParams({ username: email.trim(), password }),
      auth: false,
    }),

  me: () => request<UserRead>("/v1/users/me"),

  /** The emailed code: creates the account and signs in. */
  confirmSignup: (ticket: string, code: string) =>
    request<TokenResponse>("/v1/auth/register/confirm", {
      method: "POST",
      json: { signup_ticket: ticket, code },
      auth: false,
    }),

  /** Emails a new code (replaces the old one). 429 if asked too soon. */
  resendSignupCode: (ticket: string) =>
    request<void>("/v1/auth/register/resend", {
      method: "POST",
      json: { signup_ticket: ticket },
      auth: false,
    }),

  /** Emails a link to set a new password. Never says if the account exists. */
  forgotPassword: (email: string) =>
    request<void>("/v1/auth/forgot-password", {
      method: "POST",
      json: { email: email.trim() },
      auth: false,
    }),

  /** Uses the emailed link. Ends all the account's sessions; doesn't sign in. */
  resetPassword: (token: string, password: string) =>
    request<{ email: string }>("/v1/auth/reset-password", {
      method: "POST",
      json: { token, password },
      auth: false,
    }),

  updateMe: (patch: { fullName: string }) =>
    request<UserRead>("/v1/users/me", {
      method: "PATCH",
      json: { full_name: patch.fullName.trim() },
    }),
}
