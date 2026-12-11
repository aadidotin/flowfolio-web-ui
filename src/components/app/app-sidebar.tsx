import {
  ArchiveIcon,
  ChevronsUpDownIcon,
  LayoutDashboardIcon,
  LayoutGridIcon,
  LayoutTemplateIcon,
  LogOutIcon,
  MoreHorizontalIcon,
  PanelLeftIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  StarIcon,
  UsersIcon,
  WaypointsIcon,
  type LucideIcon,
} from "lucide-react"
import type { ReactNode } from "react"
import { NavLink, useMatch, useNavigate } from "react-router"
import { cn } from "cn"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Kbd } from "@/components/ui/kbd"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { Workspace } from "@/domain/types"
import { useIsMobile } from "@/hooks/use-media-query"
import { useOnlineStatus } from "@/hooks/use-online-status"
import { useCurrentUser } from "@/features/auth/auth-store"
import { endSession, signOut } from "@/features/auth/session"
import { useWorkspaceList } from "@/store/selectors"
import { useUIStore } from "@/store/ui-store"
import { ThemeToggle } from "./theme-toggle"
import { WorkspaceActionsMenu } from "./workspace-actions-menu"
import { WorkspaceIcon } from "./workspace-icon"
import { SharedMark } from "./shared-mark"
import { isShared } from "@/store/permissions"

const NAV: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboardIcon, end: true },
  { to: "/workspaces", label: "My Workspaces", icon: LayoutGridIcon },
  { to: "/shared", label: "Shared with me", icon: UsersIcon },
  { to: "/starred", label: "Starred", icon: StarIcon },
  { to: "/templates", label: "Templates", icon: LayoutTemplateIcon },
  { to: "/archived", label: "Archived", icon: ArchiveIcon },
]

export const isMac =
  typeof navigator !== "undefined" &&
  /mac|iphone|ipad/i.test(navigator.userAgent)
export const MOD_KEY = isMac ? "⌘" : "Ctrl"

function SidebarTooltip({
  label,
  enabled,
  children,
}: {
  label: string
  enabled: boolean
  children: ReactNode
}) {
  if (!enabled) return <>{children}</>
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  )
}

const itemClass =
  "group/item flex h-8 items-center gap-2.5 rounded-md px-2 text-sm text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"

export function AppSidebar() {
  const isMobile = useIsMobile()
  const collapsedPref = useUIStore((s) => s.sidebarCollapsed)
  const mobileOpen = useUIStore((s) => s.mobileSidebarOpen)
  const setMobileOpen = useUIStore((s) => s.setMobileSidebarOpen)
  const toggleSidebar = useUIStore((s) => s.toggleSidebar)
  const openCreate = useUIStore((s) => s.openCreateWorkspace)
  const setCommandOpen = useUIStore((s) => s.setCommandOpen)
  const { recent, starred } = useWorkspaceList()

  // On mobile the sidebar is an overlay drawer and always shows labels.
  const collapsed = !isMobile && collapsedPref
  const closeOnMobile = () => isMobile && setMobileOpen(false)

  return (
    <>
      {isMobile && mobileOpen && (
        <div
          className="fixed inset-0 z-40 animate-in bg-black/30 backdrop-blur-[1px] fade-in-0"
          onClick={() => setMobileOpen(false)}
          aria-hidden
        />
      )}
      <aside
        aria-label="Main navigation"
        data-collapsed={collapsed}
        className={cn(
          "flex h-svh shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground transition-[width,transform] duration-200 ease-out",
          collapsed ? "w-14" : "w-60",
          isMobile && "fixed inset-y-0 left-0 z-50 shadow-xl",
          isMobile && !mobileOpen && "-translate-x-full shadow-none"
        )}
      >
        {/* Brand */}
        <div
          className={cn(
            "flex h-12 items-center gap-2 px-3",
            collapsed && "justify-center px-0"
          )}
        >
          {!collapsed && (
            <NavLink
              to="/"
              onClick={closeOnMobile}
              className="flex min-w-0 flex-1 items-center gap-2"
            >
              <span className="flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <WaypointsIcon className="size-3.5" />
              </span>
              <span className="truncate text-sm font-semibold tracking-tight">
                Lattice
              </span>
            </NavLink>
          )}
          <SidebarTooltip label="Expand sidebar" enabled={collapsed}>
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() =>
                isMobile ? setMobileOpen(false) : toggleSidebar()
              }
            >
              <PanelLeftIcon />
            </Button>
          </SidebarTooltip>
        </div>

        {/* Primary actions */}
        <div
          className={cn(
            "flex flex-col gap-1 px-2 pb-2",
            collapsed && "items-center"
          )}
        >
          <SidebarTooltip label="New workspace" enabled={collapsed}>
            <Button
              size={collapsed ? "icon-sm" : "sm"}
              className={cn(!collapsed && "w-full justify-start")}
              onClick={() => {
                closeOnMobile()
                openCreate()
              }}
              aria-label="New workspace"
            >
              <PlusIcon />
              {!collapsed && "New workspace"}
            </Button>
          </SidebarTooltip>
          <SidebarTooltip label={`Search (${MOD_KEY}K)`} enabled={collapsed}>
            <button
              onClick={() => {
                closeOnMobile()
                setCommandOpen(true)
              }}
              className={cn(
                itemClass,
                collapsed ? "size-8 justify-center px-0" : "w-full"
              )}
              aria-label="Search"
            >
              <SearchIcon className="size-4 shrink-0" />
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">Search</span>
                  <Kbd>{MOD_KEY} K</Kbd>
                </>
              )}
            </button>
          </SidebarTooltip>
        </div>

        <nav
          className={cn(
            "flex flex-col gap-0.5 px-2",
            collapsed && "items-center"
          )}
        >
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <SidebarTooltip key={to} label={label} enabled={collapsed}>
              <SidebarLink
                to={to}
                end={end}
                collapsed={collapsed}
                onClick={closeOnMobile}
              >
                <Icon className="size-4 shrink-0" />
                {!collapsed && <span className="truncate">{label}</span>}
              </SidebarLink>
            </SidebarTooltip>
          ))}
        </nav>

        {/* Workspace shortcuts */}
        <div className="mt-4 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2">
          {!collapsed && (
            <>
              <WorkspaceSection
                title="Starred"
                items={starred.slice(0, 6)}
                empty="Star a workspace to pin it here."
                onNavigate={closeOnMobile}
              />
              <WorkspaceSection
                title="Recent"
                items={recent.slice(0, 5)}
                empty="Workspaces you open appear here."
                onNavigate={closeOnMobile}
              />
            </>
          )}
        </div>

        {/* Footer */}
        <div
          className={cn(
            "flex flex-col gap-0.5 border-t p-2",
            collapsed && "items-center"
          )}
        >
          <SidebarTooltip label="Settings" enabled={collapsed}>
            <SidebarLink
              to="/settings"
              collapsed={collapsed}
              onClick={closeOnMobile}
            >
              <SettingsIcon className="size-4 shrink-0" />
              {!collapsed && "Settings"}
            </SidebarLink>
          </SidebarTooltip>
          <UserMenu collapsed={collapsed} />
        </div>
      </aside>
    </>
  )
}

/**
 * Link with active styling. Computes the active state itself (rather than
 * NavLink's function className) so it can sit inside Radix `asChild` slots.
 */
function SidebarLink({
  to,
  end = false,
  collapsed = false,
  className,
  onClick,
  children,
  ...props
}: {
  to: string
  end?: boolean
  collapsed?: boolean
  className?: string
  onClick?: () => void
  children: ReactNode
}) {
  const isActive = !!useMatch({ path: to, end })
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        itemClass,
        collapsed && "size-8 justify-center px-0",
        isActive && "bg-sidebar-accent font-medium text-sidebar-foreground",
        className
      )}
      {...props}
    >
      {children}
    </NavLink>
  )
}

function WorkspaceSection({
  title,
  items,
  empty,
  onNavigate,
}: {
  title: string
  items: Workspace[]
  empty: string
  onNavigate: () => void
}) {
  return (
    <section aria-label={title}>
      <h2 className="mb-1 px-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {title}
      </h2>
      {items.length === 0 ? (
        <p className="px-2 text-xs text-muted-foreground/80">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {items.map((w) => (
            <li key={w.id} className="group/ws relative">
              <SidebarLink
                to={`/w/${w.id}`}
                onClick={onNavigate}
                className="pr-8"
              >
                <WorkspaceIcon icon={w.icon} color={w.color} size="xs" />
                <span className="truncate">{w.name}</span>
                {isShared(w) && <SharedMark className="size-3" />}
              </SidebarLink>
              <WorkspaceActionsMenu workspace={w} align="start">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Actions for ${w.name}`}
                  className="absolute top-1 right-1 text-muted-foreground opacity-0 group-hover/ws:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100"
                >
                  <MoreHorizontalIcon />
                </Button>
              </WorkspaceActionsMenu>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function UserMenu({ collapsed }: { collapsed: boolean }) {
  const navigate = useNavigate()
  const requestConfirm = useUIStore((s) => s.requestConfirm)
  const user = useCurrentUser()
  const online = useOnlineStatus()
  const status = online ? "Online" : "Offline"

  // RequireAuth redirects to /login once the session is cleared.
  async function handleSignOut() {
    try {
      await signOut()
    } catch {
      // A before-sign-out hook failed: some changes couldn't be sent.
      requestConfirm({
        title: "Sign out with unsaved changes?",
        description:
          "Some recent changes couldn't be saved. They will be lost if you sign out now.",
        confirmLabel: "Sign out anyway",
        destructive: true,
        onConfirm: () => void endSession("user"),
      })
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className={cn(
            itemClass,
            "h-10",
            collapsed ? "size-10 justify-center px-0" : "w-full"
          )}
          aria-label={`Account menu (${status.toLowerCase()})`}
        >
          {/* Ring: the browser's network status (green online, red offline). */}
          <Avatar
            title={status}
            className={cn(
              "size-6 ring-2 ring-offset-2 ring-offset-sidebar transition-[box-shadow] duration-300",
              online ? "ring-emerald-500" : "ring-red-500"
            )}
          >
            <AvatarFallback className="bg-primary/15 text-[10px] font-medium text-primary">
              {user.initials}
            </AvatarFallback>
          </Avatar>
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1 text-left">
                <span className="block truncate text-sm font-medium text-sidebar-foreground">
                  {user.fullName}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {user.email}
                </span>
              </span>
              <ChevronsUpDownIcon className="size-3.5 text-muted-foreground" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={collapsed ? "right" : "top"}
        align="start"
        className="w-56"
      >
        <DropdownMenuLabel className="font-normal">
          <div className="truncate text-sm font-medium text-foreground">
            {user.fullName}
          </div>
          <div className="truncate text-xs text-muted-foreground">
            {user.email}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              aria-hidden
              className={cn(
                "size-2 rounded-full",
                online ? "bg-emerald-500" : "bg-red-500"
              )}
            />
            {status}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <div className="px-1.5 py-1">
          <ThemeToggle className="w-full" />
        </div>
        <DropdownMenuItem onSelect={() => navigate("/settings")}>
          <SettingsIcon /> Settings
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void handleSignOut()}>
          <LogOutIcon /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
