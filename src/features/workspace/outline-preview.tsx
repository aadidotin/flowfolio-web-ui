import { ChevronRightIcon, FileTextIcon } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { cn } from "cn"

import type { ID, Topic } from "@/domain/types"

/**
 * Read-only outline of the workspace hierarchy. A placeholder until the
 * full editable outline view is built; it reads the same store data.
 */
export function OutlinePreview({
  topics,
  focusTopicId,
}: {
  topics: Topic[]
  focusTopicId: string | null
}) {
  const children = useMemo(() => {
    const map = new Map<ID | null, Topic[]>()
    for (const t of topics) {
      const list = map.get(t.parentId) ?? []
      list.push(t)
      map.set(t.parentId, list)
    }
    for (const list of map.values()) list.sort((a, b) => a.order - b.order)
    return map
  }, [topics])

  const [collapsed, setCollapsed] = useState<Set<ID>>(new Set())
  const toggle = (id: ID) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const focusRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    focusRef.current?.scrollIntoView({ block: "center" })
  }, [focusTopicId])

  const render = (parentId: ID | null, depth: number) =>
    (children.get(parentId) ?? []).map((t) => {
      const kids = children.get(t.id) ?? []
      const isOpen = !collapsed.has(t.id)
      const focused = t.id === focusTopicId
      return (
        <li
          key={t.id}
          role="treeitem"
          aria-expanded={kids.length ? isOpen : undefined}
        >
          <div
            ref={focused ? focusRef : undefined}
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-md pr-2 text-sm hover:bg-muted/60",
              focused &&
                "bg-primary/10 ring-1 ring-primary/30 hover:bg-primary/10"
            )}
            style={{ paddingLeft: depth * 20 + 4 }}
          >
            {kids.length ? (
              <button
                onClick={() => toggle(t.id)}
                aria-label={
                  isOpen ? `Collapse ${t.title}` : `Expand ${t.title}`
                }
                className="flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-muted"
              >
                <ChevronRightIcon
                  className={cn(
                    "size-3.5 transition-transform",
                    isOpen && "rotate-90"
                  )}
                />
              </button>
            ) : (
              <span className="size-5" />
            )}
            <span className="flex w-4 justify-center text-xs">
              {t.icon ?? (
                <FileTextIcon className="size-3.5 text-muted-foreground" />
              )}
            </span>
            <span className={cn("truncate", depth === 0 && "font-medium")}>
              {t.title}
            </span>
            {kids.length > 0 && (
              <span className="ml-1 text-xs text-muted-foreground tabular-nums">
                {kids.length}
              </span>
            )}
          </div>
          {kids.length > 0 && isOpen && (
            <ul role="group">{render(t.id, depth + 1)}</ul>
          )}
        </li>
      )
    })

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8">
      <ul role="tree" aria-label="Topic outline">
        {render(null, 0)}
      </ul>
    </div>
  )
}
