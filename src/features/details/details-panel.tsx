import {
  ChevronRightIcon,
  CrosshairIcon,
  FileTextIcon,
  Link2Icon,
  PaperclipIcon,
  PanelRightCloseIcon,
  SmilePlusIcon,
  XIcon,
} from "lucide-react"
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { colorValue } from "@/domain/colors"
import { TOPIC_EMOJIS } from "@/domain/icons"
import type { ID, Topic } from "@/domain/types"
import type { TopicCommands } from "@/features/canvas/use-topic-commands"
import { useCanvasStore } from "@/store/canvas-store"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { useUIStore, type DetailsTab } from "@/store/ui-store"
import { ConnectionsTab } from "./connections-tab"
import { NotesTab } from "./notes-tab"
import { OverviewTab } from "./overview-tab"
import { ResourcesTab } from "./resources-tab"
import { useTopicCounts } from "./use-topic-content"
import { useFieldDraft } from "./use-field-draft"
import { useCanEdit } from "@/features/workspace/use-can-edit"

/**
 * Right-hand panel with everything about the active topic. Follows the
 * selection while open; collapsible, resizable, an overlay on small screens.
 */
export function DetailsPanel({ commands }: { commands: TopicCommands }) {
  const open = useUIStore((s) => s.detailsPanelOpen)
  const activeId = useCanvasStore((s) =>
    s.selectedTopicIds.length > 1 ? null : s.activeTopicId
  )
  const topic = useKnowledgeStore((s) =>
    activeId ? s.topics[activeId] : undefined
  )
  const width = useUIStore((s) => s.detailsPanelWidth)

  if (!open || !topic) return null

  // Docked beside the canvas on desktop; an overlay on small screens. Done
  // with CSS breakpoints so there is no render where the canvas has no width.
  return (
    <aside
      aria-label="Topic details"
      data-shortcuts-off
      className={cn(
        "glass flex min-h-0 animate-in flex-col text-card-foreground duration-200 fade-in-0 slide-in-from-right-4",
        "max-md:absolute max-md:inset-y-0 max-md:right-0 max-md:z-30 max-md:w-full max-md:max-w-md max-md:rounded-l-xl max-md:shadow-2xl",
        "md:relative md:my-2 md:mr-2 md:w-(--panel-w) md:max-w-[60%] md:shrink-0 md:rounded-xl"
      )}
      style={{ "--panel-w": `${width}px` } as React.CSSProperties}
    >
      <ResizeHandle />
      <PanelBody key={topic.id} topic={topic} commands={commands} />
    </aside>
  )
}

function ResizeHandle() {
  const setWidth = useUIStore((s) => s.setDetailsPanelWidth)
  const onPointerDown = (e: ReactPointerEvent) => {
    e.preventDefault()
    const startX = e.clientX
    const startW = useUIStore.getState().detailsPanelWidth
    const move = (ev: PointerEvent) => setWidth(startW + (startX - ev.clientX))
    const up = () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      document.body.style.cursor = ""
    }
    document.body.style.cursor = "col-resize"
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
  }
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize details panel"
      tabIndex={0}
      onPointerDown={onPointerDown}
      onKeyDown={(e) => {
        const w = useUIStore.getState().detailsPanelWidth
        if (e.key === "ArrowLeft") setWidth(w + 24)
        if (e.key === "ArrowRight") setWidth(w - 24)
      }}
      className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize transition-colors hover:bg-primary/20 focus-visible:bg-primary/30 focus-visible:outline-none max-md:hidden"
    />
  )
}

function PanelBody({
  topic,
  commands,
}: {
  topic: Topic
  commands: TopicCommands
}) {
  const tab = useUIStore((s) => s.detailsTab)
  const setTab = useUIStore((s) => s.setDetailsTab)
  const counts = useTopicCounts(topic.id)

  return (
    <>
      <header className="flex flex-col gap-2 border-b border-foreground/10 px-4 pt-3 pb-3">
        <div className="flex items-center gap-1">
          <Breadcrumbs topic={topic} commands={commands} />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Center on map"
                onClick={() => {
                  commands.focusTopic(topic.id)
                  requestAnimationFrame(() => commands.centerOn(topic.id))
                }}
              >
                <CrosshairIcon />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Center on map</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Close details"
                onClick={() => useUIStore.getState().setDetailsPanelOpen(false)}
              >
                <PanelRightCloseIcon className="max-md:hidden" />
                <XIcon className="md:hidden" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Close details</TooltipContent>
          </Tooltip>
        </div>
        <div className="flex items-start gap-2">
          <IconPicker topic={topic} commands={commands} />
          <TitleField key={topic.id} topic={topic} commands={commands} />
        </div>
      </header>

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as DetailsTab)}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        <TabsList className="mx-4 mt-3 grid w-auto grid-cols-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="notes">
            <FileTextIcon className="max-[380px]:hidden" />
            Notes
            <Count n={counts.notes} />
          </TabsTrigger>
          <TabsTrigger value="connections">
            <Link2Icon className="max-[380px]:hidden" />
            Links
            <Count n={counts.connections} />
          </TabsTrigger>
          <TabsTrigger value="resources">
            <PaperclipIcon className="max-[380px]:hidden" />
            Files
            <Count n={counts.attachments} />
          </TabsTrigger>
        </TabsList>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <TabsContent value="overview" className="p-4">
            <OverviewTab topic={topic} commands={commands} />
          </TabsContent>
          <TabsContent value="notes" className="p-4">
            <NotesTab topic={topic} />
          </TabsContent>
          <TabsContent value="connections" className="p-4">
            <ConnectionsTab topic={topic} commands={commands} />
          </TabsContent>
          <TabsContent value="resources" className="p-4">
            <ResourcesTab topic={topic} />
          </TabsContent>
        </div>
      </Tabs>
    </>
  )
}

function Count({ n }: { n: number }) {
  if (!n) return null
  return (
    <span className="rounded-[3px] bg-current/15 px-1 font-mono text-[10px] leading-4 tabular-nums">
      {n}
    </span>
  )
}

function Breadcrumbs({
  topic,
  commands,
}: {
  topic: Topic
  commands: TopicCommands
}) {
  const ancestors = useKnowledgeStore((s) => {
    const list: { id: ID; title: string }[] = []
    for (
      let p = topic.parentId;
      p && list.length < 20;
      p = s.topics[p]?.parentId ?? null
    ) {
      const t = s.topics[p]
      if (!t) break
      list.unshift({ id: t.id, title: t.title })
    }
    return JSON.stringify(list)
  })
  const list = JSON.parse(ancestors) as { id: ID; title: string }[]
  // Collapse long paths: first › … › last two.
  const shown =
    list.length > 3
      ? [list[0], null, ...list.slice(-2)]
      : (list as ({ id: ID; title: string } | null)[])

  return (
    <nav
      aria-label="Topic path"
      className="label-mono flex min-w-0 flex-1 items-center gap-0.5 text-muted-foreground"
    >
      {list.length === 0 ? (
        <span>Top-level topic</span>
      ) : (
        shown.map((a, i) => (
          <span
            key={a?.id ?? `gap-${i}`}
            className="flex min-w-0 items-center gap-0.5"
          >
            {i > 0 && (
              <ChevronRightIcon className="size-3 shrink-0 opacity-60" />
            )}
            {a ? (
              <button
                type="button"
                onClick={() => commands.focusTopic(a.id)}
                className="truncate rounded px-1 py-0.5 hover:bg-muted hover:text-foreground"
              >
                {a.title || "Untitled"}
              </button>
            ) : (
              <span className="px-0.5">…</span>
            )}
          </span>
        ))
      )}
    </nav>
  )
}

function TitleField({
  topic,
  commands,
}: {
  topic: Topic
  commands: TopicCommands
}) {
  // Renames made elsewhere (canvas, undo, others) show unless I'm typing.
  const draft = useFieldDraft(topic.title)
  const { value, setValue } = draft
  const editable = useCanEdit(topic.workspaceId)
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = "0px"
    el.style.height = `${el.scrollHeight}px`
  }, [value])

  const commit = () => {
    const next = value.trim()
    if (!next) setValue(topic.title)
    else if (draft.changed && next !== topic.title)
      commands.rename(topic.id, next)
  }
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(e) => setValue(e.target.value.replace(/\n/g, ""))}
      onFocus={draft.start}
      onBlur={() => {
        commit()
        draft.end()
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault()
          commit()
          e.currentTarget.blur()
        }
        if (e.key === "Escape") {
          setValue(topic.title)
          e.currentTarget.blur()
        }
      }}
      readOnly={!editable}
      placeholder="Untitled topic"
      aria-label="Topic title"
      maxLength={120}
      className="min-w-0 flex-1 resize-none rounded-md bg-transparent px-1 py-0.5 text-lg leading-7 font-semibold outline-none hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/30"
    />
  )
}

function IconPicker({
  topic,
  commands,
}: {
  topic: Topic
  commands: TopicCommands
}) {
  const [open, setOpen] = useState(false)
  const editable = useCanEdit(topic.workspaceId)
  const accent = topic.color ? colorValue(topic.color) : undefined
  return (
    <Popover open={open} onOpenChange={(o) => setOpen(o && editable)}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={topic.icon ? `Change icon (${topic.icon})` : "Add icon"}
          className="flex size-8 shrink-0 items-center justify-center rounded-[5px] border bg-card/60 text-lg transition-colors hover:bg-muted"
          style={
            accent
              ? {
                  background: `color-mix(in oklab, ${accent} 14%, var(--card))`,
                  borderColor: `color-mix(in oklab, ${accent} 35%, var(--border))`,
                }
              : undefined
          }
        >
          {topic.icon ?? (
            <SmilePlusIcon className="size-4 text-muted-foreground" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-2" data-shortcuts-off>
        <div className="grid grid-cols-8 gap-0.5">
          <button
            type="button"
            aria-label="No icon"
            onClick={() => {
              commands.setIcon([topic.id], null)
              setOpen(false)
            }}
            className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-muted"
          >
            <XIcon className="size-3.5" />
          </button>
          {TOPIC_EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              aria-label={`Icon ${e}`}
              onClick={() => {
                commands.setIcon([topic.id], e)
                setOpen(false)
              }}
              className={cn(
                "flex size-7 items-center justify-center rounded text-base hover:bg-muted",
                topic.icon === e && "bg-muted ring-1 ring-ring"
              )}
            >
              {e}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
