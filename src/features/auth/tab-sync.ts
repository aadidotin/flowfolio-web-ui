/**
 * Keeps tabs in step. They share localStorage and the Web Lock, but not
 * memory, so sign-in and sign-out are announced over a BroadcastChannel.
 */
import { retryBootstrap, useAuthStore } from "./auth-store"
import { endSession, onSignOut } from "./session"

type Message = { type: "signed-out" } | { type: "signed-in"; userId: string }

const channel = new BroadcastChannel("flowfolio:auth")

export function broadcastSignedIn(userId: string) {
  channel.postMessage({ type: "signed-in", userId } satisfies Message)
}

// Tell the other tabs when this one signs out (but don't echo their messages).
onSignOut((reason) => {
  if (reason !== "other-tab")
    channel.postMessage({ type: "signed-out" } satisfies Message)
})

channel.onmessage = ({ data }: MessageEvent<Message>) => {
  const { status, user } = useAuthStore.getState()
  if (data.type === "signed-out" && status === "authenticated") {
    void endSession("other-tab") // local clean-up only; already revoked
  }
  if (data.type === "signed-in") {
    // Pick up the new session, or reload if another account took over.
    if (status !== "authenticated") void retryBootstrap()
    else if (user?.id !== data.userId) location.reload()
  }
}
