import { CornerDownRightIcon, FileTextIcon, UnlinkIcon } from "lucide-react"
import { useMemo } from "react"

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
import { descendantIds } from "@/domain/topic-ops"
import type { ID } from "@/domain/types"
import { useCanvasStore } from "@/store/canvas-store"
import { useKnowledgeStore } from "@/store/knowledge-store"
import type { TopicCommands } from "./use-topic-commands"

/** Searchable picker for a topic's new parent ("Move to…"). */
export function MoveTopicDialog({
  workspaceId,
  commands,
}: {
  workspaceId: ID
  commands: TopicCommands
}) {
  const movingId = useCanvasStore((s) => s.movingTopicId)
  const setMoving = useCanvasStore((s) => s.setMovingTopic)
  const topics = useKnowledgeStore((s) => s.topics)

  const { moving, options } = useMemo(() => {
    if (!movingId) return { moving: undefined, options: [] }
    const data = useKnowledgeStore.getState()
    const excluded = new Set([movingId, ...descendantIds(data, movingId)])
    const moving = topics[movingId]
    const pathOf = (id: ID): string => {
      const parts: string[] = []
      for (let p = topics[id]?.parentId; p; p = topics[p]?.parentId ?? null)
        parts.unshift(topics[p]?.title || "Untitled")
      return parts.join(" › ")
    }
    const options = Object.values(topics)
      .filter(
        (t) =>
          t.workspaceId === workspaceId &&
          !excluded.has(t.id) &&
          t.id !== moving?.parentId
      )
      .map((t) => ({ topic: t, path: pathOf(t.id) }))
      .sort((a, b) =>
        (a.path + a.topic.title).localeCompare(b.path + b.topic.title)
      )
    return { moving, options }
  }, [movingId, topics, workspaceId])

  const close = () => setMoving(null)

  return (
    <CommandDialog
      open={!!movingId}
      onOpenChange={(o) => !o && close()}
      title="Move topic"
      description="Choose a new parent topic"
    >
      <Command filter={filterItems}>
        <CommandInput
          placeholder={`Move “${moving?.title || "Untitled"}” under…`}
        />
        <CommandList className="max-h-[min(50vh,360px)]">
          <CommandEmpty>No matching topics.</CommandEmpty>
          {moving?.parentId && (
            <CommandGroup>
              <CommandItem
                value="__detach no parent independent"
                onSelect={() => {
                  close()
                  commands.moveTo(moving.id, null)
                }}
              >
                <UnlinkIcon /> No parent (independent topic)
              </CommandItem>
            </CommandGroup>
          )}
          <CommandGroup heading="Topics">
            {options.map(({ topic, path }) => (
              <CommandItem
                key={topic.id}
                value={`${topic.id} ${topic.title}`}
                keywords={[topic.title, path]}
                onSelect={() => {
                  close()
                  if (moving) commands.moveTo(moving.id, topic.id)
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
