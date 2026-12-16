import {
  ArrowLeftIcon,
  ArrowLeftRightIcon,
  ArrowRightIcon,
  Link2Icon,
  MinusIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"
import { useState } from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { chipStyle } from "@/domain/colors"
import { RELATIONSHIP_TYPES } from "@/domain/relationship-ops"
import type { Relationship, Topic } from "@/domain/types"
import {
  relationshipEdgeId,
  type TopicCommands,
} from "@/features/canvas/use-topic-commands"
import { useCanvasStore } from "@/store/canvas-store"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { useUIStore } from "@/store/ui-store"
import { Section } from "./overview-tab"
import { useTopicRelationships } from "./use-topic-content"
import { useCanEdit } from "@/features/workspace/use-can-edit"

const typeLabel = (r: Relationship) =>
  RELATIONSHIP_TYPES.find((t) => t.value === r.type)?.label ?? "Related to"

export function ConnectionsTab({
  topic,
  commands,
}: {
  topic: Topic
  commands: TopicCommands
}) {
  const rels = useTopicRelationships(topic.id)
  const outgoing = rels.filter((r) => r.sourceId === topic.id)
  const incoming = rels.filter((r) => r.sourceId !== topic.id)
  const editable = useCanEdit(topic.workspaceId)

  const add = () => {
    commands.startConnect(topic.id)
    useCanvasStore.getState().setConnectPickerOpen(true)
  }

  if (rels.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-[2px] border border-dashed border-foreground/20 px-6 py-10 text-center">
        <div className="flex size-10 items-center justify-center rounded-full bg-muted">
          <Link2Icon className="size-5 text-muted-foreground" />
        </div>
        <div>
          <p className="text-sm font-medium">No connections</p>
          {editable && (
            <p className="mt-1 text-xs text-muted-foreground">
              Link this topic to related ideas anywhere in the workspace,
              regardless of hierarchy.
            </p>
          )}
        </div>
        {editable && (
          <Button size="sm" onClick={add}>
            <PlusIcon /> Add connection
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {outgoing.length > 0 && (
        <Section title={`From this topic · ${outgoing.length}`}>
          <ul className="flex flex-col gap-1.5">
            {outgoing.map((r) => (
              <ConnectionRow
                key={r.id}
                rel={r}
                self={topic}
                commands={commands}
              />
            ))}
          </ul>
        </Section>
      )}
      {incoming.length > 0 && (
        <Section title={`To this topic · ${incoming.length}`}>
          <ul className="flex flex-col gap-1.5">
            {incoming.map((r) => (
              <ConnectionRow
                key={r.id}
                rel={r}
                self={topic}
                commands={commands}
              />
            ))}
          </ul>
        </Section>
      )}
      {editable && (
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          onClick={add}
        >
          <PlusIcon /> Add connection
        </Button>
      )}
    </div>
  )
}

function DirectionIcon({
  rel,
  outgoing,
}: {
  rel: Relationship
  outgoing: boolean
}) {
  const cls = "size-3.5 shrink-0 text-muted-foreground"
  if (rel.direction === "none") return <MinusIcon className={cls} />
  if (rel.direction === "both") return <ArrowLeftRightIcon className={cls} />
  const pointsAway = (rel.direction === "forward") === outgoing
  return pointsAway ? (
    <ArrowRightIcon className={cls} />
  ) : (
    <ArrowLeftIcon className={cls} />
  )
}

function ConnectionRow({
  rel,
  self,
  commands,
}: {
  rel: Relationship
  self: Topic
  commands: TopicCommands
}) {
  const outgoing = rel.sourceId === self.id
  const other = useKnowledgeStore(
    (s) => s.topics[outgoing ? rel.targetId : rel.sourceId]
  )
  const [editing, setEditing] = useState(false)
  const [label, setLabel] = useState(rel.label)
  const editable = useCanEdit(rel.workspaceId)

  if (!other) return null
  const commit = () => {
    if (label.trim() !== rel.label)
      commands.updateRelationship([rel.id], { label: label.trim() })
    setEditing(false)
  }
  const showOnMap = () => {
    useUIStore.getState().setViewMode(self.workspaceId, "map")
    const canvas = useCanvasStore.getState()
    canvas.setSelection([], [relationshipEdgeId(rel.id)])
    if (editable) canvas.setEditingRelationship(rel.id)
    requestAnimationFrame(() => commands.reveal(other.id))
  }

  return (
    <li className="group/conn rounded-lg border px-2.5 py-2 transition-colors hover:bg-muted/40">
      <div className="flex items-center gap-2">
        <DirectionIcon rel={rel} outgoing={outgoing} />
        <span
          className="inline-flex h-5 shrink-0 items-center rounded-full border px-1.5 text-[11px] text-muted-foreground"
          style={rel.color ? chipStyle(rel.color, { border: true }) : undefined}
        >
          {typeLabel(rel)}
        </span>
        <button
          type="button"
          onClick={() => commands.openDetails(other.id)}
          className="min-w-0 flex-1 truncate text-left text-sm font-medium hover:underline"
          title={`Open “${other.title}”`}
        >
          {other.icon ? `${other.icon} ` : ""}
          {other.title || "Untitled"}
        </button>
        <div className="flex shrink-0 items-center opacity-0 transition-opacity group-hover/conn:opacity-100 focus-within:opacity-100">
          {editable && (
            <button
              type="button"
              aria-label="Edit label"
              title="Edit label"
              onClick={() => setEditing(true)}
              className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
            >
              <PencilIcon className="size-3.5" />
            </button>
          )}
          <button
            type="button"
            aria-label="Show on map"
            title="Show on map"
            onClick={showOnMap}
            className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
          >
            <Link2Icon className="size-3.5" />
          </button>
          {editable && (
            <button
              type="button"
              aria-label={`Remove connection to ${other.title}`}
              title="Remove connection"
              onClick={() => commands.removeRelationships([rel.id])}
              className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2Icon className="size-3.5" />
            </button>
          )}
        </div>
      </div>
      {editing ? (
        <input
          autoFocus
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit()
            if (e.key === "Escape") {
              setLabel(rel.label)
              setEditing(false)
            }
          }}
          placeholder={typeLabel(rel).toLowerCase()}
          aria-label="Connection label"
          maxLength={60}
          className="mt-1.5 h-7 w-full rounded-md border bg-transparent px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        />
      ) : (
        rel.label && (
          <p className={cn("mt-1 pl-5.5 text-xs text-muted-foreground")}>
            “{rel.label}”
          </p>
        )
      )}
    </li>
  )
}
