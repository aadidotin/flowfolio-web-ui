import { Loader2Icon } from "lucide-react"
import { useState, type FormEvent } from "react"
import { Link, useLocation } from "react-router"

import { Button } from "@/components/ui/button"
import { authApi } from "@/features/auth/auth-api"
import {
  AuthLayout,
  Field,
  FormAlert,
  PasswordInput,
} from "@/features/auth/auth-layout"
import { bootstrapSession, useAuthStore } from "@/features/auth/auth-store"
import {
  newPasswordErrors,
  PASSWORD_MAX,
  PASSWORD_MIN,
} from "@/features/auth/password"
import { endSession } from "@/features/auth/session"
import { ApiError } from "@/lib/api/errors"

const linkClass =
  "font-medium text-foreground underline-offset-4 hover:underline"

/**
 * Opened from the emailed link, signed in or out. The token is in the URL
 * fragment, which browsers don't send, so it reaches no server log.
 */
export function ResetPasswordPage() {
  const token = useLocation().hash.slice(1)
  // Another link opened in the same tab only changes the fragment: start over.
  return <ResetPassword key={token} token={token} />
}

function ResetPassword({ token }: { token: string }) {
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [errors, setErrors] = useState<ReturnType<typeof newPasswordErrors>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [expired, setExpired] = useState(!token)
  /** Whose password was changed, once it is. */
  const [doneFor, setDoneFor] = useState<string | null>(null)
  const signedInAs = useAuthStore((s) => s.user?.email)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (submitting) return
    const found = newPasswordErrors(password, confirm)
    setErrors(found)
    setFormError(null)
    if (Object.keys(found).length) return

    setSubmitting(true)
    try {
      const { email } = await authApi.resetPassword(token, password)
      // The server ended every session of this account: end this browser's too.
      await bootstrapSession() // may still be restoring it
      if (useAuthStore.getState().user?.email === email)
        await endSession("password-reset")
      setDoneFor(email)
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      if (error.code === "reset_expired") setExpired(true)
      else if (error.status === 422)
        setErrors({ password: error.fieldErrors.password })
      else
        setFormError(
          error.isNetworkError
            ? error.message
            : `Something went wrong. Please try again. (Reference: ${error.requestId ?? "n/a"})`
        )
    } finally {
      setSubmitting(false)
    }
  }

  if (doneFor)
    return (
      <AuthLayout
        title="Password changed"
        description={`${doneFor} was signed out on every device. Sign in with the new password.`}
        footer={null}
      >
        {signedInAs && signedInAs !== doneFor ? (
          <div className="flex flex-col gap-4">
            <FormAlert tone="info">
              This browser is signed in as {signedInAs}. Sign out there first to
              use {doneFor}.
            </FormAlert>
            <Button size="lg" className="w-full" asChild>
              <Link to="/">Open Flowfolio</Link>
            </Button>
          </div>
        ) : (
          <Button size="lg" className="w-full" asChild>
            <Link to={`/login?email=${encodeURIComponent(doneFor)}`}>
              Sign in
            </Link>
          </Button>
        )}
      </AuthLayout>
    )

  if (expired)
    return (
      <AuthLayout
        title="This link doesn't work"
        description="It has expired or was already used. If you just set a new password, try signing in with it."
        footer={
          <Link to="/login" className={linkClass}>
            Back to sign in
          </Link>
        }
      >
        <Button size="lg" className="w-full" asChild>
          <Link to="/forgot-password">Get a new link</Link>
        </Button>
      </AuthLayout>
    )

  return (
    <AuthLayout
      title="Set a new password"
      description="You'll be signed out on every device, then sign in with the new password."
      footer={
        <Link to="/login" className={linkClass}>
          Back to sign in
        </Link>
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError && <FormAlert>{formError}</FormAlert>}
        <Field
          label="New password"
          error={errors.password}
          hint={`At least ${PASSWORD_MIN} characters.`}
        >
          {(a11y) => (
            <PasswordInput
              {...a11y}
              name="new-password"
              autoComplete="new-password"
              autoFocus
              maxLength={PASSWORD_MAX}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setErrors((x) => ({ ...x, password: undefined }))
              }}
            />
          )}
        </Field>
        <Field label="Confirm password" error={errors.confirm}>
          {(a11y) => (
            <PasswordInput
              {...a11y}
              name="confirm-password"
              autoComplete="new-password"
              maxLength={PASSWORD_MAX}
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value)
                setErrors((x) => ({ ...x, confirm: undefined }))
              }}
            />
          )}
        </Field>
        <Button
          type="submit"
          size="lg"
          className="mt-1 w-full"
          disabled={submitting}
        >
          {submitting && <Loader2Icon className="animate-spin" />}
          {submitting ? "Saving…" : "Set new password"}
        </Button>
      </form>
    </AuthLayout>
  )
}
