import { create } from "zustand"

/**
 * saved: nothing waiting · pending: changes waiting to be sent ·
 * saving: a request is in flight · offline: the server can't be reached
 */
export type SyncState = "saved" | "pending" | "saving" | "offline"

export interface SyncStatus {
  state: SyncState
  /** Changes not yet saved. */
  pending: number
}

export const useSyncStatus = create<SyncStatus>()(() => ({
  state: "saved",
  pending: 0,
}))

export const setSyncStatus = (status: SyncStatus) =>
  useSyncStatus.setState(status)
