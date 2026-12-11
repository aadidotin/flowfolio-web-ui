import { CopyIcon, PencilIcon, TriangleAlertIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { memberColor } from "@/domain/colors"
import type { NoteLockView } from "@/live/use-note-lock"

/** Who is editing this note, when it isn't me here. */
export function NoteLockBanner({
  view,
  onCopy,
}: {
  view: NoteLockView
  onCopy: () => void
}) {
  if (view.kind === "free") return null
  if (view.kind === "refused")
    return (
      <div
        role="alert"
        className="mx-3 mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg border border-amber-300/70 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-100"
      >
        <p className="flex min-w-0 flex-1 items-start gap-1.5 font-medium">
          <TriangleAlertIcon className="mt-px size-3.5 shrink-0" />
          {view.name} is editing this note. Your typing wasn't saved.
        </p>
        <Button size="xs" variant="outline" onClick={onCopy}>
          <CopyIcon />
          Copy my text
        </Button>
      </div>
    )
  if (view.kind === "other-tab")
    return (
      <p
        role="status"
        className="mx-3 mt-2 rounded-lg bg-muted px-3 py-1.5 text-xs text-muted-foreground"
      >
        You're editing this note in another tab
      </p>
    )
  const color = memberColor(view.color)
  return (
    <p
      role="status"
      className="mx-3 mt-2 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
      style={{
        color,
        background: `color-mix(in oklab, ${color} 12%, transparent)`,
      }}
    >
      <PencilIcon className="size-3.5 shrink-0" />
      {view.name} is editing…
    </p>
  )
}
