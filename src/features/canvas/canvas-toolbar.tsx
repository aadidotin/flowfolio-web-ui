import { Panel, useReactFlow, useViewport } from "@xyflow/react"
import {
  LayoutGridIcon,
  Link2Icon,
  Link2OffIcon,
  MapIcon,
  MaximizeIcon,
  MinusIcon,
  PlusIcon,
  SquarePlusIcon,
  Undo2Icon,
} from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "cn"

import { Separator } from "@/components/ui/separator"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useCanvasStore } from "@/store/canvas-store"
import { useUIStore } from "@/store/ui-store"

export const MIN_ZOOM = 0.15
export const MAX_ZOOM = 2

function ToolButton({
  label,
  shortcut,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string
  shortcut?: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          aria-pressed={active}
          disabled={disabled}
          onClick={onClick}
          className={cn(
            "flex size-8 items-center justify-center rounded-[7px] text-foreground/70 transition-colors hover:bg-foreground/[0.07] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-4",
            active &&
              "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
          )}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">
        {label}
        {shortcut && <span className="ml-1.5 opacity-60">{shortcut}</span>}
      </TooltipContent>
    </Tooltip>
  )
}

export function CanvasToolbar({
  onFitView,
  onAddTopic,
  onTidy,
}: {
  onFitView: () => void
  /** Left out in a view-only workspace, with the button. */
  onAddTopic?: () => void
  onTidy?: () => void
}) {
  const { zoomIn, zoomOut, zoomTo, setViewport } = useReactFlow()
  const { zoom } = useViewport()
  const showMinimap = useUIStore((s) => s.showMinimap)
  const toggleMinimap = useUIStore((s) => s.toggleMinimap)
  const showRelationships = useUIStore((s) => s.showRelationships)
  const toggleRelationships = useUIStore((s) => s.toggleRelationships)
  const previousViewport = useCanvasStore((s) => s.previousViewport)
  const setPreviousViewport = useCanvasStore((s) => s.setPreviousViewport)

  return (
    <Panel position="bottom-left" className="m-3!">
      <div
        role="toolbar"
        aria-label="Canvas controls"
        className="glass flex items-center gap-0.5 rounded-xl p-1.5"
      >
        {onAddTopic && (
          <ToolButton label="Add topic" shortcut="N" onClick={onAddTopic}>
            <SquarePlusIcon />
          </ToolButton>
        )}
        {onTidy && (
          <ToolButton label="Tidy layout" onClick={onTidy}>
            <LayoutGridIcon />
          </ToolButton>
        )}
        {(onAddTopic || onTidy) && (
          <Separator orientation="vertical" className="mx-0.5 h-4!" />
        )}
        <ToolButton
          label="Zoom out"
          shortcut="−"
          disabled={zoom <= MIN_ZOOM + 0.001}
          onClick={() => zoomOut({ duration: 200 })}
        >
          <MinusIcon />
        </ToolButton>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => zoomTo(1, { duration: 200 })}
              className="h-8 w-12 rounded-[7px] font-mono text-[11px] text-muted-foreground tabular-nums transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
              aria-label={`Zoom ${Math.round(zoom * 100)}%. Reset to 100%`}
            >
              {Math.round(zoom * 100)}%
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">Reset to 100%</TooltipContent>
        </Tooltip>
        <ToolButton
          label="Zoom in"
          shortcut="+"
          disabled={zoom >= MAX_ZOOM - 0.001}
          onClick={() => zoomIn({ duration: 200 })}
        >
          <PlusIcon />
        </ToolButton>
        <Separator orientation="vertical" className="mx-0.5 h-4!" />
        <ToolButton label="Fit to screen" shortcut="⇧1" onClick={onFitView}>
          <MaximizeIcon />
        </ToolButton>
        <ToolButton
          label="Back to previous position"
          disabled={!previousViewport}
          onClick={() => {
            if (!previousViewport) return
            setViewport(previousViewport, { duration: 300 })
            setPreviousViewport(null)
          }}
        >
          <Undo2Icon />
        </ToolButton>
        <ToolButton
          label={showRelationships ? "Hide connections" : "Show connections"}
          active={showRelationships}
          onClick={toggleRelationships}
        >
          {showRelationships ? <Link2Icon /> : <Link2OffIcon />}
        </ToolButton>
        <ToolButton
          label={showMinimap ? "Hide minimap" : "Show minimap"}
          active={showMinimap}
          onClick={toggleMinimap}
        >
          <MapIcon />
        </ToolButton>
      </div>
    </Panel>
  )
}
