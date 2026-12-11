import {
  ArchiveIcon,
  LayoutGridIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  UsersIcon,
} from "lucide-react"
import { useEffect, useMemo, useState } from "react"

import { Page } from "@/components/app/app-shell"
import { EmptyState } from "@/components/app/empty-state"
import { WorkspaceCard } from "@/components/app/workspace-card"
import { WorkspaceListError } from "@/components/app/workspace-list-error"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { loadWorkspaceList, useWorkspaceListStatus } from "@/data/loaders"
import { useWorkspaceList } from "@/store/selectors"
import { useUIStore } from "@/store/ui-store"

type Filter = "active" | "shared" | "starred" | "archived"
type Sort = "updated" | "name" | "created"

const COPY: Record<
  Filter,
  {
    title: string
    empty: string
    emptyText: string
    icon: typeof LayoutGridIcon
  }
> = {
  active: {
    title: "My Workspaces",
    empty: "No workspaces yet",
    emptyText: "Create a workspace to start organizing your knowledge.",
    icon: LayoutGridIcon,
  },
  shared: {
    title: "Shared with me",
    empty: "Nothing shared with you yet",
    emptyText: "When someone invites you, the workspace appears here.",
    icon: UsersIcon,
  },
  starred: {
    title: "Starred",
    empty: "Nothing starred",
    emptyText: "Star the workspaces you use most to find them quickly.",
    icon: StarIcon,
  },
  archived: {
    title: "Archived",
    empty: "No archived workspaces",
    emptyText:
      "Archived workspaces are hidden from the dashboard but kept safe here.",
    icon: ArchiveIcon,
  },
}

export function WorkspaceListPage({ filter }: { filter: Filter }) {
  const lists = useWorkspaceList()
  const listState = useWorkspaceListStatus((s) => s.state)
  useEffect(() => {
    if (useWorkspaceListStatus.getState().state === "ready")
      void loadWorkspaceList()
  }, [])
  const openCreate = useUIStore((s) => s.openCreateWorkspace)
  const [query, setQuery] = useState("")
  const [sort, setSort] = useState<Sort>("updated")
  const copy = COPY[filter]

  const items = useMemo(() => {
    const q = query.trim().toLowerCase()
    const source = lists[filter]
    const filtered = q
      ? source.filter((w) =>
          `${w.name} ${w.description}`.toLowerCase().includes(q)
        )
      : source
    return [...filtered].sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : sort === "created"
          ? b.createdAt - a.createdAt
          : b.updatedAt - a.updatedAt
    )
  }, [lists, filter, query, sort])

  const total = lists[filter].length

  return (
    <Page
      title={copy.title}
      actions={
        (filter === "active" || filter === "starred") && (
          <Button size="sm" onClick={() => openCreate()}>
            <PlusIcon /> New workspace
          </Button>
        )
      }
    >
      {total > 0 && (
        <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative sm:w-72">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter workspaces…"
              className="pl-8"
              aria-label="Filter workspaces"
            />
          </div>
          <div className="flex items-center gap-2 sm:ml-auto">
            <span className="text-xs text-muted-foreground">
              {items.length} of {total}
            </span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              aria-label="Sort workspaces"
              className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm dark:bg-input/30"
            >
              <option value="updated">Last modified</option>
              <option value="created">Date created</option>
              <option value="name">Name</option>
            </select>
          </div>
        </div>
      )}

      {listState === "loading" || listState === "idle" ? (
        <div
          role="status"
          aria-label="Loading workspaces"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-52 animate-pulse rounded-xl border bg-muted/50"
            />
          ))}
        </div>
      ) : listState === "error" ? (
        <WorkspaceListError />
      ) : total === 0 ? (
        <EmptyState
          icon={copy.icon}
          title={copy.empty}
          description={copy.emptyText}
          action={
            filter === "active" && (
              <Button onClick={() => openCreate()}>
                <PlusIcon /> New workspace
              </Button>
            )
          }
        />
      ) : items.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          No workspaces match “{query}”.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((w) => (
            <WorkspaceCard key={w.id} workspace={w} />
          ))}
        </div>
      )}
    </Page>
  )
}
