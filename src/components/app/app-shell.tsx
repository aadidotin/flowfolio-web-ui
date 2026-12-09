import { MenuIcon } from "lucide-react"
import type { ReactNode } from "react"
import { Outlet } from "react-router"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Toaster } from "@/components/ui/sonner"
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
      <Toaster position="bottom-right" />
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
      <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4 md:px-6">
        <MobileMenuButton />
        <h1 className="truncate text-sm font-medium">{title}</h1>
        <div className="ml-auto flex items-center gap-2">{actions}</div>
      </header>
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-8">
          {description && (
            <p className="mb-6 text-sm text-muted-foreground">{description}</p>
          )}
          {children}
        </div>
      </div>
    </div>
  )
}
