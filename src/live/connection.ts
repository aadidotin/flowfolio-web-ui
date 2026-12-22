/**
 * The live connection: one WebSocket per open workspace (backend design §6).
 * It authenticates with the first message (never in the URL), receives
 * everyone's saved changes as events, in id order, and reconnects after a
 * drop, asking for what it missed (`since`).
 */
import { toast } from "sonner"
import { create } from "zustand"
import { lostAccess, reloadWorkspace } from "@/data/loaders"
import type { ID } from "@/domain/types"
import {
  accessTokenExpiry,
  getAccessToken,
  onTokenRefreshed,
  refreshAccessToken,
} from "@/features/auth/session"
import { API_BASE_URL } from "@/lib/api/config"
import { ApiError } from "@/lib/api/errors"
import { toServer } from "@/sync/ids"
import { isSending, lastSavedEvent, onSendSettled } from "@/sync/queue"
import { getTabId } from "@/sync/tab-id"
import { reconnectDelay } from "./backoff"

export type LiveState =
  "off" | "connecting" | "live" | "reconnecting" | "stopped"

export const useLiveStatus = create<{
  state: LiveState
  workspaceId: ID | null
}>(() => ({ state: "off", workspaceId: null }))

/** A change someone saved (backend §6.3–6.4). */
export interface LiveEvent {
  id: number
  kind: string
  /** Who made it (user id). */
  by: string | null
  /** Made by this tab. */
  mine: boolean
  data: unknown
}

export interface ReadyMessage {
  type: "ready"
  connection_id: string
  role: string
  color: number
  last_event_id: number | null
  resync: boolean
  presence: unknown[]
  locks: unknown[]
}

/** Everything but events: ready, presence, lock, lock.result, access. */
export type LiveMessage =
  ReadyMessage | { type: string; [key: string]: unknown }

type EventListener = (event: LiveEvent, ctx: { catchUp: boolean }) => void
type MessageListener = (message: LiveMessage) => void
const eventListeners = new Set<EventListener>()
const messageListeners = new Set<MessageListener>()

export function onLiveEvent(fn: EventListener) {
  eventListeners.add(fn)
  return () => void eventListeners.delete(fn)
}

export function onLiveMessage(fn: MessageListener) {
  messageListeners.add(fn)
  return () => void messageListeners.delete(fn)
}

let socket: WebSocket | null = null
let current: { workspaceId: ID; serverId: string } | null = null
/** The newest event applied: the `since` for the next connection. */
let lastAppliedId: number | null = null
/** Events up to this id were missed while away (catch-up). */
let catchUpUntil: number | null = null
let attempt = 0
/** 4401 closes in a row (one token refresh is tried). */
let authFailures = 0
let reconnectTimer: ReturnType<typeof setTimeout> | undefined
let authTimer: ReturnType<typeof setTimeout> | undefined
let drainScheduled = false
const buffer: LiveEvent[] = []
/** Waiting for the event of my newest save (see `drain`), but not forever. */
let echoTimer: ReturnType<typeof setTimeout> | undefined
const ECHO_WAIT_MS = 10_000

const setState = (state: LiveState) =>
  useLiveStatus.setState({ state, workspaceId: current?.workspaceId ?? null })

const socketUrl = (serverId: string) =>
  `${API_BASE_URL.replace(/^http/, "ws")}/v1/workspaces/${serverId}/live`

/** Opens the live connection for a workspace (closing any other). */
export function connectLive(workspaceId: ID, since: number | null) {
  disconnectLive()
  const serverId = toServer(workspaceId)
  if (!serverId) return // not on the server yet
  current = { workspaceId, serverId }
  lastAppliedId = since
  catchUpUntil = null
  attempt = 0
  authFailures = 0
  setState("connecting")
  open()
}

/** Closes the live connection (workspace closed, sign-out). */
export function disconnectLive() {
  window.clearTimeout(reconnectTimer)
  window.clearTimeout(authTimer)
  stopEchoTimer()
  buffer.length = 0
  current = null
  const s = socket
  socket = null
  s?.close(1000)
  setState("off")
}

/** Sends a message if the connection is up; false otherwise. */
export function sendLive(message: object): boolean {
  if (!socket || socket.readyState !== WebSocket.OPEN) return false
  if (useLiveStatus.getState().state !== "live") return false
  socket.send(JSON.stringify(message))
  return true
}

function open() {
  if (!current) return
  const s = new WebSocket(socketUrl(current.serverId))
  socket = s
  s.onopen = () => void authenticate(s)
  s.onmessage = (e: MessageEvent) => {
    if (socket !== s) return
    try {
      receive(JSON.parse(String(e.data)) as LiveMessage)
    } catch {
      // Not JSON: ignore.
    }
  }
  s.onclose = (e: CloseEvent) => closed(s, e.code)
}

async function authenticate(s: WebSocket) {
  try {
    const [token, clientId] = await Promise.all([getAccessToken(), getTabId()])
    if (socket !== s) return
    s.send(
      JSON.stringify({
        type: "auth",
        token,
        client_id: clientId,
        since: lastAppliedId,
      })
    )
  } catch {
    // No token (signed out meanwhile, or offline): try again later.
    if (socket === s) s.close(4000)
  }
}

function receive(message: LiveMessage) {
  if (message.type === "event") {
    buffer.push(message as unknown as LiveEvent)
    scheduleDrain()
    return
  }
  if (message.type === "ready") ready(message as ReadyMessage)
  for (const fn of messageListeners) fn(message)
}

function ready(message: ReadyMessage) {
  attempt = 0
  authFailures = 0
  catchUpUntil = message.last_event_id
  if (lastAppliedId === null || message.resync) {
    // Too far behind (or nothing to catch up from): start from now.
    lastAppliedId = message.last_event_id ?? 0
    if (message.resync && current) reloadWorkspace(current.workspaceId)
  }
  setState("live")
  scheduleReauth()
}

function scheduleDrain() {
  if (drainScheduled) return
  drainScheduled = true
  queueMicrotask(() => {
    drainScheduled = false
    drain()
  })
}

/**
 * Applies buffered events in id order, once each. Waits while a change of
 * mine is being sent: its echo may name a record whose server id isn't
 * known here until the response arrives.
 *
 * Once it's saved, waits for its event too, then applies everything up to it
 * in one go: the events before it still hold the values it replaced, and
 * showing those would undo it on screen for a moment (slow connections).
 */
function drain(waited = false) {
  if (isSending() || !buffer.length) return
  buffer.sort((a, b) => a.id - b.id)
  const mine = current ? lastSavedEvent(current.workspaceId) : 0
  if (!waited && mine > (lastAppliedId ?? 0) && buffer.at(-1)!.id < mine) {
    echoTimer ??= setTimeout(() => {
      echoTimer = undefined
      drain(true)
    }, ECHO_WAIT_MS)
    return
  }
  stopEchoTimer()
  while (buffer.length) {
    const event = buffer.shift()!
    if (lastAppliedId !== null && event.id <= lastAppliedId) continue
    lastAppliedId = event.id
    const catchUp = catchUpUntil !== null && event.id <= catchUpUntil
    for (const fn of eventListeners) fn(event, { catchUp })
  }
}
onSendSettled(scheduleDrain)

function stopEchoTimer() {
  clearTimeout(echoTimer)
  echoTimer = undefined
}

function closed(s: WebSocket, code: number) {
  if (socket !== s) return // replaced or closed on purpose
  socket = null
  window.clearTimeout(authTimer)
  if (!current) return
  const { workspaceId } = current
  switch (code) {
    case 1000:
      setState("off")
      return
    case 4401:
      // Token missing or expired: refresh once and come back.
      if (++authFailures > 1) return stop()
      setState("reconnecting")
      refreshAccessToken().then(
        () => current && open(),
        (error: unknown) => {
          // Signed out (the session ends): stop. Offline: try again later.
          if (signedOut(error)) return stop()
          authFailures = 0
          reconnectLater()
        }
      )
      return
    case 4403:
      stop()
      lostAccess(workspaceId, "removed")
      return
    case 4404:
      stop()
      lostAccess(workspaceId)
      return
    case 4409:
      stop()
      toast("Open in too many tabs: live updates are paused here")
      return
    default:
      reconnectLater()
  }
}

function stop() {
  window.clearTimeout(reconnectTimer)
  setState("stopped")
}

function reconnectLater() {
  setState("reconnecting")
  window.clearTimeout(reconnectTimer)
  reconnectTimer = window.setTimeout(
    () => open(),
    reconnectDelay(attempt++, Math.random)
  )
}

/** Back online, or the tab is visible again: don't wait for the timer. */
function reconnectNow() {
  if (!current || socket || useLiveStatus.getState().state !== "reconnecting")
    return
  window.clearTimeout(reconnectTimer)
  open()
}
window.addEventListener("online", reconnectNow)
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") reconnectNow()
})

/** Refreshes the token a minute before it expires (idle viewers too). */
function scheduleReauth() {
  window.clearTimeout(authTimer)
  const expiry = accessTokenExpiry()
  if (!expiry) return
  const renew = () =>
    void refreshAccessToken().catch((error: unknown) => {
      // Offline for a moment: try again rather than let the token lapse.
      if (!signedOut(error)) authTimer = window.setTimeout(renew, 30_000)
    })
  authTimer = window.setTimeout(
    renew,
    Math.max(0, expiry - 60_000 - Date.now())
  )
}

const signedOut = (error: unknown) =>
  error instanceof ApiError && error.status === 401

// Any refresh (this timer's, or one a request needed) renews the socket's.
onTokenRefreshed((token) => {
  const s = socket
  if (!s || useLiveStatus.getState().state !== "live") return
  void getTabId().then((clientId) => {
    if (socket !== s) return
    s.send(
      JSON.stringify({
        type: "auth",
        token,
        client_id: clientId,
        since: lastAppliedId,
      })
    )
    scheduleReauth()
  })
})
