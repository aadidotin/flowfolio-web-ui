/**
 * Turns live events (other people's saved changes, and my own echoed back)
 * into store changes, in id order (spec §3.2). Nothing here sends anything
 * or records undo.
 */
import { toast } from "sonner"
import { fromApi } from "@/data/mappers"
import { lostAccess, reloadWorkspace } from "@/data/loaders"
import type { ID, KnowledgeData, Note, Topic } from "@/domain/types"
import { useNoteConflicts } from "@/features/details/note-conflicts"
import { refreshMembers } from "@/features/members/members-store"
import { personName } from "@/features/members/person-name"
import type {
  AttachmentRead,
  NoteRead,
  RelationshipRead,
  TagRead,
  TopicRead,
} from "@/lib/api/types"
import { useCanvasStore } from "@/store/canvas-store"
import { markTouchedByOthers, useKnowledgeStore } from "@/store/knowledge-store"
import { toLocal } from "@/sync/ids"
import { pendingFields } from "@/sync/queue"
import {
  onLiveEvent,
  onLiveMessage,
  useLiveStatus,
  type LiveEvent,
} from "./connection"

const store = () => useKnowledgeStore.getState()
const openWorkspaceId = () => useLiveStatus.getState().workspaceId

/** Cards being dragged here: their position waits for the drop. */
export const dragging = new Set<ID>()
/** Positions others gave cards while they were being dragged here. */
const heldPositions = new Map<ID, Topic["position"]>()

/**
 * The record to keep: the server's, except the fields my unsent changes will
 * set (they're saved next and win anyway). Null: about to be deleted here.
 */
function merged<T extends object>(
  local: T | undefined,
  remote: T,
  id: ID
): T | null {
  const pending = pendingFields(id)
  if (pending.has("*")) return null
  if (!local) return remote
  const out = { ...remote } as Record<string, unknown>
  for (const field of pending)
    if (field in local) out[field] = (local as Record<string, unknown>)[field]
  return out as T
}

function upsertTopics(items: TopicRead[]) {
  const topics: Record<ID, Topic> = {}
  for (const item of items) {
    const remote = fromApi.topic(item)
    const local = store().topics[remote.id]
    const topic = merged(local, remote, remote.id)
    if (!topic) continue
    // Folding is per person: keep mine.
    if (local) topic.collapsed = local.collapsed
    // Mid-drag: the card stays under the pointer; theirs waits for the drop.
    if (local && dragging.has(topic.id)) {
      heldPositions.set(topic.id, topic.position)
      topic.position = local.position
    }
    topics[topic.id] = topic
  }
  store().applyRemote({ upsert: { topics } })
}

/** A drag ended: a position someone set meanwhile applies unless I moved it. */
export function dragEnded(ids: ID[]) {
  const topics: Record<ID, Topic> = {}
  for (const id of ids) {
    const held = heldPositions.get(id)
    heldPositions.delete(id)
    const topic = store().topics[id]
    if (!held || !topic || pendingFields(id).has("position")) continue
    topics[id] = { ...topic, position: held }
  }
  if (Object.keys(topics).length) store().applyRemote({ upsert: { topics } })
}

function upsertNote(item: NoteRead) {
  const remote = fromApi.note(item)
  // An open conflict keeps my text; the newer copy becomes "theirs".
  if (useNoteConflicts.getState().conflicts[remote.id]) {
    useNoteConflicts.getState().refreshTheirs(remote.id, item)
    return
  }
  const local = store().notes[remote.id]
  const note = merged(local, remote, remote.id)
  if (!note) return
  // My unsent text is based on the version I have: keep that version, or my
  // save would silently land on top of theirs.
  if (local && pendingFields(remote.id).size) note.version = local.version
  store().applyRemote({ upsert: { notes: { [note.id]: note as Note } } })
}

function upsert<K extends "relationships" | "attachments" | "tags">(
  collection: K,
  remote: KnowledgeData[K][ID]
) {
  const local = store()[collection][remote.id] as KnowledgeData[K][ID]
  const record = merged(local, remote, remote.id)
  if (record)
    store().applyRemote({ upsert: { [collection]: { [record.id]: record } } })
}

function removeTopics(ids: ID[], by: string | null, mine: boolean) {
  const local = ids.map(toLocal)
  const shown = useCanvasStore.getState().activeTopicId
  const ws = openWorkspaceId()
  store().applyRemote({ remove: { topics: local } })
  if (shown && local.includes(shown)) {
    useCanvasStore.getState().clearSelection()
    if (!mine) {
      const name = ws ? personName(ws, by) : null
      toast(
        `${name ? name[0].toUpperCase() + name.slice(1) : "Someone"} deleted this topic`
      )
    }
  }
}

/** Applies one event to the store. */
export function applyEvent(event: LiveEvent) {
  const data = event.data as Record<string, unknown>
  // Someone else made or changed these: undoing my create stops at them.
  if (!event.mine && event.kind.endsWith(".upserted")) {
    const items = (data as { items?: { id: string }[] }).items
    markTouchedByOthers(
      (items ?? [data as { id: string }]).map((r) => toLocal(String(r.id)))
    )
  }
  const ws = openWorkspaceId()
  switch (event.kind) {
    case "workspace.updated": {
      const w = ws ? store().workspaces[ws] : undefined
      if (!w) return
      const d = data as Partial<
        Record<"name" | "description" | "icon" | "color" | "updated_at", string>
      >
      const remote = {
        ...w,
        ...(d.name !== undefined && { name: d.name }),
        ...(d.description !== undefined && { description: d.description }),
        ...(d.icon !== undefined && { icon: d.icon }),
        ...(d.color !== undefined && { color: d.color as typeof w.color }),
      }
      const next = merged(w, remote, w.id)
      if (next)
        store().applyRemote({ upsert: { workspaces: { [w.id]: next } } })
      return
    }
    case "workspace.deleted":
      if (ws) lostAccess(ws)
      return
    case "topic.upserted":
      return upsertTopics((data as { items: TopicRead[] }).items)
    case "topic.deleted":
      return removeTopics((data as { ids: string[] }).ids, event.by, event.mine)
    case "note.upserted":
      return upsertNote(data as unknown as NoteRead)
    case "note.deleted":
      return store().applyRemote({
        remove: { notes: [toLocal(String(data.id))] },
      })
    case "attachment.upserted":
      return upsert(
        "attachments",
        fromApi.attachment(data as unknown as AttachmentRead)
      )
    case "attachment.deleted":
      return store().applyRemote({
        remove: { attachments: [toLocal(String(data.id))] },
      })
    case "relationship.upserted":
      return upsert(
        "relationships",
        fromApi.relationship(data as unknown as RelationshipRead)
      )
    case "relationship.deleted":
      return store().applyRemote({
        remove: { relationships: [toLocal(String(data.id))] },
      })
    case "tag.upserted":
      return upsert("tags", fromApi.tag(data as unknown as TagRead))
    case "tag.deleted":
      return store().applyRemote({
        remove: { tags: [toLocal(String(data.id))] },
      })
    case "member.added":
    case "member.updated":
    case "member.removed":
      if (ws) void refreshMembers(ws)
      return
    case "resync":
      if (ws) reloadWorkspace(ws)
      return
  }
}

let toldCatchUp = false

/** Applies every live event as it arrives (once, from sync-wiring). */
export function registerLiveApply() {
  onLiveEvent((event, { catchUp }) => {
    applyEvent(event)
    // Back after being away: say so once if others changed things.
    if (catchUp && !event.mine && !toldCatchUp) {
      toldCatchUp = true
      toast("Updated with changes made while you were away.")
    }
  })
  onLiveMessage((message) => {
    if (message.type === "ready") toldCatchUp = false
    // My role changed: view-only switches on or off.
    if (message.type === "access") {
      const ws = openWorkspaceId()
      const w = ws ? store().workspaces[ws] : undefined
      const role = (message as { role?: string }).role
      if (w && role)
        store().applyRemote({
          upsert: {
            workspaces: { [w.id]: { ...w, role: role as typeof w.role } },
          },
        })
    }
  })
}
