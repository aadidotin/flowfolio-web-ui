import type { ReactNode } from "react"
import { toast } from "sonner"

import { Page } from "@/components/app/app-shell"
import { InlineEditable } from "@/components/app/inline-editable"
import { ThemeToggle } from "@/components/app/theme-toggle"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { authApi } from "@/features/auth/auth-api"
import { useAuthStore, useCurrentUser } from "@/features/auth/auth-store"
import { toCurrentUser } from "@/features/auth/user"
import { ApiError, isAbort } from "@/lib/api/errors"
import { useUIStore } from "@/store/ui-store"

function Row({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="text-sm font-medium">{title}</div>
        <div className="text-sm text-muted-foreground">{description}</div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

async function saveName(next: string, current: string) {
  const fullName = next.trim()
  if (!fullName || fullName === current) return
  try {
    const updated = await authApi.updateMe({ fullName })
    useAuthStore.getState().setUser(toCurrentUser(updated))
    toast.success("Name updated")
  } catch (error) {
    if (isAbort(error)) return
    toast.error("Couldn't update your name", {
      description:
        error instanceof ApiError
          ? (error.fieldErrors.full_name ?? error.message)
          : undefined,
    })
  }
}

export function SettingsPage() {
  const user = useCurrentUser()
  const collapsed = useUIStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useUIStore((s) => s.toggleSidebar)
  const onboardingDismissed = useUIStore((s) => s.onboardingDismissed)
  const tipsDismissed = useUIStore((s) => s.canvasTipsDismissed)

  return (
    <Page title="Settings">
      <div className="mx-auto flex max-w-2xl flex-col gap-8">
        <section>
          <h2 className="text-sm font-medium text-muted-foreground">Profile</h2>
          <div className="mt-3 flex items-center gap-3 rounded-md border bg-card/70 p-4">
            <Avatar className="size-10">
              <AvatarFallback className="bg-primary/15 font-medium text-primary">
                {user.initials}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <InlineEditable
                value={user.fullName}
                onCommit={(name) => void saveName(name, user.fullName)}
                ariaLabel="Your name"
                placeholder="Your name"
                maxLength={100}
                className="text-sm font-medium"
              />
              <div className="truncate text-sm text-muted-foreground">
                {user.email}
              </div>
            </div>
            <div className="hidden shrink-0 text-xs text-muted-foreground sm:block">
              Member since{" "}
              {new Date(user.createdAt).toLocaleDateString(undefined, {
                month: "long",
                year: "numeric",
              })}
            </div>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Click your name to change it.
          </p>
        </section>

        <section>
          <h2 className="text-sm font-medium text-muted-foreground">
            Appearance
          </h2>
          <div className="mt-1 divide-y">
            <Row
              title="Theme"
              description="Choose light, dark, or follow your system. Press D anywhere to toggle."
            >
              <ThemeToggle showLabels />
            </Row>
            <Row
              title="Compact sidebar"
              description="Show only icons in the navigation sidebar."
            >
              <Button
                variant="outline"
                size="sm"
                onClick={toggleSidebar}
                aria-pressed={collapsed}
              >
                {collapsed ? "On" : "Off"}
              </Button>
            </Row>
            <Row
              title="Getting started guide"
              description="Show the onboarding checklist on the dashboard."
            >
              <Button
                variant="outline"
                size="sm"
                disabled={!onboardingDismissed}
                onClick={() =>
                  useUIStore.setState({ onboardingDismissed: false })
                }
              >
                {onboardingDismissed ? "Show again" : "Visible"}
              </Button>
            </Row>
            <Row
              title="Map tips"
              description="Show the quick tips card on the map."
            >
              <Button
                variant="outline"
                size="sm"
                disabled={!tipsDismissed}
                onClick={() =>
                  useUIStore.setState({ canvasTipsDismissed: false })
                }
              >
                {tipsDismissed ? "Show again" : "Visible"}
              </Button>
            </Row>
            <Row
              title="Keyboard shortcuts"
              description="Every shortcut for the map, outline and notes."
            >
              <Button
                variant="outline"
                size="sm"
                onClick={() => useUIStore.getState().setShortcutsOpen(true)}
              >
                View
              </Button>
            </Row>
          </div>
        </section>

        <section>
          <h2 className="text-sm font-medium text-muted-foreground">Data</h2>
          <div className="mt-1 divide-y">
            <Row
              title="Where your work is saved"
              description="Everything is saved to your account, so it's there on any device you sign in on. Changes made offline are kept in this browser and sent when you're back online."
            >
              <span className="text-xs text-muted-foreground">
                Saved automatically
              </span>
            </Row>
          </div>
        </section>
      </div>
    </Page>
  )
}
