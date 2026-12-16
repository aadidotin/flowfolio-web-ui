import {
  ChevronRightIcon,
  ListTreeIcon,
  NetworkIcon,
  Redo2Icon,
  SearchIcon,
  PanelRightIcon,
  EllipsisIcon,
  StarIcon,
  Undo2Icon,
} from "lucide-react"
import { useState, type ReactNode } from "react"
import { Link, useNavigate } from "react-router"
import { cn } from "cn"

import { MobileMenuButton } from "@/components/app/app-shell"
import { MOD_KEY } from "@/components/app/app-sidebar"
import { IconColorPicker } from "@/components/app/create-workspace-dialog"
import { InlineEditable } from "@/components/app/inline-editable"
import { WorkspaceActionsMenu } from "@/components/app/workspace-actions-menu"
import { WorkspaceIcon } from "@/components/app/workspace-icon"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { Workspace } from "@/domain/types"
import { runRedo, runUndo } from "@/components/app/global-shortcuts"
import { useHistory } from "@/store/history"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { useUIStore, type ViewMode } from "@/store/ui-store"
import { SaveIndicator } from "./save-indicator"
import { ShareDialog } from "./share-dialog"
import { useCanEdit } from "./use-can-edit"
import { PresenceAvatars } from "./presence-avatars"
import { isShared } from "@/store/permissions"

function IconButton({
  label,
  shortcut,
  children,
  ...props
}: React.ComponentProps<typeof Button> & {
  label: string
  shortcut?: string
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* span keeps the tooltip working when the button is disabled */}
        <span
          tabIndex={props.disabled ? 0 : -1}
          className="inline-flex rounded-lg outline-none"
        >
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            className="text-muted-foreground"
            {...props}
          >
            {children}
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {shortcut && <span className="ml-1.5 opacity-60">{shortcut}</span>}
      </TooltipContent>
    </Tooltip>
  )
}

const VIEW_MODES: {
  value: ViewMode
  label: string
  icon: typeof NetworkIcon
}[] = [
  { value: "map", label: "Map", icon: NetworkIcon },
  { value: "outline", label: "Outline", icon: ListTreeIcon },
]

export function ViewModeSwitcher({
  value,
  onChange,
}: {
  value: ViewMode
  onChange: (mode: ViewMode) => void
}) {
  return (
    <div
      role="tablist"
      aria-label="View mode"
      className="inline-flex gap-0.5 rounded-md border bg-card/60 p-0.5"
    >
      {VIEW_MODES.map(({ value: v, label, icon: Icon }) => (
        <button
          key={v}
          role="tab"
          aria-selected={value === v}
          onClick={() => onChange(v)}
          className={cn(
            "inline-flex h-7 items-center gap-1.5 rounded-[4px] px-2.5 font-mono text-[10.5px] font-medium tracking-[0.08em] text-muted-foreground uppercase transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
            value === v &&
              "bg-ink text-ink-foreground hover:text-ink-foreground"
          )}
        >
          <Icon className="size-3.5" />
          <span className="hidden sm:inline">{label}</span>
        </button>
      ))}
    </div>
  )
}

export function WorkspaceHeader({
  workspace,
  viewMode,
  onViewModeChange,
}: {
  workspace: Workspace
  viewMode: ViewMode
  onViewModeChange: (mode: ViewMode) => void
}) {
  const navigate = useNavigate()
  const updateWorkspace = useKnowledgeStore((s) => s.updateWorkspace)
  const toggleStar = useKnowledgeStore((s) => s.toggleStar)
  const setCommandOpen = useUIStore((s) => s.setCommandOpen)
  const [renaming, setRenaming] = useState(false)
  const canUndo = useHistory((s) => s.canUndo)
  const canRedo = useHistory((s) => s.canRedo)
  const editable = useCanEdit(workspace.id)

  return (
    <header className="flex min-h-13 shrink-0 items-center gap-2 border-b bg-background px-3 py-2 md:px-4">
      <MobileMenuButton />

      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <div className="hidden sm:block">
          {editable ? (
            <IconColorPicker
              icon={workspace.icon}
              color={workspace.color}
              onIconChange={(icon) => updateWorkspace(workspace.id, { icon })}
              onColorChange={(color) =>
                updateWorkspace(workspace.id, { color })
              }
            />
          ) : (
            <WorkspaceIcon
              icon={workspace.icon}
              color={workspace.color}
              size="lg"
            />
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <nav
            aria-label="Breadcrumb"
            className="label-mono hidden min-w-0 items-center gap-1 text-muted-foreground sm:flex"
          >
            <Link
              to={
                workspace.archived
                  ? "/archived"
                  : isShared(workspace)
                    ? "/shared"
                    : "/workspaces"
              }
              className="shrink-0 rounded hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              {workspace.archived
                ? "Archived"
                : isShared(workspace)
                  ? "Shared with me"
                  : "My Workspaces"}
            </Link>
            <ChevronRightIcon className="size-3 shrink-0" />
            <span aria-current="page" className="truncate">
              {workspace.name}
            </span>
          </nav>
          <div className="flex min-w-0 items-center gap-1.5">
            {!editable ? (
              <h1 className="min-w-0 truncate text-[15px] font-semibold tracking-tight sm:max-w-[40%] sm:shrink-0">
                {workspace.name || "Untitled workspace"}
              </h1>
            ) : (
              <InlineEditable
                ariaLabel="Workspace title"
                value={workspace.name}
                placeholder="Untitled workspace"
                editing={renaming}
                onEditingChange={setRenaming}
                onCommit={(name) =>
                  updateWorkspace(workspace.id, {
                    name: name || "Untitled workspace",
                  })
                }
                className="min-w-0 truncate text-[15px] font-semibold tracking-tight sm:max-w-[40%] sm:shrink-0"
              />
            )}
            <button
              aria-label={
                workspace.starred ? "Unstar workspace" : "Star workspace"
              }
              aria-pressed={workspace.starred}
              onClick={() => toggleStar(workspace.id)}
              className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <StarIcon
                className={cn(
                  "size-3.5",
                  workspace.starred && "fill-amber-400 text-amber-400"
                )}
              />
            </button>
            <span
              className="hidden text-muted-foreground/50 md:inline"
              aria-hidden
            >
              ·
            </span>
            {!editable ? (
              <p className="hidden min-w-0 flex-1 truncate text-sm text-muted-foreground md:block">
                {workspace.description}
              </p>
            ) : (
              <InlineEditable
                ariaLabel="Workspace description"
                value={workspace.description}
                placeholder="Add a description"
                maxLength={240}
                onCommit={(description) =>
                  updateWorkspace(workspace.id, { description })
                }
                className="hidden min-w-0 flex-1 text-sm text-muted-foreground md:block"
              />
            )}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <SaveIndicator updatedAt={workspace.updatedAt} />

        {editable && (
          <div className="hidden items-center sm:flex">
            <IconButton
              label="Undo"
              shortcut={`${MOD_KEY}Z`}
              disabled={!canUndo}
              onClick={runUndo}
            >
              <Undo2Icon />
            </IconButton>
            <IconButton
              label="Redo"
              shortcut={`${MOD_KEY}⇧Z`}
              disabled={!canRedo}
              onClick={runRedo}
            >
              <Redo2Icon />
            </IconButton>
          </div>
        )}
        {editable && (
          <Separator
            orientation="vertical"
            className="mx-1 hidden h-5! sm:block"
          />
        )}
        <IconButton
          label="Search"
          shortcut={`${MOD_KEY}K`}
          onClick={() => setCommandOpen(true)}
        >
          <SearchIcon />
        </IconButton>
        <ViewModeSwitcher value={viewMode} onChange={onViewModeChange} />
        <WorkspaceActionsMenu
          workspace={workspace}
          showOpen={false}
          onRename={editable ? () => setRenaming(true) : undefined}
          onDeleted={() => navigate("/")}
        >
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Workspace options"
            title="Workspace options"
            className="text-muted-foreground"
          >
            <EllipsisIcon />
          </Button>
        </WorkspaceActionsMenu>
        <DetailsToggle />
        {!editable && (
          <span className="label-mono hidden rounded-[3px] border border-primary/40 bg-primary/10 px-2 py-0.5 text-primary sm:inline">
            View only
          </span>
        )}
        <PresenceAvatars />
        <ShareDialog workspace={workspace} />
      </div>
    </header>
  )
}

function DetailsToggle() {
  const open = useUIStore((s) => s.detailsPanelOpen)
  const setOpen = useUIStore((s) => s.setDetailsPanelOpen)
  return (
    <IconButton
      label={open ? "Hide details panel" : "Show details panel"}
      shortcut="I"
      aria-pressed={open}
      onClick={() => setOpen(!open)}
      className={cn(
        "text-muted-foreground",
        open &&
          "bg-ink text-ink-foreground hover:bg-ink/90 hover:text-ink-foreground"
      )}
    >
      <PanelRightIcon />
    </IconButton>
  )
}
