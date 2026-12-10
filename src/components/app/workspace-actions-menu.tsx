import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CopyIcon,
  ExternalLinkIcon,
  PencilIcon,
  StarIcon,
  StarOffIcon,
  Trash2Icon,
} from "lucide-react"
import { useRef, type ReactNode } from "react"
import { useNavigate } from "react-router"
import { toast } from "sonner"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { Workspace } from "@/domain/types"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { useUIStore } from "@/store/ui-store"

export function useWorkspaceActions(workspace: Workspace) {
  const navigate = useNavigate()
  const store = useKnowledgeStore.getState
  const requestConfirm = useUIStore((s) => s.requestConfirm)

  return {
    open: () => navigate(`/w/${workspace.id}`),
    toggleStar: () => {
      store().toggleStar(workspace.id)
      toast(workspace.starred ? "Removed from starred" : "Added to starred")
    },
    duplicate: () => {
      const done = store().duplicateWorkspace(workspace.id)
      toast.promise(done, {
        loading: `Duplicating “${workspace.name}”…`,
        success: (id) => ({
          message: `Duplicated “${workspace.name}”`,
          action: { label: "Open", onClick: () => navigate(`/w/${id}`) },
        }),
        error: (error: Error) => ({
          message: "Couldn't duplicate the workspace",
          description: error.message,
        }),
      })
    },
    archive: () => {
      store().setArchived(workspace.id, true)
      toast(`Archived “${workspace.name}”`, {
        action: {
          label: "Undo",
          onClick: () => store().setArchived(workspace.id, false),
        },
      })
    },
    restore: () => {
      store().setArchived(workspace.id, false)
      toast.success(`Restored “${workspace.name}”`)
    },
    remove: (afterDelete?: () => void) =>
      requestConfirm({
        title: `Delete “${workspace.name}”?`,
        description:
          "This permanently deletes the workspace with all of its topics, notes and connections.",
        confirmLabel: "Delete workspace",
        destructive: true,
        onConfirm: async () => {
          try {
            await store().deleteWorkspace(workspace.id)
          } catch (error) {
            toast.error(`Couldn't delete “${workspace.name}”`, {
              description: error instanceof Error ? error.message : undefined,
            })
            return
          }
          afterDelete?.()
          toast(`Deleted “${workspace.name}”`)
        },
      }),
  }
}

export function WorkspaceActionsMenu({
  workspace,
  children,
  onRename,
  onDeleted,
  showOpen = true,
  align = "end",
}: {
  workspace: Workspace
  children: ReactNode
  onRename?: () => void
  onDeleted?: () => void
  showOpen?: boolean
  align?: "start" | "end"
}) {
  const actions = useWorkspaceActions(workspace)
  // Start inline renaming only after the menu has closed and released its
  // focus trap; otherwise the rename input cannot take focus.
  const renameOnClose = useRef(false)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        className="w-48"
        onCloseAutoFocus={(e) => {
          if (renameOnClose.current) {
            e.preventDefault()
            renameOnClose.current = false
            onRename?.()
          }
        }}
      >
        {showOpen && (
          <DropdownMenuItem onSelect={actions.open}>
            <ExternalLinkIcon /> Open
          </DropdownMenuItem>
        )}
        {onRename && (
          <DropdownMenuItem
            onSelect={() => {
              renameOnClose.current = true
            }}
          >
            <PencilIcon /> Rename
          </DropdownMenuItem>
        )}
        {!workspace.archived && (
          <DropdownMenuItem onSelect={actions.toggleStar}>
            {workspace.starred ? <StarOffIcon /> : <StarIcon />}
            {workspace.starred ? "Unstar" : "Star"}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={actions.duplicate}>
          <CopyIcon /> Duplicate
        </DropdownMenuItem>
        {workspace.archived ? (
          <DropdownMenuItem onSelect={actions.restore}>
            <ArchiveRestoreIcon /> Restore
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={actions.archive}>
            <ArchiveIcon /> Archive
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => actions.remove(onDeleted)}
        >
          <Trash2Icon /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
