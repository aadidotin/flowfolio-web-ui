import { Handle, Position, type NodeProps } from "@xyflow/react"
import { ChevronLeftIcon, FileTextIcon, GitForkIcon } from "lucide-react"
import { memo } from "react"
import { cn } from "cn"

import { colorValue, tint } from "@/domain/colors"
import { LAYOUT } from "@/domain/layout"
import { useCanvasStore } from "@/store/canvas-store"
import { useKnowledgeStore } from "@/store/knowledge-store"
import type { TopicFlowNode } from "./graph"

const MAX_TAGS = 2

/** A topic card. Visual states: default, hover, selected, active, collapsed. */
export const TopicNode = memo(function TopicNode({ id, data, selected, dragging }: NodeProps<TopicFlowNode>) {
  const { topic, tags, childCount, descendantCount, noteCount, depth } = data
  const isActive = useCanvasStore((s) => s.activeTopicId === id)
  const toggleCollapsed = useKnowledgeStore((s) => s.toggleCollapsed)
  const isRoot = depth === 0
  const accent = topic.color ? colorValue(topic.color) : null
  const hasFooter = tags.length > 0 || noteCount > 0

  return (
    <div
      data-active={isActive || undefined}
      className={cn(
        "group/topic relative rounded-xl border bg-card text-card-foreground shadow-xs transition-[box-shadow,border-color,transform] duration-150",
        "hover:border-foreground/20 hover:shadow-md",
        selected && "border-primary/70 shadow-md ring-3 ring-primary/15 hover:border-primary/70",
        isActive && "border-primary ring-4 ring-primary/25",
        dragging && "scale-[1.02] shadow-lg"
      )}
      style={{
        width: LAYOUT.cardWidth,
        background: isRoot && topic.color ? `color-mix(in oklab, ${accent} 9%, var(--card))` : undefined,
      }}
    >
      <Handle type="target" position={Position.Left} id="in" className="topic-handle" isConnectable={false} />

      {accent && !isRoot && (
        <span
          aria-hidden
          className="absolute top-2.5 bottom-2.5 left-0 w-[3px] rounded-r-full"
          style={{ background: accent }}
        />
      )}

      <div className={cn("flex items-start gap-2.5 px-3", isRoot ? "py-3" : "py-2.5")}>
        {topic.icon && (
          <span
            className={cn(
              "flex shrink-0 items-center justify-center rounded-md leading-none",
              isRoot ? "size-7 text-base" : "size-6 text-sm"
            )}
            style={{ background: tint(topic.color, isRoot ? 20 : 12) }}
            aria-hidden
          >
            {topic.icon}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              "line-clamp-2 leading-5 font-medium break-words",
              isRoot ? "text-[15px] font-semibold" : "text-[13px]"
            )}
          >
            {topic.title || <span className="text-muted-foreground">Untitled</span>}
          </div>
          {topic.description && (
            <p className="mt-0.5 line-clamp-2 text-xs leading-4 text-muted-foreground">{topic.description}</p>
          )}
        </div>
      </div>

      {hasFooter && (
        <div className="flex items-center gap-1.5 px-3 pb-2.5">
          {tags.slice(0, MAX_TAGS).map((tag) => (
            <span
              key={tag.id}
              className="max-w-20 truncate rounded px-1.5 py-px text-[10px] font-medium"
              style={{ background: tint(tag.color, 14), color: colorValue(tag.color) }}
            >
              {tag.name}
            </span>
          ))}
          {tags.length > MAX_TAGS && (
            <span className="text-[10px] text-muted-foreground">+{tags.length - MAX_TAGS}</span>
          )}
          <span className="ml-auto flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
            {noteCount > 0 && (
              <span className="flex items-center gap-0.5" title={`${noteCount} notes`}>
                <FileTextIcon className="size-3" />
                {noteCount}
              </span>
            )}
          </span>
        </div>
      )}

      <Handle type="source" position={Position.Right} id="out" className="topic-handle" isConnectable={false} />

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
          title={topic.collapsed ? `Show ${descendantCount} subtopics` : "Collapse branch"}
          className={cn(
            "nodrag nopan absolute top-1/2 -right-3 z-10 flex h-5 min-w-5 -translate-y-1/2 items-center justify-center gap-0.5 rounded-full border bg-background px-1 text-[10px] font-medium text-muted-foreground shadow-xs transition-[opacity,color,border-color] hover:border-foreground/30 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
            topic.collapsed ? "opacity-100" : "opacity-0 group-hover/topic:opacity-100",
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
    </div>
  )
})
