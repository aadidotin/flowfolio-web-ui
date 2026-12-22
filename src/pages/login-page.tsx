import { Loader2Icon } from "lucide-react"
import { useState, type FormEvent } from "react"
import { Link, useNavigate, useSearchParams } from "react-router"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { authApi } from "@/features/auth/auth-api"
import {
  AuthLayout,
  EMAIL_PATTERN,
  Field,
  FormAlert,
  PasswordInput,
  useCooldown,
} from "@/features/auth/auth-layout"
import { completeSignIn, useAuthStore } from "@/features/auth/auth-store"
import { savePendingSignupFrom } from "@/features/auth/pending-signup"
import { ApiError, formatWait } from "@/lib/api/errors"
import type { SignupStarted } from "@/lib/api/types"
import type { VerifyEmailState } from "@/pages/verify-email-page"

type Errors = { email?: string; password?: string }

export function LoginPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const signedOutReason = useAuthStore((s) => s.signedOutReason)
  const [email, setEmail] = useState(() => params.get("email") ?? "")
  const [password, setPassword] = useState("")
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const cooldown = useCooldown()

  const next = params.get("next")
  // From an invite: the email is the invited one and can't be changed.
  const fromInvite =
    params.get("invite") === "1" && Boolean(params.get("email"))
  const registerHref = (() => {
    const q = new URLSearchParams()
    if (fromInvite) q.set("invite", "1")
    if (fromInvite) q.set("email", email)
    if (next) q.set("next", next)
    const s = q.toString()
    return s ? `/register?${s}` : "/register"
  })()

  const forgotHref = (() => {
    const q = new URLSearchParams(params)
    if (email.trim()) q.set("email", email.trim())
    const s = q.toString()
    return s ? `/forgot-password?${s}` : "/forgot-password"
  })()

  function validate(): Errors {
    const found: Errors = {}
    if (!EMAIL_PATTERN.test(email.trim()))
      found.email = "Enter a valid email address."
    if (!password) found.password = "Enter your password."
    return found
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (submitting || cooldown.remaining > 0) return
    const found = validate()
    setErrors(found)
    setFormError(null)
    if (Object.keys(found).length) return

    setSubmitting(true)
    try {
      const tokens = await authApi.login(email, password)
      // Sets the user; RedirectIfAuthenticated then goes to ?next or "/".
      await completeSignIn(tokens)
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      switch (error.status) {
        case 401:
          setFormError("Incorrect email or password.")
          break
        case 403:
          if (error.code === "signup_pending") {
            // No account yet: the sign-up still waits for its code.
            savePendingSignupFrom(error.data as SignupStarted)
            const q = next ? `?next=${encodeURIComponent(next)}` : ""
            navigate(`/verify-email${q}`, {
              state: { fromSignIn: true } satisfies VerifyEmailState,
            })
            return
          }
          setFormError("This account is disabled.")
          break
        case 429:
          cooldown.start(error.retryAfterSeconds ?? 60)
          break
        case 422:
          setErrors({
            email: error.fieldErrors.username,
            password: error.fieldErrors.password,
          })
          break
        case 0:
          setFormError(error.message)
          break
        default:
          setFormError(
            `Something went wrong. Please try again. (Reference: ${error.requestId ?? "n/a"})`
          )
      }
      setSubmitting(false)
    }
  }

  const locked = cooldown.remaining > 0

  return (
    <AuthLayout
      title="Sign in"
      description="Welcome back. Sign in to open your workspaces."
      footer={
        <>
          New to Flowfolio?{" "}
          <Link
            to={registerHref}
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {signedOutReason === "expired" && !formError && !locked && (
          <FormAlert tone="info">
            Your session expired. Please sign in again.
          </FormAlert>
        )}
        {formError && <FormAlert>{formError}</FormAlert>}
        {locked && (
          <FormAlert>
            Too many sign-in attempts. Try again in{" "}
            {formatWait(cooldown.remaining)}.
          </FormAlert>
        )}

        <Field
          label="Email"
          error={errors.email}
          hint={fromInvite ? "The invite was sent to this address." : undefined}
        >
          {(a11y) => (
            <Input
              {...a11y}
              readOnly={fromInvite}
              type="email"
              name="email"
              autoComplete="email"
              autoFocus={!email}
              placeholder="you@example.com"
              className="h-9"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setErrors((x) => ({ ...x, email: undefined }))
              }}
            />
          )}
        </Field>

        <Field label="Password" error={errors.password}>
          {(a11y) => (
            <PasswordInput
              {...a11y}
              name="password"
              autoComplete="current-password"
              autoFocus={Boolean(email)}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setErrors((x) => ({ ...x, password: undefined }))
              }}
            />
          )}
        </Field>
        <Link
          to={forgotHref}
          className="-mt-2 self-end text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Forgot password?
        </Link>

        <Button
          type="submit"
          size="lg"
          className="mt-1 w-full"
          disabled={submitting || locked}
        >
          {submitting && <Loader2Icon className="animate-spin" />}
          {locked
            ? `Try again in ${formatWait(cooldown.remaining)}`
            : submitting
              ? "Signing in…"
              : "Sign in"}
        </Button>
      </form>
    </AuthLayout>
  )
}
