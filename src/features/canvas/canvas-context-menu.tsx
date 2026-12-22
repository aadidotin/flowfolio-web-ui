import { useReactFlow } from "@xyflow/react"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  ClipboardPasteIcon,
  CopyIcon,
  CopyPlusIcon,
  CornerDownRightIcon,
  FolderInputIcon,
  LayoutGridIcon,
  LockIcon,
  LockOpenIcon,
  Link2Icon,
  MaximizeIcon,
  PaletteIcon,
  PencilIcon,
  PlusIcon,
  PanelRightIcon,
  SearchIcon,
  ArrowRightLeftIcon,
  SplineIcon,
  MoveRightIcon,
  SquareDashedMousePointerIcon,
  Trash2Icon,
  TypeIcon,
  UnlinkIcon,
} from "lucide-react"
import { useState, type ReactNode } from "react"
import { useShallow } from "zustand/react/shallow"

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import { COLORS, COLOR_TOKENS } from "@/domain/colors"
import {
  DIRECTIONS,
  LINE_STYLES,
  RELATIONSHIP_TYPES,
} from "@/domain/relationship-ops"
import { childrenOf } from "@/domain/topic-ops"
import type { ColorToken, ID, Point } from "@/domain/types"
import { MOD_KEY } from "@/components/app/app-sidebar"
import { useCanvasStore } from "@/store/canvas-store"
import { useKnowledgeStore } from "@/store/knowledge-store"
import {
  relationshipEdgeId,
  relationshipIdFromEdge,
  type TopicCommands,
} from "./use-topic-commands"

type MenuTarget =
  | { kind: "topic"; topicId: ID; ids: ID[] }
  | { kind: "relationship"; relationshipId: ID }
  | { kind: "pane"; at: Point }
  | null

function ColorSubmenu({ onPick }: { onPick: (c: ColorToken | null) => void }) {
  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger>
        <PaletteIcon /> Change color
      </ContextMenuSubTrigger>
      <ContextMenuSubContent className="w-40">
        <ContextMenuItem onSelect={() => onPick(null)}>
          <span className="size-3.5 rounded-full border bg-card" /> Default
        </ContextMenuItem>
        {COLOR_TOKENS.map((c) => (
          <ContextMenuItem key={c} onSelect={() => onPick(c)}>
            <span
              className="size-3.5 rounded-full"
              style={{ background: COLORS[c].value }}
            />
            {COLORS[c].label}
          </ContextMenuItem>
        ))}
      </ContextMenuSubContent>
    </ContextMenuSub>
  )
}

/** Right-click menus for topics (single and multiple) and the empty canvas. */
export function CanvasContextMenu({
  commands,
  onFitView,
  editable = true,
  children,
}: {
  commands: TopicCommands
  onFitView: () => void
  /** False in a view-only workspace: only reading items are offered. */
  editable?: boolean
  children: ReactNode
}) {
  const rf = useReactFlow()
  const [target, setTarget] = useState<MenuTarget>(null)

  const onContextMenu = (e: React.MouseEvent) => {
    const el = e.target as HTMLElement
    // No custom menu over toolbars, minimap, or text fields.
    if (el.closest(".react-flow__panel, input, textarea, [role='dialog']")) {
      e.preventDefault()
      return
    }
    const nodeEl = el.closest<HTMLElement>(".react-flow__node")
    const canvas = useCanvasStore.getState()
    const relId =
      el.closest<HTMLElement>("[data-relationship-id]")?.dataset
        .relationshipId ??
      relationshipIdFromEdge(
        el.closest<HTMLElement>(".react-flow__edge")?.dataset.id ?? ""
      )
    if (relId && !editable) {
      e.preventDefault() // nothing a viewer can do to a connection
    } else if (relId) {
      canvas.setSelection([], [relationshipEdgeId(relId)])
      canvas.setEditingRelationship(null)
      setTarget({ kind: "relationship", relationshipId: relId })
    } else if (nodeEl?.dataset.id) {
      const id = nodeEl.dataset.id
      let ids = canvas.selectedTopicIds
      if (!ids.includes(id)) {
        ids = [id]
        canvas.setSelection(ids)
      }
      canvas.setActiveTopic(id)
      setTarget({ kind: "topic", topicId: id, ids })
    } else if (el.closest(".react-flow__pane, .react-flow__renderer")) {
      const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })
      setTarget({ kind: "pane", at: { x: p.x - 20, y: p.y - 20 } })
    } else {
      e.preventDefault()
    }
  }

  return (
    <ContextMenu modal={false}>
      <ContextMenuTrigger asChild onContextMenu={onContextMenu}>
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        {target?.kind === "topic" && target.ids.length > 1 && (
          <MultiTopicItems
            ids={target.ids}
            commands={commands}
            editable={editable}
          />
        )}
        {target?.kind === "topic" && target.ids.length <= 1 && (
          <TopicItems
            topicId={target.topicId}
            commands={commands}
            editable={editable}
          />
        )}
        {target?.kind === "relationship" && (
          <RelationshipItems
            relationshipId={target.relationshipId}
            commands={commands}
          />
        )}
        {target?.kind === "pane" && (
          <>
            {editable && (
              <>
                <ContextMenuItem
                  onSelect={() => commands.createIndependent(target.at)}
                >
                  <PlusIcon /> New topic here
                </ContextMenuItem>
                <ContextMenuItem
                  disabled={!commands.canPaste()}
                  onSelect={() => commands.paste({ at: target.at })}
                >
                  <ClipboardPasteIcon /> Paste
                  <ContextMenuShortcut>{MOD_KEY}V</ContextMenuShortcut>
                </ContextMenuItem>
                <ContextMenuSeparator />
              </>
            )}
            <ContextMenuItem onSelect={commands.selectAll}>
              <SquareDashedMousePointerIcon /> Select all
              <ContextMenuShortcut>{MOD_KEY}A</ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuItem onSelect={onFitView}>
              <MaximizeIcon /> Fit to screen
              <ContextMenuShortcut>⇧1</ContextMenuShortcut>
            </ContextMenuItem>
            {editable && (
              <ContextMenuItem onSelect={commands.tidy}>
                <LayoutGridIcon /> Tidy layout
              </ContextMenuItem>
            )}
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  )
}

function TopicItems({
  topicId,
  commands,
  editable,
}: {
  topicId: ID
  commands: TopicCommands
  editable: boolean
}) {
  const topic = useKnowledgeStore((s) => s.topics[topicId])
  const siblingInfo = useKnowledgeStore(
    useShallow((s) => {
      const t = s.topics[topicId]
      if (!t) return { index: 0, count: 0, children: 0 }
      const sibs = childrenOf(s, t.parentId, t.workspaceId)
      return {
        index: sibs.findIndex((x) => x.id === topicId),
        count: sibs.length,
        children: childrenOf(s, t.id, t.workspaceId).length,
      }
    })
  )
  if (!topic) return null
  const { index, count, children } = siblingInfo

  const fold = children > 0 && (
    <ContextMenuItem onSelect={() => commands.toggleCollapsed(topicId)}>
      {topic.collapsed ? <ChevronsUpDownIcon /> : <ChevronsDownUpIcon />}
      {topic.collapsed ? "Expand branch" : "Collapse branch"}
    </ContextMenuItem>
  )
  if (!editable)
    return (
      <>
        <ContextMenuItem
          onSelect={() => commands.openDetails(topicId, "notes")}
        >
          <PanelRightIcon /> Open notes & details
          <ContextMenuShortcut>I</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => commands.copy([topicId])}>
          <CopyIcon /> Copy
          <ContextMenuShortcut>{MOD_KEY}C</ContextMenuShortcut>
        </ContextMenuItem>
        {fold}
      </>
    )

  return (
    <>
      <ContextMenuItem onSelect={() => commands.createChild(topicId)}>
        <CornerDownRightIcon /> Add subtopic
        <ContextMenuShortcut>Tab</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => commands.createSibling(topicId)}>
        <PlusIcon /> Add sibling
        <ContextMenuShortcut>Enter</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => commands.startConnect(topicId)}>
        <Link2Icon /> Add connection
        <ContextMenuShortcut>C</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem
        onSelect={() => {
          commands.startConnect(topicId)
          useCanvasStore.getState().setConnectPickerOpen(true)
        }}
      >
        <SearchIcon /> Connect to…
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem
        onSelect={() => useCanvasStore.getState().openDetailsEditor(topicId)}
      >
        <PencilIcon /> Edit topic
        <ContextMenuShortcut>E</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => commands.openDetails(topicId, "notes")}>
        <PanelRightIcon /> Open notes & details
        <ContextMenuShortcut>I</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => commands.edit(topicId)}>
        <TypeIcon /> Rename
        <ContextMenuShortcut>F2</ContextMenuShortcut>
      </ContextMenuItem>
      <ColorSubmenu onPick={(c) => commands.setColor([topicId], c)} />
      <ContextMenuItem onSelect={() => commands.duplicate(topicId)}>
        <CopyPlusIcon /> Duplicate
        <ContextMenuShortcut>{MOD_KEY}D</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => commands.copy([topicId])}>
        <CopyIcon /> Copy
        <ContextMenuShortcut>{MOD_KEY}C</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem
        disabled={!commands.canPaste()}
        onSelect={() => commands.paste({ parentId: topicId })}
      >
        <ClipboardPasteIcon /> Paste as subtopic
        <ContextMenuShortcut>{MOD_KEY}V</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem
        onSelect={() => commands.setLocked([topicId], !topic.locked)}
      >
        {topic.locked ? <LockOpenIcon /> : <LockIcon />}
        {topic.locked ? "Unlock" : "Lock"}
        <ContextMenuShortcut>L</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem
        disabled={topic.locked}
        onSelect={() => useCanvasStore.getState().setMovingTopic(topicId)}
      >
        <FolderInputIcon /> Move to…
        <ContextMenuShortcut>M</ContextMenuShortcut>
      </ContextMenuItem>
      {topic.parentId && (
        <ContextMenuItem
          disabled={topic.locked}
          onSelect={() => commands.moveTo(topicId, null)}
        >
          <UnlinkIcon /> Detach from parent
        </ContextMenuItem>
      )}
      <ContextMenuItem
        disabled={topic.locked || index <= 0}
        onSelect={() => commands.shiftOrder(topicId, -1)}
      >
        <ArrowUpIcon /> Move up
        <ContextMenuShortcut>{MOD_KEY}↑</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem
        disabled={topic.locked || index >= count - 1}
        onSelect={() => commands.shiftOrder(topicId, 1)}
      >
        <ArrowDownIcon /> Move down
        <ContextMenuShortcut>{MOD_KEY}↓</ContextMenuShortcut>
      </ContextMenuItem>
      {fold}
      <ContextMenuSeparator />
      <ContextMenuItem
        variant="destructive"
        onSelect={() => commands.remove([topicId])}
      >
        <Trash2Icon /> Delete
        <ContextMenuShortcut>Del</ContextMenuShortcut>
      </ContextMenuItem>
    </>
  )
}

function MultiTopicItems({
  ids,
  commands,
  editable,
}: {
  ids: ID[]
  commands: TopicCommands
  editable: boolean
}) {
  // Some unlocked: offer to lock them all; all locked: to unlock them.
  const lock = useKnowledgeStore((s) =>
    ids.some((id) => s.topics[id] && !s.topics[id].locked)
  )
  return (
    <>
      <div className="px-2 py-1.5 text-xs text-muted-foreground">
        {ids.length} topics selected
      </div>
      {editable && <ColorSubmenu onPick={(c) => commands.setColor(ids, c)} />}
      <ContextMenuItem onSelect={() => commands.copy(ids)}>
        <CopyIcon /> Copy
        <ContextMenuShortcut>{MOD_KEY}C</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem
        onSelect={() => useCanvasStore.getState().clearSelection()}
      >
        <SquareDashedMousePointerIcon /> Clear selection
        <ContextMenuShortcut>Esc</ContextMenuShortcut>
      </ContextMenuItem>
      {editable && (
        <>
          <ContextMenuItem onSelect={() => commands.setLocked(ids, lock)}>
            {lock ? <LockIcon /> : <LockOpenIcon />}
            {lock ? `Lock ${ids.length} topics` : `Unlock ${ids.length} topics`}
            <ContextMenuShortcut>L</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            variant="destructive"
            onSelect={() => commands.remove(ids)}
          >
            <Trash2Icon /> Delete {ids.length} topics
            <ContextMenuShortcut>Del</ContextMenuShortcut>
          </ContextMenuItem>
        </>
      )}
    </>
  )
}

function RelationshipItems({
  relationshipId,
  commands,
}: {
  relationshipId: ID
  commands: TopicCommands
}) {
  const r = useKnowledgeStore((s) => s.relationships[relationshipId])
  if (!r) return null
  const set = (patch: Parameters<TopicCommands["updateRelationship"]>[1]) =>
    commands.updateRelationship([r.id], patch)
  return (
    <>
      <ContextMenuItem
        onSelect={() => {
          useCanvasStore.getState().setSelection([], [relationshipEdgeId(r.id)])
          useCanvasStore.getState().setEditingRelationship(r.id)
        }}
      >
        <PencilIcon /> Edit connection…
      </ContextMenuItem>
      <ContextMenuSub>
        <ContextMenuSubTrigger>
          <Link2Icon /> Relationship
        </ContextMenuSubTrigger>
        <ContextMenuSubContent className="w-44">
          <ContextMenuRadioGroup
            value={r.type}
            onValueChange={(v) => set({ type: v as typeof r.type })}
          >
            {RELATIONSHIP_TYPES.map((t) => (
              <ContextMenuRadioItem key={t.value} value={t.value}>
                {t.label}
              </ContextMenuRadioItem>
            ))}
          </ContextMenuRadioGroup>
        </ContextMenuSubContent>
      </ContextMenuSub>
      <ContextMenuSub>
        <ContextMenuSubTrigger>
          <MoveRightIcon /> Direction
        </ContextMenuSubTrigger>
        <ContextMenuSubContent className="w-44">
          <ContextMenuRadioGroup
            value={r.direction}
            onValueChange={(v) => set({ direction: v as typeof r.direction })}
          >
            {DIRECTIONS.map((d) => (
              <ContextMenuRadioItem key={d.value} value={d.value}>
                {d.label}
              </ContextMenuRadioItem>
            ))}
          </ContextMenuRadioGroup>
        </ContextMenuSubContent>
      </ContextMenuSub>
      <ContextMenuSub>
        <ContextMenuSubTrigger>
          <SplineIcon /> Line style
        </ContextMenuSubTrigger>
        <ContextMenuSubContent className="w-40">
          <ContextMenuRadioGroup
            value={r.lineStyle}
            onValueChange={(v) => set({ lineStyle: v as typeof r.lineStyle })}
          >
            {LINE_STYLES.map((l) => (
              <ContextMenuRadioItem key={l.value} value={l.value}>
                {l.label}
              </ContextMenuRadioItem>
            ))}
          </ContextMenuRadioGroup>
        </ContextMenuSubContent>
      </ContextMenuSub>
      <ColorSubmenu onPick={(color) => set({ color })} />
      <ContextMenuItem onSelect={() => commands.reverseRelationship(r.id)}>
        <ArrowRightLeftIcon /> Swap source and target
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem
        variant="destructive"
        onSelect={() => commands.removeRelationships([r.id])}
      >
        <Trash2Icon /> Remove connection
        <ContextMenuShortcut>Del</ContextMenuShortcut>
      </ContextMenuItem>
    </>
  )
}
