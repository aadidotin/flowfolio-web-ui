import {
  CheckIcon,
  CloudOffIcon,
  CloudUploadIcon,
  LoaderCircleIcon,
} from "lucide-react"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { timeAgo, useNow } from "@/lib/time"
import { useSyncStatus } from "@/sync/status"

/** Whether changes have reached the server. */
export function SaveIndicator({ updatedAt }: { updatedAt: number }) {
  const { state, pending } = useSyncStatus()
  const now = useNow()

  const view = {
    saved: {
      icon: <CheckIcon className="size-3.5 text-emerald-500" />,
      text: `Saved ${timeAgo(updatedAt, now)}`,
      tip: "All changes are saved to your account.",
    },
    pending: {
      icon: <CloudUploadIcon className="size-3.5" />,
      text: "Saving…",
      tip: `${pending} change${pending === 1 ? "" : "s"} waiting to be sent.`,
    },
    saving: {
      icon: <LoaderCircleIcon className="size-3.5 animate-spin" />,
      text: "Saving…",
      tip: "Sending your changes.",
    },
    offline: {
      icon: <CloudOffIcon className="size-3.5 text-amber-500" />,
      text: "Offline",
      tip: `${pending} change${pending === 1 ? "" : "s"} not saved yet. They're kept in this browser and sent when the connection is back.`,
    },
  }[state]

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className="mr-1 hidden items-center gap-1 text-xs text-muted-foreground lg:inline-flex"
          aria-live="polite"
        >
          {view.icon}
          {view.text}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{view.tip}</TooltipContent>
    </Tooltip>
  )
}
