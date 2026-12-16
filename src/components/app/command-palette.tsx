import {
  ArchiveIcon,
  CheckIcon,
  ClockIcon,
  FileTextIcon,
  KeyboardIcon,
  LoaderCircleIcon,
  LayoutDashboardIcon,
  LayoutTemplateIcon,
  ListTreeIcon,
  MoonIcon,
  PlusIcon,
  SettingsIcon,
  StarIcon,
  SunIcon,
  TagIcon,
  XIcon,
} from "lucide-react"
import { useEffect, useMemo, useState, type ReactNode } from "react"
import { useMatch, useNavigate } from "react-router"
import { cn } from "cn"

import {
  Command,
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command"
import { useTheme } from "@/components/theme-provider"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  isFiltering,
  NO_FILTERS,
  tagNames,
  terms,
  useAllTags,
  useSearch,
  type SearchFilters,
  type TopicHit,
} from "@/data/search"
import { useCanvasStore } from "@/store/canvas-store"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { useUIStore } from "@/store/ui-store"
import { WorkspaceIcon } from "./workspace-icon"

/**
 * Word-prefix matching: every search term must start a word somewhere in
 * the item. Title/name matches (the first keyword) rank above matches in
 * descriptions, tags or notes.
 */
export function filterItems(
  _value: string,
  search: string,
  keywords: string[] = []
) {
  const terms = search.toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return 1
  const [primary = "", ...rest] = keywords.map((k) => k.toLowerCase())
  const startsWord = (text: string, term: string) =>
    text.startsWith(term) ||
    text.includes(` ${term}`) ||
    text.includes(`-${term}`)
  const secondary = rest.join(" ")
  let score = 0
  for (const term of terms) {
    if (startsWord(primary, term)) score += 2
    else if (startsWord(secondary, term)) score += 1
    else return 0
  }
  return score / (terms.length * 2)
}

/** Global search + command palette (Ctrl/Cmd + K). */
export function CommandPalette() {
  const open = useUIStore((s) => s.commandOpen)
  const setOpen = useUIStore((s) => s.setCommandOpen)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen(!useUIStore.getState().commandOpen)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [setOpen])

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Search"
      description="Search workspaces, topics, notes and tags"
      className="sm:max-w-xl"
    >
      {/* Remounted on open so query and filters start fresh. */}
      {open && <PaletteBody close={() => setOpen(false)} />}
    </CommandDialog>
  )
}

const ACTIONS: { id: string; label: string; icon: ReactNode; words: string }[] =
  [
    {
      id: "new",
      label: "New workspace",
      icon: <PlusIcon />,
      words: "create add",
    },
    {
      id: "dashboard",
      label: "Go to dashboard",
      icon: <LayoutDashboardIcon />,
      words: "home",
    },
    {
      id: "templates",
      label: "Browse templates",
      icon: <LayoutTemplateIcon />,
      words: "",
    },
    {
      id: "settings",
      label: "Settings",
      icon: <SettingsIcon />,
      words: "preferences",
    },
    {
      id: "shortcuts",
      label: "Keyboard shortcuts",
      icon: <KeyboardIcon />,
      words: "keys help",
    },
    {
      id: "light",
      label: "Switch to light mode",
      icon: <SunIcon />,
      words: "theme",
    },
    {
      id: "dark",
      label: "Switch to dark mode",
      icon: <MoonIcon />,
      words: "theme",
    },
  ]

function PaletteBody({ close }: { close: () => void }) {
  const navigate = useNavigate()
  const { setTheme } = useTheme()
  const openCreate = useUIStore((s) => s.openCreateWorkspace)
  const currentWs = useMatch("/w/:workspaceId")?.params.workspaceId ?? null

  const workspaces = useKnowledgeStore((s) => s.workspaces)
  const allTags = useAllTags()

  const [query, setQuery] = useState("")
  const [filters, setFilters] = useState<SearchFilters>(NO_FILTERS)
  const set = (patch: Partial<SearchFilters>) =>
    setFilters((f) => ({ ...f, ...patch }))
  const filtering = isFiltering(filters)
  const q = query.trim()

  // No query and no filters: the 6 most recently edited topics.
  const browsing = !q && !filtering
  const results = useSearch(q, filters, browsing ? 6 : undefined)
  const topicResults = results.topics
  const workspaceResults =
    browsing ||
    filters.hasNotes ||
    filters.hasSubtopics ||
    filters.recent ||
    filters.tags.length
      ? []
      : results.workspaces
  const tagOptions = useMemo(
    () => tagNames(allTags.list, filters.workspaceId),
    [allTags.list, filters.workspaceId]
  )
  const actions = !filtering
    ? ACTIONS.filter(
        (a) =>
          !q ||
          terms(q).every((t) =>
            `${a.label} ${a.words}`.toLowerCase().includes(t)
          )
      )
    : []

  const run = (fn: () => void) => {
    close()
    fn()
  }
  const openTopic = (r: TopicHit) =>
    run(() => {
      const ui = useUIStore.getState()
      ui.setDetailsPanelOpen(true)
      ui.setDetailsTab(r.field === "note" ? "notes" : "overview")
      useCanvasStore.getState().flashTopic(r.topic.id)
      navigate(`/w/${r.workspace.id}?topic=${r.topic.id}`)
    })
  const runAction = (id: string) =>
    run(() => {
      if (id === "new") openCreate()
      if (id === "dashboard") navigate("/")
      if (id === "templates") navigate("/templates")
      if (id === "settings") navigate("/settings")
      if (id === "shortcuts") useUIStore.getState().setShortcutsOpen(true)
      if (id === "light") setTheme("light")
      if (id === "dark") setTheme("dark")
    })

  const shownTopics = topicResults
  const nothing =
    results.status !== "loading" &&
    shownTopics.length === 0 &&
    workspaceResults.length === 0 &&
    actions.length === 0

  return (
    <Command shouldFilter={false} loop>
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="Search workspaces, topics, notes, tags…"
      />
      <div
        className="flex flex-wrap items-center gap-1.5 border-b px-3 py-2"
        role="group"
        aria-label="Search filters"
      >
        {currentWs && workspaces[currentWs] && (
          <Chip
            active={filters.workspaceId === currentWs}
            onClick={() =>
              set({
                workspaceId: filters.workspaceId ? null : currentWs,
                tags: [],
              })
            }
            icon={<ListTreeIcon />}
          >
            This workspace
          </Chip>
        )}
        <Chip
          active={filters.starred}
          onClick={() => set({ starred: !filters.starred })}
          icon={<StarIcon />}
        >
          Starred
        </Chip>
        <Chip
          active={filters.recent}
          onClick={() => set({ recent: !filters.recent })}
          icon={<ClockIcon />}
        >
          Recently modified
        </Chip>
        <Chip
          active={filters.hasNotes}
          onClick={() => set({ hasNotes: !filters.hasNotes })}
          icon={<FileTextIcon />}
        >
          Has notes
        </Chip>
        <Chip
          active={filters.hasSubtopics}
          onClick={() => set({ hasSubtopics: !filters.hasSubtopics })}
          icon={<ListTreeIcon />}
        >
          Has subtopics
        </Chip>
        <TagFilter
          options={tagOptions}
          value={filters.tags}
          onChange={(tags) => set({ tags })}
        />
        {filtering && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setFilters(NO_FILTERS)}
            className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <XIcon className="size-3" /> Clear
          </button>
        )}
      </div>
      <CommandList className="max-h-[min(60vh,440px)]">
        {results.status === "loading" && shownTopics.length === 0 && (
          <div
            role="status"
            aria-label="Searching"
            className="flex justify-center py-6"
          >
            <LoaderCircleIcon className="size-4 animate-spin text-muted-foreground" />
          </div>
        )}
        {results.status === "error" && (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">
            Search isn't available right now. Check your connection.
          </p>
        )}
        {nothing && results.status === "ready" && (
          <div className="flex flex-col items-center gap-1 py-10 text-center">
            <p className="text-sm">No results{q ? ` for “${q}”` : ""}</p>
            <p className="text-xs text-muted-foreground">
              {filtering
                ? "Try removing a filter or searching for something broader."
                : "Try another word, a tag, or text from a note."}
            </p>
          </div>
        )}

        {shownTopics.length > 0 && (
          <CommandGroup
            heading={
              q || filtering
                ? `Topics · ${shownTopics.length}${shownTopics.length >= 60 ? "+" : ""}`
                : "Recently modified topics"
            }
          >
            {shownTopics.map((r) => (
              <CommandItem
                key={r.topic.id}
                value={`topic ${r.topic.id}`}
                onSelect={() => openTopic(r)}
                className="items-start"
              >
                <span className="mt-0.5 flex w-4 shrink-0 justify-center text-sm leading-none">
                  {r.topic.icon ?? (
                    <FileTextIcon className="size-4 text-muted-foreground" />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-medium">
                      <Mark text={r.topic.title || "Untitled"} query={q} />
                    </span>
                    {r.topic.tagIds.slice(0, 2).map((id) =>
                      allTags.byId[id] ? (
                        <span
                          key={id}
                          className="shrink-0 rounded-[3px] bg-muted px-1 font-mono text-[10px] text-muted-foreground uppercase"
                        >
                          <Mark text={allTags.byId[id].name} query={q} />
                        </span>
                      ) : null
                    )}
                  </span>
                  {r.snippet && (
                    <span className="line-clamp-1 text-xs text-muted-foreground">
                      {r.field === "note" && (
                        <span className="mr-1 inline-flex items-center gap-0.5 font-medium text-foreground/70">
                          <FileTextIcon className="size-3" />
                          Note:
                        </span>
                      )}
                      <Mark text={r.snippet} query={q} />
                    </span>
                  )}
                </span>
                <span className="mt-0.5 ml-2 flex max-w-36 shrink-0 items-center gap-1 truncate text-xs text-muted-foreground">
                  <WorkspaceIcon
                    icon={r.workspace.icon}
                    color={r.workspace.color}
                    size="xs"
                  />
                  <span className="truncate">{r.workspace.name}</span>
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {workspaceResults.length > 0 && (
          <CommandGroup heading="Workspaces">
            {workspaceResults.slice(0, q ? 8 : 6).map((w) => (
              <CommandItem
                key={w.id}
                value={`workspace ${w.id}`}
                onSelect={() => run(() => navigate(`/w/${w.id}`))}
              >
                <WorkspaceIcon icon={w.icon} color={w.color} size="xs" />
                <span className="truncate">
                  <Mark text={w.name} query={q} />
                </span>
                {w.starred && (
                  <StarIcon className="size-3 fill-amber-400 text-amber-400" />
                )}
                {w.archived && (
                  <ArchiveIcon className="ml-auto size-3.5 text-muted-foreground" />
                )}
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {actions.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Actions">
              {actions.map((a) => (
                <CommandItem
                  key={a.id}
                  value={`action ${a.id}`}
                  onSelect={() => runAction(a.id)}
                >
                  {a.icon} {a.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
      <div className="flex items-center gap-3 border-t border-foreground/10 px-3 py-1.5 font-mono text-[10.5px] text-muted-foreground">
        <span>↑↓ navigate</span>
        <span>↵ open</span>
        <span>Esc close</span>
        <span className="ml-auto">
          Searches titles, descriptions, tags and notes
        </span>
      </div>
    </Command>
  )
}

function Chip({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean
  onClick: () => void
  icon: ReactNode
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      // Keep focus in the search box so typing continues to search.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-full border px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground [&_svg]:size-3",
        active &&
          "border-primary/50 bg-primary/10 text-foreground hover:bg-primary/15"
      )}
    >
      {icon}
      {children}
    </button>
  )
}

function TagFilter({
  options,
  value,
  onChange,
}: {
  options: string[]
  value: string[]
  onChange: (tags: string[]) => void
}) {
  const [find, setFind] = useState("")
  const [open, setOpen] = useState(false)
  const shown = options.filter((o) =>
    o.toLowerCase().includes(find.trim().toLowerCase())
  )
  const toggle = (name: string) =>
    onChange(
      value.includes(name) ? value.filter((v) => v !== name) : [...value, name]
    )
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        setFind("")
        // Back to the search box (after Radix restores focus to the trigger).
        if (!o)
          requestAnimationFrame(() =>
            document.querySelector<HTMLInputElement>("[cmdk-input]")?.focus()
          )
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-pressed={value.length > 0}
          className={cn(
            "inline-flex h-6 items-center gap-1 rounded-full border px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
            value.length > 0 &&
              "border-primary/50 bg-primary/10 text-foreground"
          )}
        >
          <TagIcon className="size-3" />
          {value.length ? `Tags: ${value.join(", ")}` : "Tags"}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-52 p-1.5"
        onKeyDown={(e) => e.stopPropagation()}
      >
        <input
          autoFocus
          value={find}
          onChange={(e) => setFind(e.target.value)}
          placeholder="Find a tag"
          aria-label="Find a tag"
          className="mb-1 h-7 w-full rounded-md border bg-transparent px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        />
        <div className="flex max-h-56 flex-col overflow-y-auto">
          {shown.length === 0 && (
            <p className="px-2 py-1.5 text-xs text-muted-foreground">No tags</p>
          )}
          {shown.map((name) => (
            <button
              key={name}
              type="button"
              role="menuitemcheckbox"
              aria-checked={value.includes(name)}
              onClick={() => toggle(name)}
              className="flex items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-muted"
            >
              <span className="flex size-3.5 items-center justify-center rounded-sm border">
                {value.includes(name) && <CheckIcon className="size-3" />}
              </span>
              {name}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** Highlights search terms inside a piece of text. */
function Mark({ text, query }: { text: string; query: string }) {
  const ts = terms(query)
  if (!ts.length) return <>{text}</>
  const escaped = ts.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  const parts = text.split(new RegExp(`(${escaped.join("|")})`, "gi"))
  return (
    <>
      {parts.map((p, i) =>
        ts.includes(p.toLowerCase()) ? (
          <mark
            key={i}
            className="rounded-sm bg-amber-200/70 px-px text-inherit dark:bg-amber-400/30"
          >
            {p}
          </mark>
        ) : (
          p
        )
      )}
    </>
  )
}
