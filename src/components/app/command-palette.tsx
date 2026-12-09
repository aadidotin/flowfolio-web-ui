import {
  ArchiveIcon,
  FileTextIcon,
  LayoutDashboardIcon,
  LayoutTemplateIcon,
  MoonIcon,
  PlusIcon,
  SettingsIcon,
  SunIcon,
} from "lucide-react"
import { useEffect, useMemo } from "react"
import { useNavigate } from "react-router"

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command"
import { useTheme } from "@/components/theme-provider"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { useUIStore } from "@/store/ui-store"
import { WorkspaceIcon } from "./workspace-icon"

const stripHtml = (html: string) => html.replace(/<[^>]+>/g, " ")

/**
 * Word-prefix matching: every search term must start a word somewhere in
 * the item. Title/name matches (the first keyword) rank above matches in
 * descriptions, tags or notes.
 */
export function filterItems(_value: string, search: string, keywords: string[] = []) {
  const terms = search.toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return 1
  const [primary = "", ...rest] = keywords.map((k) => k.toLowerCase())
  const startsWord = (text: string, term: string) =>
    text.startsWith(term) || text.includes(` ${term}`) || text.includes(`-${term}`)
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
  const openCreate = useUIStore((s) => s.openCreateWorkspace)
  const navigate = useNavigate()
  const { setTheme } = useTheme()

  const workspaces = useKnowledgeStore((s) => s.workspaces)
  const topics = useKnowledgeStore((s) => s.topics)
  const notes = useKnowledgeStore((s) => s.notes)
  const tags = useKnowledgeStore((s) => s.tags)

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

  const topicItems = useMemo(() => {
    if (!open) return []
    const noteText = new Map<string, string>()
    for (const n of Object.values(notes)) {
      noteText.set(n.topicId, `${noteText.get(n.topicId) ?? ""} ${n.title} ${stripHtml(n.content)}`)
    }
    return Object.values(topics)
      .filter((t) => workspaces[t.workspaceId] && !workspaces[t.workspaceId].archived)
      .map((t) => ({
        topic: t,
        workspace: workspaces[t.workspaceId],
        keywords: [
          t.description,
          ...t.tagIds.map((id) => tags[id]?.name ?? ""),
          noteText.get(t.id) ?? "",
        ].filter(Boolean),
      }))
  }, [open, topics, workspaces, notes, tags])

  const run = (fn: () => void) => {
    setOpen(false)
    fn()
  }

  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Search" description="Search workspaces, topics, notes and tags">
      <Command filter={filterItems}>
        <CommandInput placeholder="Search workspaces, topics, notes, tags…" />
        <CommandList className="max-h-[min(60vh,420px)]">
          <CommandEmpty>No results found.</CommandEmpty>

          <CommandGroup heading="Workspaces">
            {Object.values(workspaces)
              .sort((a, b) => Number(a.archived) - Number(b.archived) || b.updatedAt - a.updatedAt)
              .map((w) => (
                <CommandItem
                  key={w.id}
                  value={`workspace ${w.id} ${w.name}`}
                  keywords={[w.name, w.description]}
                  onSelect={() => run(() => navigate(`/w/${w.id}`))}
                >
                  <WorkspaceIcon icon={w.icon} color={w.color} size="xs" />
                  <span className="truncate">{w.name}</span>
                  {w.archived && <ArchiveIcon className="ml-auto size-3.5 text-muted-foreground" />}
                </CommandItem>
              ))}
          </CommandGroup>

          {topicItems.length > 0 && (
            <CommandGroup heading="Topics">
              {topicItems.map(({ topic, workspace, keywords }) => (
                <CommandItem
                  key={topic.id}
                  value={`topic ${topic.id} ${topic.title}`}
                  keywords={[topic.title, ...keywords]}
                  onSelect={() => run(() => navigate(`/w/${workspace.id}?topic=${topic.id}`))}
                >
                  {topic.icon ? (
                    <span className="w-4 text-center text-sm leading-none">{topic.icon}</span>
                  ) : (
                    <FileTextIcon />
                  )}
                  <span className="truncate">{topic.title}</span>
                  <span className="ml-auto truncate pl-3 text-xs text-muted-foreground">
                    {workspace.name}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          <CommandSeparator />
          <CommandGroup heading="Actions">
            <CommandItem value="action new workspace create" keywords={["New workspace", "create add"]} onSelect={() => run(() => openCreate())}>
              <PlusIcon /> New workspace
            </CommandItem>
            <CommandItem value="action go dashboard home" keywords={["Go to dashboard", "home"]} onSelect={() => run(() => navigate("/"))}>
              <LayoutDashboardIcon /> Go to dashboard
            </CommandItem>
            <CommandItem value="action go templates" keywords={["Browse templates"]} onSelect={() => run(() => navigate("/templates"))}>
              <LayoutTemplateIcon /> Browse templates
            </CommandItem>
            <CommandItem value="action go settings preferences" keywords={["Settings", "preferences"]} onSelect={() => run(() => navigate("/settings"))}>
              <SettingsIcon /> Settings
            </CommandItem>
            <CommandItem value="action theme light mode" keywords={["Switch to light mode", "theme"]} onSelect={() => run(() => setTheme("light"))}>
              <SunIcon /> Switch to light mode
            </CommandItem>
            <CommandItem value="action theme dark mode" keywords={["Switch to dark mode", "theme"]} onSelect={() => run(() => setTheme("dark"))}>
              <MoonIcon /> Switch to dark mode
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
