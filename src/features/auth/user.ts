import type { UserRead } from "@/lib/api/types"

export interface CurrentUser {
  id: string
  email: string
  fullName: string
  firstName: string
  initials: string
  createdAt: number
  /** False until the account confirms its email. */
  emailVerified: boolean
}

export function toCurrentUser(user: UserRead): CurrentUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    firstName: user.full_name.trim().split(/\s+/)[0] ?? "",
    initials: initials(user.full_name),
    createdAt: Date.parse(user.created_at),
    emailVerified: user.email_verified ?? true,
  }
}

/** "Ada Lovelace" → "AL"; "Ada" → "AD". Emoji-safe (splits by code point). */
export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return "?"
  const letters =
    words.length > 1
      ? [Array.from(words[0])[0], Array.from(words[words.length - 1])[0]]
      : Array.from(words[0]).slice(0, 2)
  return letters.join("").toUpperCase()
}
