import { useRef } from "react"

import { cn } from "@/lib/utils"

const LENGTH = 6

/**
 * Six one-digit boxes for an emailed code. Typing moves to the next box,
 * Backspace to the previous one, and pasting fills them all. Calls
 * `onComplete` when the sixth digit is entered.
 */
export function CodeInput({
  value,
  onChange,
  onComplete,
  disabled,
  invalid,
}: {
  value: string
  onChange: (value: string) => void
  onComplete: (code: string) => void
  disabled?: boolean
  invalid?: boolean
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const digits = Array.from({ length: LENGTH }, (_, i) => value[i] ?? "")

  const focus = (i: number) =>
    refs.current[Math.max(0, Math.min(LENGTH - 1, i))]?.focus()

  /** Puts `typed` digits in from box `at` onwards. */
  const fill = (at: number, typed: string) => {
    const clean = typed.replace(/\D/g, "")
    if (!clean) return
    const next = (value.slice(0, at) + clean).slice(0, LENGTH)
    onChange(next)
    focus(next.length)
    if (next.length === LENGTH) onComplete(next)
  }

  return (
    <div className="flex justify-center gap-2" role="group" aria-label="Code">
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          data-code-digit={i}
          value={digit}
          inputMode="numeric"
          autoFocus={i === 0}
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={LENGTH}
          disabled={disabled}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={invalid || undefined}
          // Typing into a filled box replaces its digit.
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) =>
            fill(i, e.target.value.replace(digit, "") || e.target.value)
          }
          onPaste={(e) => {
            e.preventDefault()
            fill(0, e.clipboardData.getData("text"))
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digit) {
              e.preventDefault()
              onChange(value.slice(0, Math.max(0, i - 1)))
              focus(i - 1)
            } else if (e.key === "Backspace") {
              e.preventDefault()
              onChange(value.slice(0, i))
            } else if (e.key === "ArrowLeft") focus(i - 1)
            else if (e.key === "ArrowRight") focus(i + 1)
          }}
          className={cn(
            "size-11 rounded-lg border border-input bg-transparent text-center font-mono text-lg tabular-nums transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive",
            "dark:bg-input/30"
          )}
        />
      ))}
    </div>
  )
}
