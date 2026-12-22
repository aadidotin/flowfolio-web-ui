/**
 * Connects the change queue, the loaders and the store. Imported once from
 * main.tsx.
 */
import { toast } from "sonner"

import { useAuthStore } from "@/features/auth/auth-store"
import { useNoteConflicts } from "@/features/details/note-conflicts"
import type { NoteRead, TopicCopyResult } from "@/lib/api/types"
import { isLocal, mapId, toLocal, toServer } from "@/sync/ids"
import {
  hasPending,
  onOpRejected,
  onOpResult,
  onOpsSent,
  setBeforeSend,
  startQueue,
  waitUntilIdle,
  type Op,
} from "@/sync/queue"
import { onRecordsRestored, useKnowledgeStore } from "@/store/knowledge-store"
import {
  loadWorkspace,
  loadWorkspaceList,
  refreshWorkspaceRecord,
  reloadWorkspace,
  useOpenWorkspace,
} from "./loaders"
import { registerLiveApply } from "@/live/apply"
import { refuse, type LockHolder } from "@/live/note-lock"
import { startSelectionSync } from "@/live/presence"
import { fromApi } from "./mappers"

// Live updates: others' changes (and my own, echoed) applied as they come.
registerLiveApply()
startSelectionSync()

// Undoing a delete brings back my copy: others may have edited it meanwhile.
onRecordsRestored((id) => {
  void waitUntilIdle(id).then(() => reloadWorkspace(id))
})

// The prototype kept everything in localStorage; the server has it now.
localStorage.removeItem("flowfolio:knowledge")

// ---- Sign-in: start the queue and load the workspace list -----------------

let startedFor: string | null = null
useAuthStore.subscribe((s) => {
  const userId = s.status === "authenticated" ? (s.user?.id ?? null) : null
  if (!userId || userId === startedFor) {
    if (!userId) startedFor = null
    return
  }
  startedFor = userId
  void startQueue(userId).then(() => loadWorkspaceList())
})

// ---- Responses --------------------------------------------------------------

/** A topic or note itself (not its sub-resources). */
const RECORD_PATH = /^\/v1\/(?:topics|notes)\/([^/]+)$/

onOpResult((op, result) => {
  if (op.copyMap) applyCopyResult(op, result as TopicCopyResult)
  // My change went through: "Edited by you" from now on.
  const me = useAuthStore.getState().user?.id
  // (Folding is per person: not an edit.)
  const foldOnly = Object.keys(op.body ?? {}).every((k) => k === "is_collapsed")
  const edited =
    op.method === "PATCH"
      ? foldOnly
        ? undefined
        : RECORD_PATH.exec(op.path)?.[1]
      : op.creates
  if (me && edited) useKnowledgeStore.getState().markEditedBy(edited, me)
  // A batch of topic edits: each topic it changed (not only folded).
  if (me && op.mergeAs === "topics")
    for (const { topic_id, ...sent } of (
      op.body as { topics: ({ topic_id: string } & object)[] }
    ).topics)
      if (Object.keys(sent).some((k) => k !== "is_collapsed"))
        useKnowledgeStore.getState().markEditedBy(topic_id, me)
  // A note's next save is based on the version this one made.
  const version = (result as { version?: unknown } | undefined)?.version
  const noteId = op.meta?.noteId ?? op.creates
  if (typeof version === "number" && noteId)
    useKnowledgeStore.getState().setNoteVersion(noteId, version)
})

// A note's save says which version it was made on, as of sending (an earlier
// save may have returned since it was queued). A note never saved yet
// (version 0) sends none.
setBeforeSend((op) => {
  const noteId = op.meta?.noteId
  if (!noteId || op.method !== "PATCH") return op
  const version = useKnowledgeStore.getState().notes[noteId]?.version
  if (!version) return op
  return { ...op, body: { ...(op.body as object), base_version: version } }
})

/** Maps each local copy to the server's copy of the same source. */
function applyCopyResult(op: Op, result: TopicCopyResult) {
  for (const [sourceLocal, copyLocal] of Object.entries(op.copyMap!)) {
    const source = toServer(sourceLocal)
    const copy = source ? result.id_map[source] : undefined
    if (copy && isLocal(copyLocal)) mapId(copyLocal, copy)
  }
  const store = useKnowledgeStore.getState()
  store.mergeTags(result.tags_created.map(fromApi.tag))
  // The copies' uploads have their own files: use the server's records.
  store.refreshRecords({
    notes: result.notes.map(fromApi.note),
    attachments: result.attachments.map(fromApi.attachment),
  })
  const skipped = result.skipped_attachment_ids.length
  if (skipped)
    toast.warning(
      `${skipped} file${skipped === 1 ? "" : "s"} couldn't be copied`
    )
}

/** When "view only" was last said, by workspace (once per 10 s). */
const viewOnlyToldAt = new Map<string, number>()

onOpRejected((op, error) => {
  if (op.copyMap && error.status === 422)
    toast.error("The copied topics no longer exist")
  // Someone changed the note meanwhile: keep my text and let me choose.
  if (error.code === "note_conflict" && op.meta?.noteId) {
    const theirs = (error.data as { note?: NoteRead } | undefined)?.note
    if (theirs) {
      useNoteConflicts.getState().record(op.meta.noteId, theirs)
      return true
    }
  }
  // Someone else is editing the note: keep my text on screen, unsaved.
  if (error.code === "note_locked" && op.meta?.noteId) {
    refuse(
      op.meta.noteId,
      (error.data as { holder?: LockHolder })?.holder ?? null
    )
    return true
  }
  const id = op.workspaceId
  if (!id) return
  if (error.code === "role_required") {
    // My role changed: the record says to what (view-only follows).
    if (Date.now() - (viewOnlyToldAt.get(id) ?? 0) > 10_000) {
      viewOnlyToldAt.set(id, Date.now())
      toast("You can only view this workspace")
    }
    void refreshWorkspaceRecord(id)
    void waitUntilIdle(id).then(() => reloadWorkspace(id))
    return true
  } else if (
    error.status === 404 &&
    useOpenWorkspace.getState().workspaceId === id
  ) {
    // Gone, or I'm no longer a member (the server can't tell me which).
    void refreshWorkspaceRecord(id)
  }
  // Show what the server really has.
  void waitUntilIdle(id).then(() => reloadWorkspace(id))
})

// ---- Other tabs and devices ------------------------------------------------

type DataMessage = { type: "changed"; workspaceId: string }
const channel =
  typeof BroadcastChannel === "undefined"
    ? null
    : new BroadcastChannel("flowfolio:data")

onOpsSent((workspaceIds) => {
  for (const id of workspaceIds) {
    const serverId = toServer(id)
    if (serverId)
      channel?.postMessage({
        type: "changed",
        workspaceId: serverId,
      } satisfies DataMessage)
  }
})

if (channel)
  channel.onmessage = (event: MessageEvent<DataMessage>) => {
    if (event.data?.type !== "changed") return
    const id = toLocal(event.data.workspaceId)
    if (useOpenWorkspace.getState().workspaceId === id)
      void waitUntilIdle(id).then(() => reloadWorkspace(id))
    else void loadWorkspaceList()
  }

// Another device may have changed things while this tab was in the background.
let hiddenAt = 0
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    hiddenAt = Date.now()
    return
  }
  if (!hiddenAt || Date.now() - hiddenAt < 60_000) return
  hiddenAt = 0
  if (useAuthStore.getState().status !== "authenticated") return
  const { workspaceId, state } = useOpenWorkspace.getState()
  if (workspaceId && state === "ready" && !hasPending(workspaceId))
    void loadWorkspace(workspaceId).catch(() => undefined)
  void loadWorkspaceList()
})
