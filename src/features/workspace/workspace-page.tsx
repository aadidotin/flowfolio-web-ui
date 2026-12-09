import { ReactFlowProvider } from "@xyflow/react"
import { ArchiveIcon, FileQuestionIcon } from "lucide-react"
import { useEffect } from "react"
import { Link, useParams, useSearchParams } from "react-router"

import { EmptyState } from "@/components/app/empty-state"
import { useWorkspaceActions } from "@/components/app/workspace-actions-menu"
import { Button } from "@/components/ui/button"
import type { Workspace } from "@/domain/types"
import {
  ConnectTopicDialog,
  MoveTopicDialog,
} from "@/features/canvas/topic-dialogs"
import { useTopicCommands } from "@/features/canvas/use-topic-commands"
import { WorkspaceCanvas } from "@/features/canvas/workspace-canvas"
import { DetailsPanel } from "@/features/details/details-panel"
import { useCanvasStore } from "@/store/canvas-store"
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

  // Selection belongs to the open workspace; clear it when leaving. (Reset on
  // unmount only: child effects such as search focus run before this one.)
  useEffect(() => useCanvasStore.getState().reset, [])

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

      {/* One React Flow store per workspace, shared by map, outline and panel. */}
      <ReactFlowProvider>
        <WorkspaceBody workspaceId={workspace.id}>
          {viewMode === "map" ? (
            <WorkspaceCanvas workspaceId={workspace.id} />
          ) : (
            <div className="absolute inset-0 overflow-y-auto">
              <OutlinePreview topics={topics} focusTopicId={focusTopicId} />
            </div>
          )}
        </WorkspaceBody>
      </ReactFlowProvider>
    </div>
  )
}

function WorkspaceBody({
  workspaceId,
  children,
}: {
  workspaceId: string
  children: React.ReactNode
}) {
  const commands = useTopicCommands(workspaceId)
  return (
    <div className="relative flex min-h-0 flex-1">
      <div className="relative min-w-0 flex-1">{children}</div>
      <DetailsPanel commands={commands} />
      <MoveTopicDialog workspaceId={workspaceId} commands={commands} />
      <ConnectTopicDialog workspaceId={workspaceId} commands={commands} />
    </div>
  )
}
