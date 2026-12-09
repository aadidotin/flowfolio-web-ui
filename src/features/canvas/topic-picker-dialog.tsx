import { CornerDownRightIcon, FileTextIcon } from "lucide-react"
import { useMemo, type ReactNode } from "react"

import { filterItems } from "@/components/app/command-palette"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import type { ID } from "@/domain/types"
import { useKnowledgeStore } from "@/store/knowledge-store"

/** Searchable list of a workspace's topics, showing each topic's path. */
export function TopicPickerDialog({
  open,
  onClose,
  workspaceId,
  title,
  placeholder,
  exclude,
  onPick,
  before,
}: {
  open: boolean
  onClose: () => void
  workspaceId: ID
  title: string
  placeholder: string
  exclude: Set<ID>
  onPick: (id: ID) => void
  /** Extra items rendered above the topic list. */
  before?: ReactNode
}) {
  const topics = useKnowledgeStore((s) => s.topics)

  const options = useMemo(() => {
    if (!open) return []
    const pathOf = (id: ID): string => {
      const parts: string[] = []
      for (let p = topics[id]?.parentId; p; p = topics[p]?.parentId ?? null)
        parts.unshift(topics[p]?.title || "Untitled")
      return parts.join(" › ")
    }
    return Object.values(topics)
      .filter((t) => t.workspaceId === workspaceId && !exclude.has(t.id))
      .map((t) => ({ topic: t, path: pathOf(t.id) }))
      .sort((a, b) =>
        (a.path + a.topic.title).localeCompare(b.path + b.topic.title)
      )
  }, [open, topics, workspaceId, exclude])

  return (
    <CommandDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={title}
      description={placeholder}
    >
      <Command filter={filterItems}>
        <CommandInput placeholder={placeholder} />
        <CommandList className="max-h-[min(50vh,360px)]">
          <CommandEmpty>No matching topics.</CommandEmpty>
          {before}
          <CommandGroup heading="Topics">
            {options.map(({ topic, path }) => (
              <CommandItem
                key={topic.id}
                value={`${topic.id} ${topic.title}`}
                keywords={[topic.title, path]}
                onSelect={() => {
                  onClose()
                  onPick(topic.id)
                }}
              >
                {topic.icon ? (
                  <span className="w-4 text-center text-sm">{topic.icon}</span>
                ) : (
                  <FileTextIcon />
                )}
                <span className="truncate">{topic.title || "Untitled"}</span>
                {path && (
                  <span className="ml-auto flex min-w-0 items-center gap-1 truncate pl-3 text-xs text-muted-foreground">
                    <CornerDownRightIcon className="size-3 shrink-0" />
                    <span className="truncate">{path}</span>
                  </span>
                )}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
