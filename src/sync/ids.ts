/**
 * Local IDs and server IDs.
 *
 * A record's key in the store never changes. Records loaded from the server
 * are keyed by their server ID. Records created in this browser get a
 * temporary `tmp_…` ID and keep it while the workspace is open; once the
 * create returns, the mapping below translates at the API boundary:
 * outgoing requests swap `tmp_…` for the server ID, incoming data swaps
 * known server IDs back to the local key.
 */
import { nanoid } from "nanoid"

/** Matches a local ID anywhere in a path or a JSON body. */
export const TMP = /tmp_[A-Za-z0-9_-]{16}/g

const toServerMap = new Map<string, string>()
const toLocalMap = new Map<string, string>()
const waiters = new Map<string, ((serverId: string) => void)[]>()

export const newLocalId = () => `tmp_${nanoid(16)}`
export const isLocal = (id: string) => id.startsWith("tmp_")

/** Called when a create returns. */
export function mapId(local: string, server: string) {
  toServerMap.set(local, server)
  toLocalMap.set(server, local)
  for (const resolve of waiters.get(local) ?? []) resolve(server)
  waiters.delete(local)
}

/** The server ID, or undefined while the create hasn't returned yet. */
export function toServer(id: string): string | undefined {
  return isLocal(id) ? toServerMap.get(id) : id
}

/** Resolves once the record exists on the server (for uploads). */
export function waitForServerId(id: string): Promise<string> {
  const known = toServer(id)
  if (known) return Promise.resolve(known)
  return new Promise((resolve) => {
    waiters.set(id, [...(waiters.get(id) ?? []), resolve])
  })
}

/** The store key for a server ID (itself unless this browser created it). */
export const toLocal = (serverId: string) =>
  toLocalMap.get(serverId) ?? serverId

/** For persisting with the queue. */
export const idSnapshot = () => Object.fromEntries(toServerMap)

export function restoreIds(entries: Record<string, string>) {
  for (const [local, server] of Object.entries(entries)) mapId(local, server)
}

export function clearIds() {
  toServerMap.clear()
  toLocalMap.clear()
  waiters.clear()
}
