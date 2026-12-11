import { Loader2Icon } from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Link, Navigate, useNavigate, useParams } from "react-router"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { fromApi } from "@/data/mappers"
import { AuthLayout } from "@/features/auth/auth-layout"
import { useAuthStore } from "@/features/auth/auth-store"
import { signOut } from "@/features/auth/session"
import { FullPageSpinner } from "@/features/auth/status-screens"
import { request } from "@/lib/api/client"
import { ApiError } from "@/lib/api/errors"
import type { InvitePreview, WorkspaceRead } from "@/lib/api/types"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { toLocal } from "@/sync/ids"

/** Why an invite can't be used (from the preview or a refused accept). */
type Closed = "expired" | "revoked" | "full" | "accepted" | "invalid"

const CLOSED_FROM_CODE: Record<string, Closed> = {
  invite_expired: "expired",
  invite_revoked: "revoked",
  invite_used: "accepted",
  workspace_full: "full",
  already_member: "accepted",
}

const ROLE_TEXT = { editor: "can edit", viewer: "can view" } as const

/** `/invite/:token`: joining a workspace from an emailed or copied link. */
export function InvitePage() {
  const { token = "" } = useParams()
  const status = useAuthStore((s) => s.status)
  const user = useAuthStore((s) => s.user)
  const [preview, setPreview] = useState<InvitePreview | null>(null)
  const [closed, setClosed] = useState<Closed | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    request<InvitePreview>(`/v1/invites/${encodeURIComponent(token)}`, {
      auth: false,
    })
      .then((p) => {
        if (!live) return
        setPreview(p)
        setFailed(false)
        if (p.status !== "pending") setClosed(p.status)
      })
      .catch((error) => {
        if (!live) return
        if (error instanceof ApiError && error.status === 404)
          setClosed("invalid")
        else setFailed(true)
      })
    return () => {
      live = false
    }
  }, [token, attempt])

  if (status === "loading") return <FullPageSpinner />
  const here = `/invite/${token}`
  // A new (or never confirmed) account confirms its email first, then
  // comes back here.
  if (status === "authenticated" && user && !user.emailVerified)
    return (
      <Navigate to={`/verify-email?next=${encodeURIComponent(here)}`} replace />
    )

  if (failed)
    return (
      <InviteLayout title="Couldn't open this invite">
        <p className="text-sm text-muted-foreground">
          Check your connection and try again.
        </p>
        <Button
          className="mt-4 w-full"
          onClick={() => setAttempt((n) => n + 1)}
        >
          Try again
        </Button>
      </InviteLayout>
    )
  if (closed) return <ClosedInvite closed={closed} preview={preview} />
  if (!preview)
    return (
      <InviteLayout title="Opening the invite…">
        <div className="flex justify-center py-2">
          <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
        </div>
      </InviteLayout>
    )

  const intro = (
    <p className="text-sm">
      {preview.invited_by.full_name} invited you to{" "}
      <strong className="font-semibold">{preview.workspace.name}</strong> (
      {ROLE_TEXT[preview.role]}).
    </p>
  )

  if (status !== "authenticated" || !user) {
    const q = (path: string) =>
      `${path}?${new URLSearchParams({ invite: "1", email: preview.email, next: here })}`
    return (
      <InviteLayout title="You're invited">
        {intro}
        <p className="mt-2 text-sm text-muted-foreground">
          Sign in or create an account with {preview.email} to join.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button asChild>
            <Link to={q("/login")}>Sign in</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to={q("/register")}>Create account</Link>
          </Button>
        </div>
      </InviteLayout>
    )
  }

  if (user.email.toLowerCase() !== preview.email.toLowerCase())
    return (
      <InviteLayout title="This invite is for someone else">
        <p className="text-sm">
          This invite is for {preview.email}. You're signed in as {user.email}.
        </p>
        <Button
          className="mt-5 w-full"
          onClick={() => void signOut().catch(() => undefined)}
        >
          Sign out and switch
        </Button>
      </InviteLayout>
    )

  return (
    <Accept
      token={token}
      preview={preview}
      intro={intro}
      onClosed={setClosed}
    />
  )
}

/** Signed in with the invited address: joins once, then opens the workspace. */
function Accept({
  token,
  preview,
  intro,
  onClosed,
}: {
  token: string
  preview: InvitePreview
  intro: ReactNode
  onClosed: (closed: Closed) => void
}) {
  const navigate = useNavigate()
  const started = useRef(false)
  const [error, setError] = useState<string | null>(null)

  const accept = async () => {
    setError(null)
    try {
      const w = await request<WorkspaceRead>(
        `/v1/invites/${encodeURIComponent(token)}/accept`,
        { method: "POST" }
      )
      const workspace = fromApi.workspace(w)
      useKnowledgeStore.getState().upsertWorkspace(workspace)
      toast.success(`You joined “${workspace.name}”`)
      navigate(`/w/${workspace.id}`, { replace: true })
    } catch (err) {
      const code = err instanceof ApiError ? err.code : null
      if (code && CLOSED_FROM_CODE[code]) onClosed(CLOSED_FROM_CODE[code])
      else if (err instanceof ApiError && err.status === 404)
        onClosed("invalid")
      else
        setError(
          err instanceof ApiError && !err.isNetworkError
            ? err.message
            : "Couldn't join. Check your connection and try again."
        )
    }
  }

  useEffect(() => {
    if (started.current) return
    started.current = true
    void accept()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per visit
  }, [])

  return (
    <InviteLayout title={`Joining “${preview.workspace.name}”`}>
      {intro}
      {error ? (
        <>
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
          <Button className="mt-4 w-full" onClick={() => void accept()}>
            Try again
          </Button>
        </>
      ) : (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin" /> Joining…
        </p>
      )}
    </InviteLayout>
  )
}

function ClosedInvite({
  closed,
  preview,
}: {
  closed: Closed
  preview: InvitePreview | null
}) {
  const signedIn = useAuthStore((s) => s.status === "authenticated")
  const workspaceId = preview ? toLocal(preview.workspace.id) : null
  const member = useKnowledgeStore(
    (s) => !!workspaceId && !!s.workspaces[workspaceId]
  )
  const inviter = preview?.invited_by.full_name ?? "the person who invited you"
  const name = preview?.workspace.name
  const message: Record<Closed, [string, string]> = {
    expired: [
      "This invite has expired",
      `Ask ${inviter} to send you a new one.`,
    ],
    revoked: [
      "This invite was cancelled",
      `Ask ${inviter} if you still need access.`,
    ],
    full: [
      "This workspace is full",
      `“${name ?? "It"}” already has as many people as it can. Ask ${inviter} to make room.`,
    ],
    accepted: member
      ? ["You're already a member", `You can open “${name}” any time.`]
      : ["This invite has already been used", "Each invite link works once."],
    invalid: [
      "This invite link isn't valid",
      "Check that you copied the whole link, or ask for a new one.",
    ],
  }
  const [title, text] = message[closed]
  return (
    <InviteLayout title={title}>
      <p className="text-sm text-muted-foreground">{text}</p>
      <div className="mt-5 flex flex-col gap-2">
        {member && workspaceId ? (
          <Button asChild>
            <Link to={`/w/${workspaceId}`}>Open workspace</Link>
          </Button>
        ) : (
          <Button asChild variant="outline">
            <Link to={signedIn ? "/" : "/login"}>
              {signedIn ? "Go to your workspaces" : "Sign in"}
            </Link>
          </Button>
        )}
      </div>
    </InviteLayout>
  )
}

function InviteLayout({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <AuthLayout
      title={title}
      description="Workspace invite"
      footer={
        <Link to="/" className="font-medium text-foreground hover:underline">
          Go to Lattice
        </Link>
      }
    >
      {children}
    </AuthLayout>
  )
}
