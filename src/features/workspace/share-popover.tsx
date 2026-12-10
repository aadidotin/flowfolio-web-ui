import {
  CheckIcon,
  CopyIcon,
  GlobeIcon,
  LockIcon,
  Share2Icon,
} from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import type { Workspace } from "@/domain/types"
import { useCurrentUser } from "@/features/auth/auth-store"

/** UI-only sharing panel. No link is actually created. */
export function SharePopover({ workspace }: { workspace: Workspace }) {
  const user = useCurrentUser()
  const [access, setAccess] = useState<"restricted" | "link">("restricted")
  const [copied, setCopied] = useState(false)
  const [email, setEmail] = useState("")
  const url = `https://lattice.app/s/${workspace.id.replace("ws_", "")}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      /* clipboard may be unavailable; still show feedback */
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline">
          <Share2Icon /> <span className="hidden sm:inline">Share</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-4">
        <div>
          <h3 className="text-sm font-medium">Share “{workspace.name}”</h3>
          <p className="text-xs text-muted-foreground">
            Sharing is a preview in this prototype.
          </p>
        </div>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!email.trim()) return
            toast(`Invite to ${email.trim()} is not sent in this prototype`)
            setEmail("")
          }}
        >
          <Input
            type="email"
            placeholder="Invite by email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-label="Invite by email"
          />
          <Button type="submit" size="default">
            Invite
          </Button>
        </form>

        <div className="flex items-center gap-2.5">
          <Avatar className="size-7">
            <AvatarFallback className="bg-primary/15 text-[10px] font-medium text-primary">
              {user.initials}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm">{user.fullName} (you)</div>
            <div className="truncate text-xs text-muted-foreground">
              {user.email}
            </div>
          </div>
          <span className="text-xs text-muted-foreground">Owner</span>
        </div>

        <div className="flex flex-col gap-2 border-t pt-3">
          <label className="flex items-center gap-2.5 text-sm">
            <span className="flex size-7 items-center justify-center rounded-md bg-muted text-muted-foreground">
              {access === "link" ? (
                <GlobeIcon className="size-3.5" />
              ) : (
                <LockIcon className="size-3.5" />
              )}
            </span>
            <select
              value={access}
              onChange={(e) =>
                setAccess(e.target.value as "restricted" | "link")
              }
              className="flex-1 rounded-md bg-transparent py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              aria-label="General access"
            >
              <option value="restricted">Only people invited</option>
              <option value="link">Anyone with the link can view</option>
            </select>
          </label>
          <div className="flex gap-2">
            <Input
              readOnly
              value={url}
              className="text-xs text-muted-foreground"
              aria-label="Share link"
            />
            <Button
              variant="secondary"
              size="icon"
              onClick={copy}
              aria-label="Copy link"
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
