/** When the last confirmation code was emailed (the server allows one a minute). */
const CODE_SENT_KEY = "lattice:code-sent-at"

export const RESEND_SECONDS = 60

/** Notes that the server just emailed a code (sign-up sends one itself). */
export function markCodeSent() {
  sessionStorage.setItem(CODE_SENT_KEY, String(Date.now()))
}

export function forgetCodeSent() {
  sessionStorage.removeItem(CODE_SENT_KEY)
}

/** Seconds until another code may be asked for (0 = now). */
export function resendWait() {
  const since =
    (Date.now() - Number(sessionStorage.getItem(CODE_SENT_KEY) ?? 0)) / 1000
  return Math.max(0, Math.ceil(RESEND_SECONDS - since))
}
