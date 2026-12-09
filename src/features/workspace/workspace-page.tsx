import { ArchiveIcon, FileQuestionIcon, NetworkIcon } from "lucide-react"
import { useEffect } from "react"
import { Link, useParams, useSearchParams } from "react-router"

import { EmptyState } from "@/components/app/empty-state"
import { useWorkspaceActions } from "@/components/app/workspace-actions-menu"
import { Button } from "@/components/ui/button"
import type { Workspace } from "@/domain/types"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { useWorkspace, useWorkspaceTopics } from "@/store/selectors"
import { useUIStore } from "@/store/ui-store"
import { OutlinePreview } from "./outline-preview"
import { WorkspaceHeader } from "./workspace-header"

export function WorkspacePage() {
  const { workspaceId } = useParams()
  const workspace = useWorkspace(workspaceId)
  const markOpened = useKnowledgeStore((s) => s.markOpened)

  useEffect(() => {
    if (workspaceId) markOpened(workspaceId)
  }, [workspaceId, markOpened])

  if (!workspace) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <EmptyState
          icon={FileQuestionIcon}
          title="Workspace not found"
          description="It may have been deleted, or the link is incorrect."
          action={
            <Button asChild variant="outline">
              <Link to="/">Back to dashboard</Link>
            </Button>
          }
        />
      </div>
    )
  }

  return <WorkspaceView key={workspace.id} workspace={workspace} />
}

function WorkspaceView({ workspace }: { workspace: Workspace }) {
  const viewMode = useUIStore((s) => s.viewModes[workspace.id] ?? "map")
  const setViewMode = useUIStore((s) => s.setViewMode)
  const topics = useWorkspaceTopics(workspace.id)
  const [params] = useSearchParams()
  const focusTopicId = params.get("topic")
  const { restore } = useWorkspaceActions(workspace)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <WorkspaceHeader
        workspace={workspace}
        viewMode={viewMode}
        onViewModeChange={(mode) => setViewMode(workspace.id, mode)}
      />
      {workspace.archived && (
        <div className="flex items-center gap-2 border-b bg-amber-500/10 px-4 py-2 text-sm">
          <ArchiveIcon className="size-4 text-amber-600 dark:text-amber-400" />
          <span className="flex-1">This workspace is archived.</span>
          <Button size="xs" variant="outline" onClick={restore}>
            Restore
          </Button>
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        {viewMode === "map" ? (
          <div className="dot-grid absolute inset-0 flex items-center justify-center bg-muted/30 p-6">
            <div className="max-w-sm rounded-xl border bg-card p-6 text-center shadow-sm">
              <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <NetworkIcon className="size-5" />
              </div>
              <h2 className="text-sm font-medium">The interactive map is coming next</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                This workspace has {topics.length} {topics.length === 1 ? "topic" : "topics"}. The
                pannable canvas lands in the next build. Until then, browse them in the Outline.
              </p>
              <Button
                size="sm"
                variant="outline"
                className="mt-4"
                onClick={() => setViewMode(workspace.id, "outline")}
              >
                Open outline
              </Button>
            </div>
          </div>
        ) : (
          <div className="absolute inset-0 overflow-y-auto">
            <OutlinePreview topics={topics} focusTopicId={focusTopicId} />
          </div>
        )}
      </div>
    </div>
  )
}
