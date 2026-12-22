/**
 * Pure operations for topic content: notes, attachments and tags.
 * Every change bumps the owning topic's and workspace's `updatedAt` (see
 * `touchTopic`).
 */
import type { JSONContent } from "@tiptap/react"

import { newLocalId } from "@/sync/ids"
import { emptyData } from "./factory"
import type {
  Attachment,
  AttachmentKind,
  ID,
  KnowledgeData,
  Note,
  Tag,
  TagColor,
  Topic,
} from "./types"

/** An empty TipTap document. */
export const EMPTY_DOC: JSONContent = { type: "doc", content: [] }

/**
 * Times are shown as "just now" for under 45 s, so a record modified this
 * recently isn't marked again: each mark changes the topic and workspace
 * records, which re-renders the map, header and sidebar (on every save
 * while typing a note).
 */
const TOUCH_INTERVAL_MS = 30_000

/**
 * Marks a topic (and its workspace) as modified, optionally adjusting its
 * note / attachment counts.
 */
function touchTopic(
  data: KnowledgeData,
  topicId: ID,
  now: number,
  counts: { notes?: number; attachments?: number } = {}
): KnowledgeData {
  const topic = data.topics[topicId]
  if (!topic) return data
  const ws = data.workspaces[topic.workspaceId]
  const fresh = (updatedAt: number) => now - updatedAt < TOUCH_INTERVAL_MS
  const touchWorkspace = ws && !fresh(ws.updatedAt)
  if (fresh(topic.updatedAt) && !counts.notes && !counts.attachments) {
    return touchWorkspace
      ? {
          ...data,
          workspaces: {
            ...data.workspaces,
            [ws.id]: { ...ws, updatedAt: now },
          },
        }
      : data
  }
  return {
    ...data,
    topics: {
      ...data.topics,
      [topicId]: {
        ...topic,
        updatedAt: fresh(topic.updatedAt) ? topic.updatedAt : now,
        noteCount: Math.max(0, topic.noteCount + (counts.notes ?? 0)),
        attachmentCount: Math.max(
          0,
          topic.attachmentCount + (counts.attachments ?? 0)
        ),
      },
    },
    workspaces: touchWorkspace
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
  input: { title?: string; content?: JSONContent } = {},
  now = Date.now()
) {
  const note: Note = {
    id: newLocalId(),
    topicId,
    title: input.title ?? "",
    content: input.content ?? EMPTY_DOC,
    createdAt: now,
    updatedAt: now,
    // Filled in from the server's copy.
    updatedBy: null,
    version: 0,
  }
  const next = { ...data, notes: { ...data.notes, [note.id]: note } }
  return { id: note.id, data: touchTopic(next, topicId, now, { notes: 1 }) }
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
  return {
    data: touchTopic({ ...data, notes }, note.topicId, now, { notes: -1 }),
    removed,
  }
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
    id: newLocalId(),
    topicId,
    kind: input.kind,
    title: input.title.trim(),
    // Code keeps its indentation; URLs are trimmed.
    value: input.kind === "code" ? input.value : input.value.trim(),
    file: null,
    createdAt: now,
    updatedAt: now,
  }
  return {
    id: attachment.id,
    data: insertAttachment(data, attachment, now),
  }
}

/** Adds an attachment record (also used for finished uploads). */
export function insertAttachment(
  data: KnowledgeData,
  attachment: Attachment,
  now = Date.now()
): KnowledgeData {
  const next = {
    ...data,
    attachments: { ...data.attachments, [attachment.id]: attachment },
  }
  return touchTopic(next, attachment.topicId, now, { attachments: 1 })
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
    attachments: {
      ...data.attachments,
      [id]: { ...a, ...patch, updatedAt: now },
    },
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
  return {
    data: touchTopic({ ...data, attachments }, a.topicId, now, {
      attachments: -1,
    }),
    removed,
  }
}

/** Best-effort guess of an attachment kind and title from a pasted URL. */
export function guessAttachment(raw: string): AttachmentInput {
  let value = raw.trim()
  // "example.com/docs" → "https://example.com/docs" (the API needs a scheme).
  if (value && !/^[a-z][a-z0-9+.-]*:/i.test(value)) value = `https://${value}`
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

/** New tags take these in turn (the server's TAG_COLORS has the same order). */
const TAG_ROTATION: TagColor[] = [
  ...["blue", "violet", "emerald", "amber", "rose", "cyan"],
  ...["orange", "indigo", "lime", "pink", "teal", "red"],
  ...["purple", "yellow", "sky", "brown", "slate", "stone"],
] as TagColor[]

export function tagsOf(
  data: Pick<KnowledgeData, "tags">,
  workspaceId: ID
): Tag[] {
  return Object.values(data.tags)
    .filter((t) => t.workspaceId === workspaceId)
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** Trims and collapses spaces, as the server does. */
export const cleanTagName = (name: string) =>
  name.trim().replace(/\s+/g, " ").slice(0, 32)

/** Finds a workspace tag by name (case-insensitive) or creates it locally. */
export function ensureTag(
  data: KnowledgeData,
  workspaceId: ID,
  name: string,
  color?: TagColor
): { id: ID; data: KnowledgeData; created: Tag | null } {
  const clean = cleanTagName(name)
  const existing = tagsOf(data, workspaceId).find(
    (t) => t.name.toLowerCase() === clean.toLowerCase()
  )
  if (existing) return { id: existing.id, data, created: null }
  const count = tagsOf(data, workspaceId).length
  const tag: Tag = {
    id: newLocalId(),
    workspaceId,
    name: clean,
    color: color ?? TAG_ROTATION[count % TAG_ROTATION.length],
  }
  return {
    id: tag.id,
    data: { ...data, tags: { ...data.tags, [tag.id]: tag } },
    created: tag,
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

export function setTagColor(
  data: KnowledgeData,
  tagId: ID,
  color: TagColor
): KnowledgeData {
  const tag = data.tags[tagId]
  if (!tag || tag.color === color) return data
  return { ...data, tags: { ...data.tags, [tagId]: { ...tag, color } } }
}

/** Deletes a tag and takes it off every topic (not an edit of those topics). */
export function deleteTag(data: KnowledgeData, tagId: ID): KnowledgeData {
  if (!data.tags[tagId]) return data
  const tags = { ...data.tags }
  delete tags[tagId]
  const topics = { ...data.topics }
  for (const t of topicsWithTag(data, tagId))
    topics[t.id] = { ...t, tagIds: t.tagIds.filter((id) => id !== tagId) }
  return { ...data, tags, topics }
}

export const topicsWithTag = (
  data: Pick<KnowledgeData, "topics">,
  tagId: ID
): Topic[] => Object.values(data.topics).filter((t) => t.tagIds.includes(tagId))
