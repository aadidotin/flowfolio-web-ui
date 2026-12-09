import {
  ArrowLeftIcon,
  ArrowLeftRightIcon,
  ArrowRightIcon,
  ArrowRightLeftIcon,
  MinusIcon,
  Trash2Icon,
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

import { COLORS, COLOR_TOKENS } from "@/domain/colors"
import { LINE_STYLES, RELATIONSHIP_TYPES } from "@/domain/relationship-ops"
import type { Relationship, RelationshipDirection } from "@/domain/types"
import { useCanvasStore } from "@/store/canvas-store"
import { useKnowledgeStore } from "@/store/knowledge-store"
import type { TopicCommands } from "./use-topic-commands"

const DIRECTION_OPTIONS: {
  value: RelationshipDirection
  label: string
  icon: ReactNode
}[] = [
  { value: "forward", label: "Arrow to target", icon: <ArrowRightIcon /> },
  { value: "backward", label: "Arrow to source", icon: <ArrowLeftIcon /> },
  { value: "both", label: "Arrows both ways", icon: <ArrowLeftRightIcon /> },
  { value: "none", label: "No arrows", icon: <MinusIcon /> },
]

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { value: T; label: string; icon?: ReactNode; text?: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex gap-0.5 rounded-lg bg-muted p-0.5"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          aria-label={o.label}
          title={o.label}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex h-6 min-w-7 items-center justify-center rounded-md px-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none [&_svg]:size-3.5",
            value === o.value && "bg-background text-foreground shadow-xs"
          )}
        >
          {o.icon ?? o.text}
        </button>
      ))}
    </div>
  )
}

/** Inline editor for an independent relationship, anchored at its label. */
export function RelationshipEditor({
  relationship,
  commands,
}: {
  relationship: Relationship
  commands: TopicCommands
}) {
  const r = relationship
  const source = useKnowledgeStore((s) => s.topics[r.sourceId])
  const target = useKnowledgeStore((s) => s.topics[r.targetId])
  const close = () => useCanvasStore.getState().setEditingRelationship(null)
  const update = (patch: Parameters<TopicCommands["updateRelationship"]>[1]) =>
    commands.updateRelationship([r.id], patch)
  const [label, setLabel] = useState(r.label)
  const rootRef = useRef<HTMLDivElement>(null)

  const commitLabel = () => {
    const next = label.trim()
    if (next !== r.label) update({ label: next })
  }
  const commitRef = useRef(commitLabel)
  useEffect(() => {
    commitRef.current = commitLabel
  })

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const el = e.target as HTMLElement
      // Ignore clicks inside the editor or on another edge (which reopens it).
      if (
        rootRef.current?.contains(el) ||
        el.closest(".react-flow__edge, [data-relationship-id]")
      )
        return
      commitRef.current()
      close()
    }
    // Escape closes the editor wherever focus is (the canvas ignores keys
    // while a dialog is open, so the editor has to listen itself).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.stopPropagation()
      commitRef.current()
      close()
    }
    document.addEventListener("pointerdown", onDown, true)
    document.addEventListener("keydown", onKey, true)
    // Take focus so the editor is keyboard-operable straight away.
    if (!rootRef.current?.contains(document.activeElement))
      rootRef.current?.focus({ preventScroll: true })
    return () => {
      document.removeEventListener("pointerdown", onDown, true)
      document.removeEventListener("keydown", onKey, true)
    }
  }, [])

  // Keep inside the window.
  useLayoutEffect(() => {
    const el = rootRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const dy = rect.bottom - (window.innerHeight - 12)
    const dx = rect.right - (window.innerWidth - 12)
    if (dy > 0 || dx > 0)
      el.style.transform = `translate(${-Math.max(dx, 0)}px, ${-Math.max(dy, 0)}px)`
  }, [])

  const typeLabel =
    RELATIONSHIP_TYPES.find((t) => t.value === r.type)?.label ?? ""

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label="Edit connection"
      tabIndex={-1}
      className="nodrag nopan nowheel flex w-80 animate-in flex-col gap-3 rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg fade-in-0 outline-none zoom-in-95"
      onKeyDown={(e) => {
        e.stopPropagation()
        const typing = (e.target as HTMLElement).closest("input, textarea")
        if (!typing && (e.key === "Delete" || e.key === "Backspace")) {
          e.preventDefault()
          commands.removeRelationships([r.id])
        }
      }}
    >
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 text-xs">
          <span className="truncate font-medium">
            {source?.title || "Untitled"}
          </span>
          <ArrowRightIcon className="size-3 shrink-0 text-muted-foreground" />
          <span className="truncate font-medium">
            {target?.title || "Untitled"}
          </span>
        </div>
        <button
          type="button"
          title="Swap source and target"
          aria-label="Swap source and target"
          onClick={() => commands.reverseRelationship(r.id)}
          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ArrowRightLeftIcon className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label="Close"
          onClick={() => {
            commitLabel()
            close()
          }}
          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <XIcon className="size-3.5" />
        </button>
      </div>

      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">
          Relationship
        </p>
        <div
          role="radiogroup"
          aria-label="Relationship type"
          className="flex flex-wrap gap-1"
        >
          {RELATIONSHIP_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={r.type === t.value}
              title={t.hint}
              onClick={() => update({ type: t.value })}
              className={cn(
                "rounded-full border px-2 py-0.5 text-xs transition-colors hover:bg-muted",
                r.type === t.value &&
                  "border-primary/60 bg-primary/10 text-foreground hover:bg-primary/10"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">
          Label{" "}
          {r.type !== "custom" && (
            <span className="font-normal">(optional)</span>
          )}
        </span>
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onBlur={commitLabel}
          onKeyDown={(e) => e.key === "Enter" && commitLabel()}
          placeholder={
            r.type === "custom"
              ? "Describe the relationship"
              : typeLabel.toLowerCase()
          }
          maxLength={60}
          autoFocus={r.type === "custom"}
          className="h-8 rounded-md border bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        />
      </label>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented
          label="Direction"
          value={r.direction}
          onChange={(direction) => update({ direction })}
          options={DIRECTION_OPTIONS}
        />
        <Segmented
          label="Line style"
          value={r.lineStyle}
          onChange={(lineStyle) => update({ lineStyle })}
          options={LINE_STYLES.map((l) => ({
            value: l.value,
            label: l.label,
            icon: (
              <svg viewBox="0 0 20 4" className="h-1 w-5!" aria-hidden>
                <line
                  x1="0"
                  y1="2"
                  x2="20"
                  y2="2"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeDasharray={
                    l.value === "dashed"
                      ? "5 3"
                      : l.value === "dotted"
                        ? "1 3"
                        : undefined
                  }
                  strokeLinecap="round"
                />
              </svg>
            ),
          }))}
        />
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label="Default color"
          aria-pressed={r.color === null}
          onClick={() => update({ color: null })}
          className={cn(
            "flex size-5 items-center justify-center rounded-full border bg-card text-muted-foreground",
            r.color === null &&
              "ring-2 ring-ring ring-offset-2 ring-offset-popover"
          )}
        >
          <XIcon className="size-2.5" />
        </button>
        {COLOR_TOKENS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={COLORS[c].label}
            aria-pressed={r.color === c}
            onClick={() => update({ color: c })}
            className={cn(
              "size-5 rounded-full",
              r.color === c &&
                "ring-2 ring-ring ring-offset-2 ring-offset-popover"
            )}
            style={{ background: COLORS[c].value }}
          />
        ))}
        <button
          type="button"
          onClick={() => commands.removeRelationships([r.id])}
          className="ml-auto inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-destructive hover:bg-destructive/10"
        >
          <Trash2Icon className="size-3.5" /> Remove
        </button>
      </div>
    </div>
  )
}
