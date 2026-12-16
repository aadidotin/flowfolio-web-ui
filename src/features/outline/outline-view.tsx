import {
  ChevronRightIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  CopyIcon,
  CornerDownRightIcon,
  FileTextIcon,
  IndentDecreaseIcon,
  IndentIncreaseIcon,
  Link2Icon,
  ListTreeIcon,
  MapIcon,
  MoreHorizontalIcon,
  MoveIcon,
  PanelRightIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
} from "react"
import { useSearchParams } from "react-router"
import { cn } from "cn"

import { EmptyState } from "@/components/app/empty-state"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { chipStyle, colorValue } from "@/domain/colors"
import { LAYOUT } from "@/domain/layout"
import { canReparent } from "@/domain/topic-ops"
import type { ID, Tag, Topic } from "@/domain/types"
import { TitleEditor } from "@/features/canvas/topic-node-parts"
import type { TopicCommands } from "@/features/canvas/use-topic-commands"
import { useCanvasStore } from "@/store/canvas-store"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { useWorkspaceTopics } from "@/store/selectors"
import { useUIStore } from "@/store/ui-store"
import { useCanEdit } from "@/features/workspace/use-can-edit"

const INDENT = 20

interface Row {
  topic: Topic
  depth: number
  childCount: number
  hasChildren: boolean
  expanded: boolean
}

type DropZone = { id: ID; zone: "before" | "after" | "inside" }

/**
 * Compact, keyboard-driven tree of the workspace hierarchy. Reads and writes
 * the same store as the map, so every change shows up in both views.
 */
export function OutlineView({
  workspaceId,
  commands,
}: {
  workspaceId: ID
  commands: TopicCommands
}) {
  const topics = useWorkspaceTopics(workspaceId)
  const editable = useCanEdit(workspaceId)
  const tags = useKnowledgeStore((s) => s.tags)
  const relationships = useKnowledgeStore((s) => s.relationships)
  const setCollapsed = useKnowledgeStore((s) => s.setCollapsed)
  const selected = useCanvasStore((s) => s.selectedTopicIds)
  const activeId = useCanvasStore((s) => s.activeTopicId)
  const editing = useCanvasStore((s) => s.editing)
  const flashId = useCanvasStore((s) => s.flashTopicId)
  const [query, setQuery] = useState("")
  const [drag, setDrag] = useState<ID | null>(null)
  const [drop, setDrop] = useState<DropZone | null>(null)
  const [menuFor, setMenuFor] = useState<ID | null>(null)
  const treeRef = useRef<HTMLDivElement>(null)

  const children = useMemo(() => {
    const map = new Map<ID | null, Topic[]>()
    const ids = new Set(topics.map((t) => t.id))
    for (const t of topics) {
      const key = t.parentId && ids.has(t.parentId) ? t.parentId : null
      const list = map.get(key) ?? []
      list.push(t)
      map.set(key, list)
    }
    for (const list of map.values()) list.sort((a, b) => a.order - b.order)
    return map
  }, [topics])

  const counts = useMemo(() => {
    const r: Record<ID, number> = {}
    for (const rel of Object.values(relationships)) {
      r[rel.sourceId] = (r[rel.sourceId] ?? 0) + 1
      r[rel.targetId] = (r[rel.targetId] ?? 0) + 1
    }
    return { links: r }
  }, [relationships])

  // Search: matching topics plus their ancestors, ignoring collapsed state.
  const q = query.trim().toLowerCase()
  const visibleIds = useMemo(() => {
    if (!q) return null
    const byId = new Map(topics.map((t) => [t.id, t]))
    const keep = new Set<ID>()
    for (const t of topics) {
      const hay = [
        t.title,
        t.description,
        ...t.tagIds.map((id) => tags[id]?.name ?? ""),
      ]
        .join(" ")
        .toLowerCase()
      if (!hay.includes(q)) continue
      for (
        let cur: Topic | undefined = t;
        cur && !keep.has(cur.id);
        cur = byId.get(cur.parentId ?? "")
      )
        keep.add(cur.id)
    }
    return keep
  }, [q, topics, tags])

  const rows = useMemo(() => {
    const out: Row[] = []
    const walk = (parent: ID | null, depth: number) => {
      for (const t of children.get(parent) ?? []) {
        if (visibleIds && !visibleIds.has(t.id)) continue
        const kids = children.get(t.id) ?? []
        const hasChildren = kids.length > 0
        const expanded = hasChildren && (visibleIds ? true : !t.collapsed)
        out.push({
          topic: t,
          depth,
          childCount: kids.length,
          hasChildren,
          expanded,
        })
        if (expanded) walk(t.id, depth + 1)
      }
    }
    walk(null, 0)
    return out
  }, [children, visibleIds])

  const matchCount = visibleIds
    ? topics.filter((t) => visibleIds.has(t.id) && matches(t, q, tags)).length
    : 0

  // Keep keyboard focus on the active row as it moves.
  const focusRow = (id: ID) =>
    requestAnimationFrame(() => {
      const el = treeRef.current?.querySelector<HTMLElement>(
        `[data-row-id="${id}"]`
      )
      el?.focus({ preventScroll: true })
      el?.scrollIntoView({ block: "nearest" })
    })

  // After inline editing ends, give focus back to the row.
  const wasEditing = useRef<ID | null>(null)
  useEffect(() => {
    if (editing) wasEditing.current = editing.topicId
    else if (wasEditing.current) {
      const id = useCanvasStore.getState().activeTopicId ?? wasEditing.current
      wasEditing.current = null
      if (!document.activeElement || document.activeElement === document.body)
        focusRow(id)
    }
  }, [editing])

  // `?topic=` (search results, links): select it, expand its branch, scroll to it.
  const [params, setParams] = useSearchParams()
  const focusParam = params.get("topic")
  useEffect(() => {
    if (!focusParam) return
    commands.focusTopic(focusParam)
    focusRow(focusParam)
    setParams(
      (p) => {
        p.delete("topic")
        return p
      },
      { replace: true }
    )
  }, [focusParam, commands, setParams])

  /** New top-level topics go below everything already on the map. */
  const addRoot = () => {
    const roots = children.get(null) ?? []
    const x = roots.length ? Math.min(...roots.map((r) => r.position.x)) : 0
    const y = topics.length
      ? Math.max(...topics.map((t) => t.position.y)) + LAYOUT.rowGap * 1.5
      : 0
    commands.createIndependent({ x, y })
  }

  const select = (id: ID, focus = true) => {
    const canvas = useCanvasStore.getState()
    canvas.setSelection([id])
    canvas.setActiveTopic(id)
    if (focus) focusRow(id)
  }

  const siblingsOf = (t: Topic) =>
    children.get(
      t.parentId && topics.some((x) => x.id === t.parentId) ? t.parentId : null
    ) ?? []

  const indent = (t: Topic) => {
    const sibs = siblingsOf(t)
    const i = sibs.findIndex((s) => s.id === t.id)
    const prev = sibs[i - 1]
    if (!prev) return
    commands.reorder(t.id, prev.id, (children.get(prev.id) ?? []).length)
    if (prev.collapsed) setCollapsed([prev.id], false)
    focusRow(t.id)
  }
  const outdent = (t: Topic) => {
    const parent = topics.find((x) => x.id === t.parentId)
    if (!parent) return
    const sibs = siblingsOf(parent)
    commands.reorder(
      t.id,
      parent.parentId,
      sibs.findIndex((s) => s.id === parent.id) + 1
    )
    focusRow(t.id)
  }
  const showOnMap = (id: ID) => {
    useUIStore.getState().setViewMode(workspaceId, "map")
    setParams((p) => {
      p.set("topic", id)
      return p
    })
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement
    if (target.closest("input, textarea, [contenteditable='true']")) return
    const i = rows.findIndex((r) => r.topic.id === activeId)
    const row = rows[i]
    const run = (fn: () => void) => {
      e.preventDefault()
      e.stopPropagation()
      fn()
    }
    const mod = e.metaKey || e.ctrlKey
    if (!row) {
      if (["ArrowDown", "ArrowUp", "Home"].includes(e.key) && rows[0])
        run(() => select(rows[0].topic.id))
      return
    }
    const t = row.topic
    // A viewer moves around and folds; the rest changes the map.
    const changes =
      e.altKey ||
      (mod && e.key.toLowerCase() === "d") ||
      (!mod &&
        ["Enter", "Tab", "F2", "Delete", "Backspace", "m", "M"].includes(e.key))
    if (changes && !editable) return
    if (e.altKey) {
      if (e.key === "ArrowUp")
        return run(() => (commands.shiftOrder(t.id, -1), focusRow(t.id)))
      if (e.key === "ArrowDown")
        return run(() => (commands.shiftOrder(t.id, 1), focusRow(t.id)))
      if (e.key === "ArrowRight") return run(() => indent(t))
      if (e.key === "ArrowLeft") return run(() => outdent(t))
      return
    }
    if (mod && e.key.toLowerCase() === "d")
      return run(() => commands.duplicate(t.id))
    if (mod) return
    switch (e.key) {
      case "ArrowDown":
        return run(() => rows[i + 1] && select(rows[i + 1].topic.id))
      case "ArrowUp":
        return run(() => rows[i - 1] && select(rows[i - 1].topic.id))
      case "Home":
        return run(() => select(rows[0].topic.id))
      case "End":
        return run(() => select(rows[rows.length - 1].topic.id))
      case "ArrowRight":
        return run(() => {
          if (row.hasChildren && !row.expanded) setCollapsed([t.id], false)
          else if (row.expanded && rows[i + 1]) select(rows[i + 1].topic.id)
        })
      case "ArrowLeft":
        return run(() => {
          if (row.expanded && !visibleIds) setCollapsed([t.id], true)
          else if (t.parentId) select(t.parentId)
        })
      case "Enter":
        return run(() => commands.createSibling(t.id))
      case "Tab":
        if (e.shiftKey) return run(() => outdent(t))
        return run(() => commands.createChild(t.id))
      case "F2":
        return run(() => commands.edit(t.id))
      case "Delete":
      case "Backspace":
        return run(() => commands.remove([t.id]))
      case "i":
      case "I":
        return run(() => {
          const ui = useUIStore.getState()
          ui.setDetailsPanelOpen(!ui.detailsPanelOpen)
        })
      case "m":
      case "M":
        return run(() => useCanvasStore.getState().setMovingTopic(t.id))
      case "Escape":
        return run(() => useCanvasStore.getState().clearSelection())
    }
  }

  // ---- Drag and drop -------------------------------------------------------

  const dragStart = (e: DragEvent, id: ID) => {
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("text/plain", id)
    setDrag(id)
  }
  const dragOver = (e: DragEvent, row: Row) => {
    if (!drag || drag === row.topic.id) return
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const y = (e.clientY - rect.top) / rect.height
    const zone: DropZone["zone"] =
      y < 0.28 ? "before" : y > 0.72 ? "after" : "inside"
    const parentId =
      zone === "inside" || (zone === "after" && row.expanded)
        ? row.topic.id
        : row.topic.parentId
    if (!canReparent(useKnowledgeStore.getState(), drag, parentId))
      return setDrop(null)
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
    if (drop?.id !== row.topic.id || drop.zone !== zone)
      setDrop({ id: row.topic.id, zone })
  }
  const dragEnd = () => {
    setDrag(null)
    setDrop(null)
  }
  const onDrop = (row: Row) => {
    if (!drag || !drop) return dragEnd()
    const t = row.topic
    const restOf = (parent: ID | null) =>
      (children.get(parent) ?? []).filter((s) => s.id !== drag)
    if (drop.zone === "inside") {
      commands.reorder(drag, t.id, restOf(t.id).length)
      if (t.collapsed) setCollapsed([t.id], false)
    } else if (drop.zone === "after" && row.expanded) {
      commands.reorder(drag, t.id, 0)
    } else {
      const rest = restOf(t.parentId)
      const at = rest.findIndex((s) => s.id === t.id)
      commands.reorder(drag, t.parentId, drop.zone === "before" ? at : at + 1)
    }
    select(drag)
    dragEnd()
  }

  // ---- Render --------------------------------------------------------------

  if (topics.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <EmptyState
          icon={ListTreeIcon}
          title="This workspace is empty"
          description={
            editable
              ? "Add a first topic, then press Tab for subtopics and Enter for siblings."
              : "Nobody has added a topic yet."
          }
          action={
            editable && (
              <Button onClick={() => addRoot()}>
                <PlusIcon /> Add topic
              </Button>
            )
          }
        />
      </div>
    )
  }

  return (
    <div
      className="mx-auto flex w-full max-w-3xl flex-col px-4 pt-4 pb-24 sm:px-8"
      onClick={(e) =>
        e.target === e.currentTarget &&
        useCanvasStore.getState().clearSelection()
      }
    >
      <div className="sticky top-0 z-10 -mx-2 mb-2 flex items-center gap-2 bg-background/80 px-2 py-2 backdrop-blur-md">
        <div className="relative min-w-0 flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setQuery("")
              if (e.key === "Enter" || e.key === "ArrowDown") {
                const first =
                  rows.find((r) => matches(r.topic, q, tags)) ?? rows[0]
                if (first) {
                  e.preventDefault()
                  select(first.topic.id)
                }
              }
            }}
            placeholder="Filter topics, descriptions and tags"
            aria-label="Filter outline"
            className="h-8 w-full rounded-[4px] border bg-card/70 pr-16 pl-8 font-mono text-xs outline-none placeholder:text-muted-foreground/70 focus-visible:ring-2 focus-visible:ring-ring/40"
          />
          {q && (
            <span className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1 text-xs text-muted-foreground">
              {matchCount} found
              <button
                type="button"
                aria-label="Clear filter"
                onClick={() => setQuery("")}
                className="rounded p-0.5 hover:bg-muted"
              >
                <XIcon className="size-3.5" />
              </button>
            </span>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Expand all"
          title="Expand all"
          onClick={() =>
            setCollapsed(
              topics.filter((t) => t.collapsed).map((t) => t.id),
              false
            )
          }
        >
          <ChevronsUpDownIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Collapse all"
          title="Collapse all"
          onClick={() =>
            setCollapsed(
              topics
                .filter(
                  (t) => !t.collapsed && (children.get(t.id)?.length ?? 0) > 0
                )
                .map((t) => t.id),
              true
            )
          }
        >
          <ChevronsDownUpIcon />
        </Button>
        {editable && (
          <Button size="sm" variant="outline" onClick={() => addRoot()}>
            <PlusIcon /> Topic
          </Button>
        )}
      </div>

      {q && rows.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">
          No topics match “{query.trim()}”.
        </p>
      )}

      <div
        ref={treeRef}
        role="tree"
        aria-label="Workspace outline"
        onKeyDown={onKeyDown}
        className="flex flex-col"
        onDragLeave={(e) =>
          !e.currentTarget.contains(e.relatedTarget as Node) && setDrop(null)
        }
      >
        {rows.map((row) => (
          <OutlineRow
            key={row.topic.id}
            row={row}
            query={q}
            tags={tags}
            noteCount={row.topic.noteCount}
            linkCount={counts.links[row.topic.id] ?? 0}
            selected={selected.includes(row.topic.id)}
            active={activeId === row.topic.id}
            focusable={activeId ? activeId === row.topic.id : row === rows[0]}
            editing={editing?.topicId === row.topic.id ? editing : null}
            dragging={drag === row.topic.id}
            flashing={flashId === row.topic.id}
            dropZone={drop?.id === row.topic.id ? drop.zone : null}
            menuOpen={menuFor === row.topic.id}
            onMenuOpenChange={(o) => setMenuFor(o ? row.topic.id : null)}
            commands={commands}
            editable={editable}
            onSelect={() => select(row.topic.id, false)}
            onToggle={() => setCollapsed([row.topic.id], row.expanded)}
            onIndent={() => indent(row.topic)}
            onOutdent={() => outdent(row.topic)}
            onShowOnMap={() => showOnMap(row.topic.id)}
            onDragStart={(e) => dragStart(e, row.topic.id)}
            onDragOver={(e) => dragOver(e, row)}
            onDrop={() => onDrop(row)}
            onDragEnd={dragEnd}
          />
        ))}
      </div>

      {!q && editable && (
        <button
          type="button"
          onClick={() => addRoot()}
          className="mt-1 flex h-8 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <PlusIcon className="size-4" /> Add topic
        </button>
      )}

      {!editable ? (
        <p className="mt-6 font-mono text-[10.5px] text-muted-foreground">
          <kbd className="text-foreground">↑↓</kbd> move ·{" "}
          <kbd className="text-foreground">←→</kbd> collapse/expand
        </p>
      ) : (
        <p className="mt-6 font-mono text-[10.5px] text-muted-foreground">
          <kbd className="text-foreground">↑↓</kbd> move ·{" "}
          <kbd className="text-foreground">←→</kbd> collapse/expand ·{" "}
          <kbd className="text-foreground">Enter</kbd> sibling ·{" "}
          <kbd className="text-foreground">Tab</kbd> subtopic ·{" "}
          <kbd className="text-foreground">F2</kbd> rename ·{" "}
          <kbd className="text-foreground">Alt+arrows</kbd> reorder &amp; indent
          · drag rows to rearrange
        </p>
      )}
    </div>
  )
}

function matches(t: Topic, q: string, tags: Record<ID, Tag>) {
  if (!q) return false
  return [t.title, t.description, ...t.tagIds.map((id) => tags[id]?.name ?? "")]
    .join(" ")
    .toLowerCase()
    .includes(q)
}

function Highlight({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>
  const i = text.toLowerCase().indexOf(query)
  if (i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-sm bg-amber-200/70 px-px text-inherit dark:bg-amber-400/30">
        {text.slice(i, i + query.length)}
      </mark>
      {text.slice(i + query.length)}
    </>
  )
}

function OutlineRow({
  row,
  query,
  tags,
  noteCount,
  linkCount,
  selected,
  active,
  focusable,
  editing,
  dragging,
  flashing,
  dropZone,
  menuOpen,
  onMenuOpenChange,
  commands,
  editable,
  onSelect,
  onToggle,
  onIndent,
  onOutdent,
  onShowOnMap,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: {
  row: Row
  query: string
  tags: Record<ID, Tag>
  noteCount: number
  linkCount: number
  selected: boolean
  active: boolean
  focusable: boolean
  editing: { topicId: ID; isNew: boolean } | null
  dragging: boolean
  flashing: boolean
  dropZone: DropZone["zone"] | null
  menuOpen: boolean
  onMenuOpenChange: (open: boolean) => void
  commands: TopicCommands
  editable: boolean
  onSelect: () => void
  onToggle: () => void
  onIndent: () => void
  onOutdent: () => void
  onShowOnMap: () => void
  onDragStart: (e: DragEvent) => void
  onDragOver: (e: DragEvent) => void
  onDrop: () => void
  onDragEnd: () => void
}) {
  const { topic: t, depth, hasChildren, expanded } = row
  const rowTags = t.tagIds
    .map((id) => tags[id])
    .filter(Boolean)
    .slice(0, 2)
  const pad = 8 + depth * INDENT

  return (
    <div
      role="treeitem"
      aria-level={depth + 1}
      aria-expanded={hasChildren ? expanded : undefined}
      aria-selected={selected}
      data-row-id={t.id}
      tabIndex={focusable ? 0 : -1}
      draggable={editable && !editing}
      onDragStart={onDragStart}
      onDragOver={editable ? onDragOver : undefined}
      onDrop={(e) => {
        e.preventDefault()
        if (editable) onDrop()
      }}
      onDragEnd={onDragEnd}
      onClick={onSelect}
      onDoubleClick={() => editable && commands.edit(t.id)}
      onContextMenu={(e) => {
        e.preventDefault()
        onSelect()
        onMenuOpenChange(true)
      }}
      className={cn(
        "group/row relative flex h-8 cursor-default items-center gap-1.5 rounded-[4px] pr-1 text-sm outline-none select-none",
        "hover:bg-foreground/[0.05] focus-visible:ring-2 focus-visible:ring-ring/40",
        selected &&
          "bg-primary/10 shadow-[inset_2px_0_0_var(--primary)] hover:bg-primary/14",
        active && "bg-primary/12",
        dragging && "opacity-40",
        flashing && "topic-flash",
        dropZone === "inside" && "bg-primary/15 ring-2 ring-primary/40"
      )}
      style={{ paddingLeft: pad }}
    >
      {/* Indentation guides */}
      {Array.from({ length: depth }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className="absolute inset-y-0 w-px bg-border"
          style={{ left: 8 + i * INDENT + 7 }}
        />
      ))}
      {dropZone === "before" && (
        <span
          aria-hidden
          className="absolute -top-px right-1 h-0.5 rounded bg-primary"
          style={{ left: pad }}
        />
      )}
      {dropZone === "after" && (
        <span
          aria-hidden
          className="absolute right-1 -bottom-px h-0.5 rounded bg-primary"
          style={{ left: expanded ? pad + INDENT : pad }}
        />
      )}

      <button
        type="button"
        tabIndex={-1}
        aria-label={expanded ? "Collapse" : "Expand"}
        onClick={(e) => {
          e.stopPropagation()
          if (hasChildren) onToggle()
        }}
        className={cn(
          "flex size-4 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-background",
          !hasChildren && "invisible"
        )}
      >
        <ChevronRightIcon
          className={cn(
            "size-3.5 transition-transform duration-150",
            expanded && "rotate-90"
          )}
        />
      </button>

      <span className="flex w-4 shrink-0 justify-center text-sm leading-none">
        {t.icon ?? (
          <span
            className={cn(
              "block rounded-full",
              depth === 0 ? "size-2" : "size-1.5"
            )}
            style={{
              background: t.color
                ? colorValue(t.color)
                : "var(--muted-foreground)",
              opacity: t.color ? 1 : 0.5,
            }}
          />
        )}
      </span>

      {editing ? (
        <div className="min-w-0 flex-1" onClick={(e) => e.stopPropagation()}>
          <TitleEditor
            topic={t}
            isNew={editing.isNew}
            commands={commands}
            className="rounded bg-background px-1 py-0.5 text-sm ring-2 ring-ring/40"
          />
        </div>
      ) : (
        <span
          className={cn(
            "min-w-0 truncate",
            depth === 0 &&
              "font-display text-[13px] font-semibold tracking-[0.04em] uppercase",
            !t.title && "text-muted-foreground italic"
          )}
        >
          <Highlight text={t.title || "Untitled"} query={query} />
        </span>
      )}

      {!editing && t.description && (
        <span className="hidden min-w-0 flex-1 truncate text-xs text-muted-foreground lg:inline">
          <Highlight text={t.description} query={query} />
        </span>
      )}
      <span className="flex-1" />

      {!editing && (
        <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] text-muted-foreground">
          {rowTags.map((tag) => (
            <span
              key={tag.id}
              className="hidden rounded-[3px] px-1 font-mono text-[10px] leading-4 font-medium tracking-wide uppercase sm:inline"
              style={chipStyle(tag.color)}
            >
              <Highlight text={tag.name} query={query} />
            </span>
          ))}
          {noteCount > 0 && (
            <span
              className="flex items-center gap-0.5"
              title={`${noteCount} note${noteCount > 1 ? "s" : ""}`}
            >
              <FileTextIcon className="size-3" />
              {noteCount}
            </span>
          )}
          {linkCount > 0 && (
            <span
              className="flex items-center gap-0.5"
              title={`${linkCount} connection${linkCount > 1 ? "s" : ""}`}
            >
              <Link2Icon className="size-3" />
              {linkCount}
            </span>
          )}
          {hasChildren && !expanded && (
            <span
              className="rounded-[3px] bg-muted px-1 font-mono text-[10px] leading-4 tabular-nums"
              title="Hidden subtopics"
            >
              +{row.childCount}
            </span>
          )}
        </span>
      )}

      {!editing && (
        <div
          className={cn(
            "flex shrink-0 items-center opacity-0 group-hover/row:opacity-100 group-focus-visible/row:opacity-100",
            (menuOpen || active) && "opacity-100"
          )}
        >
          {editable && (
            <button
              type="button"
              tabIndex={-1}
              aria-label={`Add subtopic to ${t.title}`}
              title="Add subtopic (Tab)"
              onClick={(e) => {
                e.stopPropagation()
                commands.createChild(t.id)
              }}
              className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-foreground"
            >
              <PlusIcon className="size-3.5" />
            </button>
          )}
          <DropdownMenu open={menuOpen} onOpenChange={onMenuOpenChange}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                tabIndex={-1}
                aria-label={`More actions for ${t.title}`}
                onClick={(e) => e.stopPropagation()}
                className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-foreground"
              >
                <MoreHorizontalIcon className="size-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-52"
              onCloseAutoFocus={(e) => e.preventDefault()}
            >
              {!editable ? (
                <>
                  <DropdownMenuItem onSelect={() => commands.openDetails(t.id)}>
                    <PanelRightIcon /> Open details{" "}
                    <DropdownMenuShortcut>I</DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={onShowOnMap}>
                    <MapIcon /> Show on map
                  </DropdownMenuItem>
                </>
              ) : (
                <>
                  <DropdownMenuItem onSelect={() => commands.createChild(t.id)}>
                    <PlusIcon /> Add subtopic{" "}
                    <DropdownMenuShortcut>Tab</DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => commands.createSibling(t.id)}
                  >
                    <CornerDownRightIcon /> Add sibling{" "}
                    <DropdownMenuShortcut>Enter</DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => commands.edit(t.id)}>
                    <PencilIcon /> Rename{" "}
                    <DropdownMenuShortcut>F2</DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => commands.openDetails(t.id)}>
                    <PanelRightIcon /> Open details{" "}
                    <DropdownMenuShortcut>I</DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={onShowOnMap}>
                    <MapIcon /> Show on map
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={onIndent}>
                    <IndentIncreaseIcon /> Indent{" "}
                    <DropdownMenuShortcut>Alt →</DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={onOutdent} disabled={!t.parentId}>
                    <IndentDecreaseIcon /> Outdent{" "}
                    <DropdownMenuShortcut>Alt ←</DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() =>
                      useCanvasStore.getState().setMovingTopic(t.id)
                    }
                  >
                    <MoveIcon /> Move to…{" "}
                    <DropdownMenuShortcut>M</DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => commands.duplicate(t.id)}>
                    <CopyIcon /> Duplicate
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => commands.remove([t.id])}
                  >
                    <Trash2Icon /> Delete{" "}
                    <DropdownMenuShortcut>Del</DropdownMenuShortcut>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  )
}
