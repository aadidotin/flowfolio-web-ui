import {
  CheckIcon,
  CloudOffIcon,
  CloudUploadIcon,
  LoaderCircleIcon,
  RadioIcon,
  RefreshCwIcon,
} from "lucide-react"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { timeAgo, useNow } from "@/lib/time"
import { useLiveStatus } from "@/live/connection"
import { useSyncStatus } from "@/sync/status"

/** Whether changes have reached the server. */
export function SaveIndicator({ updatedAt }: { updatedAt: number }) {
  const { state, pending } = useSyncStatus()
  const live = useLiveStatus((s) => s.state)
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

  // Saved and connected: everyone's changes arrive as they happen.
  const shown =
    state === "saved" && live === "live"
      ? {
          icon: <RadioIcon className="size-3.5 text-emerald-500" />,
          text: "Live",
          tip: `All changes are saved. Changes others make appear as they happen. Saved ${timeAgo(updatedAt, now)}.`,
        }
      : live === "reconnecting" && state !== "offline"
        ? {
            icon: (
              <RefreshCwIcon className="size-3.5 animate-spin text-amber-500" />
            ),
            text: "Reconnecting…",
            tip: "Live updates paused: reconnecting. Your changes still save.",
          }
        : view

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className="mr-1 hidden items-center gap-1 text-xs text-muted-foreground lg:inline-flex"
          aria-live="polite"
        >
          {shown.icon}
          {shown.text}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{shown.tip}</TooltipContent>
    </Tooltip>
  )
}
