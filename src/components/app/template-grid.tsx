import { RotateCwIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useTemplates } from "@/data/templates"
import { cn } from "cn"
import { TemplateCard } from "./template-card"

/** Templates from the server, with loading and error states. */
export function TemplateGrid({
  limit,
  showPreview = true,
  className,
}: {
  limit?: number
  showPreview?: boolean
  className?: string
}) {
  const { templates, status, retry } = useTemplates()
  if (status === "error")
    return (
      <div className="flex items-center gap-3 rounded-lg border border-dashed px-4 py-5 text-sm text-muted-foreground">
        Couldn't load the templates.
        <Button variant="outline" size="sm" onClick={retry}>
          <RotateCwIcon /> Retry
        </Button>
      </div>
    )
  const shown = templates.slice(0, limit)
  return (
    <div className={className}>
      {status === "loading"
        ? Array.from({ length: limit ?? 6 }, (_, i) => (
            <div
              key={i}
              aria-hidden
              className={cn(
                "animate-pulse rounded-md border bg-muted/50",
                showPreview ? "h-56" : "h-24"
              )}
            />
          ))
        : shown.map((t) => (
            <TemplateCard key={t.id} template={t} showPreview={showPreview} />
          ))}
    </div>
  )
}
