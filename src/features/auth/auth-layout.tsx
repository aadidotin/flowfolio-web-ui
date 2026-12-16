import {
  AlertCircleIcon,
  EyeIcon,
  EyeOffIcon,
  InfoIcon,
  WaypointsIcon,
} from "lucide-react"
import {
  useEffect,
  useId,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react"
import { cn } from "cn"

import { ThemeToggle } from "@/components/app/theme-toggle"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function FlowfolioLogo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <span className="flex size-8 items-center justify-center rounded-[7px] border-2 border-primary text-primary">
        <WaypointsIcon className="size-4.5" strokeWidth={2.5} />
      </span>
      <span className="font-display text-xl font-bold tracking-[0.06em] uppercase">
        Flowfolio
      </span>
    </span>
  )
}

/** Centered card used by the sign-in and sign-up pages (outside the app shell). */
export function AuthLayout({
  title,
  description,
  children,
  footer,
}: {
  title: string
  description: string
  children: ReactNode
  footer: ReactNode
}) {
  return (
    <div className="auth-backdrop relative flex min-h-svh flex-col items-center justify-center bg-background px-4 py-10">
      <ThemeToggle className="absolute top-4 right-4 z-10" />
      <main className="w-full max-w-sm">
        <FlowfolioLogo className="mb-8 justify-center" />
        <div className="glass corner-marks rounded-xl p-6 sm:p-7">
          <h1 className="font-display text-2xl leading-tight font-bold tracking-[0.02em] uppercase">
            {title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          <div className="mt-6">{children}</div>
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          {footer}
        </p>
      </main>
    </div>
  )
}

/** Label + input + error/hint, wired up for screen readers. */
export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string
  error?: ReactNode
  hint?: ReactNode
  children: (props: {
    id: string
    "aria-invalid": boolean
    "aria-describedby": string | undefined
  }) => ReactNode
}) {
  const id = useId()
  const messageId = `${id}-message`
  const message = error ?? hint
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children({
        id,
        "aria-invalid": Boolean(error),
        "aria-describedby": message ? messageId : undefined,
      })}
      {message && (
        <p
          id={messageId}
          className={cn(
            "text-xs",
            error ? "text-destructive" : "text-muted-foreground"
          )}
        >
          {message}
        </p>
      )}
    </div>
  )
}

/** Password input with a show/hide button. */
export function PasswordInput({
  className,
  ...props
}: Omit<ComponentProps<"input">, "type">) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Input
        {...props}
        type={visible ? "text" : "password"}
        className={cn("h-9 pr-9", className)}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        className="absolute top-1/2 right-1 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        {visible ? (
          <EyeOffIcon className="size-4" />
        ) : (
          <EyeIcon className="size-4" />
        )}
      </button>
    </div>
  )
}

/** A message above the form: an error, or neutral information. */
export function FormAlert({
  tone = "error",
  children,
}: {
  tone?: "error" | "info"
  children: ReactNode
}) {
  const Icon = tone === "error" ? AlertCircleIcon : InfoIcon
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex gap-2 rounded-[4px] border px-3 py-2.5 text-sm",
        tone === "error"
          ? "border-destructive/30 bg-destructive/5 text-destructive"
          : "border-border bg-muted/60 text-foreground"
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

/** Seconds left on a "too many attempts" lock-out; 0 when free. */
export function useCooldown(initialSeconds = 0) {
  const [until, setUntil] = useState(() =>
    initialSeconds > 0 ? Date.now() + initialSeconds * 1000 : 0
  )
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (until <= Date.now()) return
    const timer = setInterval(() => {
      setNow(Date.now())
      if (Date.now() >= until) clearInterval(timer)
    }, 1000)
    return () => clearInterval(timer)
  }, [until])
  return {
    remaining: Math.max(0, Math.ceil((until - now) / 1000)),
    start: (seconds: number) => {
      setNow(Date.now())
      setUntil(Date.now() + seconds * 1000)
    },
  }
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
