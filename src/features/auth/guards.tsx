import { Navigate, Outlet, useLocation, useSearchParams } from "react-router"

import { retryBootstrap, useAuthStore } from "./auth-store"
import { FullPageSpinner, ServerUnreachable } from "./status-screens"

/** Only allows in-app paths after login ("/w/123"), never "//evil.com" or "https://…". */
export function safeNext(raw: string | null) {
  if (
    !raw ||
    !raw.startsWith("/") ||
    raw.startsWith("//") ||
    raw.startsWith("/\\")
  )
    return "/"
  return raw
}

/** Wraps every page that needs a signed-in user. */
export function RequireAuth() {
  const status = useAuthStore((s) => s.status)
  const reason = useAuthStore((s) => s.signedOutReason)
  const location = useLocation()

  if (status === "loading") return <FullPageSpinner />
  if (status === "unreachable")
    return <ServerUnreachable onRetry={retryBootstrap} />
  if (status === "anonymous") {
    // After an explicit sign-out, don't send the user back to where they were.
    const here = location.pathname + location.search
    const next =
      reason === "user" || here === "/"
        ? ""
        : `?next=${encodeURIComponent(here)}`
    return <Navigate to={`/login${next}`} replace />
  }
  return <Outlet />
}

/**
 * Inside RequireAuth: an account that hasn't confirmed its email only gets
 * the code screen, then continues where it was going.
 */
export function RequireVerified() {
  const verified = useAuthStore((s) => s.user?.emailVerified ?? true)
  const location = useLocation()
  if (verified) return <Outlet />
  const here = location.pathname + location.search
  const next = here === "/" ? "" : `?next=${encodeURIComponent(here)}`
  return <Navigate to={`/verify-email${next}`} replace />
}

/** Wraps /login and /register: signed-in users go straight to the app. */
export function RedirectIfAuthenticated() {
  const status = useAuthStore((s) => s.status)
  const [params] = useSearchParams()
  if (status === "loading") return <FullPageSpinner />
  if (status === "authenticated")
    return <Navigate to={safeNext(params.get("next"))} replace />
  return <Outlet /> // anonymous or unreachable: the form shows its own errors
}
