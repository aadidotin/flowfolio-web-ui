import { CheckIcon, FileIcon } from "lucide-react"
import { useState, type FormEvent } from "react"
import { useNavigate } from "react-router"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { COLORS, COLOR_TOKENS } from "@/domain/colors"
import { WORKSPACE_EMOJIS } from "@/domain/icons"
import { getTemplate, TEMPLATES } from "@/domain/templates"
import type { ColorToken } from "@/domain/types"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { useUIStore } from "@/store/ui-store"
import { WorkspaceIcon } from "./workspace-icon"

export function IconColorPicker({
  icon,
  color,
  onIconChange,
  onColorChange,
}: {
  icon: string
  color: ColorToken
  onIconChange: (icon: string) => void
  onColorChange: (color: ColorToken) => void
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Change icon and color"
          className="rounded-xl transition-transform hover:scale-105 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <WorkspaceIcon icon={icon} color={color} size="lg" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 gap-3">
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">
            Icon
          </p>
          <div className="grid grid-cols-10 gap-0.5">
            {WORKSPACE_EMOJIS.map((e) => (
              <button
                type="button"
                key={e}
                onClick={() => onIconChange(e)}
                className={cn(
                  "flex size-6 items-center justify-center rounded-md text-sm hover:bg-muted",
                  e === icon && "bg-muted ring-1 ring-foreground/20"
                )}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">
            Color
          </p>
          <div className="flex gap-1.5">
            {COLOR_TOKENS.map((c) => (
              <button
                type="button"
                key={c}
                aria-label={COLORS[c].label}
                onClick={() => onColorChange(c)}
                className="flex size-6 items-center justify-center rounded-full ring-offset-2 ring-offset-popover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                style={{ background: COLORS[c].value }}
              >
                {c === color && <CheckIcon className="size-3.5 text-white" />}
              </button>
            ))}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function CreateWorkspaceDialog() {
  const { open, templateId } = useUIStore((s) => s.createWorkspace)
  const close = useUIStore((s) => s.closeCreateWorkspace)

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-xl">
        {/* Remount the form for each opening so it starts fresh. */}
        {open && (
          <CreateWorkspaceForm initialTemplateId={templateId} onDone={close} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function CreateWorkspaceForm({
  initialTemplateId,
  onDone,
}: {
  initialTemplateId: string | null
  onDone: () => void
}) {
  const navigate = useNavigate()
  const createWorkspace = useKnowledgeStore((s) => s.createWorkspace)
  const initial = getTemplate(initialTemplateId)

  const [templateId, setTemplateId] = useState<string | null>(
    initial?.id ?? null
  )
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [icon, setIcon] = useState(initial?.icon ?? "🗂️")
  const [color, setColor] = useState<ColorToken>(initial?.color ?? "blue")
  const [touchedStyle, setTouchedStyle] = useState(false)

  const selectTemplate = (id: string | null) => {
    setTemplateId(id)
    const t = getTemplate(id)
    if (!touchedStyle) {
      setIcon(t?.icon ?? "🗂️")
      setColor(t?.color ?? "blue")
    }
  }

  const template = getTemplate(templateId)
  const placeholder = template?.name ?? "e.g. Python Learning"

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const id = createWorkspace({
      name: name.trim() || template?.name || "Untitled workspace",
      description: description.trim() || template?.description || "",
      icon,
      color,
      templateId,
    })
    onDone()
    navigate(`/w/${id}`)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>Create workspace</DialogTitle>
        <DialogDescription>
          A workspace is an independent collection of topics, notes and
          connections.
        </DialogDescription>
      </DialogHeader>

      <div className="flex items-start gap-3">
        <IconColorPicker
          icon={icon}
          color={color}
          onIconChange={(v) => {
            setIcon(v)
            setTouchedStyle(true)
          }}
          onColorChange={(v) => {
            setColor(v)
            setTouchedStyle(true)
          }}
        />
        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="ws-name" className="sr-only">
            Name
          </Label>
          <Input
            id="ws-name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={placeholder}
            className="h-9 text-base font-medium md:text-sm"
          />
          <Label htmlFor="ws-desc" className="sr-only">
            Description
          </Label>
          <Textarea
            id="ws-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this workspace about? (optional)"
            className="min-h-14 resize-none"
            rows={2}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label>Start from</Label>
        <div
          role="radiogroup"
          aria-label="Template"
          className="grid max-h-60 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2"
        >
          <TemplateOption
            selected={templateId === null}
            onSelect={() => selectTemplate(null)}
            icon={<FileIcon className="size-4 text-muted-foreground" />}
            title="Blank workspace"
            description="Start with a single root topic."
          />
          {TEMPLATES.map((t) => (
            <TemplateOption
              key={t.id}
              selected={templateId === t.id}
              onSelect={() => selectTemplate(t.id)}
              icon={<span className="text-base leading-none">{t.icon}</span>}
              title={t.name}
              description={t.description}
            />
          ))}
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Create workspace</Button>
      </DialogFooter>
    </form>
  )
}

function TemplateOption({
  selected,
  onSelect,
  icon,
  title,
  description,
}: {
  selected: boolean
  onSelect: () => void
  icon: React.ReactNode
  title: string
  description: string
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        selected && "border-primary/60 bg-primary/5 hover:bg-primary/5"
      )}
    >
      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="line-clamp-2 text-xs text-muted-foreground">
          {description}
        </span>
      </span>
    </button>
  )
}
