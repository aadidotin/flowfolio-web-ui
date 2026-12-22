/**
 * Tokens, refreshing and sign-out. Three rules (see
 * docs/api_integration/Frontend_Auth_Integration.md, section 4):
 *
 * 1. Only one refresh at a time per browser. Sending the same refresh token
 *    twice counts as theft and revokes the session everywhere.
 * 2. Store the new refresh token before releasing the lock, and read the
 *    token inside the lock: another tab may have just replaced it.
 * 3. A 401 from /auth/refresh ends the session. A network error does not.
 */
import { request } from "@/lib/api/client"
import { ApiError } from "@/lib/api/errors"
import type { TokenResponse } from "@/lib/api/types"

const REFRESH_TOKEN_KEY = "flowfolio:refresh-token"
/** Shared by refresh and sign-out, in every tab. */
const LOCK_NAME = "flowfolio:auth"
/** Refresh this long before the access token expires. */
const EARLY_REFRESH_MS = 30_000

let accessToken: string | null = null
let accessTokenExpiresAt = 0
let refreshing: Promise<string> | null = null
let controller = new AbortController()

export type SignOutReason = "user" | "expired" | "other-tab" | "password-reset"

// ---- Hooks for other features ----------------------------------------------

const beforeSignOutHooks = new Set<() => Promise<void>>()
const signOutHooks = new Set<(reason: SignOutReason) => void>()
const signedOutListeners = new Set<(reason: SignOutReason) => void>()

/** Runs before an explicit sign-out (e.g. send queued changes). May throw. */
export function beforeSignOut(fn: () => Promise<void>) {
  beforeSignOutHooks.add(fn)
  return () => beforeSignOutHooks.delete(fn)
}

/** Runs after the session is cleared: reset stores, caches, history. */
export function onSignOut(fn: (reason: SignOutReason) => void) {
  signOutHooks.add(fn)
  return () => signOutHooks.delete(fn)
}

/** Used by the auth store to switch to "anonymous". */
export function onSignedOut(fn: (reason: SignOutReason) => void) {
  signedOutListeners.add(fn)
  return () => signedOutListeners.delete(fn)
}

// ---- Tokens ----------------------------------------------------------------

export function hasStoredSession() {
  return localStorage.getItem(REFRESH_TOKEN_KEY) !== null
}

/** Aborted when the session ends: every authenticated request listens to it. */
export function sessionSignal() {
  return controller.signal
}

const refreshedListeners = new Set<(token: string) => void>()

/** Called with each new access token (the live connection re-authenticates). */
export function onTokenRefreshed(fn: (token: string) => void) {
  refreshedListeners.add(fn)
  return () => void refreshedListeners.delete(fn)
}

/** When the access token expires (epoch ms), or 0 without one. */
export const accessTokenExpiry = () => (accessToken ? accessTokenExpiresAt : 0)

/** Saves tokens from login or refresh. */
function storeTokens(tokens: TokenResponse) {
  accessToken = tokens.access_token
  accessTokenExpiresAt = Date.now() + tokens.expires_in * 1000
  localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh_token)
  for (const fn of refreshedListeners) fn(tokens.access_token)
}

/** A valid access token, refreshing first if it is missing or about to expire. */
export async function getAccessToken(): Promise<string> {
  if (accessToken && Date.now() < accessTokenExpiresAt - EARLY_REFRESH_MS)
    return accessToken
  return refreshAccessToken()
}

/** Thrown when there is no refresh token to send (already signed out). */
const noSession = () => new ApiError({ status: 401, message: "Not signed in" })

/**
 * Exchanges the stored refresh token for new tokens. Single-flight inside
 * this tab (`refreshing`) and across tabs (the Web Lock), so a refresh token
 * is never sent twice.
 */
export function refreshAccessToken(): Promise<string> {
  // True once the server has seen our token: only then does a 401 mean the
  // session ended (rather than "there was no session to begin with").
  let sent = false
  refreshing ??= navigator.locks
    .request(LOCK_NAME, async () => {
      // Read inside the lock: another tab may have rotated it while we waited.
      const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY)
      if (!refreshToken) throw noSession()
      sent = true
      const tokens = await request<TokenResponse>("/v1/auth/refresh", {
        method: "POST",
        json: { refresh_token: refreshToken },
        auth: false,
      })
      storeTokens(tokens) // before the lock is released (rule 2)
      return tokens.access_token
    })
    .catch(async (error: unknown) => {
      // 401 = expired, revoked, or reuse detected. Offline (status 0) is not.
      if (sent && error instanceof ApiError && error.status === 401)
        await endSession("expired")
      throw error
    })
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

// ---- Sign-in / sign-out ----------------------------------------------------

/** Call after a successful sign-in, so later requests get a fresh signal. */
export function startNewSession(tokens: TokenResponse) {
  controller = new AbortController()
  storeTokens(tokens)
}

/**
 * Explicit sign-out from the menu. Runs the before-sign-out hooks (which may
 * throw: the caller then offers "Sign out anyway"), then revokes the session
 * on the server and clears this browser.
 */
export async function signOut() {
  for (const hook of beforeSignOutHooks) await hook()
  await endSession("user")
}

/** Clears the session locally, and on the server for an explicit sign-out. */
export async function endSession(reason: SignOutReason) {
  await navigator.locks.request(LOCK_NAME, async () => {
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY)
    localStorage.removeItem(REFRESH_TOKEN_KEY)
    if (reason === "user" && refreshToken) {
      // Best effort: even if this fails (offline), the token is gone here.
      await request("/v1/auth/logout", {
        method: "POST",
        json: { refresh_token: refreshToken },
        auth: false,
        timeoutMs: 5_000,
      }).catch(() => undefined)
    }
  })
  accessToken = null
  accessTokenExpiresAt = 0
  controller.abort() // cancel the previous session's requests
  controller = new AbortController()
  for (const hook of signOutHooks) hook(reason)
  for (const listener of signedOutListeners) listener(reason)
}
