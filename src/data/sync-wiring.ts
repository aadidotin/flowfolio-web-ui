/**
 * Connects the change queue, the loaders and the store. Imported once from
 * main.tsx.
 */
import { toast } from "sonner"

import { useAuthStore } from "@/features/auth/auth-store"
import type { TopicCopyResult } from "@/lib/api/types"
import { isLocal, mapId, toLocal, toServer } from "@/sync/ids"
import {
  hasPending,
  onOpRejected,
  onOpResult,
  onOpsSent,
  startQueue,
  waitUntilIdle,
  type Op,
} from "@/sync/queue"
import { useKnowledgeStore } from "@/store/knowledge-store"
import {
  loadWorkspace,
  loadWorkspaceList,
  reloadWorkspace,
  useOpenWorkspace,
} from "./loaders"
import { fromApi } from "./mappers"

// The prototype kept everything in localStorage; the server has it now.
localStorage.removeItem("lattice:knowledge")

// ---- Sign-in: start the queue and load the workspace list -----------------

let startedFor: string | null = null
useAuthStore.subscribe((s) => {
  const userId = s.status === "authenticated" ? s.user?.id : null
  if (!userId || userId === startedFor) {
    if (!userId) startedFor = null
    return
  }
  startedFor = userId
  void startQueue(userId).then(() => loadWorkspaceList())
})

// ---- Responses --------------------------------------------------------------

onOpResult((op, result) => {
  if (op.copyMap) applyCopyResult(op, result as TopicCopyResult)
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

onOpRejected((op, error) => {
  if (op.copyMap && error.status === 422)
    toast.error("The copied topics no longer exist")
  // Show what the server really has.
  if (op.workspaceId) {
    const id = op.workspaceId
    void waitUntilIdle(id).then(() => reloadWorkspace(id))
  }
})

// ---- Other tabs and devices ------------------------------------------------

type DataMessage = { type: "changed"; workspaceId: string }
const channel =
  typeof BroadcastChannel === "undefined"
    ? null
    : new BroadcastChannel("lattice:data")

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
