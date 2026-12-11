/**
 * The change queue: every edit is applied to the store at once and sent to
 * the API from here, one request at a time, in order. Unsent changes are
 * saved to localStorage (per user and tab), so a reload or crash sends them
 * later instead of losing them.
 *
 * See docs/api_integration/Frontend_API_Integration.md, section 5.
 */
import { nanoid } from "nanoid"
import { toast } from "sonner"

import { request } from "@/lib/api/client"
import { ApiError, isAbort } from "@/lib/api/errors"
import { TMP, idSnapshot, mapId, restoreIds, toServer } from "./ids"
import { setSyncStatus } from "./status"
import { SERVER_TO_LOCAL } from "./field-names"
import { getTabId } from "./tab-id"

export interface Op {
  id: string
  /** Local workspace ID: reloaded if the server rejects the op. */
  workspaceId: string | null
  method: "POST" | "PATCH" | "PUT" | "DELETE"
  /** May contain tmp_ IDs: resolved when sent. */
  path: string
  /** JSON; may contain tmp_ IDs anywhere. */
  body?: unknown
  /** Ops with the same key are merged while waiting (see `merge`). */
  key?: string
  /** fields: merge bodies · positions: merge by topic_id · replace: newest wins */
  mergeAs?: "fields" | "positions" | "replace"
  /** Local ID that the response's `id` belongs to. */
  creates?: string
  /** Copy: source local ID → the copy's local ID. */
  copyMap?: Record<string, string>
  /** Epoch ms: not sent before (debounce, undo window). */
  notBefore: number
  /** When the first merged change was made. */
  firstAt: number
  /** Upper bound on waiting since `firstAt` (note typing). */
  maxWaitMs?: number
  attempts: number
  /** For messages: "Rename topic". */
  label: string
  /** What the op is about, for the hooks (a note's save carries its id). */
  meta?: { noteId?: string }
}

export type OpInput = Omit<Op, "id" | "attempts" | "firstAt" | "notBefore"> & {
  /** Delay before sending (default 250 ms). */
  delayMs?: number
}

export const DEFAULT_DELAY_MS = 250
export const DELETE_UNDO_MS = 6000
const RETRY_DELAYS = [1_000, 2_000, 5_000, 10_000, 30_000]

let ops: Op[] = []
let running = false
/** The op being sent right now (never merged into or cancelled). */
let inFlight: Op | null = null
let wakeTimer: number | undefined
let storageKey: string | null = null
let offline = false
/** After a failed send, nothing is sent before this (keeps the order). */
let retryAt = 0
/** Failed sends in a row, for the backoff. */
let failures = 0

// ---- Hooks (registered by the store and loaders, to avoid import cycles) --

type ResultListener = (op: Op, result: unknown) => void
/** Returns true when it has told the person itself (no generic message). */
type RejectListener = (op: Op, error: ApiError) => boolean | void
type SentListener = (workspaceIds: Set<string>) => void
const resultListeners = new Set<ResultListener>()
const rejectListeners = new Set<RejectListener>()
const sentListeners = new Set<SentListener>()
const idleListeners = new Set<() => void>()

/** Called with the response of every op that succeeded. */
export const onOpResult = (fn: ResultListener) => resultListeners.add(fn)
/** Called when the server rejects an op for good (4xx). */
export const onOpRejected = (fn: RejectListener) => rejectListeners.add(fn)

const settledListeners = new Set<() => void>()
/** Called each time a send finishes (success or not): nothing is in flight. */
export function onSendSettled(fn: () => void) {
  settledListeners.add(fn)
  return () => void settledListeners.delete(fn)
}
const settled = () => {
  for (const fn of settledListeners) fn()
}

/** Whether one of my changes is being sent right now. */
export const isSending = () => inFlight !== null

let beforeSend: ((op: Op) => Op) | null = null
/**
 * Adjusts each op just before it's sent (not when queued): a note's
 * `base_version` must be the version after the previous save returned.
 */
export function setBeforeSend(fn: (op: Op) => Op) {
  beforeSend = fn
}
/** Called after a run of sends, with the workspaces that changed. */
export const onOpsSent = (fn: SentListener) => sentListeners.add(fn)

// ---- Enqueue, cancel, inspect ---------------------------------------------

export function enqueue(input: OpInput): string {
  const now = Date.now()
  const { delayMs = DEFAULT_DELAY_MS, ...rest } = input
  const op: Op = {
    ...rest,
    id: nanoid(),
    attempts: 0,
    firstAt: now,
    notBefore: now + delayMs,
  }
  if (!merge(op)) ops.push(op)
  changed()
  return op.id
}

const waiting = (o: Op) => o !== inFlight && o.attempts === 0

function merge(op: Op): boolean {
  // A PATCH of a record whose create hasn't been sent yet joins the create.
  if (op.method === "PATCH" && op.mergeAs === "fields") {
    const local = op.path.match(TMP)?.[0]
    const create =
      local &&
      op.path.endsWith(local) &&
      ops.find((o) => o.creates === local && waiting(o))
    if (create) {
      create.body = { ...(create.body as object), ...(op.body as object) }
      return true
    }
  }
  if (!op.key) return false
  const prev = ops.find((o) => o.key === op.key && waiting(o))
  if (!prev) return false
  if (op.mergeAs === "fields") {
    prev.body = { ...(prev.body as object), ...(op.body as object) }
  } else if (op.mergeAs === "positions") {
    type P = { positions: { topic_id: string }[] }
    const byTopic = new Map(
      [...(prev.body as P).positions, ...(op.body as P).positions].map((p) => [
        p.topic_id,
        p,
      ])
    )
    prev.body = { positions: [...byTopic.values()] }
  } else {
    prev.method = op.method
    prev.path = op.path
    prev.body = op.body
  }
  prev.label = op.label
  prev.notBefore = op.maxWaitMs
    ? Math.min(op.notBefore, prev.firstAt + op.maxWaitMs)
    : op.notBefore
  return true
}

/** Undo of a delete: removes the op if it hasn't been sent. True if cancelled. */
export function cancel(opId: string): boolean {
  const op = ops.find((o) => o.id === opId)
  if (!op || !waiting(op)) return false
  ops = ops.filter((o) => o !== op)
  changed()
  return true
}

/**
 * Forgets every unsent change to a workspace (access to it is gone). The op
 * being sent, if any, finishes on its own.
 */
export function dropWorkspaceOps(workspaceId: string) {
  const before = ops.length
  ops = ops.filter((o) => o === inFlight || o.workspaceId !== workspaceId)
  if (ops.length !== before) changed()
}

/**
 * The store fields of a record that my unsent (or sending) changes will set:
 * a live update from someone else mustn't change those on screen meanwhile.
 * "*" when the record is about to be deleted.
 */
export function pendingFields(recordId: string): Set<string> {
  const fields = new Set<string>()
  for (const o of ops) {
    const rest = /^\/v1\/[a-z]+\/([^/]+)(\/.*)?$/.exec(o.path)
    if (rest?.[1] === recordId) {
      const sub = rest[2] ?? ""
      if (!sub && o.method === "DELETE") fields.add("*")
      else if (!sub && o.method === "PATCH")
        for (const key of Object.keys((o.body ?? {}) as object))
          fields.add(SERVER_TO_LOCAL[key] ?? key)
      else if (sub === "/move") {
        fields.add("parentId")
        fields.add("order")
      } else if (sub.startsWith("/tags/")) fields.add("tagIds")
    }
    if (o.path.endsWith("/canvas/positions")) {
      const positions = (o.body as { positions?: { topic_id: string }[] })
        ?.positions
      if (positions?.some((p) => p.topic_id === recordId))
        fields.add("position")
    }
  }
  return fields
}

/** Forgets a note's unsent saves (its conflict was settled with theirs). */
export function dropNoteOps(noteId: string) {
  const before = ops.length
  ops = ops.filter((o) => o === inFlight || o.meta?.noteId !== noteId)
  if (ops.length !== before) changed()
}

/** True while the op is still waiting (not sent, not being sent). */
export const isPending = (opId: string) =>
  ops.some((o) => o.id === opId && waiting(o))

const isViewport = (o: Op) => o.key?.startsWith("viewport:") ?? false

/**
 * Unsent changes: all of them, or a workspace's content changes (its saved
 * camera doesn't count: loading the workspace needn't wait for it).
 */
export const hasPending = (workspaceId?: string) =>
  ops.some(
    (o) =>
      workspaceId === undefined ||
      (o.workspaceId === workspaceId && !isViewport(o))
  )

/** True while a waiting or in-flight op mentions this record. */
export const hasPendingFor = (recordId: string) =>
  ops.some(
    (o) =>
      o.path.includes(recordId) ||
      (o.body !== undefined && JSON.stringify(o.body).includes(recordId))
  )

export const pendingCount = () => ops.length

/** Sends debounced changes now (not deletes still inside their undo window). */
export function releaseDebounced() {
  const now = Date.now()
  for (const o of ops)
    if (o.method !== "DELETE") o.notBefore = Math.min(o.notBefore, now)
  schedule()
}

/** Sends everything now, deletes included (the user is leaving). */
export function releaseAll() {
  retryAt = 0 // the user is leaving: try right away
  const now = Date.now()
  for (const o of ops) o.notBefore = Math.min(o.notBefore, now)
  schedule()
}

/** Resolves when no op for this workspace (or none at all) is left. */
export function waitUntilIdle(workspaceId?: string): Promise<void> {
  if (!hasPending(workspaceId)) return Promise.resolve()
  return new Promise((resolve) => {
    const check = () => {
      if (hasPending(workspaceId)) return
      idleListeners.delete(check)
      resolve()
    }
    idleListeners.add(check)
  })
}

const hasNoteOps = (noteId: string) =>
  ops.some((o) => o.meta?.noteId === noteId)

/** Resolves when none of this note's saves is waiting or being sent. */
export function waitUntilNoteIdle(noteId: string): Promise<void> {
  if (!hasNoteOps(noteId)) return Promise.resolve()
  return new Promise((resolve) => {
    const check = () => {
      if (hasNoteOps(noteId)) return
      idleListeners.delete(check)
      resolve()
    }
    idleListeners.add(check)
  })
}

/** For sign-out: sends everything, or throws after `timeoutMs`. */
export async function flush(timeoutMs: number) {
  releaseAll()
  let timer: number | undefined
  try {
    await Promise.race([
      waitUntilIdle(),
      new Promise((_, reject) => {
        timer = window.setTimeout(
          () => reject(new Error("Some changes couldn't be saved")),
          timeoutMs
        )
      }),
    ])
  } finally {
    window.clearTimeout(timer)
  }
}

// ---- Sending ---------------------------------------------------------------

/** Swaps tmp_ IDs for server IDs; null while one of them is still unknown. */
function resolve(op: Op): { path: string; body?: unknown } | null {
  let missing = false
  const swap = (s: string) =>
    s.replace(TMP, (local) => {
      const server = toServer(local)
      if (!server) missing = true
      return server ?? local
    })
  const path = swap(op.path)
  const body =
    op.body === undefined
      ? undefined
      : JSON.parse(swap(JSON.stringify(op.body)))
  return missing ? null : { path, body }
}

async function pump() {
  if (running || !storageKey) return
  if (Date.now() < retryAt) return schedule()
  running = true
  const sent = new Set<string>()
  try {
    for (;;) {
      const now = Date.now()
      let next: { op: Op; resolved: { path: string; body?: unknown } } | null =
        null
      for (const op of ops) {
        if (op.notBefore > now) continue
        const resolved = resolve(beforeSend ? beforeSend(op) : op)
        if (resolved) {
          next = { op, resolved }
          break
        }
      }
      if (!next) break
      const { op, resolved } = next
      op.attempts++
      inFlight = op
      status("saving")
      try {
        const result = await request<unknown>(resolved.path, {
          method: op.method,
          json: resolved.body,
        })
        onSuccess(op, result)
        // The camera is per tab: saving it changes nothing others show.
        if (op.workspaceId && !isViewport(op)) sent.add(op.workspaceId)
        offline = false
        failures = 0
        retryAt = 0
      } catch (error) {
        inFlight = null
        if (isAbort(error)) return // signed out: the queue is cleared
        if (!handleFailure(op, error)) break // transient: retry later
      }
      inFlight = null
      ops = ops.filter((o) => o !== op)
      save()
      notifyIdle()
      settled()
    }
  } finally {
    running = false
    inFlight = null
    settled()
    status()
    schedule()
    if (sent.size) for (const fn of sentListeners) fn(sent)
  }
}

function onSuccess(op: Op, result: unknown) {
  const id = (result as { id?: unknown } | undefined)?.id
  if (op.creates && typeof id === "string") mapId(op.creates, id)
  for (const fn of resultListeners) fn(op, result)
}

/** True if the op is finished with (dropped); false to retry it later. */
function handleFailure(op: Op, error: unknown): boolean {
  const apiError =
    error instanceof ApiError
      ? error
      : new ApiError({ status: 0, message: String(error) })
  const { status: code } = apiError

  // The session ended (refresh failed), or the account must confirm its
  // email first: keep the op for when that's done. A retry isn't a new
  // attempt: the op may still be merged into.
  if (code === 401 || apiError.code === "email_unverified") {
    op.attempts--
    retryAt = Date.now() + 5_000
    return false
  }
  if (code === 0 || code === 408 || code === 429 || code >= 500) {
    failures++
    const wait = apiError.retryAfterSeconds
      ? apiError.retryAfterSeconds * 1000
      : RETRY_DELAYS[Math.min(failures - 1, RETRY_DELAYS.length - 1)]
    // Pause the whole queue, so later changes don't overtake this one.
    retryAt = Date.now() + wait
    op.attempts--
    offline = code === 0
    return false
  }
  if (code === 404 && op.method === "DELETE") return true // already gone

  // 4xx: the server refused the change. Drop it and whatever depended on
  // its create; listeners reload the workspace so the screen shows what
  // was really saved.
  if (op.creates) {
    const local = op.creates
    ops = ops.filter(
      (o) =>
        o === op ||
        !(
          o.path.includes(local) || JSON.stringify(o.body ?? "").includes(local)
        )
    )
  }
  let told = false
  for (const fn of rejectListeners) if (fn(op, apiError)) told = true
  if (code !== 404 && !told)
    toast.error(`Couldn't save: ${op.label}`, {
      description: apiError.message,
    })
  return true
}

function schedule() {
  window.clearTimeout(wakeTimer)
  if (!ops.length || !storageKey) return
  const next = Math.max(retryAt, Math.min(...ops.map((o) => o.notBefore)))
  wakeTimer = window.setTimeout(
    () => void pump(),
    Math.max(0, next - Date.now())
  )
}

function status(force?: "saving") {
  setSyncStatus({
    state:
      force ??
      (offline && ops.length ? "offline" : ops.length ? "pending" : "saved"),
    pending: ops.length,
  })
}

function notifyIdle() {
  for (const fn of [...idleListeners]) fn()
}

function changed() {
  save()
  status(running ? "saving" : undefined)
  notifyIdle()
  schedule()
}

// ---- Persistence (per user and tab) ---------------------------------------

const PREFIX = "lattice:sync-queue:"

function save() {
  if (!storageKey) return
  if (ops.length) {
    const saved = ops.map((o) => ({ ...o, attempts: 0 }))
    localStorage.setItem(
      storageKey,
      JSON.stringify({ ops: saved, ids: idSnapshot() })
    )
  } else {
    localStorage.removeItem(storageKey)
  }
}

/** Starts the queue for the signed-in user; adopts closed tabs' changes. */
export async function startQueue(userId: string) {
  const tab = await getTabId()
  const userPrefix = `${PREFIX}${userId}:`
  // Already running for this tab (started again after confirming the
  // email): what's saved is what's in memory. Just send it now.
  if (storageKey === userPrefix + tab) {
    retryAt = 0
    failures = 0
    schedule()
    return
  }
  storageKey = userPrefix + tab

  const held = new Set(
    "locks" in navigator
      ? ((await navigator.locks.query()).held ?? []).map((l) => l.name)
      : []
  )
  const adopted: Op[] = []
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i)
    if (!key?.startsWith(userPrefix)) continue
    const owner = key.slice(userPrefix.length)
    if (key !== storageKey && held.has(`lattice:tab:${owner}`)) continue
    try {
      const saved = JSON.parse(localStorage.getItem(key)!) as {
        ops: Op[]
        ids: Record<string, string>
      }
      restoreIds(saved.ids)
      adopted.push(...saved.ops.map((o) => ({ ...o, attempts: 0 })))
    } catch {
      // Corrupt entry: nothing to recover.
    }
    if (key !== storageKey) localStorage.removeItem(key)
  }
  ops = [...adopted, ...ops]
  changed()
}

/** Stops the queue on sign-out. Keeps saved changes unless `discard`. */
export function stopQueue({ discard }: { discard: boolean }) {
  if (discard && storageKey) localStorage.removeItem(storageKey)
  ops = []
  storageKey = null
  inFlight = null
  retryAt = 0
  failures = 0
  window.clearTimeout(wakeTimer)
  status()
  notifyIdle()
}

// ---- Browser events --------------------------------------------------------

window.addEventListener("online", () => {
  retryAt = 0
  failures = 0
  for (const o of ops) if (o.method !== "DELETE") o.notBefore = Date.now()
  schedule()
})

// Send changes early when the tab is hidden (switching apps, closing a lid).
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") releaseDebounced()
})

// Warn before closing with unsent changes (they're kept anyway).
window.addEventListener("beforeunload", (event) => {
  if (ops.length) event.preventDefault()
})
