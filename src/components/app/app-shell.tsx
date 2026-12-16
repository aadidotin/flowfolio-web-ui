import { MenuIcon } from "lucide-react"
import type { ReactNode } from "react"
import { Outlet } from "react-router"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { TooltipProvider } from "@/components/ui/tooltip"
import { useIsMobile } from "@/hooks/use-media-query"
import { useUIStore } from "@/store/ui-store"
import { AppSidebar } from "./app-sidebar"
import { CommandPalette } from "./command-palette"
import { ConfirmDialogHost } from "./confirm-dialog-host"
import { CreateWorkspaceDialog } from "./create-workspace-dialog"
import { GlobalShortcuts } from "./global-shortcuts"
import { ShortcutsDialog } from "./shortcuts-dialog"

export function AppShell() {
  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-svh overflow-hidden bg-background">
        <AppSidebar />
        <main className="flex min-w-0 flex-1 flex-col">
          <Outlet />
        </main>
      </div>
      <CommandPalette />
      <CreateWorkspaceDialog />
      <ConfirmDialogHost />
      <ShortcutsDialog />
      <GlobalShortcuts />
    </TooltipProvider>
  )
}

/** Opens the sidebar drawer on small screens; renders nothing on desktop. */
export function MobileMenuButton({ className }: { className?: string }) {
  const isMobile = useIsMobile()
  const setOpen = useUIStore((s) => s.setMobileSidebarOpen)
  if (!isMobile) return null
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className={cn("-ml-1 text-muted-foreground", className)}
      aria-label="Open navigation"
      onClick={() => setOpen(true)}
    >
      <MenuIcon />
    </Button>
  )
}

/** Standard scrolling page used by every non-canvas route. */
export function Page({
  title,
  description,
  actions,
  children,
}: {
  title: string
  description?: string
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-13 shrink-0 items-center gap-2 border-b px-4 md:px-6">
        <MobileMenuButton />
        <h1 className="label-mono flex min-w-0 items-center gap-2 text-[11px] text-foreground">
          <span aria-hidden className="size-1.5 shrink-0 bg-primary" />
          <span className="truncate">{title}</span>
        </h1>
        <div className="ml-auto flex items-center gap-2">{actions}</div>
      </header>
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-8">
          <div className="mb-8 border-b pb-6">
            <h2 className="font-display text-3xl leading-none font-bold tracking-[0.02em] uppercase md:text-4xl">
              {title}
            </h2>
            {description && (
              <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
                {description}
              </p>
            )}
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}
