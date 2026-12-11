import { create } from "zustand"

import { onEmailUnverified } from "@/lib/api/client"
import { ApiError } from "@/lib/api/errors"
import type { TokenResponse } from "@/lib/api/types"
import { authApi } from "./auth-api"
import {
  hasStoredSession,
  onSignedOut,
  refreshAccessToken,
  startNewSession,
  type SignOutReason,
} from "./session"
import { broadcastSignedIn } from "./tab-sync"
import { toCurrentUser, type CurrentUser } from "./user"

/**
 * loading: checking the stored session at start-up
 * unreachable: the server didn't answer at start-up (session kept; offer Retry)
 */
export type AuthStatus =
  "loading" | "authenticated" | "anonymous" | "unreachable"

interface AuthState {
  status: AuthStatus
  user: CurrentUser | null
  /** Why the user was signed out, for the login page ("Your session expired"). */
  signedOutReason: SignOutReason | null
  setUser: (user: CurrentUser) => void
}

export const useAuthStore = create<AuthState>()((set) => ({
  status: "loading",
  user: null,
  signedOutReason: null,
  setUser: (user) =>
    set({ status: "authenticated", user, signedOutReason: null }),
}))

// The server says this account must confirm its email first: the guard then
// shows the code screen.
onEmailUnverified(() => {
  const { user, setUser } = useAuthStore.getState()
  if (user?.emailVerified) setUser({ ...user, emailVerified: false })
})

/** Last signed-in user, kept for the render between sign-out and redirect. */
let lastUser: CurrentUser | null = null
useAuthStore.subscribe((s) => {
  if (s.user) lastUser = s.user
})

/**
 * The signed-in user, for screens inside RequireAuth. Right after sign-out a
 * screen may render once more before the guard redirects: it then gets the
 * last user instead of null.
 */
export function useCurrentUser(): CurrentUser {
  const current = useAuthStore((s) => s.user) ?? lastUser
  if (!current) throw new Error("useCurrentUser() used outside RequireAuth")
  return current
}

onSignedOut((reason) =>
  useAuthStore.setState({
    status: "anonymous",
    user: null,
    signedOutReason: reason,
  })
)

let bootstrapping: Promise<void> | null = null

/**
 * Restores the session on page load. Idempotent (StrictMode-safe): call it
 * from main.tsx, never from an effect.
 */
export function bootstrapSession(): Promise<void> {
  bootstrapping ??= (async () => {
    if (!hasStoredSession()) {
      useAuthStore.setState({ status: "anonymous" })
      return
    }
    try {
      await refreshAccessToken()
      useAuthStore.getState().setUser(toCurrentUser(await authApi.me()))
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.isNetworkError || error.status >= 500)
      ) {
        // Server down or failing: keep the stored session; the guard shows "Retry".
        useAuthStore.setState({ status: "unreachable" })
      } else if (useAuthStore.getState().status === "loading") {
        // A 401 from refresh has already ended the session (and set the reason).
        useAuthStore.setState({ status: "anonymous" })
      }
    }
  })()
  return bootstrapping
}

export function retryBootstrap() {
  bootstrapping = null
  useAuthStore.setState({ status: "loading" })
  return bootstrapSession()
}

/** After login (or register + login). */
export async function completeSignIn(tokens: TokenResponse) {
  startNewSession(tokens)
  const user = toCurrentUser(await authApi.me())
  useAuthStore.getState().setUser(user)
  broadcastSignedIn(user.id)
}
