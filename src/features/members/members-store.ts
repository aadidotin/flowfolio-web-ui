import { create } from "zustand"

import type { ID } from "@/domain/types"
import { fromApi } from "@/data/mappers"
import type { InviteRead, MemberRead } from "@/lib/api/types"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { fetchWorkspace, listMembers } from "./members-api"

export interface WorkspaceMembers {
  members: MemberRead[]
  /** Pending invites (the owner sees them; others get an empty list). */
  invites: InviteRead[]
  limit: number
  status: "loading" | "ready" | "error"
}

const EMPTY: WorkspaceMembers = {
  members: [],
  invites: [],
  limit: 3,
  status: "loading",
}

const useMembersStore = create<{ byWorkspace: Record<ID, WorkspaceMembers> }>(
  () => ({ byWorkspace: {} })
)

/**
 * Invite links from this session, by invite id. The server returns a link
 * only when the invite is created or resent, so after a reload the owner
 * resends to get a new one.
 */
export const inviteLinks = new Map<string, string>()

export function useMembers(wsId: ID): WorkspaceMembers {
  return useMembersStore((s) => s.byWorkspace[wsId] ?? EMPTY)
}

const patch = (wsId: ID, next: Partial<WorkspaceMembers>) =>
  useMembersStore.setState((s) => ({
    byWorkspace: {
      ...s.byWorkspace,
      [wsId]: { ...(s.byWorkspace[wsId] ?? EMPTY), ...next },
    },
  }))

/** The members last loaded for a workspace (outside React). */
export const membersOf = (wsId: ID) =>
  useMembersStore.getState().byWorkspace[wsId]?.members ?? []

/** Loads the people of a workspace (and keeps what's shown on failure). */
export async function loadMembers(wsId: ID): Promise<void> {
  try {
    const res = await listMembers(wsId)
    patch(wsId, { ...res, status: "ready" })
  } catch {
    patch(wsId, { status: "error" })
  }
}

/** After a change: the list, then the workspace record (member count). */
export async function refreshMembers(wsId: ID): Promise<void> {
  await loadMembers(wsId)
  try {
    const w = await fetchWorkspace(wsId)
    const store = useKnowledgeStore.getState()
    const current = store.workspaces[wsId]
    if (current) store.upsertWorkspace(fromApi.workspace(w))
  } catch {
    /* the list is what matters here */
  }
}
