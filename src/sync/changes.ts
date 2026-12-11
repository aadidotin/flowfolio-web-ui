/**
 * Turns a change to the store into API calls, for records that exist both
 * before and after it: edited fields become PATCHes, moved cards one
 * positions batch per workspace, tag changes link/unlink calls.
 *
 * Creates, deletes, moves in the hierarchy and copies are not visible as
 * field changes; the store sends those explicitly (store/knowledge-store.ts).
 * Because undo restores old values, it goes through here too and sends the
 * reverse PATCH without extra code.
 */
import type { KnowledgeData, Topic } from "@/domain/types"
import { compact } from "@/data/mappers"
import { enqueue, type Op } from "./queue"

/** Note text waits for a pause in typing, but never longer than this. */
const NOTE_TYPING_DELAY_MS = 1500
const NOTE_MAX_WAIT_MS = 5000

const changedKeys = <T extends object>(a: T, b: T, keys: (keyof T)[]) =>
  keys.filter((k) => !same(a[k], b[k]))

function same(a: unknown, b: unknown) {
  if (a === b) return true
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false
  return JSON.stringify(a) === JSON.stringify(b)
}

function patch(
  path: string,
  workspaceId: string | null,
  body: Record<string, unknown>,
  label: string,
  timing: { delayMs?: number; maxWaitMs?: number } = {},
  meta?: Op["meta"]
) {
  if (!Object.keys(body).length) return
  enqueue({
    method: "PATCH",
    path,
    body,
    meta,
    key: `PATCH ${path}`,
    mergeAs: "fields",
    workspaceId,
    label,
    ...timing,
  })
}

const pairs = <T>(prev: Record<string, T>, next: Record<string, T>) =>
  Object.keys(next)
    .filter((id) => prev[id] && prev[id] !== next[id])
    .map((id) => [prev[id], next[id]] as const)

export function syncChanges(prev: KnowledgeData, next: KnowledgeData) {
  if (prev.workspaces !== next.workspaces) {
    for (const [a, b] of pairs(prev.workspaces, next.workspaces)) {
      const keys = changedKeys(a, b, [
        "name",
        "description",
        "icon",
        "color",
        "starred",
        "archived",
      ])
      patch(
        `/v1/workspaces/${b.id}`,
        b.id,
        compact({
          name: keys.includes("name") ? b.name : undefined,
          description: keys.includes("description") ? b.description : undefined,
          icon: keys.includes("icon") ? b.icon : undefined,
          color: keys.includes("color") ? b.color : undefined,
          is_starred: keys.includes("starred") ? b.starred : undefined,
          is_archived: keys.includes("archived") ? b.archived : undefined,
        }),
        "Update workspace"
      )
    }
  }

  if (prev.topics !== next.topics) syncTopics(prev, next)

  if (prev.relationships !== next.relationships) {
    for (const [a, b] of pairs(prev.relationships, next.relationships)) {
      const keys = changedKeys(a, b, [
        "sourceId",
        "targetId",
        "type",
        "label",
        "direction",
        "lineStyle",
        "color",
      ])
      const has = (k: (typeof keys)[number]) => keys.includes(k)
      patch(
        `/v1/relationships/${b.id}`,
        b.workspaceId,
        compact({
          source_topic_id: has("sourceId") ? b.sourceId : undefined,
          target_topic_id: has("targetId") ? b.targetId : undefined,
          relationship_type: has("type") ? b.type : undefined,
          label: has("label") ? b.label : undefined,
          direction: has("direction") ? b.direction : undefined,
          line_style: has("lineStyle") ? b.lineStyle : undefined,
          color: has("color") ? b.color : undefined,
        }),
        "Edit connection"
      )
    }
  }

  if (prev.notes !== next.notes) {
    for (const [a, b] of pairs(prev.notes, next.notes)) {
      const workspaceId = next.topics[b.topicId]?.workspaceId ?? null
      if (a.title !== b.title)
        patch(
          `/v1/notes/${b.id}`,
          workspaceId,
          { title: b.title },
          "Edit note",
          {},
          { noteId: b.id }
        )
      if (!same(a.content, b.content))
        patch(
          `/v1/notes/${b.id}`,
          workspaceId,
          { content: b.content },
          "Edit note",
          {
            delayMs: NOTE_TYPING_DELAY_MS,
            maxWaitMs: NOTE_MAX_WAIT_MS,
          },
          { noteId: b.id }
        )
    }
  }

  if (prev.attachments !== next.attachments) {
    for (const [a, b] of pairs(prev.attachments, next.attachments)) {
      const workspaceId = next.topics[b.topicId]?.workspaceId ?? null
      patch(
        `/v1/attachments/${b.id}`,
        workspaceId,
        compact({
          title: a.title !== b.title ? b.title : undefined,
          // Uploaded files have no value to change.
          value: a.value !== b.value && b.value !== null ? b.value : undefined,
        }),
        "Edit attachment"
      )
    }
  }

  if (prev.tags !== next.tags) {
    for (const [a, b] of pairs(prev.tags, next.tags)) {
      patch(
        `/v1/tags/${b.id}`,
        b.workspaceId,
        compact({
          name: a.name !== b.name ? b.name : undefined,
          color: a.color !== b.color ? b.color : undefined,
        }),
        "Edit tag"
      )
    }
  }
}

function syncTopics(prev: KnowledgeData, next: KnowledgeData) {
  const moved = new Map<string, Topic[]>()
  for (const [a, b] of pairs(prev.topics, next.topics)) {
    const keys = changedKeys(a, b, [
      "title",
      "description",
      "icon",
      "color",
      "collapsed",
      "direction",
    ])
    patch(
      `/v1/topics/${b.id}`,
      b.workspaceId,
      compact({
        title: keys.includes("title") ? b.title : undefined,
        description: keys.includes("description") ? b.description : undefined,
        icon: keys.includes("icon") ? b.icon : undefined,
        color: keys.includes("color") ? b.color : undefined,
        is_collapsed: keys.includes("collapsed") ? b.collapsed : undefined,
        direction: keys.includes("direction") ? b.direction : undefined,
      }),
      "Edit topic"
    )

    if (a.position.x !== b.position.x || a.position.y !== b.position.y)
      moved.set(b.workspaceId, [...(moved.get(b.workspaceId) ?? []), b])

    if (a.tagIds !== b.tagIds) {
      const before = new Set(a.tagIds)
      const after = new Set(b.tagIds)
      for (const tagId of after) if (!before.has(tagId)) linkTag(b, tagId, true)
      for (const tagId of before)
        if (!after.has(tagId)) linkTag(b, tagId, false)
    }
  }

  for (const [workspaceId, topics] of moved) {
    enqueue({
      method: "PATCH",
      path: `/v1/workspaces/${workspaceId}/canvas/positions`,
      body: {
        positions: topics.map((t) => ({
          topic_id: t.id,
          position_x: t.position.x,
          position_y: t.position.y,
        })),
      },
      key: `positions:${workspaceId}`,
      mergeAs: "positions",
      workspaceId,
      label: "Move topics",
    })
  }
}

function linkTag(topic: Topic, tagId: string, on: boolean) {
  enqueue({
    method: on ? "POST" : "DELETE",
    path: `/v1/topics/${topic.id}/tags/${tagId}`,
    // The later of on/off replaces the earlier one.
    key: `tag:${topic.id}:${tagId}`,
    mergeAs: "replace",
    workspaceId: topic.workspaceId,
    label: on ? "Add tag" : "Remove tag",
  })
}

/** The camera, saved 2 s after the user stops panning or zooming. */
export function sendViewport(
  workspaceId: string,
  viewport: { x: number; y: number; zoom: number }
) {
  enqueue({
    method: "PUT",
    path: `/v1/workspaces/${workspaceId}/canvas/viewport`,
    body: {
      x: Math.round(viewport.x * 100) / 100,
      y: Math.round(viewport.y * 100) / 100,
      zoom: Math.min(10, Math.max(0.01, viewport.zoom)),
    },
    key: `viewport:${workspaceId}`,
    mergeAs: "replace",
    workspaceId,
    delayMs: 2000,
    label: "Save view",
  })
}
