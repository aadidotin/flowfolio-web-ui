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

  updateMe: (patch: { fullName: string }) =>
    request<UserRead>("/v1/users/me", {
      method: "PATCH",
      json: { full_name: patch.fullName.trim() },
    }),
}
