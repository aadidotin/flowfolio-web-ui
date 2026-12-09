import { useEffect, useRef, useState } from "react"
import { cn } from "cn"

/**
 * Text that turns into an input on click. Enter / blur commits,
 * Escape cancels. `editing` may be controlled from outside (e.g. "Rename").
 */
export function InlineEditable({
  value,
  onCommit,
  placeholder,
  className,
  inputClassName,
  ariaLabel,
  editing: editingProp,
  onEditingChange,
  maxLength = 120,
}: {
  value: string
  onCommit: (value: string) => void
  placeholder?: string
  className?: string
  inputClassName?: string
  ariaLabel: string
  editing?: boolean
  onEditingChange?: (editing: boolean) => void
  maxLength?: number
}) {
  const [internalEditing, setInternalEditing] = useState(false)
  const editing = editingProp ?? internalEditing
  const setEditing = (v: boolean) => {
    setInternalEditing(v)
    onEditingChange?.(v)
  }
  if (editing) {
    return (
      <EditInput
        initialValue={value}
        ariaLabel={ariaLabel}
        placeholder={placeholder}
        maxLength={maxLength}
        className={cn(className, inputClassName)}
        onDone={(next) => {
          if (next !== null && next !== value) onCommit(next)
          setEditing(false)
        }}
      />
    )
  }

  return (
    <button
      type="button"
      aria-label={`${ariaLabel}: ${value || placeholder}. Click to edit.`}
      onClick={() => setEditing(true)}
      className={cn(
        "-mx-1 min-w-0 truncate rounded-md px-1 text-left transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
        !value && "text-muted-foreground/70",
        className
      )}
    >
      {value || placeholder}
    </button>
  )
}

/** Mounted only while editing, so the draft starts from the current value. */
function EditInput({
  initialValue,
  ariaLabel,
  placeholder,
  maxLength,
  className,
  onDone,
}: {
  initialValue: string
  ariaLabel: string
  placeholder?: string
  maxLength: number
  className?: string
  /** Called with the trimmed value, or null when cancelled. */
  onDone: (value: string | null) => void
}) {
  const [draft, setDraft] = useState(initialValue)
  const inputRef = useRef<HTMLInputElement>(null)
  const done = useRef(false)

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const finish = (value: string | null) => {
    if (done.current) return
    done.current = true
    onDone(value)
  }

  return (
    <input
      ref={inputRef}
      aria-label={ariaLabel}
      value={draft}
      maxLength={maxLength}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => finish(draft.trim())}
      onKeyDown={(e) => {
        if (e.key === "Enter") finish(draft.trim())
        if (e.key === "Escape") finish(null)
      }}
      className={cn(
        "-mx-1 min-w-0 rounded-md bg-transparent px-1 ring-2 ring-ring/40 outline-none",
        className
      )}
    />
  )
}
