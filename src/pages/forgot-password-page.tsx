import { Loader2Icon } from "lucide-react"
import { useState, type FormEvent } from "react"
import { Link, useSearchParams } from "react-router"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { authApi } from "@/features/auth/auth-api"
import {
  AuthLayout,
  EMAIL_PATTERN,
  Field,
  FormAlert,
  useCooldown,
} from "@/features/auth/auth-layout"
import { ApiError, formatWait } from "@/lib/api/errors"

/** The server allows one link a minute per address. */
const RESEND_SECONDS = 60

/**
 * Asks for an emailed link that sets a new password. The server answers the
 * same with or without an account, so this page can't say which it was.
 */
export function ForgotPasswordPage() {
  const [params] = useSearchParams()
  const [email, setEmail] = useState(() => params.get("email") ?? "")
  const [emailError, setEmailError] = useState<string>()
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  /** The address a link was asked for: shows "Check your email". */
  const [sentTo, setSentTo] = useState<string | null>(null)
  /** The address that has to wait: another one can be tried at once. */
  const [waitingFor, setWaitingFor] = useState<string | null>(null)
  const cooldown = useCooldown()

  const address = email.trim()
  const locked = cooldown.remaining > 0 && waitingFor === address.toLowerCase()

  async function send() {
    if (submitting || locked) return
    setFormError(null)
    if (!EMAIL_PATTERN.test(address)) {
      setEmailError("Enter a valid email address.")
      return
    }
    const wait = (seconds: number) => {
      setWaitingFor(address.toLowerCase())
      cooldown.start(seconds)
    }
    setSubmitting(true)
    try {
      await authApi.forgotPassword(address)
      setSentTo(address)
      wait(RESEND_SECONDS)
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      if (error.status === 429) wait(error.retryAfterSeconds ?? RESEND_SECONDS)
      else if (error.status === 422) {
        setSentTo(null)
        setEmailError(error.fieldErrors.email ?? "Enter a valid email address.")
      } else
        setFormError(
          error.isNetworkError
            ? error.message
            : `Something went wrong. Please try again. (Reference: ${error.requestId ?? "n/a"})`
        )
    } finally {
      setSubmitting(false)
    }
  }

  const query = params.toString()
  const footer = (
    <Link
      to={query ? `/login?${query}` : "/login"}
      className="font-medium text-foreground underline-offset-4 hover:underline"
    >
      Back to sign in
    </Link>
  )

  if (sentTo)
    return (
      <AuthLayout
        title="Check your email"
        description={`If there's an account for ${sentTo}, we've sent it a link to set a new password.`}
        footer={footer}
      >
        <div className="flex flex-col gap-4">
          {formError && <FormAlert>{formError}</FormAlert>}
          <p className="text-sm text-muted-foreground">
            The link works once and expires soon. If you can't find the email,
            look in your spam folder.
          </p>
          <Button
            variant="outline"
            size="lg"
            className="w-full"
            disabled={submitting || locked}
            onClick={() => void send()}
          >
            {submitting && <Loader2Icon className="animate-spin" />}
            {locked
              ? `Send again (in ${formatWait(cooldown.remaining)})`
              : "Send again"}
          </Button>
          <Button
            variant="link"
            className="h-auto p-0"
            onClick={() => {
              setSentTo(null)
              setFormError(null)
            }}
          >
            Use a different email
          </Button>
        </div>
      </AuthLayout>
    )

  return (
    <AuthLayout
      title="Forgot your password?"
      description="Enter your email and we'll send you a link to set a new one."
      footer={footer}
    >
      <form
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          void send()
        }}
        className="flex flex-col gap-4"
      >
        {formError && <FormAlert>{formError}</FormAlert>}
        {locked && (
          <FormAlert>
            Too many requests. Try again in {formatWait(cooldown.remaining)}. If
            you asked for a link before, it may still work: check your email.
          </FormAlert>
        )}

        <Field label="Email" error={emailError}>
          {(a11y) => (
            <Input
              {...a11y}
              type="email"
              name="email"
              autoComplete="email"
              autoFocus
              placeholder="you@example.com"
              className="h-9"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setEmailError(undefined)
              }}
            />
          )}
        </Field>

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
              ? "Sending…"
              : "Send link"}
        </Button>
      </form>
    </AuthLayout>
  )
}
