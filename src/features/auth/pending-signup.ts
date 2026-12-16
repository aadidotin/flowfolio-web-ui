/**
 * A sign-up waiting for its emailed code, kept in this tab: the account is
 * created only once the code is entered. The ticket proves this tab started
 * (or signed in to) the sign-up; nothing else can confirm it.
 */
const KEY = "flowfolio:signup"

export interface PendingSignup {
  ticket: string
  email: string
  /** When another code may be asked for (ms since the epoch). */
  resendAt: number
}

export function savePendingSignup(signup: PendingSignup) {
  sessionStorage.setItem(KEY, JSON.stringify(signup))
}

/** Saves what the server answered to a sign-up (or a sign-in to one). */
export function savePendingSignupFrom(answer: {
  signup_ticket: string
  email: string
  resend_in: number
}) {
  savePendingSignup({
    ticket: answer.signup_ticket,
    email: answer.email,
    resendAt: Date.now() + answer.resend_in * 1000,
  })
}

export function pendingSignup(): PendingSignup | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as unknown
    if (
      value &&
      typeof value === "object" &&
      typeof (value as PendingSignup).ticket === "string" &&
      typeof (value as PendingSignup).email === "string" &&
      typeof (value as PendingSignup).resendAt === "number"
    )
      return value as PendingSignup
  } catch {
    // not ours, or damaged: as if nothing were saved
  }
  return null
}

export function forgetPendingSignup() {
  sessionStorage.removeItem(KEY)
}

/** Seconds until another code may be asked for (0 = now). */
export function resendWait() {
  const at = pendingSignup()?.resendAt ?? 0
  return Math.max(0, Math.ceil((at - Date.now()) / 1000))
}
