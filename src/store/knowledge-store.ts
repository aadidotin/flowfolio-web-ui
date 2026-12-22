import { create } from "zustand"
import { toast } from "sonner"

import * as content from "@/domain/content-ops"
import { emptyData } from "@/domain/factory"
import { keepWorkspaceContent, removeWorkspace } from "@/domain/operations"
import * as rel from "@/domain/relationship-ops"
import * as ops from "@/domain/topic-ops"
import type {
  Attachment,
  ID,
  KnowledgeData,
  Note,
  Point,
  Relationship,
  Tag,
  TagColor,
  Topic,
  Workspace,
} from "@/domain/types"
import type { JSONContent } from "@tiptap/react"
import { fromApi, toApi } from "@/data/mappers"
import { request } from "@/lib/api/client"
import type { WorkspaceCreated, WorkspaceRead } from "@/lib/api/types"
import { syncChanges } from "@/sync/changes"
import { isLocal, toServer } from "@/sync/ids"
import {
  DELETE_UNDO_MS,
  cancel,
  enqueue,
  hasPending,
  hasPendingFor,
  isPending,
  waitUntilIdle,
} from "@/sync/queue"
import { applyFieldsIfUnchanged, diffFields } from "./field-changes"
import { personName } from "@/features/members/person-name"
import { record } from "./history"
import { canEdit, touchedWorkspaces, viewerMayCommit } from "./permissions"

const VIEW_ONLY = "You can only view this workspace"
const LOCKED = "This card is locked"
const LOCKED_HINT = { description: "Unlock it to move it.", id: "card-locked" }

export type WorkspacePatch = Partial<
  Pick<Workspace, "name" | "description" | "icon" | "color">
>

export interface NewWorkspaceInput {
  name: string
  description: string
  icon: string
  color: Workspace["color"]
  templateId: string | null
}

/** Returned by deletes, for the toast's "Undo". */
export interface Removal {
  count: number
  /** Brings the records back if the delete hasn't been sent; false if too late. */
  restore: () => boolean
}

interface KnowledgeActions {
  // ---- Workspaces (create, duplicate, delete are awaited) ----
  createWorkspace: (input: NewWorkspaceInput) => Promise<ID>
  updateWorkspace: (id: ID, patch: WorkspacePatch) => void
  toggleStar: (id: ID) => void
  setArchived: (id: ID, archived: boolean) => void
  duplicateWorkspace: (id: ID) => Promise<ID>
  deleteWorkspace: (id: ID) => Promise<void>
  markOpened: (id: ID) => void

  // ---- Topics ----
  /** Commits canvas positions (e.g. after a drag). */
  /** Saves dragged positions; `heightOf` (real card heights) helps decide sides. */
  moveTopics: (
    positions: Record<ID, Point>,
    heightOf?: (id: ID) => number | undefined
  ) => void
  setCollapsed: (topicIds: ID[], collapsed: boolean) => void
  toggleCollapsed: (topicId: ID) => void
  addTopic: (input: ops.AddTopicInput) => ID
  updateTopics: (ids: ID[], patch: ops.TopicPatch) => void
  /** Deletes topics with their subtrees (sent after the undo window). */
  deleteTopics: (ids: ID[]) => Removal
  duplicateTopic: (id: ID) => ID | null
  pasteTopics: (clip: ops.TopicClipboard, opts: ops.PasteOptions) => ID[]
  reparentTopic: (
    id: ID,
    parentId: ID | null,
    opts?: { position?: Point; keepPosition?: boolean }
  ) => void
  shiftTopicOrder: (id: ID, delta: -1 | 1) => void
  /** Locks or unlocks topics against accidental moves (undoable). */
  setLocked: (ids: ID[], locked: boolean) => void
  tidyLayout: (workspaceId: ID) => void
  /** Moves a topic to `index` among the children of `parentId`. */
  reorderTopic: (id: ID, parentId: ID | null, index: number) => void

  // ---- Relationships ----
  addRelationship: (
    input: rel.AddRelationshipInput
  ) => rel.AddRelationshipResult
  updateRelationships: (ids: ID[], patch: rel.RelationshipPatch) => void
  reverseRelationship: (id: ID) => void
  deleteRelationships: (ids: ID[]) => Removal

  // ---- Notes, attachments, tags ----
  addNote: (
    topicId: ID,
    input?: { title?: string; content?: JSONContent }
  ) => ID
  updateNote: (id: ID, patch: { title?: string; content?: JSONContent }) => void
  deleteNote: (id: ID) => Removal
  addAttachment: (topicId: ID, input: content.AttachmentInput) => ID
  updateAttachment: (id: ID, patch: Partial<content.AttachmentInput>) => void
  deleteAttachment: (id: ID) => Removal
  /** Adds a tag (by name, created if new) to a topic. */
  addTagToTopic: (topicId: ID, name: string) => void
  setTopicTag: (topicId: ID, tagId: ID, on: boolean) => void
  /** Deletes a tag from its workspace and every topic. Can't be undone. */
  deleteTag: (tagId: ID) => void
  setTagColor: (tagId: ID, color: TagColor) => void

  // ---- Data from the server (never sent back) ----
  setWorkspaces: (list: Workspace[]) => void
  upsertWorkspace: (workspace: Workspace) => void
  /** The note's version on the server (sent back as base_version). */
  setNoteVersion: (id: ID, version: number) => void
  /** Puts the server's copy of a note in place, sending nothing. */
  replaceNoteSilently: (note: Note) => void
  /** The server accepted my change to this topic or note. */
  markEditedBy: (id: ID, userId: string) => void
  /** Drops a workspace from this browser only (after leaving or losing access). */
  forgetWorkspace: (id: ID) => void
  /** Replaces a workspace's topics, relationships and tags; drops other workspaces' content. */
  replaceWorkspaceContent: (
    workspaceId: ID,
    data: { topics: Topic[]; relationships: Relationship[]; tags: Tag[] }
  ) => void
  /** A topic's notes and attachments, loaded with the details panel. */
  setTopicContent: (
    topicId: ID,
    notes: Note[],
    attachments: Attachment[]
  ) => void
  mergeTags: (tags: Tag[]) => void
  /** Server versions of records already here (e.g. a copy's result). */
  refreshRecords: (data: { notes: Note[]; attachments: Attachment[] }) => void
  /** A finished upload. */
  insertAttachment: (attachment: Attachment) => void
  /**
   * Someone else's saved change (live): changes the store without sending
   * anything or recording undo. Removing topics removes their subtree's
   * notes, attachments and relationships too.
   */
  applyRemote: (change: RemoteChange) => void
  /** Sign-out. */
  reset: () => void
}

/** Records someone else made or changed (live updates), by id. */
const touchedByOthers = new Set<ID>()
export function markTouchedByOthers(ids: ID[]) {
  for (const id of ids) touchedByOthers.add(id)
}

const restoredListeners = new Set<(workspaceId: ID) => void>()
/** Deleted records came back (undo within the window): their workspace id. */
export function onRecordsRestored(fn: (workspaceId: ID) => void) {
  restoredListeners.add(fn)
  return () => void restoredListeners.delete(fn)
}

export type RemoteChange =
  | { upsert: Partial<KnowledgeData> }
  | {
      remove: {
        topics?: ID[]
        notes?: ID[]
        attachments?: ID[]
        relationships?: ID[]
        tags?: ID[]
      }
    }

export type KnowledgeState = KnowledgeData & KnowledgeActions

const pickData = (s: KnowledgeData): KnowledgeData => ({
  workspaces: s.workspaces,
  topics: s.topics,
  relationships: s.relationships,
  notes: s.notes,
  tags: s.tags,
  attachments: s.attachments,
})

/**
 * The open workspace's content, in memory. Every change is applied here at
 * once and sent to the API by the change queue (src/sync); the server is
 * the source of truth and is reloaded when a change is refused.
 *
 * Both the visual map and the outline read from (and write to) this store.
 */
export const useKnowledgeStore = create<KnowledgeState>()((set, get) => {
  const data = () => pickData(get())

  /**
   * Applies a local change and sends the field differences. With a label,
   * records an undo step that restores the changed fields; `moved` topics
   * also get their place in the hierarchy sent (it isn't a plain field).
   */
  /** Whether this workspace may be changed; tells the user when it can't. */
  function editable(workspaceId: ID | null | undefined) {
    if (!workspaceId) return true
    if (canEdit(get().workspaces[workspaceId]?.role ?? null)) return true
    toast(VIEW_ONLY)
    return false
  }

  function commit(
    change: KnowledgeData,
    undo?: { label: string; moved?: ID[] }
  ) {
    const prev = data()
    if (change === prev) return
    // Whatever moved them, locked cards stay where they are.
    const next = ops.keepLockedInPlace(prev, change)
    if (!next) {
      toast(LOCKED, LOCKED_HINT)
      return
    }
    // A viewer only stars, archives, opens and folds; anything else is refused.
    for (const ws of touchedWorkspaces(prev, next)) {
      const role = (prev.workspaces[ws] ?? next.workspaces[ws])?.role ?? null
      if (!canEdit(role) && !viewerMayCommit(prev, next, ws)) {
        toast(VIEW_ONLY)
        return
      }
    }
    set(next)
    syncChanges(prev, next)
    for (const id of undo?.moved ?? []) sendMove(id)
    if (!undo) return
    const diff = diffFields(prev, next)
    if (!diff) return
    // Only fields that still hold what this step left are restored: a field
    // someone else changed since stays theirs.
    const replay = (
      target: typeof diff.before,
      expected: typeof diff.before,
      verb: "undo" | "redo"
    ): string | void => {
      const result = applyFieldsIfUnchanged(data(), target, expected)
      if (!result.applied && result.skipped.length)
        return `Can't ${verb}: ${changedBy(result.skipped[0])} changed this since`
      commit(result.data)
      for (const id of undo.moved ?? []) sendMove(id)
    }
    record({
      label: undo.label,
      undo: () => replay(diff.before, diff.after, "undo"),
      redo: () => replay(diff.after, diff.before, "redo"),
    })
  }

  /** Reordering moves cards: refused for a locked one (true = refused). */
  function refuseLocked(id: ID) {
    if (!get().topics[id]?.locked) return false
    toast(LOCKED, LOCKED_HINT)
    return true
  }

  /** Sends a topic's parent and place among its siblings. */
  function sendMove(id: ID) {
    const t = get().topics[id]
    if (!t) return
    enqueue({
      method: "PATCH",
      path: `/v1/topics/${id}/move`,
      body: { parent_id: t.parentId, index: ops.siblingIndex(data(), id) },
      key: `move:${id}`,
      mergeAs: "replace",
      workspaceId: t.workspaceId,
      label: "Move topic",
    })
  }

  /**
   * Removes records now and sends the DELETEs after the undo window.
   * `paths` are the records to delete on the server (top-most only: the
   * server removes what hangs off them).
   */
  function removeLater(
    next: KnowledgeData,
    removed: ops.RemovedRecords,
    paths: string[],
    workspaceId: ID | null,
    label: string,
    count: number
  ): Removal {
    if (!editable(workspaceId)) return { count: 0, restore: () => false }
    let opIds: string[] = []
    const remove = (state: KnowledgeData) => {
      commit(state)
      opIds = paths.map((path) =>
        enqueue({
          method: "DELETE",
          path,
          workspaceId,
          delayMs: DELETE_UNDO_MS,
          label,
        })
      )
    }
    const stillPending = () => opIds.length > 0 && opIds.every(isPending)
    const restore = () => {
      if (!stillPending()) return false
      opIds.forEach(cancel)
      opIds = []
      commit(restoreWithCounts(data(), removed))
      // Others may have changed these records meanwhile: fetch them again.
      if (workspaceId) for (const fn of restoredListeners) fn(workspaceId)
      return true
    }
    remove(next)
    record({
      label,
      undo: () => void restore(),
      redo: () => remove(removeAgain(data(), removed)),
      canUndo: stillPending,
    })
    return { count, restore }
  }

  /** Who last changed a record (for "Can't undo: Sam changed this since"). */
  function changedBy({ collection, id }: { collection: string; id: ID }) {
    const d = data()
    const record = (d as unknown as Record<string, Record<ID, object>>)[
      collection
    ]?.[id] as { updatedBy?: string | null; workspaceId?: ID; topicId?: ID }
    const ws =
      record?.workspaceId ??
      (record?.topicId ? d.topics[record.topicId]?.workspaceId : undefined)
    const name = ws ? personName(ws, record?.updatedBy ?? null) : null
    return name && name !== "you" ? name : "someone"
  }

  /**
   * Whether others have added to what a step created: a topic, note, file or
   * connection hanging off it that the step didn't make.
   */
  function othersAddedTo(created: Set<ID>) {
    const d = data()
    const topics = [...created].filter((id) => d.topics[id])
    const inside = new Set(topics)
    const foreign = (r: { id: ID }) =>
      touchedByOthers.has(r.id) && !created.has(r.id)
    for (const id of topics)
      for (const child of ops.descendantIds(d, id)) {
        if (foreign({ id: child })) return true
        inside.add(child)
      }
    return (
      Object.values(d.notes).some((n) => inside.has(n.topicId) && foreign(n)) ||
      Object.values(d.attachments).some(
        (a) => inside.has(a.topicId) && foreign(a)
      ) ||
      Object.values(d.relationships).some(
        (r) => (inside.has(r.sourceId) || inside.has(r.targetId)) && foreign(r)
      )
    )
  }

  /** Records an undoable create: undo deletes it (with the usual window). */
  function recordCreate(
    label: string,
    remove: () => Removal,
    createdIds: ID[] = []
  ) {
    let removal: Removal | null = null
    const created = new Set(createdIds)
    record({
      label,
      undo: () => {
        if (othersAddedTo(created)) return "Can't undo: others have added to it"
        removal = remove()
      },
      redo: () => {
        if (!removal?.restore()) toast("Can't redo: it was already deleted")
      },
    })
  }

  function copyTopicsTo(
    result: ReturnType<typeof ops.pasteTopics>,
    clip: ops.TopicClipboard,
    opts: ops.PasteOptions,
    duplicate: boolean
  ) {
    if (!result.rootIds.length) return []
    commit(result.data)
    enqueue({
      method: "POST",
      path: `/v1/workspaces/${opts.workspaceId}/topics/copy`,
      body: {
        source_topic_ids: clip.rootIds,
        parent_id: opts.parentId,
        index: ops.siblingIndex(result.data, result.rootIds[0]),
        position: result.data.topics[result.rootIds[0]].position,
        title_suffix: duplicate ? " (copy)" : "",
      },
      copyMap: result.copyMap,
      workspaceId: opts.workspaceId,
      label: duplicate ? "Duplicate topic" : "Paste",
    })
    recordCreate(
      duplicate ? "Duplicate" : "Paste",
      () => get().deleteTopics(result.rootIds),
      Object.values(result.copyMap)
    )
    return result.rootIds
  }

  return {
    ...emptyData(),

    // ---- Workspaces -------------------------------------------------------

    createWorkspace: async (input) => {
      const res = await request<WorkspaceCreated>("/v1/workspaces", {
        method: "POST",
        json: {
          name: input.name,
          description: input.description,
          icon: input.icon,
          color: input.color,
          template_id: input.templateId ?? undefined,
        },
      })
      get().upsertWorkspace(fromApi.workspace(res))
      return res.id
    },

    updateWorkspace: (id, patch) => {
      const ws = get().workspaces[id]
      if (!ws) return
      commit(
        {
          ...data(),
          workspaces: {
            ...get().workspaces,
            [id]: { ...ws, ...patch, updatedAt: Date.now() },
          },
        },
        { label: "Edit workspace" }
      )
    },

    toggleStar: (id) => {
      const ws = get().workspaces[id]
      if (!ws) return
      commit({
        ...data(),
        workspaces: {
          ...get().workspaces,
          [id]: { ...ws, starred: !ws.starred },
        },
      })
    },

    setArchived: (id, archived) => {
      const ws = get().workspaces[id]
      if (!ws) return
      commit({
        ...data(),
        workspaces: { ...get().workspaces, [id]: { ...ws, archived } },
      })
    },

    duplicateWorkspace: async (id) => {
      // Send pending changes first so the copy includes them.
      await waitUntilIdle(id)
      const res = await request<WorkspaceRead>(
        `/v1/workspaces/${toServer(id)}/duplicate`,
        { method: "POST" }
      )
      get().upsertWorkspace(fromApi.workspace(res))
      return res.id
    },

    deleteWorkspace: async (id) => {
      const serverId = toServer(id)
      if (serverId)
        await request(`/v1/workspaces/${serverId}`, { method: "DELETE" }).catch(
          (error: { status?: number }) => {
            if (error.status !== 404) throw error
          }
        )
      set((s) => removeWorkspace(pickData(s), id))
    },

    markOpened: (id) =>
      set((s) => {
        const ws = s.workspaces[id]
        if (!ws) return s
        return {
          workspaces: {
            ...s.workspaces,
            [id]: { ...ws, lastOpenedAt: Date.now() },
          },
        }
      }),

    // ---- Topics -----------------------------------------------------------

    moveTopics: (positions, heightOf) => {
      const topics = { ...get().topics }
      for (const [id, position] of Object.entries(positions)) {
        const t = topics[id]
        if (!t) continue
        const x = Math.round(position.x)
        const y = Math.round(position.y)
        if (t.position.x !== x || t.position.y !== y)
          topics[id] = { ...t, position: { x, y } }
      }
      const moved = ops.updateSides(
        { ...data(), topics },
        Object.keys(positions),
        heightOf
      )
      commit(moved, { label: "Move" })
    },

    setCollapsed: (topicIds, collapsed) => {
      const topics = { ...get().topics }
      for (const id of topicIds)
        if (topics[id] && topics[id].collapsed !== collapsed)
          topics[id] = { ...topics[id], collapsed }
      commit({ ...data(), topics })
    },

    toggleCollapsed: (topicId) => {
      const t = get().topics[topicId]
      if (t) get().setCollapsed([topicId], !t.collapsed)
    },

    addTopic: (input) => {
      if (!editable(input.workspaceId)) return ""
      const result = ops.addTopic(data(), input)
      // The create goes first; the parent's expand (a PATCH) follows.
      const created = result.data.topics[result.id]
      enqueue({
        method: "POST",
        path: `/v1/workspaces/${created.workspaceId}/topics`,
        body: toApi.topicCreate(created, result.index),
        creates: result.id,
        workspaceId: created.workspaceId,
        label: "Add topic",
      })
      commit(result.data)
      recordCreate("Add topic", () => get().deleteTopics([result.id]), [
        result.id,
      ])
      return result.id
    },

    updateTopics: (ids, patch) =>
      commit(ops.updateTopics(data(), ids, patch), { label: "Edit topic" }),

    deleteTopics: (ids) => {
      const d = data()
      const valid = ids.filter((id) => d.topics[id])
      const chosen = new Set(valid)
      // Top-most only: the server deletes the subtrees.
      const roots = valid.filter((id) =>
        ops.ancestorIds(d, id).every((a) => !chosen.has(a))
      )
      if (!roots.length) return { count: 0, restore: () => false }
      if (!editable(d.topics[roots[0]].workspaceId))
        return { count: 0, restore: () => false }
      const result = ops.deleteTopics(d, roots)
      return removeLater(
        result.data,
        result.removed,
        roots.map((id) => `/v1/topics/${id}`),
        d.topics[roots[0]].workspaceId,
        roots.length === 1 ? "Delete topic" : "Delete topics",
        result.count
      )
    },

    duplicateTopic: (id) => {
      const d = data()
      const t = d.topics[id]
      if (!t || !editable(t.workspaceId)) return null
      const result = ops.duplicateTopic(d, id)
      const clip = { rootIds: [id], records: emptyData(), tags: {} }
      return (
        copyTopicsTo(
          result,
          clip,
          {
            workspaceId: t.workspaceId,
            parentId: t.parentId,
            anchor: t.position,
          },
          true
        )[0] ?? null
      )
    },

    pasteTopics: (clip, opts) => {
      if (!editable(opts.workspaceId)) return []
      const count = Object.keys(clip.records.topics).length
      if (count > 5000) {
        toast.error("Can't paste more than 5,000 topics at once")
        return []
      }
      return copyTopicsTo(
        ops.pasteTopics(data(), clip, opts),
        clip,
        opts,
        false
      )
    },

    reparentTopic: (id, parentId, opts) =>
      commit(ops.reparentTopic(data(), id, parentId, opts), {
        label: "Move topic",
        moved: [id],
      }),

    shiftTopicOrder: (id, delta) =>
      refuseLocked(id) ||
      commit(ops.shiftOrder(data(), id, delta), {
        label: "Reorder",
        moved: [id],
      }),

    setLocked: (ids, locked) =>
      commit(ops.setLocked(data(), ids, locked), {
        label: locked ? "Lock" : "Unlock",
      }),

    tidyLayout: (workspaceId) =>
      commit(ops.tidyLayout(data(), workspaceId), { label: "Tidy layout" }),

    reorderTopic: (id, parentId, index) =>
      refuseLocked(id) ||
      commit(ops.reorderTopic(data(), id, parentId, index), {
        label: "Reorder",
        moved: [id],
      }),

    // ---- Relationships ----------------------------------------------------

    addRelationship: (input) => {
      const result = rel.addRelationship(data(), input)
      if (!result.ok) return result
      if (!editable(result.data.relationships[result.id].workspaceId))
        return { ok: false, reason: "missing" }
      const r = result.data.relationships[result.id]
      enqueue({
        method: "POST",
        path: `/v1/workspaces/${r.workspaceId}/relationships`,
        body: toApi.relationshipCreate(r),
        creates: r.id,
        workspaceId: r.workspaceId,
        label: "Connect topics",
      })
      commit(result.data)
      recordCreate("Connect topics", () => get().deleteRelationships([r.id]))
      return result
    },

    updateRelationships: (ids, patch) =>
      commit(rel.updateRelationships(data(), ids, patch), {
        label: "Edit connection",
      }),

    reverseRelationship: (id) =>
      commit(rel.reverseRelationship(data(), id), {
        label: "Reverse connection",
      }),

    deleteRelationships: (ids) => {
      const d = data()
      const valid = ids.filter((id) => d.relationships[id])
      if (!valid.length) return { count: 0, restore: () => false }
      const result = rel.deleteRelationships(d, valid)
      return removeLater(
        result.data,
        result.removed,
        valid.map((id) => `/v1/relationships/${id}`),
        d.relationships[valid[0]].workspaceId,
        valid.length === 1 ? "Remove connection" : "Remove connections",
        result.count
      )
    },

    // ---- Notes ------------------------------------------------------------

    addNote: (topicId, input) => {
      if (!editable(get().topics[topicId]?.workspaceId)) return ""
      const result = content.addNote(data(), topicId, input)
      const note = result.data.notes[result.id]
      const workspaceId = get().topics[topicId]?.workspaceId ?? null
      enqueue({
        method: "POST",
        path: `/v1/topics/${topicId}/notes`,
        body: toApi.noteCreate(note),
        creates: note.id,
        workspaceId,
        label: "Add note",
      })
      commit(result.data)
      return result.id
    },

    updateNote: (id, patch) => {
      const next = content.updateNote(data(), id, patch)
      // Typing has the editor's own undo; a title change is a step here.
      commit(
        next,
        patch.title !== undefined ? { label: "Rename note" } : undefined
      )
    },

    deleteNote: (id) => {
      const d = data()
      const note = d.notes[id]
      if (!note) return { count: 0, restore: () => false }
      const result = content.deleteNote(d, id)
      return removeLater(
        result.data,
        result.removed,
        [`/v1/notes/${id}`],
        d.topics[note.topicId]?.workspaceId ?? null,
        "Delete note",
        1
      )
    },

    // ---- Attachments ------------------------------------------------------

    addAttachment: (topicId, input) => {
      if (!editable(get().topics[topicId]?.workspaceId)) return ""
      const result = content.addAttachment(data(), topicId, input)
      const a = result.data.attachments[result.id]
      enqueue({
        method: "POST",
        path: `/v1/topics/${topicId}/attachments`,
        body: toApi.attachmentCreate(a),
        creates: a.id,
        workspaceId: get().topics[topicId]?.workspaceId ?? null,
        label: "Add reference",
      })
      commit(result.data)
      recordCreate("Add reference", () => get().deleteAttachment(a.id))
      return result.id
    },

    updateAttachment: (id, patch) =>
      commit(content.updateAttachment(data(), id, patch), {
        label: "Edit reference",
      }),

    deleteAttachment: (id) => {
      const d = data()
      const a = d.attachments[id]
      if (!a) return { count: 0, restore: () => false }
      const result = content.deleteAttachment(d, id)
      return removeLater(
        result.data,
        result.removed,
        [`/v1/attachments/${id}`],
        d.topics[a.topicId]?.workspaceId ?? null,
        "Remove reference",
        1
      )
    },

    // ---- Tags -------------------------------------------------------------

    addTagToTopic: (topicId, name) => {
      const d = data()
      const topic = d.topics[topicId]
      if (!topic || !name.trim() || !editable(topic.workspaceId)) return
      const tag = content.ensureTag(d, topic.workspaceId, name)
      if (tag.created)
        enqueue({
          method: "POST",
          path: `/v1/workspaces/${topic.workspaceId}/tags`,
          body: toApi.tagCreate(tag.created),
          creates: tag.id,
          workspaceId: topic.workspaceId,
          label: "Create tag",
        })
      commit(content.setTopicTag(tag.data, topicId, tag.id, true), {
        label: "Add tag",
      })
    },

    setTopicTag: (topicId, tagId, on) =>
      commit(content.setTopicTag(data(), topicId, tagId, on), {
        label: on ? "Add tag" : "Remove tag",
      }),

    setTagColor: (tagId, color) => {
      const d = data()
      const tag = d.tags[tagId]
      if (!tag || !editable(tag.workspaceId)) return
      commit(content.setTagColor(d, tagId, color), { label: "Tag color" })
    },

    deleteTag: (tagId) => {
      const d = data()
      const tag = d.tags[tagId]
      if (!tag || !editable(tag.workspaceId)) return
      commit(content.deleteTag(d, tagId))
      enqueue({
        method: "DELETE",
        path: `/v1/tags/${tagId}`,
        workspaceId: tag.workspaceId,
        // At once: making a tag with the same name again must come after
        // this, or the server would hand back the tag being deleted.
        delayMs: 0,
        label: "Delete tag",
      })
    },

    // ---- Server data --------------------------------------------------------

    setWorkspaces: (list) =>
      set((s) => {
        const workspaces: KnowledgeData["workspaces"] = {}
        for (const w of list) workspaces[w.id] = keepLocalOpen(s, w)
        // Workspaces with unsent creates aren't in the list yet: keep them.
        for (const w of Object.values(s.workspaces))
          if (isLocal(w.id) && !workspaces[w.id]) workspaces[w.id] = w
        return { workspaces }
      }),

    upsertWorkspace: (w) =>
      set((s) => ({
        workspaces: { ...s.workspaces, [w.id]: keepLocalOpen(s, w) },
      })),

    forgetWorkspace: (id) => set((s) => removeWorkspace(pickData(s), id)),

    applyRemote: (change) =>
      set((s) => {
        let next: KnowledgeData = pickData(s)
        if ("upsert" in change) {
          for (const [collection, records] of Object.entries(change.upsert))
            next = {
              ...next,
              [collection]: {
                ...next[collection as keyof KnowledgeData],
                ...records,
              },
            }
          return next
        }
        const { topics = [], ...rest } = change.remove
        if (topics.length) next = ops.deleteTopics(next, topics).data
        for (const [collection, ids] of Object.entries(rest)) {
          const key = collection as keyof KnowledgeData
          if (!ids?.some((id) => next[key][id])) continue
          const copy = { ...next[key] }
          for (const id of ids) delete copy[id]
          next = { ...next, [key]: copy }
        }
        return next
      }),

    setNoteVersion: (id, version) =>
      set((s) => {
        const n = s.notes[id]
        if (!n || n.version === version) return s
        return { notes: { ...s.notes, [id]: { ...n, version } } }
      }),

    replaceNoteSilently: (note) =>
      set((s) =>
        s.notes[note.id] ? { notes: { ...s.notes, [note.id]: note } } : s
      ),

    markEditedBy: (id, userId) =>
      set((s) => {
        const t = s.topics[id]
        if (t && t.updatedBy !== userId)
          return { topics: { ...s.topics, [id]: { ...t, updatedBy: userId } } }
        const n = s.notes[id]
        if (n && n.updatedBy !== userId)
          return { notes: { ...s.notes, [id]: { ...n, updatedBy: userId } } }
        return s
      }),

    replaceWorkspaceContent: (workspaceId, incoming) =>
      set((s) => {
        // Keep only this workspace's content (and any with unsent changes).
        const kept = keepWorkspaceContent(
          pickData(s),
          (ws) => ws !== workspaceId && hasPending(ws)
        )
        const byId = <T extends { id: ID }>(list: T[]) =>
          Object.fromEntries(list.map((x) => [x.id, x]))
        return {
          topics: { ...kept.topics, ...byId(incoming.topics) },
          relationships: {
            ...kept.relationships,
            ...byId(incoming.relationships),
          },
          tags: { ...kept.tags, ...byId(incoming.tags) },
          // Notes and attachments reload with the details panel.
          notes: kept.notes,
          attachments: kept.attachments,
        }
      }),

    setTopicContent: (topicId, notes, attachments) =>
      set((s) => {
        const keep = <T extends { id: ID; topicId: ID }>(
          rec: Record<ID, T>,
          loaded: T[]
        ) => {
          const next: Record<ID, T> = {}
          for (const x of Object.values(rec))
            // Other topics' records, and this topic's unsaved new ones.
            if (x.topicId !== topicId || (isLocal(x.id) && !toServer(x.id)))
              next[x.id] = x
          // The server's version, unless edits to ours are still unsent.
          for (const x of loaded)
            next[x.id] = rec[x.id] && hasPendingFor(x.id) ? rec[x.id] : x
          return next
        }
        const nextNotes = keep(s.notes, notes)
        const nextAttachments = keep(s.attachments, attachments)
        const topic = s.topics[topicId]
        const count = (rec: Record<ID, { topicId: ID }>) =>
          Object.values(rec).filter((x) => x.topicId === topicId).length
        return {
          notes: nextNotes,
          attachments: nextAttachments,
          topics: topic
            ? {
                ...s.topics,
                [topicId]: {
                  ...topic,
                  noteCount: count(nextNotes),
                  attachmentCount: count(nextAttachments),
                },
              }
            : s.topics,
        }
      }),

    refreshRecords: (incoming) =>
      set((s) => {
        const refresh = <T extends { id: ID }>(
          rec: Record<ID, T>,
          list: T[]
        ) => {
          let next: Record<ID, T> | null = null
          for (const x of list)
            if (rec[x.id] && !hasPendingFor(x.id)) {
              next ??= { ...rec }
              next[x.id] = x
            }
          return next ?? rec
        }
        return {
          notes: refresh(s.notes, incoming.notes),
          attachments: refresh(s.attachments, incoming.attachments),
        }
      }),

    mergeTags: (tags) =>
      set((s) => ({
        tags: {
          ...s.tags,
          ...Object.fromEntries(
            tags.filter((t) => !s.tags[t.id]).map((t) => [t.id, t] as const)
          ),
        },
      })),

    insertAttachment: (attachment) =>
      set((s) => content.insertAttachment(pickData(s), attachment)),

    reset: () => set(emptyData()),
  }
})

/** Keeps the local "last opened" time if it's newer than the server's. */
function keepLocalOpen(s: KnowledgeData, w: Workspace): Workspace {
  const local = s.workspaces[w.id]?.lastOpenedAt ?? null
  return local && (!w.lastOpenedAt || local > w.lastOpenedAt)
    ? { ...w, lastOpenedAt: local }
    : w
}

/** Puts removed records back, with the note/attachment counts. */
function restoreWithCounts(
  data: KnowledgeData,
  removed: ops.RemovedRecords
): KnowledgeData {
  const next = ops.restoreRecords(data, removed)
  const topics = { ...next.topics }
  const bump = (topicId: ID, key: "noteCount" | "attachmentCount") => {
    // Topics restored together already carry their counts.
    if (removed.topics[topicId] || !topics[topicId]) return
    topics[topicId] = { ...topics[topicId], [key]: topics[topicId][key] + 1 }
  }
  for (const n of Object.values(removed.notes)) bump(n.topicId, "noteCount")
  for (const a of Object.values(removed.attachments))
    bump(a.topicId, "attachmentCount")
  return { ...next, topics }
}

/** Takes the records out again (redo of a delete). */
function removeAgain(
  data: KnowledgeData,
  removed: ops.RemovedRecords
): KnowledgeData {
  const drop = <T>(rec: Record<ID, T>, gone: Record<ID, T>) =>
    Object.fromEntries(Object.entries(rec).filter(([id]) => !gone[id]))
  const topics = drop(data.topics, removed.topics)
  const bump = (topicId: ID, key: "noteCount" | "attachmentCount") => {
    if (!topics[topicId]) return
    topics[topicId] = {
      ...topics[topicId],
      [key]: Math.max(0, topics[topicId][key] - 1),
    }
  }
  for (const n of Object.values(removed.notes)) bump(n.topicId, "noteCount")
  for (const a of Object.values(removed.attachments))
    bump(a.topicId, "attachmentCount")
  return {
    ...data,
    topics,
    relationships: drop(data.relationships, removed.relationships),
    notes: drop(data.notes, removed.notes),
    attachments: drop(data.attachments, removed.attachments),
  }
}
