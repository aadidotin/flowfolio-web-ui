import { Loader2Icon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Navigate, useNavigate, useSearchParams } from "react-router"

import { Button } from "@/components/ui/button"
import { authApi } from "@/features/auth/auth-api"
import { AuthLayout, FormAlert, useCooldown } from "@/features/auth/auth-layout"
import { useAuthStore, useCurrentUser } from "@/features/auth/auth-store"
import { CodeInput } from "@/features/auth/code-input"
import {
  forgetCodeSent,
  markCodeSent,
  RESEND_SECONDS,
  resendWait,
} from "@/features/auth/code-sent"
import { safeNext } from "@/features/auth/guards"
import { signOut } from "@/features/auth/session"
import { toCurrentUser } from "@/features/auth/user"
import { ApiError } from "@/lib/api/errors"

/** 42 → "0:42", 75 → "1:15". */
const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`

type Problem = "wrong" | "expired" | { message: string } | null

/** "Check your email": confirms the account with the emailed 6-digit code. */
export function VerifyEmailPage() {
  const user = useCurrentUser()
  const [params] = useSearchParams()
  const next = safeNext(params.get("next"))
  const navigate = useNavigate()
  const [initialWait] = useState(resendWait)
  const cooldown = useCooldown(initialWait)
  const [code, setCode] = useState("")
  const [checking, setChecking] = useState(false)
  const [problem, setProblem] = useState<Problem>(null)
  const asked = useRef(false)

  const sent = () => {
    markCodeSent()
    cooldown.start(RESEND_SECONDS)
  }
  const notSent = (error: unknown) => {
    if (error instanceof ApiError && error.status === 429)
      cooldown.start(error.retryAfterSeconds ?? RESEND_SECONDS)
    else if (error instanceof ApiError) setProblem({ message: error.message })
  }

  // Sign-up has just sent a code. Otherwise (e.g. an account created before
  // this check existed) send one now, without waiting to be asked.
  useEffect(() => {
    if (asked.current || initialWait > 0) return
    asked.current = true
    if (!useAuthStore.getState().user?.emailVerified)
      authApi.resendCode().then(sent, notSent)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per visit
  }, [])

  if (user.emailVerified) return <Navigate to={next} replace />

  const verify = async (value: string) => {
    setChecking(true)
    setProblem(null)
    try {
      const confirmed = toCurrentUser(await authApi.verifyEmail(value))
      forgetCodeSent()
      useAuthStore.getState().setUser(confirmed)
      navigate(next, { replace: true })
    } catch (error) {
      setCode("")
      if (!(error instanceof ApiError)) throw error
      if (error.status === 422) setProblem("wrong")
      else if (error.code === "code_spent" || error.code === "code_expired")
        setProblem("expired")
      else setProblem({ message: error.message })
    } finally {
      setChecking(false)
    }
  }

  const resend = () => {
    setProblem(null)
    setCode("")
    authApi.resendCode().then(sent, notSent)
  }

  return (
    <AuthLayout
      title="Check your email"
      description={`We sent a 6-digit code to ${user.email}.`}
      footer={
        <>
          Wrong email?{" "}
          <button
            type="button"
            className="font-medium text-foreground underline-offset-4 hover:underline"
            onClick={async () => {
              await signOut().catch(() => undefined)
              navigate("/register", { replace: true })
            }}
          >
            Sign out and create the account again.
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <CodeInput
          value={code}
          onChange={(value) => {
            setCode(value)
            if (problem === "wrong") setProblem(null)
          }}
          onComplete={(value) => void verify(value)}
          disabled={checking}
          invalid={problem === "wrong"}
        />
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
      </div>
    </AuthLayout>
  )
}
