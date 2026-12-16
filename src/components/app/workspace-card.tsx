import { MoreHorizontalIcon, StarIcon, UsersIcon } from "lucide-react"
import { useMemo } from "react"
import { Link } from "react-router"

import { Button } from "@/components/ui/button"
import type { Workspace } from "@/domain/types"
import { timeAgo, useNow } from "@/lib/time"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { isShared } from "@/store/permissions"
import { SharedMark } from "./shared-mark"
import { WorkspaceActionsMenu } from "./workspace-actions-menu"
import { WorkspaceIcon } from "./workspace-icon"
import { WorkspacePreview } from "./workspace-preview"

export function WorkspaceCard({ workspace }: { workspace: Workspace }) {
  const preview = useMemo(
    () =>
      (workspace.preview ?? []).map((p) => ({
        id: p.id,
        parentId: p.parentId,
        position: { x: p.x, y: p.y },
      })),
    [workspace.preview]
  )
  const count = workspace.topicCount
  const toggleStar = useKnowledgeStore((s) => s.toggleStar)
  const now = useNow()
  const shared = isShared(workspace)

  return (
    <div className="group/card relative flex flex-col overflow-hidden rounded-md border bg-card/80 transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-foreground/30 hover:shadow-[0_14px_30px_-14px_color-mix(in_oklab,black_35%,transparent)]">
      <Link
        to={`/w/${workspace.id}`}
        className="absolute inset-0 z-0 rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        aria-label={`Open ${workspace.name}`}
      />
      <div className="ink-grid pointer-events-none relative m-2 mb-0 h-28 rounded-[3px] px-4 py-3">
        <WorkspacePreview topics={preview} color={workspace.color} />
      </div>
      <div className="pointer-events-none flex flex-1 flex-col gap-1.5 p-4">
        <div className="flex items-start gap-2.5">
          <WorkspaceIcon
            icon={workspace.icon}
            color={workspace.color}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[15px] font-semibold tracking-tight">
              {workspace.name}
            </h3>
            <p className="line-clamp-2 min-h-8 text-xs leading-4 text-muted-foreground">
              {workspace.description || "No description"}
            </p>
          </div>
        </div>
        <div className="label-mono mt-auto flex items-center gap-2 border-t border-dashed pt-2.5 text-muted-foreground">
          <span>
            {count} {count === 1 ? "topic" : "topics"}
          </span>
          <span aria-hidden>·</span>
          <span>Edited {timeAgo(workspace.updatedAt, now)}</span>
        </div>
        {shared ? (
          <div className="label-mono flex min-w-0 items-center gap-1.5 text-muted-foreground">
            <SharedMark className="size-3" />
            <span className="truncate">
              Shared by {workspace.owner?.fullName ?? "someone"}
            </span>
          </div>
        ) : (
          workspace.memberCount > 1 && (
            <div className="label-mono flex items-center gap-1.5 text-muted-foreground">
              <UsersIcon className="size-3" aria-hidden />
              {workspace.memberCount} members
            </div>
          )
        )}
      </div>
      <div className="absolute top-3.5 right-3.5 z-10 flex gap-1">
        {!workspace.archived && (
          <Button
            variant="secondary"
            size="icon-sm"
            aria-label={
              workspace.starred ? "Unstar workspace" : "Star workspace"
            }
            aria-pressed={workspace.starred}
            className={
              workspace.starred
                ? "glass"
                : "glass opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100"
            }
            onClick={() => toggleStar(workspace.id)}
          >
            <StarIcon
              className={
                workspace.starred ? "fill-amber-400 text-amber-400" : undefined
              }
            />
          </Button>
        )}
        <WorkspaceActionsMenu workspace={workspace}>
          <Button
            variant="secondary"
            size="icon-sm"
            aria-label="Workspace actions"
            className="glass opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100"
          >
            <MoreHorizontalIcon />
          </Button>
        </WorkspaceActionsMenu>
      </div>
    </div>
  )
}
