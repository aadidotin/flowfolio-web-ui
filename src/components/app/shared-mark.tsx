import { UsersIcon } from "lucide-react"
import { cn } from "cn"

/** Marks a workspace someone else shared with me. */
export function SharedMark({ className }: { className?: string }) {
  return (
    <UsersIcon
      aria-label="Shared with you"
      className={cn("size-3.5 shrink-0 text-muted-foreground", className)}
    />
  )
}
