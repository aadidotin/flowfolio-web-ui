import type { ID } from "@/domain/types"
import { useAuthStore } from "@/features/auth/auth-store"
import { membersOf, useMembers, type WorkspaceMembers } from "./members-store"

function nameIn(
  members: WorkspaceMembers["members"],
  loaded: boolean,
  userId: ID | null
): string | null {
  if (!userId) return null
  if (userId === useAuthStore.getState().user?.id) return "you"
  const member = members.find((m) => m.user_id === userId)
  if (member) return member.full_name || member.email
  // Until the members are known, say nothing rather than guess.
  return loaded ? "a former member" : null
}

/**
 * Who a user is, for "Edited by …": "you", a member's name, "a former
 * member" for someone no longer here, or null (nobody, or not loaded yet).
 */
export function personName(wsId: ID, userId: ID | null): string | null {
  const members = membersOf(wsId)
  return nameIn(members, members.length > 0, userId)
}

/** `personName`, updating when the members load. */
export function usePersonName(wsId: ID, userId: ID | null): string | null {
  const { members, status } = useMembers(wsId)
  return nameIn(members, status === "ready", userId)
}
