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
      className="group/tpl flex flex-col overflow-hidden rounded-md border bg-card/80 text-left transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-foreground/30 hover:shadow-[0_14px_30px_-14px_color-mix(in_oklab,black_35%,transparent)] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      {showPreview && (
        <div className="ink-grid m-2 mb-0 h-28 rounded-[3px] px-4 py-3">
          <WorkspacePreview topics={template.preview} color={template.color} />
        </div>
      )}
      <div className="flex flex-1 items-start gap-2.5 p-3.5">
        <WorkspaceIcon icon={template.icon} color={template.color} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <h3 className="truncate text-sm font-semibold">{template.name}</h3>
            <ArrowRightIcon className="size-3.5 shrink-0 -translate-x-1 text-primary opacity-0 transition-all group-hover/tpl:translate-x-0 group-hover/tpl:opacity-100" />
          </div>
          <p className="line-clamp-2 text-xs text-muted-foreground">
            {template.description}
          </p>
          <p className="label-mono mt-2 text-muted-foreground">
            {template.category} · {template.topicCount} topics ·{" "}
            {template.relationshipCount} connections
          </p>
        </div>
      </div>
    </button>
  )
}
