import {
  CheckIcon,
  CornerDownRightIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  XIcon,
} from "lucide-react"
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { cn } from "cn"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { COLORS, COLOR_TOKENS } from "@/domain/colors"
import { TOPIC_EMOJIS } from "@/domain/icons"
import type { Topic } from "@/domain/types"
import { useCanvasStore } from "@/store/canvas-store"
import { useKnowledgeStore } from "@/store/knowledge-store"
import type { TopicCommands } from "./use-topic-commands"

/** Opens the canvas context menu for a node, as if right-clicked at (x, y). */
export function openNodeContextMenu(nodeId: string, x: number, y: number) {
  const el = document.querySelector(
    `.react-flow__node[data-id="${CSS.escape(nodeId)}"]`
  )
  el?.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
    })
  )
}

// ---------------------------------------------------------------------------

/**
 * Inline title editor. Enter commits, Escape cancels (and discards a brand
 * new empty topic), Tab commits and creates a child, Shift+Tab a sibling.
 */
export function TitleEditor({
  topic,
  isNew,
  commands,
  className,
}: {
  topic: Topic
  isNew: boolean
  commands: TopicCommands
  className?: string
}) {
  const [draft, setDraft] = useState(topic.title)
  const ref = useRef<HTMLTextAreaElement>(null)
  const done = useRef(false)

  // React Flow keeps a node `visibility: hidden` until it has been measured,
  // and hidden elements can't take focus — so retry for a few frames.
  useEffect(() => {
    let frame = 0
    let tries = 0
    const tryFocus = () => {
      const el = ref.current
      if (!el) return
      el.focus({ preventScroll: true })
      if (document.activeElement === el) el.select()
      else if (tries++ < 30) frame = requestAnimationFrame(tryFocus)
    }
    tryFocus()
    return () => cancelAnimationFrame(frame)
  }, [])

  const finish = (mode: "commit" | "cancel", then?: () => void) => {
    if (done.current) return
    done.current = true
    useCanvasStore.getState().stopEditing()
    const value = draft.replace(/\s+/g, " ").trim()
    if (mode === "cancel" || !value) {
      // Escape on (or leaving empty) a brand-new topic cancels its creation.
      if (isNew && !topic.title)
        useKnowledgeStore.getState().deleteTopics([topic.id])
      return
    }
    if (value !== topic.title) commands.rename(topic.id, value)
    then?.()
  }

  return (
    <textarea
      ref={ref}
      rows={1}
      value={draft}
      placeholder="Topic title"
      aria-label="Topic title"
      maxLength={200}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => finish("commit")}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault()
          finish("commit")
        } else if (e.key === "Escape") {
          e.preventDefault()
          finish("cancel")
        } else if (e.key === "Tab") {
          e.preventDefault()
          const id = topic.id
          finish("commit", () =>
            e.shiftKey ? commands.createSibling(id) : commands.createChild(id)
          )
        }
      }}
      className={cn(
        "nodrag nopan nowheel block [field-sizing:content] w-full resize-none rounded-sm bg-transparent leading-5 font-medium outline-none placeholder:text-muted-foreground/60",
        className
      )}
    />
  )
}

// ---------------------------------------------------------------------------

function ActionButton({
  label,
  shortcut,
  onClick,
  children,
}: {
  label: string
  shortcut?: string
  onClick: (e: React.MouseEvent) => void
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          onClick={onClick}
          className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none [&_svg]:size-3.5"
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">
        {label}
        {shortcut && <span className="ml-1.5 opacity-60">{shortcut}</span>}
      </TooltipContent>
    </Tooltip>
  )
}

/** Small toolbar shown above a hovered or selected card. */
export function QuickActions({
  topic,
  commands,
}: {
  topic: Topic
  commands: TopicCommands
}) {
  return (
    <div
      role="toolbar"
      aria-label={`Actions for ${topic.title}`}
      className="flex animate-in items-center gap-0.5 rounded-lg border bg-background p-0.5 shadow-md fade-in-0 zoom-in-95"
    >
      <ActionButton
        label="Add subtopic"
        shortcut="Tab"
        onClick={() => commands.createChild(topic.id)}
      >
        <CornerDownRightIcon />
      </ActionButton>
      <ActionButton
        label="Add sibling"
        shortcut="Enter"
        onClick={() => commands.createSibling(topic.id)}
      >
        <PlusIcon />
      </ActionButton>
      <ActionButton
        label="Edit topic"
        shortcut="E"
        onClick={() => useCanvasStore.getState().openDetailsEditor(topic.id)}
      >
        <PencilIcon />
      </ActionButton>
      <ActionButton
        label="More actions"
        onClick={(e) => {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
          openNodeContextMenu(topic.id, r.left, r.bottom + 4)
        }}
      >
        <MoreHorizontalIcon />
      </ActionButton>
    </div>
  )
}

// ---------------------------------------------------------------------------

/** Compact editor for a topic's title, description, icon and colour. */
export function DetailsEditor({
  topic,
  commands,
}: {
  topic: Topic
  commands: TopicCommands
}) {
  const close = () => useCanvasStore.getState().openDetailsEditor(null)
  const update = useKnowledgeStore((s) => s.updateTopics)
  const [title, setTitle] = useState(topic.title)
  const [description, setDescription] = useState(topic.description)
  const rootRef = useRef<HTMLDivElement>(null)

  // Keep the popover inside the window: shift it up if it would overflow.
  useLayoutEffect(() => {
    const el = rootRef.current
    if (!el) return
    const overflow =
      el.getBoundingClientRect().bottom - (window.innerHeight - 12)
    if (overflow > 0) el.style.transform = `translateY(-${overflow}px)`
  }, [])

  const save = () => {
    const t = title.replace(/\s+/g, " ").trim()
    const patch: Partial<Topic> = {}
    if (t && t !== topic.title) patch.title = t
    if (description.trim() !== topic.description)
      patch.description = description.trim()
    if (Object.keys(patch).length) update([topic.id], patch)
  }

  // Close (and save) on outside pointer-down.
  const saveRef = useRef(save)
  useEffect(() => {
    saveRef.current = save
  })
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        saveRef.current()
        close()
      }
    }
    document.addEventListener("pointerdown", onDown, true)
    return () => document.removeEventListener("pointerdown", onDown, true)
  }, [])

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label={`Edit ${topic.title}`}
      className="nodrag nopan nowheel flex w-72 animate-in flex-col gap-3 rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg fade-in-0 zoom-in-95"
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === "Escape") close()
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          save()
          close()
        }
      }}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">
          Edit topic
        </span>
        <button
          type="button"
          aria-label="Close"
          onClick={close}
          className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <XIcon className="size-3.5" />
        </button>
      </div>
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        aria-label="Title"
        placeholder="Title"
        className="h-8 rounded-md border bg-transparent px-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      />
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        aria-label="Description"
        placeholder="Short description (optional)"
        rows={3}
        className="resize-none rounded-md border bg-transparent px-2 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      />
      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">Icon</p>
        <div className="grid grid-cols-10 gap-0.5">
          <button
            type="button"
            aria-label="No icon"
            onClick={() => commands.setIcon([topic.id], null)}
            className={cn(
              "flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted",
              !topic.icon && "bg-muted ring-1 ring-foreground/20"
            )}
          >
            <XIcon className="size-3" />
          </button>
          {TOPIC_EMOJIS.slice(0, 29).map((e) => (
            <button
              type="button"
              key={e}
              onClick={() => commands.setIcon([topic.id], e)}
              className={cn(
                "flex size-6 items-center justify-center rounded-md text-sm hover:bg-muted",
                topic.icon === e && "bg-muted ring-1 ring-foreground/20"
              )}
            >
              {e}
            </button>
          ))}
        </div>
      </div>
      <ColorSwatches
        value={topic.color}
        onChange={(c) => commands.setColor([topic.id], c)}
      />
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            save()
            close()
          }}
          className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary/85"
        >
          <CheckIcon className="size-3.5" /> Done
        </button>
      </div>
    </div>
  )
}

export function ColorSwatches({
  value,
  onChange,
}: {
  value: Topic["color"]
  onChange: (c: Topic["color"]) => void
}) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-muted-foreground">Color</p>
      <div className="flex gap-1.5">
        <button
          type="button"
          aria-label="No color"
          title="No color"
          onClick={() => onChange(null)}
          className={cn(
            "flex size-6 items-center justify-center rounded-full border bg-card text-muted-foreground",
            value === null &&
              "ring-2 ring-ring ring-offset-2 ring-offset-popover"
          )}
        >
          <XIcon className="size-3" />
        </button>
        {COLOR_TOKENS.map((c) => (
          <button
            type="button"
            key={c}
            aria-label={COLORS[c].label}
            title={COLORS[c].label}
            aria-pressed={value === c}
            onClick={() => onChange(c)}
            className={cn(
              "size-6 rounded-full",
              value === c &&
                "ring-2 ring-ring ring-offset-2 ring-offset-popover"
            )}
            style={{ background: COLORS[c].value }}
          />
        ))}
      </div>
    </div>
  )
}
