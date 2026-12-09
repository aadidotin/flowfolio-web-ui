import { UnlinkIcon } from "lucide-react"
import { useMemo } from "react"

import { CommandGroup, CommandItem } from "@/components/ui/command"
import { descendantIds } from "@/domain/topic-ops"
import type { ID } from "@/domain/types"
import { useCanvasStore } from "@/store/canvas-store"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { TopicPickerDialog } from "./topic-picker-dialog"
import type { TopicCommands } from "./use-topic-commands"

/** "Move to…": choose a new parent for a topic. */
export function MoveTopicDialog({
  workspaceId,
  commands,
}: {
  workspaceId: ID
  commands: TopicCommands
}) {
  const movingId = useCanvasStore((s) => s.movingTopicId)
  const setMoving = useCanvasStore((s) => s.setMovingTopic)
  const moving = useKnowledgeStore((s) =>
    movingId ? s.topics[movingId] : undefined
  )

  const exclude = useMemo(() => {
    if (!movingId) return new Set<ID>()
    const data = useKnowledgeStore.getState()
    const set = new Set([movingId, ...descendantIds(data, movingId)])
    const parentId = data.topics[movingId]?.parentId
    if (parentId) set.add(parentId)
    return set
  }, [movingId])

  return (
    <TopicPickerDialog
      open={!!moving}
      onClose={() => setMoving(null)}
      workspaceId={workspaceId}
      title="Move topic"
      placeholder={`Move “${moving?.title || "Untitled"}” under…`}
      exclude={exclude}
      onPick={(parentId) => moving && commands.moveTo(moving.id, parentId)}
      before={
        moving?.parentId ? (
          <CommandGroup>
            <CommandItem
              value="__detach no parent independent"
              keywords={["No parent", "independent detach"]}
              onSelect={() => {
                setMoving(null)
                commands.moveTo(moving.id, null)
              }}
            >
              <UnlinkIcon /> No parent (independent topic)
            </CommandItem>
          </CommandGroup>
        ) : null
      }
    />
  )
}

/** "Connect to…": choose the target of a new relationship. */
export function ConnectTopicDialog({
  workspaceId,
  commands,
}: {
  workspaceId: ID
  commands: TopicCommands
}) {
  const fromId = useCanvasStore((s) =>
    s.connectPickerOpen ? s.connectingFromId : null
  )
  const from = useKnowledgeStore((s) => (fromId ? s.topics[fromId] : undefined))
  const exclude = useMemo(() => new Set<ID>(fromId ? [fromId] : []), [fromId])

  return (
    <TopicPickerDialog
      open={!!from}
      onClose={() => useCanvasStore.getState().setConnectPickerOpen(false)}
      workspaceId={workspaceId}
      title="Connect topic"
      placeholder={`Connect “${from?.title || "Untitled"}” to…`}
      exclude={exclude}
      onPick={(targetId) => from && commands.connect(from.id, targetId)}
    />
  )
}
