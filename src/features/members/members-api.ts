import type { ID, Role } from "@/domain/types"
import { useAuthStore } from "@/features/auth/auth-store"
import { request } from "@/lib/api/client"
import type {
  InviteCreated,
  MembersResponse,
  WorkspaceRead,
} from "@/lib/api/types"
import { toServer } from "@/sync/ids"

type MemberRole = Exclude<Role, "owner">

const base = (wsId: ID) => `/v1/workspaces/${toServer(wsId) ?? wsId}`

export const listMembers = (wsId: ID) =>
  request<MembersResponse>(`${base(wsId)}/members`)

export const inviteMember = (wsId: ID, email: string, role: MemberRole) =>
  request<InviteCreated>(`${base(wsId)}/invites`, {
    method: "POST",
    json: { email: email.trim(), role },
  })

/** Sends the invite again with a new link (the old one stops working). */
export const resendInvite = (wsId: ID, inviteId: string) =>
  request<InviteCreated>(`${base(wsId)}/invites/${inviteId}/resend`, {
    method: "POST",
  })

export const cancelInvite = (wsId: ID, inviteId: string) =>
  request<void>(`${base(wsId)}/invites/${inviteId}`, { method: "DELETE" })

export const changeRole = (wsId: ID, userId: string, role: MemberRole) =>
  request<void>(`${base(wsId)}/members/${userId}`, {
    method: "PATCH",
    json: { role },
  })

export const removeMember = (wsId: ID, userId: string) =>
  request<void>(`${base(wsId)}/members/${userId}`, { method: "DELETE" })

/** Removes me from someone else's workspace. */
export function leaveWorkspace(wsId: ID) {
  const me = useAuthStore.getState().user?.id
  if (!me) throw new Error("Not signed in")
  return removeMember(wsId, me)
}

export const fetchWorkspace = (wsId: ID) => request<WorkspaceRead>(base(wsId))
