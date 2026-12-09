import { create } from "zustand"
import { persist } from "zustand/middleware"

import { mergeData, type NewWorkspaceInput } from "@/domain/factory"
import {
  buildWorkspace,
  cloneWorkspace,
  relayoutAll,
  removeWorkspace,
} from "@/domain/operations"
import { createSeedData } from "@/domain/seed"
import * as content from "@/domain/content-ops"
import * as rel from "@/domain/relationship-ops"
import * as ops from "@/domain/topic-ops"
import type { ID, KnowledgeData, Point, Workspace } from "@/domain/types"

export type WorkspacePatch = Partial<
  Pick<Workspace, "name" | "description" | "icon" | "color">
>

interface KnowledgeActions {
  createWorkspace: (input: NewWorkspaceInput) => ID
  updateWorkspace: (id: ID, patch: WorkspacePatch) => void
  toggleStar: (id: ID) => void
  setArchived: (id: ID, archived: boolean) => void
  duplicateWorkspace: (id: ID) => ID | null
  deleteWorkspace: (id: ID) => void
  markOpened: (id: ID) => void
  resetDemoData: () => void

  /** Commits canvas positions (e.g. after a drag). */
  moveTopics: (positions: Record<ID, Point>) => void
  setCollapsed: (topicIds: ID[], collapsed: boolean) => void
  toggleCollapsed: (topicId: ID) => void

  addTopic: (input: ops.AddTopicInput) => ID
  updateTopics: (ids: ID[], patch: ops.TopicPatch) => void
  /** Deletes topics with their subtrees; returns what was removed (for undo). */
  deleteTopics: (ids: ID[]) => { removed: ops.RemovedRecords; count: number }
  restoreRecords: (removed: ops.RemovedRecords) => void
  duplicateTopic: (id: ID) => ID | null
  pasteTopics: (clip: ops.TopicClipboard, opts: ops.PasteOptions) => ID[]
  reparentTopic: (
    id: ID,
    parentId: ID | null,
    opts?: { position?: Point; keepPosition?: boolean }
  ) => void
  shiftTopicOrder: (id: ID, delta: -1 | 1) => void
  tidyLayout: (workspaceId: ID) => void
  /** Moves a topic to `index` among the children of `parentId`. */
  reorderTopic: (id: ID, parentId: ID | null, index: number) => void

  addRelationship: (
    input: rel.AddRelationshipInput
  ) => rel.AddRelationshipResult
  updateRelationships: (ids: ID[], patch: rel.RelationshipPatch) => void
  reverseRelationship: (id: ID) => void
  deleteRelationships: (ids: ID[]) => {
    removed: ops.RemovedRecords
    count: number
  }

  addNote: (topicId: ID, input?: { title?: string; content?: string }) => ID
  updateNote: (id: ID, patch: { title?: string; content?: string }) => void
  deleteNote: (id: ID) => ops.RemovedRecords
  addAttachment: (topicId: ID, input: content.AttachmentInput) => ID
  updateAttachment: (id: ID, patch: Partial<content.AttachmentInput>) => void
  deleteAttachment: (id: ID) => ops.RemovedRecords
  /** Adds a tag (by name, created if new) to a topic. */
  addTagToTopic: (topicId: ID, name: string) => void
  setTopicTag: (topicId: ID, tagId: ID, on: boolean) => void
}

export type KnowledgeState = KnowledgeData & KnowledgeActions

const pickData = (s: KnowledgeState): KnowledgeData => ({
  workspaces: s.workspaces,
  topics: s.topics,
  relationships: s.relationships,
  notes: s.notes,
  tags: s.tags,
  attachments: s.attachments,
})

function touchWorkspaces(
  workspaces: KnowledgeData["workspaces"],
  ids: Set<ID>
) {
  if (ids.size === 0) return workspaces
  const now = Date.now()
  const next = { ...workspaces }
  for (const id of ids) if (next[id]) next[id] = { ...next[id], updatedAt: now }
  return next
}

/**
 * Single source of truth for workspace content. Both the visual map and the
 * outline view read from (and write to) this store, which keeps them in sync.
 */
export const useKnowledgeStore = create<KnowledgeState>()(
  persist(
    (set, get) => ({
      ...createSeedData(),

      createWorkspace: (input) => {
        const { workspace, data } = buildWorkspace(input)
        workspace.lastOpenedAt = Date.now()
        set((s) => mergeData(pickData(s), data))
        return workspace.id
      },

      updateWorkspace: (id, patch) =>
        set((s) => {
          const ws = s.workspaces[id]
          if (!ws) return s
          return {
            workspaces: {
              ...s.workspaces,
              [id]: { ...ws, ...patch, updatedAt: Date.now() },
            },
          }
        }),

      toggleStar: (id) =>
        set((s) => {
          const ws = s.workspaces[id]
          if (!ws) return s
          return {
            workspaces: {
              ...s.workspaces,
              [id]: { ...ws, starred: !ws.starred },
            },
          }
        }),

      setArchived: (id, archived) =>
        set((s) => {
          const ws = s.workspaces[id]
          if (!ws) return s
          return { workspaces: { ...s.workspaces, [id]: { ...ws, archived } } }
        }),

      duplicateWorkspace: (id) => {
        const result = cloneWorkspace(pickData(get()), id)
        if (!result) return null
        set(result.data)
        return result.id
      },

      deleteWorkspace: (id) => set((s) => removeWorkspace(pickData(s), id)),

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

      resetDemoData: () => set(createSeedData()),

      moveTopics: (positions) =>
        set((s) => {
          const topics = { ...s.topics }
          const touched = new Set<ID>()
          for (const [id, position] of Object.entries(positions)) {
            const t = topics[id]
            if (!t) continue
            topics[id] = {
              ...t,
              position: {
                x: Math.round(position.x),
                y: Math.round(position.y),
              },
            }
            touched.add(t.workspaceId)
          }
          return { topics, workspaces: touchWorkspaces(s.workspaces, touched) }
        }),

      setCollapsed: (topicIds, collapsed) =>
        set((s) => {
          const topics = { ...s.topics }
          for (const id of topicIds)
            if (topics[id]) topics[id] = { ...topics[id], collapsed }
          return { topics }
        }),

      toggleCollapsed: (topicId) =>
        set((s) => {
          const t = s.topics[topicId]
          if (!t) return s
          return {
            topics: {
              ...s.topics,
              [topicId]: { ...t, collapsed: !t.collapsed },
            },
          }
        }),

      addTopic: (input) => {
        const result = ops.addTopic(pickData(get()), input)
        set(result.data)
        return result.id
      },
      updateTopics: (ids, patch) =>
        set((s) => ops.updateTopics(pickData(s), ids, patch)),
      deleteTopics: (ids) => {
        const result = ops.deleteTopics(pickData(get()), ids)
        set(result.data)
        return { removed: result.removed, count: result.count }
      },
      restoreRecords: (removed) =>
        set((s) => ops.restoreRecords(pickData(s), removed)),
      duplicateTopic: (id) => {
        const result = ops.duplicateTopic(pickData(get()), id)
        set(result.data)
        return result.rootIds[0] ?? null
      },
      pasteTopics: (clip, opts) => {
        const result = ops.pasteTopics(pickData(get()), clip, opts)
        set(result.data)
        return result.rootIds
      },
      reparentTopic: (id, parentId, opts) =>
        set((s) => ops.reparentTopic(pickData(s), id, parentId, opts)),
      shiftTopicOrder: (id, delta) =>
        set((s) => ops.shiftOrder(pickData(s), id, delta)),
      tidyLayout: (workspaceId) =>
        set((s) => ops.tidyLayout(pickData(s), workspaceId)),
      reorderTopic: (id, parentId, index) =>
        set((s) => ops.reorderTopic(pickData(s), id, parentId, index)),

      addRelationship: (input) => {
        const result = rel.addRelationship(pickData(get()), input)
        if (result.ok) set(result.data)
        return result
      },
      updateRelationships: (ids, patch) =>
        set((s) => rel.updateRelationships(pickData(s), ids, patch)),
      reverseRelationship: (id) =>
        set((s) => rel.reverseRelationship(pickData(s), id)),
      deleteRelationships: (ids) => {
        const result = rel.deleteRelationships(pickData(get()), ids)
        set(result.data)
        return { removed: result.removed, count: result.count }
      },

      addNote: (topicId, input) => {
        const result = content.addNote(pickData(get()), topicId, input)
        set(result.data)
        return result.id
      },
      updateNote: (id, patch) =>
        set((s) => content.updateNote(pickData(s), id, patch)),
      deleteNote: (id) => {
        const result = content.deleteNote(pickData(get()), id)
        set(result.data)
        return result.removed
      },
      addAttachment: (topicId, input) => {
        const result = content.addAttachment(pickData(get()), topicId, input)
        set(result.data)
        return result.id
      },
      updateAttachment: (id, patch) =>
        set((s) => content.updateAttachment(pickData(s), id, patch)),
      deleteAttachment: (id) => {
        const result = content.deleteAttachment(pickData(get()), id)
        set(result.data)
        return result.removed
      },
      addTagToTopic: (topicId, name) => {
        const data = pickData(get())
        const topic = data.topics[topicId]
        if (!topic || !name.trim()) return
        const tag = content.ensureTag(data, topic.workspaceId, name)
        set(content.setTopicTag(tag.data, topicId, tag.id, true))
      },
      setTopicTag: (topicId, tagId, on) =>
        set((s) => content.setTopicTag(pickData(s), topicId, tagId, on)),
    }),
    {
      name: "lattice:knowledge",
      version: 2,
      partialize: pickData,
      migrate: (persisted, version) => {
        let data = persisted as KnowledgeData
        // v2: larger card spacing on the canvas — re-run the tidy layout.
        if (version < 2) data = relayoutAll(data)
        return data as KnowledgeState
      },
    }
  )
)
