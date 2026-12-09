/**
 * Pure operations for topic content: notes, attachments and tags.
 * Every change bumps the owning topic's and workspace's `updatedAt`.
 */
import { emptyData, newId } from "./factory"
import type {
  Attachment,
  AttachmentKind,
  ColorToken,
  ID,
  KnowledgeData,
  Note,
  Tag,
} from "./types"

/** Marks a topic (and its workspace) as modified. */
function touchTopic(
  data: KnowledgeData,
  topicId: ID,
  now: number
): KnowledgeData {
  const topic = data.topics[topicId]
  if (!topic) return data
  const ws = data.workspaces[topic.workspaceId]
  return {
    ...data,
    topics: { ...data.topics, [topicId]: { ...topic, updatedAt: now } },
    workspaces: ws
      ? { ...data.workspaces, [ws.id]: { ...ws, updatedAt: now } }
      : data.workspaces,
  }
}

// ---- Notes -----------------------------------------------------------------

export function notesOf(
  data: Pick<KnowledgeData, "notes">,
  topicId: ID
): Note[] {
  return Object.values(data.notes)
    .filter((n) => n.topicId === topicId)
    .sort((a, b) => a.createdAt - b.createdAt)
}

export function addNote(
  data: KnowledgeData,
  topicId: ID,
  input: { title?: string; content?: string } = {},
  now = Date.now()
) {
  const note: Note = {
    id: newId("nt"),
    topicId,
    title: input.title ?? "",
    content: input.content ?? "",
    createdAt: now,
    updatedAt: now,
  }
  const next = { ...data, notes: { ...data.notes, [note.id]: note } }
  return { id: note.id, data: touchTopic(next, topicId, now) }
}

export function updateNote(
  data: KnowledgeData,
  id: ID,
  patch: Partial<Pick<Note, "title" | "content">>,
  now = Date.now()
): KnowledgeData {
  const note = data.notes[id]
  if (!note) return data
  const next = {
    ...data,
    notes: { ...data.notes, [id]: { ...note, ...patch, updatedAt: now } },
  }
  return touchTopic(next, note.topicId, now)
}

export function deleteNote(data: KnowledgeData, id: ID, now = Date.now()) {
  const note = data.notes[id]
  const removed = emptyData()
  if (!note) return { data, removed }
  removed.notes[id] = note
  const notes = { ...data.notes }
  delete notes[id]
  return { data: touchTopic({ ...data, notes }, note.topicId, now), removed }
}

// ---- Attachments -----------------------------------------------------------

export function attachmentsOf(
  data: Pick<KnowledgeData, "attachments">,
  topicId: ID
) {
  return Object.values(data.attachments)
    .filter((a) => a.topicId === topicId)
    .sort((a, b) => a.createdAt - b.createdAt)
}

export interface AttachmentInput {
  kind: AttachmentKind
  title: string
  value: string
}

export function addAttachment(
  data: KnowledgeData,
  topicId: ID,
  input: AttachmentInput,
  now = Date.now()
) {
  const attachment: Attachment = {
    id: newId("at"),
    topicId,
    kind: input.kind,
    title: input.title.trim(),
    value: input.value.trim(),
    createdAt: now,
  }
  const next = {
    ...data,
    attachments: { ...data.attachments, [attachment.id]: attachment },
  }
  return { id: attachment.id, data: touchTopic(next, topicId, now) }
}

export function updateAttachment(
  data: KnowledgeData,
  id: ID,
  patch: Partial<AttachmentInput>,
  now = Date.now()
): KnowledgeData {
  const a = data.attachments[id]
  if (!a) return data
  const next = {
    ...data,
    attachments: { ...data.attachments, [id]: { ...a, ...patch } },
  }
  return touchTopic(next, a.topicId, now)
}

export function deleteAttachment(
  data: KnowledgeData,
  id: ID,
  now = Date.now()
) {
  const a = data.attachments[id]
  const removed = emptyData()
  if (!a) return { data, removed }
  removed.attachments[id] = a
  const attachments = { ...data.attachments }
  delete attachments[id]
  return { data: touchTopic({ ...data, attachments }, a.topicId, now), removed }
}

/** Best-effort guess of an attachment kind and title from a pasted URL. */
export function guessAttachment(raw: string): AttachmentInput {
  const value = raw.trim()
  let title = value
  try {
    const url = new URL(value)
    const last = url.pathname.split("/").filter(Boolean).pop()
    title = last ? decodeURIComponent(last) : url.hostname.replace(/^www\./, "")
    if (/\.(png|jpe?g|gif|webp|svg|avif)$/i.test(url.pathname))
      return { kind: "image", title, value }
    if (/\.(pdf|zip|docx?|xlsx?|pptx?|csv|txt|md)$/i.test(url.pathname))
      return { kind: "file", title, value }
    return {
      kind: "link",
      title:
        url.hostname.replace(/^www\./, "") + url.pathname.replace(/\/$/, ""),
      value,
    }
  } catch {
    return { kind: "link", title, value }
  }
}

// ---- Tags ------------------------------------------------------------------

const TAG_COLORS: ColorToken[] = [
  "blue",
  "violet",
  "emerald",
  "amber",
  "rose",
  "cyan",
  "slate",
]

export function tagsOf(
  data: Pick<KnowledgeData, "tags">,
  workspaceId: ID
): Tag[] {
  return Object.values(data.tags)
    .filter((t) => t.workspaceId === workspaceId)
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** Finds a workspace tag by name (case-insensitive) or creates it. */
export function ensureTag(data: KnowledgeData, workspaceId: ID, name: string) {
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 32)
  const existing = tagsOf(data, workspaceId).find(
    (t) => t.name.toLowerCase() === clean.toLowerCase()
  )
  if (existing) return { id: existing.id, data }
  const count = tagsOf(data, workspaceId).length
  const tag: Tag = {
    id: newId("tg"),
    workspaceId,
    name: clean,
    color: TAG_COLORS[count % TAG_COLORS.length],
  }
  return {
    id: tag.id,
    data: { ...data, tags: { ...data.tags, [tag.id]: tag } },
  }
}

export function setTopicTag(
  data: KnowledgeData,
  topicId: ID,
  tagId: ID,
  on: boolean,
  now = Date.now()
): KnowledgeData {
  const topic = data.topics[topicId]
  if (!topic) return data
  const has = topic.tagIds.includes(tagId)
  if (has === on) return data
  const tagIds = on
    ? [...topic.tagIds, tagId]
    : topic.tagIds.filter((t) => t !== tagId)
  return touchTopic(
    { ...data, topics: { ...data.topics, [topicId]: { ...topic, tagIds } } },
    topicId,
    now
  )
}
