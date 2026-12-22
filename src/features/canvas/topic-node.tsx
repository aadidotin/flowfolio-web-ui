import {
  Handle,
  NodeToolbar,
  Position,
  useConnection,
  type NodeProps,
} from "@xyflow/react"
import {
  ChevronLeftIcon,
  CornerDownRightIcon,
  FileTextIcon,
  GitForkIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
} from "lucide-react"
import { memo, useEffect, useRef } from "react"
import { toast } from "sonner"
import { cn } from "cn"

import { chipStyle, colorValue, memberColor, tint } from "@/domain/colors"
import { useCardPresence } from "@/live/presence"
import {
  DIRECTIONS,
  opposite,
  sideOf,
  type Direction,
} from "@/domain/direction"
import { LAYOUT } from "@/domain/layout"
import { useCanvasStore } from "@/store/canvas-store"
import { useKnowledgeStore } from "@/store/knowledge-store"
import type { TopicFlowNode } from "./graph"
import { DetailsEditor, QuickActions, TitleEditor } from "./topic-node-parts"
import { useCanEdit } from "@/features/workspace/use-can-edit"
import { useTopicCommands } from "./use-topic-commands"

/**
 * Hover state with a short grace period, so the pointer can travel from the
 * card to its toolbar. Tracked globally so only one card shows actions.
 */
function useHoverIntent(id: string) {
  const hovered = useCanvasStore((s) => s.hoveredTopicId === id)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return {
    hovered,
    enter: () => {
      window.clearTimeout(timer.current)
      useCanvasStore.getState().setHoveredTopic(id)
    },
    leave: () => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        if (useCanvasStore.getState().hoveredTopicId === id)
          useCanvasStore.getState().setHoveredTopic(null)
      }, 180)
    },
  }
}

const MAX_TAGS = 2

/** React Flow side for each direction. */
const SIDE: Record<Direction, Position> = {
  up: Position.Top,
  right: Position.Right,
  down: Position.Bottom,
  left: Position.Left,
}

const ADD_LABEL: Record<Direction, string> = {
  up: "above",
  right: "to the right",
  down: "below",
  left: "to the left",
}

/** Where each "+" sits: centred on its side, just outside the card (the
 * bottom one past the connect dot, the right one past the collapse button). */
const ADD_PLACE: Record<Direction, string> = {
  up: "-top-[30px] left-1/2 -translate-x-1/2",
  right: "-right-[34px] top-1/2 -translate-y-1/2",
  down: "-bottom-[38px] left-1/2 -translate-x-1/2",
  left: "-left-[30px] top-1/2 -translate-y-1/2",
}

/** A topic card. Visual states: default, hover, selected, active, collapsed. */
export const TopicNode = memo(function TopicNode({
  id,
  data,
  selected,
  dragging,
}: NodeProps<TopicFlowNode>) {
  const { topic, tags, childCount, descendantCount, noteCount, depth } = data
  const isActive = useCanvasStore((s) => s.activeTopicId === id)
  const editing = useCanvasStore((s) =>
    s.editing?.topicId === id ? s.editing : null
  )
  const isDropTarget = useCanvasStore((s) => s.dropTargetId === id)
  const detailsOpen = useCanvasStore((s) => s.detailsEditorId === id)
  const singleSelected = useCanvasStore(
    (s) => s.selectedTopicIds.length === 1 && s.selectedTopicIds[0] === id
  )
  const toggleCollapsed = useKnowledgeStore((s) => s.toggleCollapsed)
  const commands = useTopicCommands(topic.workspaceId)
  const editable = useCanEdit(topic.workspaceId)
  const hover = useHoverIntent(id)
  const someoneHovered = useCanvasStore((s) => s.hoveredTopicId !== null)
  const dragInProgress = useCanvasStore((s) => s.dropTargetId !== null)
  // Connecting: either dragging from a link handle, or click-to-connect mode.
  const flashing = useCanvasStore((s) => s.flashTopicId === id)
  const connectingFromHere = useCanvasStore((s) => s.connectingFromId === id)
  const clickConnectMode = useCanvasStore((s) => s.connectingFromId !== null)
  const dragConnecting = useConnection((c) => c.inProgress)
  const dragConnectSource = useConnection((c) =>
    c.inProgress ? c.fromNode.id : null
  )
  const isConnectTarget =
    (clickConnectMode && !connectingFromHere) ||
    (dragConnecting && dragConnectSource !== id)
  const showActions =
    editable &&
    !clickConnectMode &&
    !dragConnecting &&
    (hover.hovered || (singleSelected && !someoneHovered)) &&
    !dragging &&
    !dragInProgress &&
    !editing &&
    !detailsOpen
  const isRoot = depth === 0
  const accent = topic.color ? colorValue(topic.color) : null
  // Others here: who has this card selected, who is editing its notes.
  const { watcher, others, editor } = useCardPresence(id)
  const hasFooter = tags.length > 0 || noteCount > 0
  // Where a press on a locked card started: dragging from it says it's locked.
  const lockedPress = useRef<{ x: number; y: number } | null>(null)
  const lockedForMe = topic.locked && editable

  return (
    <>
      <NodeToolbar
        isVisible={showActions}
        position={Position.Top}
        offset={38}
        align="end"
      >
        <div onMouseEnter={hover.enter} onMouseLeave={hover.leave}>
          <QuickActions topic={topic} commands={commands} />
        </div>
      </NodeToolbar>
      <NodeToolbar
        isVisible={detailsOpen}
        position={Position.Right}
        offset={14}
        align="start"
      >
        {detailsOpen && editable && (
          <DetailsEditor topic={topic} commands={commands} />
        )}
      </NodeToolbar>
      <div
        data-active={isActive || undefined}
        onMouseEnter={hover.enter}
        onMouseLeave={hover.leave}
        onPointerDown={(e) => {
          lockedPress.current =
            lockedForMe && e.button === 0
              ? { x: e.clientX, y: e.clientY }
              : null
        }}
        onPointerMove={(e) => {
          const start = lockedPress.current
          if (!start || !(e.buttons & 1)) return
          if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return
          lockedPress.current = null
          toast("This card is locked", {
            description: "Unlock it to move it.",
            id: "card-locked",
          })
        }}
        onDoubleClick={(e) => {
          e.stopPropagation()
          if (editable) commands.edit(id)
        }}
        className={cn(
          // nokey: Shift+press on a card drags it (in a straight line)
          // instead of starting React Flow's Shift selection box.
          // nopan: dragging a locked card doesn't pan the canvas either.
          lockedForMe && "nopan",
          "nokey group/topic relative rounded-[5px] border bg-card text-card-foreground shadow-[inset_0_1px_0_var(--glass-highlight),0_1px_2px_color-mix(in_oklab,black_8%,transparent),0_8px_18px_-12px_color-mix(in_oklab,black_40%,transparent)] transition-[box-shadow,border-color,transform] duration-150",
          "hover:-translate-y-px hover:border-foreground/30 hover:shadow-[inset_0_1px_0_var(--glass-highlight),0_2px_4px_color-mix(in_oklab,black_8%,transparent),0_16px_28px_-14px_color-mix(in_oklab,black_45%,transparent)]",
          isRoot && "border-ink bg-ink text-ink-foreground hover:border-ink",
          selected &&
            "ring-2 ring-primary ring-offset-3 ring-offset-background",
          isActive && "ring-[3px] ring-primary ring-offset-3",
          dragging &&
            "scale-[1.03] -rotate-[0.6deg] shadow-[0_24px_40px_-16px_color-mix(in_oklab,black_50%,transparent)]",
          isDropTarget &&
            "border-primary ring-2 ring-primary ring-offset-3 ring-offset-background",
          isConnectTarget &&
            "cursor-crosshair hover:border-primary hover:ring-2 hover:ring-primary hover:ring-offset-3",
          connectingFromHere &&
            "border-dashed border-primary ring-2 ring-primary/40 ring-offset-3",
          flashing && "topic-flash"
        )}
        style={{
          width: LAYOUT.cardWidth,
          ...(watcher && {
            outline: `2px solid ${memberColor(watcher.color)}`,
            outlineOffset: 2,
          }),
        }}
      >
        {watcher && (
          <span
            className="pointer-events-none absolute -top-5 left-1 max-w-[80%] truncate rounded-t-[3px] px-1.5 py-px font-mono text-[10px] leading-4 font-medium text-white"
            style={{ background: memberColor(watcher.color) }}
          >
            {watcher.fullName}
            {others > 0 && ` +${others}`}
          </span>
        )}
        {editor && (
          <span
            role="img"
            aria-label={`${editor.fullName} is editing a note`}
            title={`${editor.fullName} is editing a note`}
            className="pointer-events-none absolute -top-2 -right-2 z-10 flex size-5 items-center justify-center rounded-full text-white shadow-xs ring-2 ring-background"
            style={{ background: memberColor(editor.color) }}
          >
            <PencilIcon className="size-3" />
          </span>
        )}
        {topic.locked && (
          <span
            role="img"
            aria-label="Locked"
            title="Locked: it can't be moved"
            className="pointer-events-none absolute -bottom-2 -left-2 z-10 flex size-5 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-xs"
          >
            <LockIcon className="size-3" />
          </span>
        )}
        {/* Parent → subtopic lines: one attachment point per side (graph.ts
            picks the pair facing each other). */}
        {DIRECTIONS.map((d) => (
          <Handle
            key={`in-${d}`}
            type="target"
            position={SIDE[d]}
            id={`in-${d}`}
            className="topic-handle"
            isConnectable={false}
          />
        ))}
        {DIRECTIONS.map((d) => (
          <Handle
            key={`out-${d}`}
            type="source"
            position={SIDE[d]}
            id={`out-${d}`}
            className="topic-handle"
            isConnectable={false}
          />
        ))}
        {showActions &&
          DIRECTIONS.filter(
            // Not toward the parent: a subtopic there would cross its line.
            (d) => !topic.parentId || d !== opposite[sideOf(topic)]
          ).map((d) => (
            <button
              key={d}
              type="button"
              aria-label={`Add subtopic ${ADD_LABEL[d]}`}
              title={`Add subtopic ${ADD_LABEL[d]}`}
              onClick={(e) => {
                e.stopPropagation()
                commands.createChild(id, d)
              }}
              className={cn(
                "nodrag nopan absolute z-10 flex size-[18px] animate-in items-center justify-center rounded-[4px] border border-primary bg-background text-primary shadow-xs fade-in-0 zoom-in-75 hover:scale-110 hover:bg-primary hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
                ADD_PLACE[d]
              )}
            >
              <PlusIcon className="size-3" />
            </button>
          ))}
        {/* While a connection is being dragged, the whole card is a drop zone. */}
        <Handle
          type="target"
          position={Position.Top}
          id="rel-in"
          className={cn(
            "connect-target-handle",
            dragConnecting && dragConnectSource !== id && "is-active"
          )}
          isConnectableStart={false}
        />

        {accent && (
          <span
            aria-hidden
            className={cn(
              "absolute",
              isRoot
                ? "inset-x-3 top-0 h-[3px]"
                : "top-2.5 bottom-2.5 left-0 w-[3px]"
            )}
            style={{ background: accent }}
          />
        )}

        <div
          className={cn(
            "flex items-start gap-2.5 px-3",
            isRoot ? "py-3" : "py-2.5"
          )}
        >
          {topic.icon && (
            <span
              className={cn(
                "flex shrink-0 items-center justify-center rounded-[4px] leading-none",
                isRoot ? "size-7 text-base" : "size-6 text-sm"
              )}
              style={{ background: tint(topic.color, isRoot ? 20 : 12) }}
              aria-hidden
            >
              {topic.icon}
            </span>
          )}
          <div className="min-w-0 flex-1">
            {editing ? (
              <TitleEditor
                topic={topic}
                isNew={editing.isNew}
                commands={commands}
                className={isRoot ? "text-[15px] font-semibold" : "text-[13px]"}
              />
            ) : (
              <div
                className={cn(
                  "line-clamp-2 leading-5 font-medium break-words",
                  isRoot ? "text-[15px] font-semibold" : "text-[13px]"
                )}
              >
                {topic.title || (
                  <span
                    className={
                      isRoot
                        ? "text-ink-foreground/50"
                        : "text-muted-foreground"
                    }
                  >
                    Untitled
                  </span>
                )}
              </div>
            )}
            {topic.description && (
              <p
                className={cn(
                  "mt-0.5 line-clamp-2 text-xs leading-4",
                  isRoot ? "text-ink-foreground/60" : "text-muted-foreground"
                )}
              >
                {topic.description}
              </p>
            )}
          </div>
        </div>

        {hasFooter && (
          <div className="flex items-center gap-1.5 px-3 pb-2.5">
            {tags.slice(0, MAX_TAGS).map((tag) => (
              <span
                key={tag.id}
                className="max-w-24 truncate rounded-[3px] px-1.5 py-px font-mono text-[10px] leading-4 font-medium tracking-wide uppercase"
                style={chipStyle(tag.color)}
              >
                {tag.name}
              </span>
            ))}
            {tags.length > MAX_TAGS && (
              <span
                className="font-mono text-[10px] opacity-60"
                title={tags
                  .slice(MAX_TAGS)
                  .map((t) => t.name)
                  .join(", ")}
              >
                +{tags.length - MAX_TAGS}
              </span>
            )}
            <span className="ml-auto flex items-center gap-2 font-mono text-[10.5px] tabular-nums opacity-60">
              {noteCount > 0 && (
                <span
                  className="flex items-center gap-0.5"
                  title={`${noteCount} ${noteCount === 1 ? "note" : "notes"}`}
                >
                  <FileTextIcon className="size-3" />
                  {noteCount}
                </span>
              )}
            </span>
          </div>
        )}

        {/* Drag from here to connect this topic to any other topic. */}
        {editable && (
          <Handle
            type="source"
            position={Position.Bottom}
            id="rel-out"
            title="Drag to connect"
            aria-label={`Connect ${topic.title} to another topic`}
            className={cn(
              "connect-source-handle",
              (hover.hovered || selected) &&
                !dragging &&
                !editing &&
                "is-visible"
            )}
          />
        )}

        {childCount > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              toggleCollapsed(id)
            }}
            aria-label={
              topic.collapsed
                ? `Expand ${topic.title} (${descendantCount} hidden)`
                : `Collapse ${topic.title}`
            }
            aria-expanded={!topic.collapsed}
            title={
              topic.collapsed
                ? `Show ${descendantCount} subtopics`
                : "Collapse branch"
            }
            className={cn(
              "nodrag nopan absolute top-1/2 -right-3 z-10 flex h-5 min-w-5 -translate-y-1/2 items-center justify-center gap-0.5 rounded-[4px] border bg-background px-1 font-mono text-[10px] font-medium text-muted-foreground shadow-xs transition-[opacity,color,border-color] hover:border-foreground/30 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
              topic.collapsed
                ? "opacity-100"
                : "opacity-0 group-hover/topic:opacity-100",
              selected && "opacity-100"
            )}
          >
            {topic.collapsed ? (
              <>
                <GitForkIcon className="size-2.5 -rotate-90" />
                {descendantCount}
              </>
            ) : (
              <ChevronLeftIcon className="size-3" />
            )}
          </button>
        )}
        {isDropTarget && (
          <span className="pointer-events-none absolute -top-7 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-[3px] bg-primary px-2 py-0.5 font-mono text-[10.5px] font-medium tracking-wide whitespace-nowrap text-primary-foreground uppercase shadow-md">
            <CornerDownRightIcon className="size-3" /> Make subtopic
          </span>
        )}
      </div>
    </>
  )
})
