/**
 * Reading from the API into the store. Writes go through the change queue
 * (src/sync/queue.ts); nothing loaded here is sent back.
 */
import { toast } from "sonner"
import { create } from "zustand"

import type { ID, Note } from "@/domain/types"
import { request } from "@/lib/api/client"
import { ApiError, isAbort } from "@/lib/api/errors"
import type {
  AttachmentRead,
  ListOf,
  NoteRead,
  RelationshipRead,
  TagRead,
  TopicRead,
  ViewportRead,
  WorkspacePage,
  WorkspaceRead,
} from "@/lib/api/types"
import { toServer } from "@/sync/ids"
import {
  dropWorkspaceOps,
  hasPending,
  isViewport,
  waitUntilIdle,
  watchSaves,
} from "@/sync/queue"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { useUIStore } from "@/store/ui-store"
import { loadMembers } from "@/features/members/members-store"
import {
  conflictedNote,
  useNoteConflicts,
} from "@/features/details/note-conflicts"
import { connectLive, disconnectLive } from "@/live/connection"
import { fromApi } from "./mappers"

const store = () => useKnowledgeStore.getState()

// ---- Workspace list ----------------------------------------------------------

export type LoadState = "idle" | "loading" | "ready" | "error"

export const useWorkspaceListStatus = create<{ state: LoadState }>(() => ({
  state: "idle",
}))

let listRequest: Promise<void> | null = null

/** All workspaces (active and archived), with counts and mini-map previews. */
export function loadWorkspaceList(): Promise<void> {
  listRequest ??= (async () => {
    const first = useWorkspaceListStatus.getState().state !== "ready"
    if (first) useWorkspaceListStatus.setState({ state: "loading" })
    try {
      const pages = await Promise.all([fetchAll(false), fetchAll(true)])
      store().setWorkspaces(pages.flat().map(fromApi.workspace))
      useWorkspaceListStatus.setState({ state: "ready" })
    } catch (error) {
      if (isAbort(error)) return
      // Keep showing the old list on a refresh that failed.
      if (first) useWorkspaceListStatus.setState({ state: "error" })
    } finally {
      listRequest = null
    }
  })()
  return listRequest
}

async function fetchAll(archived: boolean) {
  const items: WorkspacePage["items"] = []
  for (let offset = 0; ;) {
    const page = await request<WorkspacePage>("/v1/workspaces", {
      query: { archived, preview: true, limit: 100, offset },
    })
    items.push(...page.items)
    offset += page.items.length
    if (!page.items.length || offset >= page.total) return items
  }
}

// ---- The open workspace ------------------------------------------------------

export type WorkspaceLoadState = "loading" | "ready" | "not-found" | "error"

/** The workspace on screen and how loading it went. */
export const useOpenWorkspace = create<{
  workspaceId: ID | null
  state: WorkspaceLoadState
  /** Counts loads: panels reload their notes when it changes. */
  generation: number
}>(() => ({ workspaceId: null, state: "loading", generation: 0 }))

/** Topics whose notes and attachments are loaded (reset with the workspace). */
const loadedTopics = new Set<ID>()

/** Unsent changes win: wait for them (briefly) so a reload isn't older. */
async function settle(workspaceId: ID) {
  if (!hasPending(workspaceId)) return
  await Promise.race([
    waitUntilIdle(workspaceId),
    new Promise((resolve) => window.setTimeout(resolve, 8_000)),
  ])
}

/** Loads a workspace's topics, connections, tags and saved camera. */
export async function loadWorkspace(workspaceId: ID, signal?: AbortSignal) {
  await settle(workspaceId)
  const id = toServer(workspaceId)
  if (!id) throw new ApiError({ status: 404, message: "Not saved yet" })
  const savedMeanwhile = watchSaves(
    (op) => op.workspaceId === workspaceId && !isViewport(op)
  )
  const [topics, relationships, tags, viewport] = await Promise.all([
    request<ListOf<TopicRead>>(`/v1/workspaces/${id}/topics`, { signal }),
    request<ListOf<RelationshipRead>>(`/v1/workspaces/${id}/relationships`, {
      signal,
    }),
    request<ListOf<TagRead>>(`/v1/workspaces/${id}/tags`, { signal }),
    request<ViewportRead | null>(`/v1/workspaces/${id}/canvas/viewport`, {
      signal,
    }),
  ]).finally(savedMeanwhile)
  // Changes made while loading are newer: try again once they're sent.
  if (savedMeanwhile() || hasPending(workspaceId))
    return loadWorkspace(workspaceId, signal)
  loadedTopics.clear()
  useOpenWorkspace.setState((s) => ({ generation: s.generation + 1 }))
  store().replaceWorkspaceContent(workspaceId, {
    topics: topics.items.map(fromApi.topic),
    relationships: relationships.items.map(fromApi.relationship),
    tags: tags.items.map(fromApi.tag),
  })
  if (viewport)
    useUIStore.getState().saveViewport(workspaceId, {
      x: viewport.x,
      y: viewport.y,
      zoom: viewport.zoom,
    })
}

/** Opening `/w/:id`: marks it opened and loads it. */
export async function openWorkspace(workspaceId: ID, signal?: AbortSignal) {
  const same = useOpenWorkspace.getState().workspaceId === workspaceId
  useOpenWorkspace.setState({
    workspaceId,
    state:
      same && useOpenWorkspace.getState().state === "ready"
        ? "ready"
        : "loading",
  })
  store().markOpened(workspaceId)
  void loadMembers(workspaceId)
  // The record first: its last_event_id is where live updates pick up, so
  // nothing saved after the contents are read is missed.
  let since: number | null = null
  const id = toServer(workspaceId)
  if (id)
    try {
      const w = await request<WorkspaceRead>(`/v1/workspaces/${id}/open`, {
        method: "POST",
        signal,
      })
      store().upsertWorkspace(fromApi.workspace(w))
      // No events yet: everything from the start is what I'd miss.
      since = w.last_event_id ?? 0
    } catch (error) {
      if (isAbort(error)) return
      // Loading the contents below says what went wrong.
    }
  try {
    await loadWorkspace(workspaceId, signal)
    if (useOpenWorkspace.getState().workspaceId === workspaceId) {
      useOpenWorkspace.setState({ state: "ready" })
      connectLive(workspaceId, since)
    }
  } catch (error) {
    if (isAbort(error)) return
    if (useOpenWorkspace.getState().workspaceId !== workspaceId) return
    const notFound = error instanceof ApiError && error.status === 404
    useOpenWorkspace.setState({ state: notFound ? "not-found" : "error" })
  }
}

/**
 * Fetches a workspace's record again (my role, its member count). A 404
 * means I'm no longer a member: see `lostAccess`.
 */
export async function refreshWorkspaceRecord(workspaceId: ID): Promise<void> {
  const id = toServer(workspaceId)
  if (!id) return
  try {
    const w = await request<WorkspaceRead>(`/v1/workspaces/${id}`)
    store().upsertWorkspace(fromApi.workspace(w))
  } catch (error) {
    if (error instanceof ApiError && error.status === 404)
      lostAccess(workspaceId)
  }
}

/**
 * I was removed from a workspace (or it was deleted): leave it if it's open,
 * say so, and forget it and its unsent changes.
 */
export function lostAccess(workspaceId: ID, reason?: "removed") {
  const workspace = store().workspaces[workspaceId]
  if (!workspace) return
  dropWorkspaceOps(workspaceId)
  if (useOpenWorkspace.getState().workspaceId === workspaceId) {
    closeWorkspace()
    // (Imported late: the router imports the pages, which import this.)
    void import("@/router").then(({ router }) => router.navigate("/"))
  }
  const message =
    reason === "removed"
      ? `You were removed from “${workspace.name}”`
      : `You no longer have access to “${workspace.name}”`
  toast(message, {
    duration: 8000,
  })
  store().forgetWorkspace(workspaceId)
}

/** Reloads the open workspace (after a refused change, or another tab's). */
export function reloadWorkspace(workspaceId: ID) {
  if (useOpenWorkspace.getState().workspaceId !== workspaceId) return
  void loadWorkspace(workspaceId).catch(() => undefined)
}

export function closeWorkspace() {
  disconnectLive()
  useOpenWorkspace.setState({ workspaceId: null, state: "loading" })
}

// ---- A topic's notes and attachments ---------------------------------------

const topicRequests = new Map<ID, Promise<void>>()

/** Loads a topic's notes and attachments once per workspace load. */
export function loadTopicContent(topicId: ID): Promise<void> {
  if (loadedTopics.has(topicId)) return Promise.resolve()
  const id = toServer(topicId)
  // A topic created a moment ago has nothing on the server yet.
  if (!id) {
    loadedTopics.add(topicId)
    return Promise.resolve()
  }
  const generation = useOpenWorkspace.getState().generation
  let pending = topicRequests.get(topicId)
  if (!pending) {
    pending = Promise.all([
      request<ListOf<NoteRead>>(`/v1/topics/${id}/notes`),
      request<ListOf<AttachmentRead>>(`/v1/topics/${id}/attachments`),
    ])
      .then(([notes, attachments]) => {
        // A reload started meanwhile: its data is newer.
        if (useOpenWorkspace.getState().generation !== generation) return
        loadedTopics.add(topicId)
        store().setTopicContent(
          topicId,
          notes.items.map(keepConflicted),
          attachments.items.map(fromApi.attachment)
        )
      })
      .finally(() => topicRequests.delete(topicId))
    topicRequests.set(topicId, pending)
  }
  return pending
}

/**
 * A note whose save was refused stays as I have it (my text, and the version
 * my text is based on) until I choose; the server's copy becomes "theirs".
 */
function keepConflicted(n: NoteRead): Note {
  const server = fromApi.note(n)
  const mine = conflictedNote(server, store().notes[server.id])
  if (!mine) return server
  useNoteConflicts.getState().refreshTheirs(server.id, n)
  return mine
}

export const isTopicContentLoaded = (topicId: ID) => loadedTopics.has(topicId)
