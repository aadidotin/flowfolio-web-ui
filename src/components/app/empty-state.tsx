import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="crop-marks flex flex-col items-center justify-center rounded-[2px] border border-dashed border-foreground/20 px-6 py-14 text-center text-foreground/40">
      <div className="mb-3 flex size-10 items-center justify-center rounded-[4px] border border-foreground/15 bg-card/70 text-muted-foreground">
        <Icon className="size-5" />
      </div>
      <h3 className="font-display text-base font-semibold tracking-wide text-foreground uppercase">
        {title}
      </h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
