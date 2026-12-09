import type { ReactNode } from "react"
import { useNavigate } from "react-router"
import { toast } from "sonner"

import { Page } from "@/components/app/app-shell"
import { MOCK_USER } from "@/components/app/app-sidebar"
import { ThemeToggle } from "@/components/app/theme-toggle"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { clearHistory } from "@/store/history"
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

export function SettingsPage() {
  const navigate = useNavigate()
  const requestConfirm = useUIStore((s) => s.requestConfirm)
  const collapsed = useUIStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useUIStore((s) => s.toggleSidebar)
  const onboardingDismissed = useUIStore((s) => s.onboardingDismissed)
  const tipsDismissed = useUIStore((s) => s.canvasTipsDismissed)

  return (
    <Page title="Settings">
      <div className="mx-auto flex max-w-2xl flex-col gap-8">
        <section>
          <h2 className="text-sm font-medium text-muted-foreground">Profile</h2>
          <div className="mt-3 flex items-center gap-3 rounded-xl border bg-card p-4">
            <Avatar className="size-10">
              <AvatarFallback className="bg-primary/15 font-medium text-primary">
                {MOCK_USER.initials}
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="text-sm font-medium">{MOCK_USER.name}</div>
              <div className="text-sm text-muted-foreground">
                {MOCK_USER.email}
              </div>
            </div>
          </div>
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
              title="Local storage"
              description="This prototype stores everything in your browser. Nothing is sent to a server."
            >
              <span className="text-xs text-muted-foreground">
                Saved automatically
              </span>
            </Row>
            <Row
              title="Reset demo data"
              description="Replace all workspaces with the original sample content."
            >
              <Button
                variant="destructive"
                size="sm"
                onClick={() =>
                  requestConfirm({
                    title: "Reset demo data?",
                    description:
                      "All your workspaces will be replaced with the original sample content.",
                    confirmLabel: "Reset",
                    destructive: true,
                    onConfirm: () => {
                      useKnowledgeStore.getState().resetDemoData()
                      clearHistory()
                      navigate("/")
                      toast.success("Demo data restored")
                    },
                  })
                }
              >
                Reset
              </Button>
            </Row>
          </div>
        </section>
      </div>
    </Page>
  )
}
