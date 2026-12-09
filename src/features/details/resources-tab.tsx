import {
  CheckIcon,
  CodeXmlIcon,
  CopyIcon,
  ExternalLinkIcon,
  FileIcon,
  GlobeIcon,
  ImageIcon,
  PaperclipIcon,
  PlusIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react"
import { useRef, useState, type ReactNode } from "react"
import { toast } from "sonner"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { guessAttachment, type AttachmentInput } from "@/domain/content-ops"
import type { Attachment, AttachmentKind, Topic } from "@/domain/types"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { Section } from "./overview-tab"
import { useTopicAttachments } from "./use-topic-content"

const KINDS: { value: AttachmentKind; label: string; icon: ReactNode }[] = [
  { value: "link", label: "Link", icon: <GlobeIcon /> },
  { value: "image", label: "Image", icon: <ImageIcon /> },
  { value: "file", label: "File", icon: <FileIcon /> },
  { value: "code", label: "Code", icon: <CodeXmlIcon /> },
]

export function ResourcesTab({ topic }: { topic: Topic }) {
  const items = useTopicAttachments(topic.id)
  const [adding, setAdding] = useState<AttachmentKind | null>(null)
  const groups = (["link", "image", "file", "code"] as const).map((kind) => ({
    kind,
    items: items.filter((a) => a.kind === kind),
  }))

  return (
    <div className="flex flex-col gap-5">
      {adding ? (
        <AddForm
          topicId={topic.id}
          initialKind={adding}
          onDone={() => setAdding(null)}
        />
      ) : (
        <div className="grid grid-cols-4 gap-1.5">
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              onClick={() => setAdding(k.value)}
              className="flex flex-col items-center gap-1 rounded-lg border border-dashed py-2.5 text-xs text-muted-foreground transition-colors hover:border-solid hover:bg-muted hover:text-foreground [&_svg]:size-4"
            >
              {k.icon}
              <span className="flex items-center gap-0.5">
                <PlusIcon className="size-3!" />
                {k.label}
              </span>
            </button>
          ))}
        </div>
      )}

      {items.length === 0 && !adding && (
        <div className="flex flex-col items-center gap-2 py-6 text-center">
          <PaperclipIcon className="size-5 text-muted-foreground" />
          <p className="text-sm font-medium">No references yet</p>
          <p className="max-w-64 text-xs text-muted-foreground">
            Attach documentation links, screenshots, files and code snippets to
            this topic.
          </p>
        </div>
      )}

      {groups.map(
        (g) =>
          g.items.length > 0 && (
            <Section
              key={g.kind}
              title={`${KINDS.find((k) => k.value === g.kind)!.label}s · ${g.items.length}`}
            >
              {g.kind === "image" ? (
                <div className="grid grid-cols-2 gap-2">
                  {g.items.map((a) => (
                    <ImageItem key={a.id} item={a} />
                  ))}
                </div>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {g.items.map((a) =>
                    a.kind === "code" ? (
                      <CodeItem key={a.id} item={a} />
                    ) : (
                      <LinkItem key={a.id} item={a} />
                    )
                  )}
                </ul>
              )}
            </Section>
          )
      )}
    </div>
  )
}

function useRemove(item: Attachment) {
  const remove = useKnowledgeStore((s) => s.deleteAttachment)
  const restore = useKnowledgeStore((s) => s.restoreRecords)
  return () => {
    const removed = remove(item.id)
    toast(`Removed “${item.title || "attachment"}”`, {
      action: { label: "Undo", onClick: () => restore(removed) },
    })
  }
}

function RemoveButton({
  item,
  className,
}: {
  item: Attachment
  className?: string
}) {
  const remove = useRemove(item)
  return (
    <button
      type="button"
      aria-label={`Remove ${item.title}`}
      onClick={remove}
      className={cn(
        "rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive",
        className
      )}
    >
      <Trash2Icon className="size-3.5" />
    </button>
  )
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return url
  }
}

function LinkItem({ item }: { item: Attachment }) {
  const isFile = item.kind === "file"
  const isUrl = /^https?:\/\//i.test(item.value)
  return (
    <li className="group/item flex items-center gap-2.5 rounded-lg border px-2.5 py-2 hover:bg-muted/40">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground [&_svg]:size-4">
        {isFile ? <FileIcon /> : <GlobeIcon />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {item.title || item.value}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {isUrl ? hostOf(item.value) : item.value}
        </p>
      </div>
      {isUrl && (
        <a
          href={item.value}
          target="_blank"
          rel="noreferrer noopener"
          aria-label={`Open ${item.title}`}
          className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
        >
          <ExternalLinkIcon className="size-3.5" />
        </a>
      )}
      <RemoveButton
        item={item}
        className="opacity-0 group-hover/item:opacity-100 focus-visible:opacity-100"
      />
    </li>
  )
}

function ImageItem({ item }: { item: Attachment }) {
  const [broken, setBroken] = useState(false)
  return (
    <figure className="group/item relative overflow-hidden rounded-lg border bg-muted">
      {broken ? (
        <div className="flex aspect-video items-center justify-center text-muted-foreground">
          <ImageIcon className="size-5" />
        </div>
      ) : (
        <img
          src={item.value}
          alt={item.title}
          loading="lazy"
          onError={() => setBroken(true)}
          className="aspect-video w-full object-cover"
        />
      )}
      <figcaption className="truncate border-t bg-card px-2 py-1 text-xs">
        {item.title}
      </figcaption>
      <RemoveButton
        item={item}
        className="absolute top-1 right-1 bg-background/90 opacity-0 shadow-xs group-hover/item:opacity-100 focus-visible:opacity-100"
      />
    </figure>
  )
}

function CodeItem({ item }: { item: Attachment }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(item.value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1200)
    } catch {
      toast.error("Couldn't copy to the clipboard")
    }
  }
  return (
    <li className="group/item overflow-hidden rounded-lg border">
      <div className="flex items-center gap-2 border-b bg-muted/50 px-2.5 py-1.5">
        <CodeXmlIcon className="size-3.5 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate font-mono text-xs">
          {item.title || "Snippet"}
        </span>
        <button
          type="button"
          aria-label="Copy code"
          onClick={copy}
          className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
        >
          {copied ? (
            <CheckIcon className="size-3.5 text-emerald-600" />
          ) : (
            <CopyIcon className="size-3.5" />
          )}
        </button>
        <RemoveButton item={item} />
      </div>
      <pre className="max-h-48 overflow-auto px-3 py-2 font-mono text-xs leading-relaxed">
        {item.value}
      </pre>
    </li>
  )
}

function AddForm({
  topicId,
  initialKind,
  onDone,
}: {
  topicId: string
  initialKind: AttachmentKind
  onDone: () => void
}) {
  const add = useKnowledgeStore((s) => s.addAttachment)
  const [kind, setKind] = useState(initialKind)
  const [value, setValue] = useState("")
  const [title, setTitle] = useState("")
  const fileRef = useRef<HTMLInputElement>(null)

  const submit = () => {
    if (!value.trim()) return
    let input: AttachmentInput = { kind, title, value }
    if (kind === "link" || kind === "image") {
      const guess = guessAttachment(value)
      input = { kind, value: guess.value, title: title.trim() || guess.title }
    }
    if (kind === "code" && !title.trim()) input.title = "Snippet"
    add(topicId, input)
    onDone()
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      onKeyDown={(e) => e.key === "Escape" && onDone()}
      className="flex flex-col gap-2.5 rounded-xl border bg-muted/30 p-3"
    >
      <div
        role="radiogroup"
        aria-label="Attachment type"
        className="grid grid-cols-4 gap-0.5 rounded-lg bg-muted p-0.5"
      >
        {KINDS.map((k) => (
          <button
            key={k.value}
            type="button"
            role="radio"
            aria-checked={kind === k.value}
            onClick={() => {
              setKind(k.value)
              setValue("")
            }}
            className={cn(
              "flex h-7 items-center justify-center gap-1 rounded-md text-xs text-muted-foreground [&_svg]:size-3.5",
              kind === k.value && "bg-background text-foreground shadow-xs"
            )}
          >
            {k.icon}
            {k.label}
          </button>
        ))}
      </div>

      {kind === "code" ? (
        <>
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="File or description, e.g. routes/api.php"
            aria-label="Snippet title"
            className="h-8 rounded-md border bg-background px-2.5 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          />
          <textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit()
              if (e.key === "Tab") {
                e.preventDefault()
                const el = e.currentTarget
                const { selectionStart: a, selectionEnd: b } = el
                setValue(value.slice(0, a) + "  " + value.slice(b))
                requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2))
              }
            }}
            rows={6}
            spellCheck={false}
            placeholder="Paste code…"
            aria-label="Code"
            className="resize-y rounded-md border bg-background px-2.5 py-2 font-mono text-xs leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          />
        </>
      ) : kind === "file" ? (
        <>
          <input
            ref={fileRef}
            type="file"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (!f) return
              const kb = f.size / 1024
              setTitle(f.name)
              setValue(
                `${f.name} · ${kb > 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`}`
              )
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex flex-col items-center gap-1 rounded-lg border border-dashed bg-background py-4 text-xs text-muted-foreground hover:bg-muted"
          >
            <UploadIcon className="size-4" />
            {value ? (
              <span className="text-foreground">{value}</span>
            ) : (
              "Choose a file"
            )}
            <span className="text-[11px] opacity-70">
              Prototype: only the name is stored
            </span>
          </button>
        </>
      ) : (
        <>
          <input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={
              kind === "image" ? "Image URL (https://…)" : "https://…"
            }
            aria-label={kind === "image" ? "Image URL" : "URL"}
            type="url"
            className="h-8 rounded-md border bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          />
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (optional)"
            aria-label="Title"
            className="h-8 rounded-md border bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          />
        </>
      )}

      <div className="flex justify-end gap-1.5">
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={!value.trim()}>
          Add {KINDS.find((k) => k.value === kind)!.label.toLowerCase()}
        </Button>
      </div>
    </form>
  )
}
