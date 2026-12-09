import { Page } from "@/components/app/app-shell"
import { TemplateCard } from "@/components/app/template-card"
import { TEMPLATES } from "@/domain/templates"

export function TemplatesPage() {
  return (
    <Page
      title="Templates"
      description="Each template comes with a sample hierarchy and cross-branch connections. Pick one to create a new workspace from it."
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TEMPLATES.map((t) => (
          <TemplateCard key={t.id} template={t} />
        ))}
      </div>
    </Page>
  )
}
