import {
  ArrowRightIcon,
  FileTextIcon,
  LayoutGridIcon,
  Link2Icon,
  MousePointerClickIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  XIcon,
} from "lucide-react"
import { useEffect, type ReactNode } from "react"
import { Link } from "react-router"

import { MobileMenuButton } from "@/components/app/app-shell"
import { MOD_KEY } from "@/components/app/app-sidebar"
import { EmptyState } from "@/components/app/empty-state"
import { TemplateGrid } from "@/components/app/template-grid"
import { WorkspaceCard } from "@/components/app/workspace-card"
import { WorkspaceListError } from "@/components/app/workspace-list-error"
import { WorkspaceIcon } from "@/components/app/workspace-icon"
import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import { useCurrentUser } from "@/features/auth/auth-store"
import { timeAgo, useNow } from "@/lib/time"
import { loadWorkspaceList, useWorkspaceListStatus } from "@/data/loaders"
import { NO_FILTERS, useSearch } from "@/data/search"
import { useWorkspaceList } from "@/store/selectors"
import { useUIStore } from "@/store/ui-store"
import { SharedMark } from "@/components/app/shared-mark"
import { isShared } from "@/store/permissions"

function greeting() {
  const h = new Date().getHours()
  if (h < 12) return "Good morning"
  if (h < 18) return "Good afternoon"
  return "Good evening"
}

function Section({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function DashboardPage() {
  const user = useCurrentUser()
  const { active, recent, starred } = useWorkspaceList()
  const recentTopics = useSearch("", NO_FILTERS, 6).topics
  const listState = useWorkspaceListStatus((s) => s.state)

  // Another device may have changed things since the list was loaded.
  useEffect(() => {
    if (useWorkspaceListStatus.getState().state === "ready")
      void loadWorkspaceList()
  }, [])
  const openCreate = useUIStore((s) => s.openCreateWorkspace)
  const setCommandOpen = useUIStore((s) => s.setCommandOpen)
  const onboardingDismissed = useUIStore((s) => s.onboardingDismissed)
  const dismissOnboarding = useUIStore((s) => s.dismissOnboarding)
  const now = useNow()

  const recentWorkspaces = (recent.length ? recent : active).slice(0, 3)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4 md:hidden">
        <MobileMenuButton />
        <span className="text-sm font-medium">Dashboard</span>
      </header>
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-8 md:px-8 md:py-12">
          {/* Welcome */}
          <div className="flex flex-col gap-5">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">
                {greeting()}, {user.firstName}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Think visually. Organize hierarchically. Connect freely.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                onClick={() => setCommandOpen(true)}
                className="flex h-10 flex-1 items-center gap-2.5 rounded-lg border bg-card px-3 text-sm text-muted-foreground shadow-xs transition-colors hover:border-foreground/15 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:max-w-md"
              >
                <SearchIcon className="size-4" />
                <span className="flex-1 text-left">
                  Search workspaces, topics and notes…
                </span>
                <Kbd>{MOD_KEY} K</Kbd>
              </button>
              <Button
                size="lg"
                className="h-10 px-4"
                onClick={() => openCreate()}
              >
                <PlusIcon /> New workspace
              </Button>
            </div>
          </div>

          {!onboardingDismissed && <Onboarding onDismiss={dismissOnboarding} />}

          <Section
            title="Recent workspaces"
            action={
              <Button
                variant="ghost"
                size="sm"
                asChild
                className="text-muted-foreground"
              >
                <Link to="/workspaces">
                  View all <ArrowRightIcon />
                </Link>
              </Button>
            }
          >
            {listState === "loading" || listState === "idle" ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    aria-hidden
                    className="h-52 animate-pulse rounded-xl border bg-muted/50"
                  />
                ))}
              </div>
            ) : listState === "error" ? (
              <WorkspaceListError />
            ) : recentWorkspaces.length === 0 ? (
              <EmptyState
                icon={LayoutGridIcon}
                title="No workspaces yet"
                description="Create your first workspace from scratch or start from a template."
                action={
                  <Button onClick={() => openCreate()}>
                    <PlusIcon /> New workspace
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {recentWorkspaces.map((w) => (
                  <WorkspaceCard key={w.id} workspace={w} />
                ))}
              </div>
            )}
          </Section>

          <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
            <Section title="Starred">
              {starred.length === 0 ? (
                <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                  Star workspaces to keep them close at hand.
                </p>
              ) : (
                <ul className="divide-y rounded-lg border bg-card">
                  {starred.slice(0, 5).map((w) => (
                    <li key={w.id}>
                      <Link
                        to={`/w/${w.id}`}
                        className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                      >
                        <WorkspaceIcon icon={w.icon} color={w.color} />
                        <span className="min-w-0 flex-1 truncate text-sm">
                          {w.name}
                        </span>
                        {isShared(w) && <SharedMark />}
                        <StarIcon className="size-3.5 fill-amber-400 text-amber-400" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title="Recently modified topics">
              {recentTopics.length === 0 ? (
                <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                  Topics you edit will show up here.
                </p>
              ) : (
                <ul className="divide-y rounded-lg border bg-card">
                  {recentTopics.map(({ topic, workspace }) => (
                    <li key={topic.id}>
                      <Link
                        to={`/w/${workspace.id}?topic=${topic.id}`}
                        className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                      >
                        <span className="flex size-6 items-center justify-center rounded-md bg-muted text-xs">
                          {topic.icon ?? (
                            <FileTextIcon className="size-3.5 text-muted-foreground" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm">
                            {topic.title}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {workspace.name}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {timeAgo(topic.updatedAt, now)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>

          <Section
            title="Start from a template"
            action={
              <Button
                variant="ghost"
                size="sm"
                asChild
                className="text-muted-foreground"
              >
                <Link to="/templates">
                  All templates <ArrowRightIcon />
                </Link>
              </Button>
            }
          >
            <TemplateGrid
              limit={4}
              showPreview={false}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            />
          </Section>
        </div>
      </div>
    </div>
  )
}

function Onboarding({ onDismiss }: { onDismiss: () => void }) {
  const steps = [
    {
      icon: LayoutGridIcon,
      title: "Create a workspace",
      text: "Each workspace is an independent collection of knowledge.",
    },
    {
      icon: MousePointerClickIcon,
      title: "Add topics on the map",
      text: "Topics are cards. Nest them to build a hierarchy.",
    },
    {
      icon: Link2Icon,
      title: "Connect ideas freely",
      text: "Link any two topics, across branches, with labelled relationships.",
    },
  ]
  return (
    <div className="relative rounded-xl border bg-gradient-to-br from-primary/[0.06] to-transparent p-5">
      <Button
        variant="ghost"
        size="icon-xs"
        className="absolute top-3 right-3 text-muted-foreground"
        aria-label="Dismiss getting started"
        onClick={onDismiss}
      >
        <XIcon />
      </Button>
      <h2 className="text-sm font-medium">Getting started</h2>
      <ol className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {steps.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="flex gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-background text-muted-foreground">
              <Icon className="size-4" />
            </span>
            <span>
              <span className="block text-sm font-medium">
                {i + 1}. {title}
              </span>
              <span className="block text-xs text-muted-foreground">
                {text}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
