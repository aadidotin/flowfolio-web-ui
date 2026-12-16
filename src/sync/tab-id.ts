import { nanoid } from "nanoid"

const TAB_KEY = "flowfolio:tab-id"

/**
 * A stable ID for this tab (kept across reloads by sessionStorage), held
 * with a Web Lock for the tab's lifetime so other tabs can tell it's open.
 * A duplicated tab copies sessionStorage, so the lock decides who keeps it.
 */
async function claimTabId(): Promise<string> {
  let id = sessionStorage.getItem(TAB_KEY) ?? nanoid(10)
  // No Web Locks outside secure contexts (plain http on a LAN address): keep
  // the ID unchecked (a duplicated tab then shares it).
  if (!("locks" in navigator)) {
    sessionStorage.setItem(TAB_KEY, id)
    return id
  }
  for (;;) {
    const got = await new Promise<boolean>((done) => {
      void navigator.locks.request(
        `flowfolio:tab:${id}`,
        { ifAvailable: true },
        (lock) => {
          done(Boolean(lock))
          // Hold the lock until the tab closes.
          return lock ? new Promise<void>(() => {}) : undefined
        }
      )
    })
    if (got) break
    id = nanoid(10)
  }
  sessionStorage.setItem(TAB_KEY, id)
  return id
}

let tabId: Promise<string> | null = null

/**
 * This tab's ID: the save queue keys its saved changes by it, and every API
 * request sends it as `X-Client-Id` so the server can tell tabs apart.
 */
export function getTabId(): Promise<string> {
  tabId ??= claimTabId()
  return tabId
}

/** The request header that carries the tab ID. */
export const CLIENT_ID_HEADER = "X-Client-Id"
