import { ReactFlowProvider } from "@xyflow/react"
import {
  ArchiveIcon,
  CloudOffIcon,
  FileQuestionIcon,
  LoaderCircleIcon,
  RotateCwIcon,
} from "lucide-react"
import { useEffect, useState } from "react"
import { Link, useParams } from "react-router"

import { EmptyState } from "@/components/app/empty-state"
import { useWorkspaceActions } from "@/components/app/workspace-actions-menu"
import { Button } from "@/components/ui/button"
import {
  closeWorkspace,
  openWorkspace,
  useOpenWorkspace,
  useWorkspaceListStatus,
} from "@/data/loaders"
import type { Workspace } from "@/domain/types"
import {
  ConnectTopicDialog,
  MoveTopicDialog,
} from "@/features/canvas/topic-dialogs"
import { useTopicCommands } from "@/features/canvas/use-topic-commands"
import { WorkspaceCanvas } from "@/features/canvas/workspace-canvas"
import { DetailsPanel } from "@/features/details/details-panel"
import { OutlineView } from "@/features/outline/outline-view"
import { useCanvasStore } from "@/store/canvas-store"
import { clearHistory } from "@/store/history"
import { useWorkspace } from "@/store/selectors"
import { useUIStore, type ViewMode } from "@/store/ui-store"
import { WorkspaceHeader } from "./workspace-header"

export function WorkspacePage() {
  const { workspaceId } = useParams()
  const workspace = useWorkspace(workspaceId)
  const listState = useWorkspaceListStatus((s) => s.state)
  const loadState = useOpenWorkspace((s) =>
    s.workspaceId === workspaceId ? s.state : "loading"
  )
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!workspaceId) return
    // Undo steps refer to the workspace they were made in.
    clearHistory()
    const controller = new AbortController()
    void openWorkspace(workspaceId, controller.signal)
    return () => {
      controller.abort()
      closeWorkspace()
    }
  }, [workspaceId, attempt])

  if (!workspace && (listState === "loading" || listState === "idle")) {
    return <CenteredSpinner />
  }

  if (!workspace || loadState === "not-found") {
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

  if (loadState === "error") {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <EmptyState
          icon={CloudOffIcon}
          title="Couldn't load this workspace"
          description="Check your connection and try again."
          action={
            <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>
              <RotateCwIcon /> Retry
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <WorkspaceView
      key={workspace.id}
      workspace={workspace}
      loading={loadState === "loading"}
    />
  )
}

function CenteredSpinner() {
  return (
    <div
      role="status"
      aria-label="Loading workspace"
      className="flex flex-1 items-center justify-center"
    >
      <LoaderCircleIcon className="size-5 animate-spin text-muted-foreground" />
    </div>
  )
}

function WorkspaceView({
  workspace,
  loading,
}: {
  workspace: Workspace
  loading: boolean
}) {
  const viewMode = useUIStore((s) => s.viewModes[workspace.id] ?? "map")
  const setViewMode = useUIStore((s) => s.setViewMode)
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
      {loading ? (
        <CenteredSpinner />
      ) : (
        <ReactFlowProvider>
          <WorkspaceBody workspaceId={workspace.id} viewMode={viewMode} />
        </ReactFlowProvider>
      )}
    </div>
  )
}

function WorkspaceBody({
  workspaceId,
  viewMode,
}: {
  workspaceId: string
  viewMode: ViewMode
}) {
  const commands = useTopicCommands(workspaceId)
  return (
    <div className="relative flex min-h-0 flex-1">
      <div className="relative min-w-0 flex-1">
        {viewMode === "map" ? (
          <WorkspaceCanvas workspaceId={workspaceId} />
        ) : (
          <div className="absolute inset-0 overflow-y-auto" data-outline-scroll>
            <OutlineView workspaceId={workspaceId} commands={commands} />
          </div>
        )}
      </div>
      <DetailsPanel commands={commands} />
      <MoveTopicDialog workspaceId={workspaceId} commands={commands} />
      <ConnectTopicDialog workspaceId={workspaceId} commands={commands} />
    </div>
  )
}
