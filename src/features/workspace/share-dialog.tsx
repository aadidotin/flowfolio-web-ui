import {
  CopyIcon,
  Loader2Icon,
  MailIcon,
  MoreHorizontalIcon,
  Share2Icon,
  UserMinusIcon,
  XIcon,
} from "lucide-react"
import { useEffect, useState, type FormEvent } from "react"
import { toast } from "sonner"

import { useWorkspaceActions } from "@/components/app/workspace-actions-menu"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { memberColor } from "@/domain/colors"
import type { Role, Workspace } from "@/domain/types"
import { EMAIL_PATTERN } from "@/features/auth/auth-layout"
import { useCurrentUser } from "@/features/auth/auth-store"
import {
  cancelInvite,
  changeRole,
  inviteMember,
  removeMember,
  resendInvite,
} from "@/features/members/members-api"
import {
  inviteLinks,
  loadMembers,
  refreshMembers,
  useMembers,
} from "@/features/members/members-store"
import { ApiError } from "@/lib/api/errors"
import type { InviteRead, MemberRead } from "@/lib/api/types"
import { isShared } from "@/store/permissions"

type MemberRole = Exclude<Role, "owner">

const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  editor: "Can edit",
  viewer: "Can view",
}

const SELECT =
  "h-8 rounded-lg border border-input bg-transparent px-2 text-sm dark:bg-input/30 disabled:opacity-50"

/** "18 Dec" */
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  })

/** What to tell the owner when an invite is refused. */
function inviteError(error: unknown, limit: number): string {
  if (!(error instanceof ApiError)) return "Couldn't send the invite."
  if (error.code === "workspace_full")
    return `This workspace is full (${limit} of ${limit}).`
  if (error.code === "already_member") return "This person is already a member."
  if (error.status === 429)
    return "You've sent a lot of invites today. Try again later."
  return error.fieldErrors.email ?? error.message
}

async function copyLink(url: string) {
  try {
    await navigator.clipboard.writeText(url)
    toast.success("Invite link copied")
  } catch {
    toast.error("Couldn't copy the link", { description: url })
  }
}

/** Who has access to a workspace; the owner invites and manages them. */
export function ShareDialog({ workspace }: { workspace: Workspace }) {
  const [open, setOpen] = useState(false)
  const actions = useWorkspaceActions(workspace)
  const isOwner = !isShared(workspace)

  useEffect(() => {
    if (open) void loadMembers(workspace.id)
  }, [open, workspace.id])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" aria-label="Share">
          <Share2Icon /> <span className="hidden sm:inline">Share</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="gap-5 sm:max-w-lg">
        <ShareBody
          workspace={workspace}
          isOwner={isOwner}
          onLeave={() => {
            setOpen(false)
            actions.leave()
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function ShareBody({
  workspace,
  isOwner,
  onLeave,
}: {
  workspace: Workspace
  isOwner: boolean
  onLeave: () => void
}) {
  const { members, invites, limit, status } = useMembers(workspace.id)
  const taken = members.length + invites.length
  const full = taken >= limit

  return (
    <>
      <DialogHeader>
        <div className="flex items-baseline justify-between gap-3 pr-6">
          <DialogTitle className="truncate">
            Share “{workspace.name}”
          </DialogTitle>
          {status === "ready" && (
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {taken} of {limit} members
            </span>
          )}
        </div>
        <DialogDescription>
          {isOwner
            ? `Up to ${limit} people, you included. Invites expire after a week.`
            : `Shared by ${workspace.owner?.fullName ?? "the owner"}. Only they can invite people or change access.`}
        </DialogDescription>
      </DialogHeader>

      {isOwner && (
        <InviteForm workspace={workspace} full={full} limit={limit} />
      )}

      {status === "error" && members.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Couldn't load the members.{" "}
          <button
            type="button"
            className="font-medium text-foreground underline underline-offset-4"
            onClick={() => void loadMembers(workspace.id)}
          >
            Try again
          </button>
        </p>
      ) : status === "loading" && members.length === 0 ? (
        <div className="flex justify-center py-4">
          <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <ul className="-mx-2 flex flex-col" aria-label="People with access">
          {members.map((m) => (
            <MemberRow
              key={m.user_id}
              workspace={workspace}
              member={m}
              manage={isOwner && m.role !== "owner"}
            />
          ))}
          {invites.map((i) => (
            <InviteRow key={i.id} workspace={workspace} invite={i} />
          ))}
        </ul>
      )}

      {!isOwner && (
        <div className="flex justify-end border-t pt-4">
          <Button variant="outline" size="sm" onClick={onLeave}>
            Leave workspace
          </Button>
        </div>
      )}
    </>
  )
}

function InviteForm({
  workspace,
  full,
  limit,
}: {
  workspace: Workspace
  full: boolean
  limit: number
}) {
  const [email, setEmail] = useState("")
  const [role, setRole] = useState<MemberRole>("editor")
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const address = email.trim()
    if (!EMAIL_PATTERN.test(address)) {
      setError("Enter an email address, like name@example.com.")
      return
    }
    setSending(true)
    setError(null)
    try {
      const created = await inviteMember(workspace.id, address, role)
      inviteLinks.set(created.invite.id, created.invite_url)
      setEmail("")
      if (created.invite.email_status === "failed")
        toast.warning(`Couldn't email ${address}`, {
          description: "Copy the invite link and send it yourself.",
        })
      else toast.success(`Invited ${address}`)
      await refreshMembers(workspace.id)
    } catch (err) {
      setError(inviteError(err, limit))
    } finally {
      setSending(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2" noValidate>
      <div className="flex gap-2">
        <Input
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            setError(null)
          }}
          placeholder="name@example.com"
          aria-label="Invite by email"
          aria-invalid={error ? true : undefined}
          disabled={full || sending}
          className="h-8 min-w-0 flex-1"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as MemberRole)}
          aria-label="Role for the invite"
          disabled={full || sending}
          className={SELECT}
        >
          <option value="editor">Can edit</option>
          <option value="viewer">Can view</option>
        </select>
        <Button type="submit" size="sm" disabled={full || sending}>
          {sending && <Loader2Icon className="animate-spin" />}
          Invite
        </Button>
      </div>
      {full ? (
        <p className="text-xs text-muted-foreground">
          This workspace is full ({limit} of {limit}). Remove someone or cancel
          an invite to add another person.
        </p>
      ) : (
        error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )
      )}
    </form>
  )
}

function MemberRow({
  workspace,
  member,
  manage,
}: {
  workspace: Workspace
  member: MemberRead
  manage: boolean
}) {
  const me = useCurrentUser()
  const [busy, setBusy] = useState(false)
  const name = member.full_name || member.email

  const run = async (fn: () => Promise<unknown>, failed: string) => {
    setBusy(true)
    try {
      await fn()
      await refreshMembers(workspace.id)
    } catch (error) {
      toast.error(failed, {
        description: error instanceof Error ? error.message : undefined,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="flex min-h-11 items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-muted/50">
      <span
        aria-hidden
        className="size-2.5 shrink-0 rounded-full"
        style={{ background: memberColor(member.color) }}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {name}
          {member.user_id === me.id && (
            <span className="font-normal text-muted-foreground"> (you)</span>
          )}
        </p>
        <p className="truncate text-xs text-muted-foreground">{member.email}</p>
      </div>
      {manage ? (
        <>
          <select
            value={member.role}
            onChange={(e) =>
              void run(
                () =>
                  changeRole(
                    workspace.id,
                    member.user_id,
                    e.target.value as MemberRole
                  ),
                `Couldn't change ${name}'s access`
              )
            }
            aria-label={`Role for ${name}`}
            disabled={busy}
            className={SELECT}
          >
            <option value="editor">Can edit</option>
            <option value="viewer">Can view</option>
          </select>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`More options for ${name}`}
                disabled={busy}
                className="text-muted-foreground"
              >
                <MoreHorizontalIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                variant="destructive"
                onSelect={() =>
                  void run(
                    () => removeMember(workspace.id, member.user_id),
                    `Couldn't remove ${name}`
                  )
                }
              >
                <UserMinusIcon /> Remove from workspace
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      ) : (
        <span className="shrink-0 text-xs text-muted-foreground">
          {ROLE_LABEL[member.role]}
        </span>
      )}
    </li>
  )
}

function InviteRow({
  workspace,
  invite,
}: {
  workspace: Workspace
  invite: InviteRead
}) {
  const [busy, setBusy] = useState(false)
  const link = inviteLinks.get(invite.id)

  const resend = async () => {
    setBusy(true)
    try {
      const again = await resendInvite(workspace.id, invite.id)
      inviteLinks.delete(invite.id)
      inviteLinks.set(again.invite.id, again.invite_url)
      if (again.invite.email_status === "failed")
        toast.warning(`Couldn't email ${invite.email}`, {
          description: "Copy the invite link and send it yourself.",
        })
      else toast.success(`Sent the invite to ${invite.email} again`)
      await refreshMembers(workspace.id)
    } catch (error) {
      toast.error("Couldn't resend the invite", {
        description:
          error instanceof ApiError && error.status === 429
            ? "You've sent a lot of invites today. Try again later."
            : error instanceof Error
              ? error.message
              : undefined,
      })
    } finally {
      setBusy(false)
    }
  }

  const cancel = async () => {
    setBusy(true)
    try {
      await cancelInvite(workspace.id, invite.id)
      inviteLinks.delete(invite.id)
      await refreshMembers(workspace.id)
    } catch (error) {
      toast.error("Couldn't cancel the invite", {
        description: error instanceof Error ? error.message : undefined,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="flex flex-col gap-1 rounded-lg px-2 py-1.5 hover:bg-muted/50">
      <div className="flex min-h-8 items-center gap-3">
        <MailIcon
          aria-hidden
          className="size-3.5 shrink-0 text-muted-foreground"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">{invite.email}</p>
          <p className="text-xs text-muted-foreground">
            {ROLE_LABEL[invite.role]} · Invited · expires{" "}
            {shortDate(invite.expires_at)}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => void resend()}
        >
          Resend
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Cancel invite to ${invite.email}`}
          title="Cancel invite"
          disabled={busy}
          onClick={() => void cancel()}
          className="text-muted-foreground"
        >
          <XIcon />
        </Button>
      </div>
      {(link || invite.email_status === "failed") && (
        <p className="flex flex-wrap items-center gap-x-2 pl-6.5 text-xs text-muted-foreground">
          {invite.email_status === "failed" && (
            <span className="text-destructive">Couldn't send the email.</span>
          )}
          {link ? (
            <button
              type="button"
              onClick={() => void copyLink(link)}
              className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline"
            >
              <CopyIcon className="size-3" /> Copy invite link
            </button>
          ) : (
            <span>Resend it to get a new link.</span>
          )}
        </p>
      )}
    </li>
  )
}
