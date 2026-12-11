import {
  getAccessToken,
  refreshAccessToken,
  sessionSignal,
} from "@/features/auth/session"
import { CLIENT_ID_HEADER, getTabId } from "@/sync/tab-id"
import { API_BASE_URL } from "./config"
import { ApiError } from "./errors"
import type { ErrorBody } from "./types"

type QueryValue = string | number | boolean | null | undefined

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  /** JSON body. */
  json?: unknown
  /** application/x-www-form-urlencoded body (login only). */
  form?: URLSearchParams
  /** multipart body (uploads). Never set Content-Type yourself. */
  formData?: FormData
  /** Query string; arrays repeat the key (?tag_id=a&tag_id=b). */
  query?: Record<string, QueryValue | QueryValue[]>
  /** Send the access token (default true). False for login/register/refresh/logout. */
  auth?: boolean
  /** Caller's cancellation (e.g. unmount). */
  signal?: AbortSignal
  /** Default 30 s; 0 disables (large uploads). */
  timeoutMs?: number
  /** "json" (default) or "blob" (file downloads). */
  responseType?: "json" | "blob"
}

const DEFAULT_TIMEOUT_MS = 30_000

const unverifiedListeners = new Set<() => void>()

/**
 * Runs `fn` whenever the server refuses a request because the account hasn't
 * confirmed its email yet (403 `email_unverified`).
 */
export function onEmailUnverified(fn: () => void) {
  unverifiedListeners.add(fn)
  return () => void unverifiedListeners.delete(fn)
}

/**
 * Calls the API. Attaches the access token, refreshes and retries once on a
 * 401, and turns every failure into an ApiError. Cancelled requests reject
 * with an AbortError (check with `isAbort`).
 */
export async function request<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const auth = options.auth ?? true
  let token = auth ? await getAccessToken() : null
  let response = await send(path, options, token)

  // The token was rejected (expired early, or the session was revoked):
  // refresh once and retry once. Safe for writes too: a 401 is returned
  // before the endpoint does anything.
  if (auth && response.status === 401) {
    token = await refreshAccessToken() // throws (and signs out) if the session is over
    response = await send(path, options, token)
  }
  try {
    return await parse<T>(response, options.responseType ?? "json")
  } catch (error) {
    if (error instanceof ApiError && error.code === "email_unverified")
      for (const fn of unverifiedListeners) fn()
    throw error
  }
}

async function send(
  path: string,
  options: RequestOptions,
  token: string | null
): Promise<Response> {
  const url = new URL(API_BASE_URL + path)
  for (const [key, value] of Object.entries(options.query ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== null && item !== undefined)
        url.searchParams.append(key, String(item))
    }
  }

  const headers = new Headers({ Accept: "application/json" })
  let body: BodyInit | undefined
  if (options.json !== undefined) {
    headers.set("Content-Type", "application/json")
    body = JSON.stringify(options.json)
  } else if (options.form) {
    body = options.form // fetch sets application/x-www-form-urlencoded
  } else if (options.formData) {
    body = options.formData // fetch sets multipart/form-data with the boundary
  }
  if (token) headers.set("Authorization", `Bearer ${token}`)
  headers.set(CLIENT_ID_HEADER, await getTabId())

  const signals: AbortSignal[] = []
  if (options.signal) signals.push(options.signal)
  // Authenticated requests die with the session, so a response for the
  // previous user is never applied.
  if (options.auth ?? true) signals.push(sessionSignal())
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  if (timeoutMs > 0) signals.push(AbortSignal.timeout(timeoutMs))

  try {
    return await fetch(url, {
      method: options.method ?? (body ? "POST" : "GET"),
      headers,
      body,
      signal: signals.length ? AbortSignal.any(signals) : undefined,
      // No cookies are involved: leave `credentials` at its default.
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw error // cancelled on purpose: callers ignore it
    const timedOut =
      error instanceof DOMException && error.name === "TimeoutError"
    throw new ApiError({
      status: 0,
      message: timedOut
        ? "The server took too long to answer."
        : "Can't reach the server. Check your connection.",
    })
  }
}

async function parse<T>(response: Response, type: "json" | "blob"): Promise<T> {
  const requestId = response.headers.get("X-Request-ID")
  if (response.ok) {
    if (response.status === 204) return undefined as T
    return (
      type === "blob" ? await response.blob() : await response.json()
    ) as T
  }
  let body: ErrorBody = {}
  try {
    body = (await response.json()) as ErrorBody
  } catch {
    // Not JSON (e.g. a proxy error page during a deploy): use a generic message.
  }
  const retryAfter = Number(response.headers.get("Retry-After"))
  throw new ApiError({
    status: response.status,
    message: body.message ?? genericMessage(response.status),
    fieldErrors: Object.fromEntries(
      (body.errors ?? []).map((e) => [e.field, e.message])
    ),
    data: body.data,
    requestId,
    retryAfterSeconds:
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
  })
}

function genericMessage(status: number) {
  if (status === 413) return "That file is too large."
  if (status >= 500) return "Something went wrong on our side."
  return "The request failed."
}
