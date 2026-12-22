import {
  CheckIcon,
  ChevronRightIcon,
  GripVerticalIcon,
  PaletteIcon,
  PencilIcon,
  PlusIcon,
  TagIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"
import { useMemo, useRef, useState, type DragEvent } from "react"
import { cn } from "cn"

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { TAG_COLORS, TAG_PALETTE, chipStyle, colorValue } from "@/domain/colors"
import { tagsOf, topicsWithTag } from "@/domain/content-ops"
import type { Tag, TagColor, Topic } from "@/domain/types"
import { ColorSwatches } from "@/features/canvas/topic-node-parts"
import { useCanEdit } from "@/features/workspace/use-can-edit"
import { useFieldDraft } from "./use-field-draft"
import type { TopicCommands } from "@/features/canvas/use-topic-commands"
import { formatDate, timeAgo, useNow } from "@/lib/time"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { useUIStore } from "@/store/ui-store"
import { useTopicChildren } from "./use-topic-content"
import { usePersonName } from "@/features/members/person-name"

export function Section({
  title,
  action,
  children,
}: {
  title: string
  action?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex min-h-6 items-center justify-between">
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  )
}

export function OverviewTab({
  topic,
  commands,
}: {
  topic: Topic
  commands: TopicCommands
}) {
  const editable = useCanEdit(topic.workspaceId)
  return (
    <div className="flex flex-col gap-6">
      <DescriptionField key={topic.id} topic={topic} />
      <TagsField topic={topic} />
      {editable && (
        <Section title="Color">
          <div className="[&>div>p]:hidden">
            <ColorSwatches
              value={topic.color}
              onChange={(c) => commands.setColor([topic.id], c)}
            />
          </div>
        </Section>
      )}
      <Subtopics topic={topic} commands={commands} />
      <Meta topic={topic} commands={commands} />
    </div>
  )
}

function DescriptionField({ topic }: { topic: Topic }) {
  // Others' changes show unless I'm typing here.
  const draft = useFieldDraft(topic.description)
  const { value, setValue } = draft
  const update = useKnowledgeStore((s) => s.updateTopics)
  const editable = useCanEdit(topic.workspaceId)
  if (!editable)
    return (
      <Section title="Description">
        <p className="text-sm whitespace-pre-wrap text-muted-foreground">
          {topic.description || "No description."}
        </p>
      </Section>
    )
  const commit = () => {
    const next = value.trim()
    if (draft.changed && next !== topic.description)
      update([topic.id], { description: next })
  }
  return (
    <Section title="Description">
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onFocus={draft.start}
        onBlur={() => {
          commit()
          draft.end()
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey))
            e.currentTarget.blur()
          if (e.key === "Escape") {
            setValue(topic.description)
            e.currentTarget.blur()
          }
        }}
        rows={3}
        maxLength={280}
        placeholder="A short summary shown on the card"
        aria-label="Description"
        className="field-sizing-content min-h-16 resize-none rounded-lg border bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground/70 focus-visible:ring-2 focus-visible:ring-ring/40"
      />
    </Section>
  )
}

export function TagChip({
  tag,
  onRemove,
}: {
  tag: Tag
  onRemove?: () => void
}) {
  return (
    <span
      className="inline-flex h-6 items-center gap-1 rounded-full border px-2 text-xs font-medium"
      style={chipStyle(tag.color, { border: true })}
    >
      {tag.name}
      {onRemove && (
        <button
          type="button"
          aria-label={`Remove tag ${tag.name}`}
          onClick={onRemove}
          className="-mr-1 rounded-full p-0.5 opacity-60 hover:opacity-100"
        >
          <XIcon className="size-3" />
        </button>
      )}
    </span>
  )
}

/** Deletes the tag from the whole workspace, after asking. */
function confirmDeleteTag(tag: Tag, returnFocus: HTMLElement | null) {
  const store = useKnowledgeStore.getState()
  const n = topicsWithTag(store, tag.id).length
  const effect = n
    ? `It will be removed from ${n} topic${n === 1 ? "" : "s"}.`
    : "No topics use it."
  useUIStore.getState().requestConfirm({
    title: `Delete “${tag.name}”?`,
    description: `${effect} This can't be undone.`,
    confirmLabel: "Delete",
    destructive: true,
    returnFocus,
    onConfirm: () => store.deleteTag(tag.id),
  })
}

function TagsField({ topic }: { topic: Topic }) {
  const allTags = useKnowledgeStore((s) => s.tags)
  const setTopicTag = useKnowledgeStore((s) => s.setTopicTag)
  const addTagToTopic = useKnowledgeStore((s) => s.addTagToTopic)
  const setTagColor = useKnowledgeStore((s) => s.setTagColor)
  const editable = useCanEdit(topic.workspaceId)
  const [open, setOpen] = useState(false)
  /** The tag whose colors are shown under its row. */
  const [recoloring, setRecoloring] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const tags = topic.tagIds.map((id) => allTags[id]).filter(Boolean)
  const inputRef = useRef<HTMLInputElement>(null)
  const workspaceTags = useMemo(
    () => tagsOf({ tags: allTags }, topic.workspaceId),
    [allTags, topic.workspaceId]
  )
  const q = query.trim().toLowerCase()
  const matches = workspaceTags.filter((t) => t.name.toLowerCase().includes(q))
  const firstToAdd = matches.find((t) => !topic.tagIds.includes(t.id))
  const exact = workspaceTags.some((t) => t.name.toLowerCase() === q)

  const add = (name: string) => {
    addTagToTopic(topic.id, name)
    setQuery("")
  }

  return (
    <Section title="Tags">
      <div className="flex flex-wrap items-center gap-1.5">
        {tags.map((t) => (
          <TagChip
            key={t.id}
            tag={t}
            onRemove={
              editable ? () => setTopicTag(topic.id, t.id, false) : undefined
            }
          />
        ))}
        {!editable && tags.length === 0 && (
          <span className="text-sm text-muted-foreground">No tags.</span>
        )}
        {editable && (
          <Popover
            open={open}
            onOpenChange={(o) => (
              setOpen(o),
              setQuery(""),
              setRecoloring(null)
            )}
          >
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex h-6 items-center gap-1 rounded-full border border-dashed px-2 text-xs text-muted-foreground hover:border-solid hover:bg-muted hover:text-foreground"
              >
                <PlusIcon className="size-3" /> Add tag
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-56 p-1.5"
              data-shortcuts-off
              // Stays open behind the delete confirmation.
              onInteractOutside={(e) => {
                if (useUIStore.getState().confirm) e.preventDefault()
              }}
            >
              <input
                ref={inputRef}
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && q) {
                    e.preventDefault()
                    // Exact name → that tag (created if new); otherwise the top match.
                    if (exact || !firstToAdd) add(query)
                    else add(firstToAdd.name)
                  }
                }}
                placeholder="Find or create a tag"
                aria-label="Tag name"
                maxLength={32}
                className="mb-1 h-8 w-full rounded-md border bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              />
              <div
                role="listbox"
                aria-label="Tags"
                className="flex max-h-52 flex-col overflow-y-auto"
              >
                {matches.map((t) => {
                  const on = topic.tagIds.includes(t.id)
                  const colorsOpen = recoloring === t.id
                  return (
                    <div key={t.id}>
                      <div className="flex items-center rounded-md hover:bg-muted">
                        <button
                          role="option"
                          aria-selected={on}
                          type="button"
                          onClick={() =>
                            on
                              ? setTopicTag(topic.id, t.id, false)
                              : add(t.name)
                          }
                          className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-sm"
                        >
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{ background: colorValue(t.color) }}
                          />
                          <span className="truncate">{t.name}</span>
                          {on && (
                            <CheckIcon className="ml-auto size-3.5 shrink-0 text-muted-foreground" />
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label={`Color of tag ${t.name}`}
                          aria-expanded={colorsOpen}
                          title="Change color"
                          onClick={() =>
                            setRecoloring(colorsOpen ? null : t.id)
                          }
                          className={cn(
                            "shrink-0 rounded p-1.5 text-muted-foreground opacity-60 hover:text-foreground hover:opacity-100 focus-visible:opacity-100",
                            colorsOpen && "text-foreground opacity-100"
                          )}
                        >
                          <PaletteIcon className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete tag ${t.name}`}
                          title="Delete tag"
                          onClick={() => confirmDeleteTag(t, inputRef.current)}
                          className="mr-0.5 shrink-0 rounded p-1.5 text-muted-foreground opacity-60 hover:text-destructive hover:opacity-100 focus-visible:opacity-100"
                        >
                          <Trash2Icon className="size-3.5" />
                        </button>
                      </div>
                      {colorsOpen && (
                        <TagColorGrid
                          tag={t}
                          onPick={(c) => setTagColor(t.id, c)}
                        />
                      )}
                    </div>
                  )
                })}
                {q && !exact && (
                  <button
                    type="button"
                    onClick={() => add(query)}
                    className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                  >
                    <TagIcon className="size-3.5 text-muted-foreground" />
                    Create “{query.trim()}”
                  </button>
                )}
                {!q && matches.length === 0 && (
                  <p className="px-2 py-1.5 text-xs text-muted-foreground">
                    Type to create a tag.
                  </p>
                )}
              </div>
            </PopoverContent>
          </Popover>
        )}
      </div>
    </Section>
  )
}

/** The tag palette, 9 × 2 in hue order; the tag's color is checked. */
function TagColorGrid({
  tag,
  onPick,
}: {
  tag: Tag
  onPick: (color: TagColor) => void
}) {
  return (
    <div
      role="group"
      aria-label={`Colors for ${tag.name}`}
      className="grid grid-cols-9 gap-1 px-2 pt-1 pb-2"
    >
      {TAG_COLORS.map((c) => {
        const current = tag.color === c
        return (
          <button
            type="button"
            key={c}
            aria-label={TAG_PALETTE[c].label}
            title={TAG_PALETTE[c].label}
            aria-pressed={current}
            // Into the grid when it opens (and so into view in the list).
            autoFocus={current}
            onClick={() => onPick(c)}
            className={cn(
              "flex size-[18px] items-center justify-center rounded-full text-white",
              current && "ring-2 ring-ring ring-offset-1 ring-offset-popover"
            )}
            style={{ background: TAG_PALETTE[c].value }}
          >
            {current && <CheckIcon className="size-3" strokeWidth={3} />}
          </button>
        )
      })}
    </div>
  )
}

function Subtopics({
  topic,
  commands,
}: {
  topic: Topic
  commands: TopicCommands
}) {
  const children = useTopicChildren(topic.id)
  const editable = useCanEdit(topic.workspaceId)
  const [draft, setDraft] = useState("")
  const [adding, setAdding] = useState(false)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)

  const onDragOver = (e: DragEvent, index: number) => {
    if (!dragId) return
    e.preventDefault()
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    setDropIndex(e.clientY < rect.top + rect.height / 2 ? index : index + 1)
  }
  const onDrop = () => {
    if (dragId && dropIndex !== null) {
      const from = children.findIndex((c) => c.id === dragId)
      const to = dropIndex > from ? dropIndex - 1 : dropIndex
      if (to !== from) commands.reorder(dragId, topic.id, to)
    }
    setDragId(null)
    setDropIndex(null)
  }

  const submit = () => {
    const title = draft.trim()
    if (!title) return setAdding(false)
    commands.addChildQuietly(topic.id, title)
    setDraft("")
  }

  return (
    <Section
      title={`Subtopics${children.length ? ` · ${children.length}` : ""}`}
      action={
        editable && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <PlusIcon className="size-3.5" /> Add
          </button>
        )
      }
    >
      {children.length === 0 && !adding && (
        <p className="rounded-lg border border-dashed px-3 py-3 text-center text-xs text-muted-foreground">
          No subtopics yet.{" "}
          {editable && (
            <button
              type="button"
              className="text-primary hover:underline"
              onClick={() => setAdding(true)}
            >
              Add one
            </button>
          )}
        </p>
      )}
      {children.length > 0 && (
        <ul
          className="flex flex-col"
          onDragLeave={(e) =>
            !e.currentTarget.contains(e.relatedTarget as Node) &&
            setDropIndex(null)
          }
        >
          {children.map((child, i) => (
            <li
              key={child.id}
              onDragOver={(e) => onDragOver(e, i)}
              onDrop={onDrop}
              className={cn(
                "relative",
                dropIndex === i &&
                  "before:absolute before:inset-x-1 before:-top-px before:h-0.5 before:rounded before:bg-primary",
                dropIndex === i + 1 &&
                  i === children.length - 1 &&
                  "after:absolute after:inset-x-1 after:-bottom-px after:h-0.5 after:rounded after:bg-primary"
              )}
            >
              <SubtopicRow
                child={child}
                index={i}
                total={children.length}
                commands={commands}
                parentId={topic.id}
                editable={editable}
                dragging={dragId === child.id}
                onDragStart={() => setDragId(child.id)}
                onDragEnd={() => {
                  setDragId(null)
                  setDropIndex(null)
                }}
              />
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              submit()
            }
            if (e.key === "Escape") {
              setDraft("")
              setAdding(false)
            }
          }}
          onBlur={() => {
            submit()
            setAdding(false)
          }}
          placeholder="Subtopic title — Enter to add"
          aria-label="New subtopic title"
          maxLength={120}
          className="h-8 rounded-md border bg-transparent px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        />
      )}
    </Section>
  )
}

function SubtopicRow({
  child,
  index,
  total,
  parentId,
  commands,
  editable,
  dragging,
  onDragStart,
  onDragEnd,
}: {
  child: Topic
  index: number
  total: number
  parentId: string
  commands: TopicCommands
  editable: boolean
  dragging: boolean
  onDragStart: () => void
  onDragEnd: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(child.title)
  const grandchildren = useKnowledgeStore(
    (s) => Object.values(s.topics).filter((t) => t.parentId === child.id).length
  )

  const commit = () => {
    const next = value.trim()
    if (next && next !== child.title) commands.rename(child.id, next)
    else setValue(child.title)
    setEditing(false)
  }

  return (
    <div
      draggable={editable && !editing}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move"
        e.dataTransfer.setData("text/plain", child.title)
        onDragStart()
      }}
      onDragEnd={onDragEnd}
      onKeyDown={(e) => {
        if (!editable || editing || !e.altKey) return
        if (e.key === "ArrowUp" && index > 0)
          commands.reorder(child.id, parentId, index - 1)
        if (e.key === "ArrowDown" && index < total - 1)
          commands.reorder(child.id, parentId, index + 1)
      }}
      className={cn(
        "group/row flex h-9 items-center gap-1 rounded-md pr-1 hover:bg-muted/70",
        dragging && "opacity-40"
      )}
    >
      <GripVerticalIcon
        aria-hidden
        className={cn(
          "size-3.5 shrink-0 cursor-grab text-muted-foreground/50 opacity-0 group-hover/row:opacity-100",
          !editable && "invisible"
        )}
      />
      <span className="w-5 shrink-0 text-center text-sm">
        {child.icon ?? (
          <span
            className="mx-auto block size-2 rounded-full"
            style={{ background: colorValue(child.color ?? "slate") }}
          />
        )}
      </span>
      {editing ? (
        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit()
            if (e.key === "Escape") {
              setValue(child.title)
              setEditing(false)
            }
          }}
          aria-label="Subtopic title"
          className="h-7 min-w-0 flex-1 rounded border bg-background px-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        />
      ) : (
        <button
          type="button"
          title={editable ? "Alt+↑/↓ to reorder" : undefined}
          onClick={() => commands.openDetails(child.id)}
          onDoubleClick={() => editable && setEditing(true)}
          className="min-w-0 flex-1 truncate rounded px-1 py-1 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          {child.title || "Untitled"}
        </button>
      )}
      {!editing && (
        <>
          {grandchildren > 0 && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {grandchildren}
            </span>
          )}
          {editable && (
            <button
              type="button"
              aria-label={`Rename ${child.title}`}
              onClick={() => setEditing(true)}
              className="rounded p-1 text-muted-foreground opacity-0 group-hover/row:opacity-100 hover:bg-background hover:text-foreground focus-visible:opacity-100"
            >
              <PencilIcon className="size-3.5" />
            </button>
          )}
          <ChevronRightIcon
            className="size-3.5 text-muted-foreground"
            aria-hidden
          />
        </>
      )}
    </div>
  )
}

function Meta({ topic, commands }: { topic: Topic; commands: TopicCommands }) {
  const now = useNow()
  const parent = useKnowledgeStore((s) =>
    topic.parentId ? s.topics[topic.parentId] : undefined
  )
  const editedBy = usePersonName(topic.workspaceId, topic.updatedBy)
  return (
    <Section title="Details">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-muted-foreground">Parent</dt>
        <dd className="min-w-0 truncate">
          {parent ? (
            <button
              type="button"
              className="hover:underline"
              onClick={() => commands.openDetails(parent.id)}
            >
              {parent.icon ? `${parent.icon} ` : ""}
              {parent.title || "Untitled"}
            </button>
          ) : (
            <span className="text-muted-foreground">None (top level)</span>
          )}
        </dd>
        <dt className="text-muted-foreground">Created</dt>
        <dd title={formatDate(topic.createdAt)}>
          {formatDate(topic.createdAt)}
        </dd>
        <dt className="text-muted-foreground">Modified</dt>
        <dd title={formatDate(topic.updatedAt)}>
          {timeAgo(topic.updatedAt, now)}
        </dd>
      </dl>
      {editedBy && (
        <p className="mt-2 text-xs text-muted-foreground">
          Edited by {editedBy} · {timeAgo(topic.updatedAt, now)}
        </p>
      )}
    </Section>
  )
}
