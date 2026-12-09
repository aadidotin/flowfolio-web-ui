import { ArrowRightIcon } from "lucide-react"
import { useMemo } from "react"

import { instantiateTemplate } from "@/domain/factory"
import type { WorkspaceTemplate } from "@/domain/templates"
import { useUIStore } from "@/store/ui-store"
import { WorkspaceIcon } from "./workspace-icon"
import { WorkspacePreview } from "./workspace-preview"

function countNodes(t: WorkspaceTemplate) {
  let n = 0
  const walk = (nodes: WorkspaceTemplate["roots"]) =>
    nodes.forEach((node) => {
      n++
      walk(node.children ?? [])
    })
  walk(t.roots)
  return n
}

export function TemplateCard({
  template,
  showPreview = true,
}: {
  template: WorkspaceTemplate
  showPreview?: boolean
}) {
  const openCreate = useUIStore((s) => s.openCreateWorkspace)
  const preview = useMemo(
    () =>
      showPreview
        ? Object.values(instantiateTemplate("preview", template, 0).topics)
        : [],
    [template, showPreview]
  )

  return (
    <button
      onClick={() => openCreate(template.id)}
      className="group/tpl flex flex-col overflow-hidden rounded-xl border bg-card text-left transition-[border-color,box-shadow] hover:border-foreground/15 hover:shadow-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      {showPreview && (
        <div className="dot-grid h-28 w-full border-b bg-muted/40 px-4 py-3 text-foreground">
          <WorkspacePreview topics={preview} color={template.color} />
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
            {template.category} · {countNodes(template)} topics ·{" "}
            {template.relations.length} connections
          </p>
        </div>
      </div>
    </button>
  )
}
