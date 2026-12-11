export interface FieldError {
  field: string
  message: string
}

/** Every failed API call becomes an ApiError (except deliberate cancellation). */
export class ApiError extends Error {
  /** HTTP status; 0 = no response (offline, DNS, CORS, timeout). */
  readonly status: number
  /** 422 errors by field path, e.g. "email", "positions.3.topic_id". */
  readonly fieldErrors: Record<string, string>
  /** Extra details some errors carry, e.g. {existing_tag_id} on a 409. */
  readonly data: unknown
  /** X-Request-ID of the failed response: show it in error reports. */
  readonly requestId: string | null
  /** Seconds from the Retry-After header (429). */
  readonly retryAfterSeconds: number | null

  constructor(init: {
    status: number
    message: string
    fieldErrors?: Record<string, string>
    data?: unknown
    requestId?: string | null
    retryAfterSeconds?: number | null
  }) {
    super(init.message)
    this.name = "ApiError"
    this.status = init.status
    this.fieldErrors = init.fieldErrors ?? {}
    this.data = init.data ?? null
    this.requestId = init.requestId ?? null
    this.retryAfterSeconds = init.retryAfterSeconds ?? null
  }

  get isNetworkError() {
    return this.status === 0
  }

  /** The machine-readable reason some errors carry in `data.code`. */
  get code(): string | null {
    const data = this.data as { code?: unknown } | null
    return typeof data?.code === "string" ? data.code : null
  }
}

/** True for requests cancelled on purpose (component unmounted, user signed out). */
export function isAbort(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError"
}

/** "14 min", "45 s", "2 h": for Retry-After countdowns. */
export function formatWait(seconds: number) {
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.ceil(seconds / 60)
  return minutes < 60 ? `${minutes} min` : `${Math.ceil(minutes / 60)} h`
}
