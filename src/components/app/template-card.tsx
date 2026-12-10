import { ArrowRightIcon } from "lucide-react"

import type { Template } from "@/data/templates"
import { useUIStore } from "@/store/ui-store"
import { WorkspaceIcon } from "./workspace-icon"
import { WorkspacePreview } from "./workspace-preview"

export function TemplateCard({
  template,
  showPreview = true,
}: {
  template: Template
  showPreview?: boolean
}) {
  const openCreate = useUIStore((s) => s.openCreateWorkspace)

  return (
    <button
      onClick={() => openCreate(template.id)}
      className="group/tpl flex flex-col overflow-hidden rounded-xl border bg-card text-left transition-[border-color,box-shadow] hover:border-foreground/15 hover:shadow-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      {showPreview && (
        <div className="dot-grid h-28 w-full border-b bg-muted/40 px-4 py-3 text-foreground">
          <WorkspacePreview topics={template.preview} color={template.color} />
        </div>
      )}
      <div className="flex flex-1 items-start gap-2.5 p-3.5">
        <WorkspaceIcon icon={template.icon} color={template.color} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <h3 className="truncate text-sm font-medium">{template.name}</h3>
            <ArrowRightIcon className="size-3.5 shrink-0 -translate-x-1 text-muted-foreground opacity-0 transition-all group-hover/tpl:translate-x-0 group-hover/tpl:opacity-100" />
          </div>
          <p className="line-clamp-2 text-xs text-muted-foreground">
            {template.description}
          </p>
          <p className="mt-2 text-[11px] text-muted-foreground/80">
            {template.category} · {template.topicCount} topics ·{" "}
            {template.relationshipCount} connections
          </p>
        </div>
      </div>
    </button>
  )
}
