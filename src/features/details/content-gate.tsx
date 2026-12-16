import { LoaderCircleIcon, RotateCwIcon } from "lucide-react"
import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import type { ID } from "@/domain/types"
import { useTopicContentStatus } from "./use-topic-content"

/** Shows the children once the topic's notes and attachments are loaded. */
export function ContentGate({
  topicId,
  what,
  children,
}: {
  topicId: ID
  what: string
  children: ReactNode
}) {
  const { status, retry } = useTopicContentStatus(topicId)
  if (status === "ready") return children
  if (status === "error")
    return (
      <div className="flex flex-col items-center gap-3 rounded-[2px] border border-dashed border-foreground/20 px-6 py-8 text-center">
        <p className="text-sm text-muted-foreground">
          Couldn't load the {what}.
        </p>
        <Button variant="outline" size="sm" onClick={retry}>
          <RotateCwIcon /> Retry
        </Button>
      </div>
    )
  return (
    <div
      role="status"
      aria-label={`Loading ${what}`}
      className="flex justify-center py-10"
    >
      <LoaderCircleIcon className="size-5 animate-spin text-muted-foreground" />
    </div>
  )
}
