import { Page } from "@/components/app/app-shell"
import { TemplateGrid } from "@/components/app/template-grid"

export function TemplatesPage() {
  return (
    <Page
      title="Templates"
      description="Each template comes with a sample hierarchy and cross-branch connections. Pick one to create a new workspace from it."
    >
      <TemplateGrid className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" />
    </Page>
  )
}
