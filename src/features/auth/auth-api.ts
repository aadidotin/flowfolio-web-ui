import { request } from "@/lib/api/client"
import type { TokenResponse, UserRead } from "@/lib/api/types"

export const authApi = {
  /** Creates the account. Returns no tokens: sign in next. */
  register: (input: { email: string; password: string; fullName: string }) =>
    request<UserRead>("/v1/auth/register", {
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

  /** Confirms the account's email with the 6-digit code that was sent to it. */
  verifyEmail: (code: string) =>
    request<UserRead>("/v1/auth/verify-email", {
      method: "POST",
      json: { code },
    }),

  /** Sends a new code (replaces the old one). 429 if asked too soon. */
  resendCode: () =>
    request<void>("/v1/auth/verify-email/resend", { method: "POST" }),

  updateMe: (patch: { fullName: string }) =>
    request<UserRead>("/v1/users/me", {
      method: "PATCH",
      json: { full_name: patch.fullName.trim() },
    }),
}
