import { Loader2Icon } from "lucide-react"
import { useState } from "react"
import {
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router"

import { Button } from "@/components/ui/button"
import { authApi } from "@/features/auth/auth-api"
import { AuthLayout, FormAlert, useCooldown } from "@/features/auth/auth-layout"
import { completeSignIn } from "@/features/auth/auth-store"
import { CodeInput } from "@/features/auth/code-input"
import {
  forgetPendingSignup,
  pendingSignup,
  resendWait,
  savePendingSignup,
} from "@/features/auth/pending-signup"
import { ApiError } from "@/lib/api/errors"

/** The server allows a new code once a minute. */
const RESEND_SECONDS = 60

/** 42 → "0:42", 75 → "1:15". */
const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`

type Problem =
  "wrong" | "expired" | "signupExpired" | { message: string } | null

/** Set by the sign-in page when the email has a sign-up waiting for its code. */
export interface VerifyEmailState {
  fromSignIn?: boolean
}

/**
 * "Check your email": the code from the sign-up email creates the account
 * and signs in. Signed-out page: the sign-up saved in this tab says which.
 */
export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [signup] = useState(pendingSignup)
  const cooldown = useCooldown(resendWait())
  const [code, setCode] = useState("")
  const [checking, setChecking] = useState(false)
  const [problem, setProblem] = useState<Problem>(null)
  const fromSignIn = Boolean(
    (location.state as VerifyEmailState | null)?.fromSignIn
  )

  /** /register, keeping where the person was going (and the invite). */
  const registerHref = (email?: string) => {
    const q = new URLSearchParams()
    for (const key of ["next", "invite"]) {
      const value = params.get(key)
      if (value) q.set(key, value)
    }
    if (email) q.set("email", email)
    else q.delete("invite") // an invite's email can't change
    const s = q.toString()
    return s ? `/register?${s}` : "/register"
  }

  // Nothing to confirm in this tab (opened directly, or already done).
  if (!signup) return <Navigate to={registerHref()} replace />

  const confirm = async (value: string) => {
    setChecking(true)
    setProblem(null)
    try {
      const tokens = await authApi.confirmSignup(signup.ticket, value)
      forgetPendingSignup()
      // Signed in: RedirectIfAuthenticated goes on to ?next or "/".
      await completeSignIn(tokens)
    } catch (error) {
      setCode("")
      setChecking(false)
      if (!(error instanceof ApiError)) throw error
      if (error.status === 422) setProblem("wrong")
      else if (error.code === "code_spent" || error.code === "code_expired")
        setProblem("expired")
      else if (error.code === "signup_expired") setProblem("signupExpired")
      else setProblem({ message: error.message })
    }
  }

  const resend = () => {
    setProblem(null)
    setCode("")
    authApi.resendSignupCode(signup.ticket).then(
      () => {
        savePendingSignup({
          ...signup,
          resendAt: Date.now() + RESEND_SECONDS * 1000,
        })
        cooldown.start(RESEND_SECONDS)
      },
      (error: unknown) => {
        if (!(error instanceof ApiError)) return
        if (error.status === 429)
          cooldown.start(error.retryAfterSeconds ?? RESEND_SECONDS)
        else if (error.code === "signup_expired") setProblem("signupExpired")
        else setProblem({ message: error.message })
      }
    )
  }

  const startOver = (email?: string) => {
    forgetPendingSignup()
    navigate(registerHref(email), { replace: true })
  }

  return (
    <AuthLayout
      title="Check your email"
      description={
        fromSignIn
          ? `Finish signing up: enter the code we sent to ${signup.email}.`
          : `We sent a 6-digit code to ${signup.email}.`
      }
      footer={
        <>
          Wrong email?{" "}
          <button
            type="button"
            className="font-medium text-foreground underline-offset-4 hover:underline"
            onClick={() => startOver()}
          >
            Use a different email
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {problem === "signupExpired" ? (
          <FormAlert>
            This sign-up has expired. Please sign up again.{" "}
            <button
              type="button"
              className="font-medium underline underline-offset-4"
              onClick={() => startOver(signup.email)}
            >
              Sign up again
            </button>
          </FormAlert>
        ) : (
          <CodeInput
            value={code}
            onChange={(value) => {
              setCode(value)
              if (problem === "wrong") setProblem(null)
            }}
            onComplete={(value) => void confirm(value)}
            disabled={checking}
            invalid={problem === "wrong"}
          />
        )}
        {checking && (
          <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin" /> Checking…
          </p>
        )}
        {problem === "wrong" && <FormAlert>That code isn't right</FormAlert>}
        {problem === "expired" && (
          <FormAlert>
            That code has expired.{" "}
            <button
              type="button"
              className="font-medium underline underline-offset-4 disabled:opacity-50"
              onClick={resend}
              disabled={cooldown.remaining > 0}
            >
              Get a new code
            </button>
          </FormAlert>
        )}
        {problem && typeof problem === "object" && (
          <FormAlert>{problem.message}</FormAlert>
        )}
        {problem !== "signupExpired" && (
          <p className="text-center text-sm text-muted-foreground">
            Didn't get it?{" "}
            <Button
              variant="link"
              className="h-auto p-0"
              disabled={cooldown.remaining > 0}
              onClick={resend}
            >
              {cooldown.remaining > 0
                ? `Resend code (in ${clock(cooldown.remaining)})`
                : "Resend code"}
            </Button>
          </p>
        )}
      </div>
    </AuthLayout>
  )
}
