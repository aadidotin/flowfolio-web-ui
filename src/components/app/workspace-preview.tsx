import { memo, useMemo } from "react"

import { colorValue } from "@/domain/colors"
import type { ColorToken, ID, Point } from "@/domain/types"

/** What the thumbnail needs of a topic. */
export interface PreviewTopic {
  id: ID
  parentId: ID | null
  position: Point
}

/**
 * Tiny SVG thumbnail of a workspace's topic layout: cards as rounded
 * rectangles, hierarchy as thin connector lines.
 */
export const WorkspacePreview = memo(function WorkspacePreview({
  topics,
  color,
}: {
  topics: PreviewTopic[]
  color: ColorToken
}) {
  const view = useMemo(() => {
    if (topics.length === 0) return null
    const xs = topics.map((t) => t.position.x)
    const ys = topics.map((t) => t.position.y)
    const minX = Math.min(...xs)
    const minY = Math.min(...ys)
    const w = Math.max(...xs) - minX + 200
    const h = Math.max(...ys) - minY + 60
    const byId = new Map(topics.map((t) => [t.id, t]))
    return { minX, minY, w, h, byId }
  }, [topics])

  if (!view) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
        Empty workspace
      </div>
    )
  }

  const { minX, minY, w, h, byId } = view
  const pad = 40
  const accent = colorValue(color)

  return (
    <svg
      viewBox={`${minX - pad} ${minY - pad} ${w + pad * 2} ${h + pad * 2}`}
      preserveAspectRatio="xMidYMid meet"
      className="h-full w-full"
      aria-hidden
    >
      {topics.map((t) => {
        const parent = t.parentId ? byId.get(t.parentId) : undefined
        if (!parent) return null
        const x1 = parent.position.x + 180
        const y1 = parent.position.y + 20
        const x2 = t.position.x
        const y2 = t.position.y + 20
        const mx = (x1 + x2) / 2
        return (
          <path
            key={`e-${t.id}`}
            d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.25}
            strokeWidth={4}
          />
        )
      })}
      {topics.map((t) => (
        <rect
          key={t.id}
          x={t.position.x}
          y={t.position.y}
          width={180}
          height={40}
          rx={10}
          fill={t.parentId ? "currentColor" : accent}
          fillOpacity={t.parentId ? 0.12 : 0.85}
        />
      ))}
    </svg>
  )
})
