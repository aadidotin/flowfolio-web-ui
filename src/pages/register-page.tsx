import { Loader2Icon } from "lucide-react"
import { useState, type FormEvent } from "react"
import { Link, useNavigate, useSearchParams } from "react-router"
import { toast } from "sonner"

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
import { completeSignIn } from "@/features/auth/auth-store"
import { markCodeSent } from "@/features/auth/code-sent"
import { ApiError, formatWait } from "@/lib/api/errors"

type FieldName = "fullName" | "email" | "password" | "confirm"
type Errors = Partial<Record<FieldName, string>>

const PASSWORD_MIN = 8
const PASSWORD_MAX = 128

export function RegisterPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [values, setValues] = useState<Record<FieldName, string>>({
    fullName: "",
    email: params.get("email") ?? "",
    password: "",
    confirm: "",
  })
  const [errors, setErrors] = useState<Errors>({})
  /** Set when the email is already registered: offers "Sign in instead". */
  const [emailTaken, setEmailTaken] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const cooldown = useCooldown()

  const next = params.get("next")
  // From an invite: the email is the invited one and can't be changed.
  const fromInvite =
    params.get("invite") === "1" && Boolean(params.get("email"))
  const loginHref = (email?: string) => {
    const q = new URLSearchParams()
    if (fromInvite) q.set("invite", "1")
    if (email) q.set("email", email)
    if (next) q.set("next", next)
    const s = q.toString()
    return s ? `/login?${s}` : "/login"
  }

  const set = (name: FieldName) => (value: string) => {
    setValues((v) => ({ ...v, [name]: value }))
    setErrors((x) => ({ ...x, [name]: undefined }))
    if (name === "email") setEmailTaken(false)
  }

  function validate(): Errors {
    const { fullName, email, password, confirm } = values
    const found: Errors = {}
    const name = fullName.trim()
    if (!name) found.fullName = "Enter your name."
    else if (name.length > 100) found.fullName = "Use 100 characters or fewer."
    if (!EMAIL_PATTERN.test(email.trim()))
      found.email = "Enter a valid email address."
    if (password.length < PASSWORD_MIN)
      found.password = `Use at least ${PASSWORD_MIN} characters.`
    else if (password.length > PASSWORD_MAX)
      found.password = `Use ${PASSWORD_MAX} characters or fewer.`
    if (!found.password && confirm !== password)
      found.confirm = "Passwords don't match."
    return found
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (submitting || cooldown.remaining > 0) return
    const found = validate()
    setErrors(found)
    setFormError(null)
    setEmailTaken(false)
    if (Object.keys(found).length) return

    const { fullName, email, password } = values
    setSubmitting(true)
    try {
      await authApi.register({ email, password, fullName })
      markCodeSent() // the code screen won't ask for another one
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      if (error.status === 409) setEmailTaken(true)
      else if (error.status === 422)
        setErrors({
          email: error.fieldErrors.email,
          password: error.fieldErrors.password,
          fullName: error.fieldErrors.full_name,
        })
      else if (error.status === 429)
        cooldown.start(error.retryAfterSeconds ?? 3600)
      else
        setFormError(
          error.isNetworkError
            ? error.message
            : `Something went wrong. Please try again. (Reference: ${error.requestId ?? "n/a"})`
        )
      setSubmitting(false)
      return
    }

    // The account exists now: sign in with the same details.
    try {
      await completeSignIn(await authApi.login(email, password))
      // RedirectIfAuthenticated takes over from here.
    } catch {
      navigate(loginHref(email.trim()), { replace: true })
      toast.success("Account created. Please sign in.")
    }
  }

  const locked = cooldown.remaining > 0

  return (
    <AuthLayout
      title="Create your account"
      description="Start mapping what you know. It takes a few seconds."
      footer={
        <>
          Already have an account?{" "}
          <Link
            to={loginHref(fromInvite ? values.email : undefined)}
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError && <FormAlert>{formError}</FormAlert>}
        {locked && (
          <FormAlert>
            Too many sign-ups from this network. Try again in{" "}
            {formatWait(cooldown.remaining)}.
          </FormAlert>
        )}

        <Field label="Full name" error={errors.fullName}>
          {(a11y) => (
            <Input
              {...a11y}
              name="name"
              autoComplete="name"
              autoFocus
              placeholder="Ada Lovelace"
              maxLength={100}
              className="h-9"
              value={values.fullName}
              onChange={(e) => set("fullName")(e.target.value)}
            />
          )}
        </Field>

        <Field
          label="Email"
          hint={fromInvite ? "The invite was sent to this address." : undefined}
          error={
            errors.email ??
            (emailTaken ? (
              <>
                An account with this email already exists.{" "}
                <Link
                  to={loginHref(values.email.trim())}
                  className="font-medium underline underline-offset-2"
                >
                  Sign in instead
                </Link>
              </>
            ) : undefined)
          }
        >
          {(a11y) => (
            <Input
              {...a11y}
              readOnly={fromInvite}
              type="email"
              name="email"
              autoComplete="email"
              placeholder="you@example.com"
              className="h-9"
              value={values.email}
              onChange={(e) => set("email")(e.target.value)}
            />
          )}
        </Field>

        <Field
          label="Password"
          error={errors.password}
          hint={`At least ${PASSWORD_MIN} characters.`}
        >
          {(a11y) => (
            <PasswordInput
              {...a11y}
              name="new-password"
              autoComplete="new-password"
              maxLength={PASSWORD_MAX}
              value={values.password}
              onChange={(e) => set("password")(e.target.value)}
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
              value={values.confirm}
              onChange={(e) => set("confirm")(e.target.value)}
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
              ? "Creating account…"
              : "Create account"}
        </Button>
      </form>
    </AuthLayout>
  )
}
