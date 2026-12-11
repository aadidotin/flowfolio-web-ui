import {
  CheckIcon,
  CodeXmlIcon,
  DownloadIcon,
  LoaderCircleIcon,
  RotateCwIcon,
  XIcon,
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
import { useEffect, useRef, useState, type ReactNode } from "react"
import { nanoid } from "nanoid"
import { toast } from "sonner"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { guessAttachment, type AttachmentInput } from "@/domain/content-ops"
import type { Attachment, AttachmentKind, Topic } from "@/domain/types"
import { fromApi } from "@/data/mappers"
import {
  MAX_UPLOAD_BYTES,
  downloadAttachment,
  fileObjectUrl,
  uploadAttachment,
} from "@/lib/api/endpoints"
import { isAbort } from "@/lib/api/errors"
import { formatSize } from "@/lib/text"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { DELETE_UNDO_MS } from "@/sync/queue"
import { AttachmentViewer, isPreviewable } from "./attachment-viewer"
import { ContentGate } from "./content-gate"
import { Section } from "./overview-tab"
import { useTopicAttachments } from "./use-topic-content"
import { useCanEdit } from "@/features/workspace/use-can-edit"

const KINDS: { value: AttachmentKind; label: string; icon: ReactNode }[] = [
  { value: "link", label: "Link", icon: <GlobeIcon /> },
  { value: "image", label: "Image", icon: <ImageIcon /> },
  { value: "file", label: "File", icon: <FileIcon /> },
  { value: "code", label: "Code", icon: <CodeXmlIcon /> },
]

export function ResourcesTab({ topic }: { topic: Topic }) {
  return (
    <ContentGate topicId={topic.id} what="references">
      <Resources topic={topic} />
    </ContentGate>
  )
}

interface Upload {
  id: string
  file: File
  progress: number
  error: string | null
  controller: AbortController
}

/** Uploads in progress for one topic (not queued: they need the file). */
function useUploads(topicId: string) {
  const [uploads, setUploads] = useState<Upload[]>([])
  const insert = useKnowledgeStore((s) => s.insertAttachment)
  const update = (id: string, patch: Partial<Upload>) =>
    setUploads((list) =>
      list.map((u) => (u.id === id ? { ...u, ...patch } : u))
    )
  const remove = (id: string) =>
    setUploads((list) => list.filter((u) => u.id !== id))

  const run = (upload: Upload) => {
    uploadAttachment(topicId, upload.file, {
      signal: upload.controller.signal,
      onProgress: (progress) => update(upload.id, { progress }),
    }).then(
      (result) => {
        insert(fromApi.attachment(result))
        remove(upload.id)
      },
      (error: unknown) => {
        if (isAbort(error)) return remove(upload.id)
        update(upload.id, {
          error: error instanceof Error ? error.message : "Upload failed",
        })
      }
    )
  }

  // Cancel uploads still running when the panel closes.
  const live = useRef(uploads)
  useEffect(() => {
    live.current = uploads
  })
  useEffect(() => () => live.current.forEach((u) => u.controller.abort()), [])

  return {
    uploads,
    start: (file: File) => {
      if (file.size > MAX_UPLOAD_BYTES) {
        toast.error(`“${file.name}” is larger than 25 MB`)
        return
      }
      const upload: Upload = {
        id: nanoid(),
        file,
        progress: 0,
        error: null,
        controller: new AbortController(),
      }
      setUploads((list) => [...list, upload])
      run(upload)
    },
    retry: (u: Upload) => {
      const again = {
        ...u,
        progress: 0,
        error: null,
        controller: new AbortController(),
      }
      update(u.id, again)
      run(again)
    },
    cancel: (u: Upload) => {
      u.controller.abort()
      remove(u.id)
    },
  }
}

function UploadRow({
  upload,
  onRetry,
  onCancel,
}: {
  upload: Upload
  onRetry: () => void
  onCancel: () => void
}) {
  return (
    <li className="flex items-center gap-2.5 rounded-lg border px-2.5 py-2">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        {upload.error ? (
          <FileIcon className="size-4" />
        ) : (
          <LoaderCircleIcon className="size-4 animate-spin" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{upload.file.name}</p>
        {upload.error ? (
          <p className="truncate text-xs text-destructive">{upload.error}</p>
        ) : (
          <div
            role="progressbar"
            aria-label={`Uploading ${upload.file.name}`}
            aria-valuenow={Math.round(upload.progress * 100)}
            className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full bg-primary transition-[width]"
              style={{ width: `${Math.round(upload.progress * 100)}%` }}
            />
          </div>
        )}
      </div>
      {upload.error && (
        <button
          type="button"
          aria-label="Retry upload"
          onClick={onRetry}
          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <RotateCwIcon className="size-3.5" />
        </button>
      )}
      <button
        type="button"
        aria-label={upload.error ? "Dismiss" : "Cancel upload"}
        onClick={onCancel}
        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <XIcon className="size-3.5" />
      </button>
    </li>
  )
}

function Resources({ topic }: { topic: Topic }) {
  const items = useTopicAttachments(topic.id)
  const [adding, setAdding] = useState<AttachmentKind | null>(null)
  const uploads = useUploads(topic.id)
  const editable = useCanEdit(topic.workspaceId)
  const groups = (["link", "image", "file", "code"] as const).map((kind) => ({
    kind,
    items: items.filter((a) => a.kind === kind),
  }))
  // The viewer steps through what can be opened, in the order shown here.
  const viewable = groups.flatMap((g) => g.items).filter(isPreviewable)
  const [viewing, setViewing] = useState<string | null>(null)

  return (
    <div className="flex flex-col gap-5">
      {!editable ? null : adding ? (
        <AddForm
          topicId={topic.id}
          initialKind={adding}
          onUpload={uploads.start}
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

      {uploads.uploads.length > 0 && (
        <ul className="flex flex-col gap-1.5" aria-label="Uploads">
          {uploads.uploads.map((u) => (
            <UploadRow
              key={u.id}
              upload={u}
              onRetry={() => uploads.retry(u)}
              onCancel={() => uploads.cancel(u)}
            />
          ))}
        </ul>
      )}

      {items.length === 0 && !adding && uploads.uploads.length === 0 && (
        <div className="flex flex-col items-center gap-2 py-6 text-center">
          <PaperclipIcon className="size-5 text-muted-foreground" />
          <p className="text-sm font-medium">No references yet</p>
          {editable && (
            <p className="max-w-64 text-xs text-muted-foreground">
              Attach documentation links, screenshots, files and code snippets
              to this topic.
            </p>
          )}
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
                    <ImageItem
                      key={a.id}
                      item={a}
                      onOpen={() => setViewing(a.id)}
                    />
                  ))}
                </div>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {g.items.map((a) =>
                    a.kind === "code" ? (
                      <CodeItem key={a.id} item={a} />
                    ) : (
                      <LinkItem
                        key={a.id}
                        item={a}
                        onOpen={
                          isPreviewable(a) ? () => setViewing(a.id) : undefined
                        }
                      />
                    )
                  )}
                </ul>
              )}
            </Section>
          )
      )}

      <AttachmentViewer
        items={viewable}
        openId={viewing}
        onOpenIdChange={setViewing}
      />
    </div>
  )
}

function useRemove(item: Attachment) {
  const remove = useKnowledgeStore((s) => s.deleteAttachment)
  return () => {
    const { restore } = remove(item.id)
    toast(`Removed “${item.title || "attachment"}”`, {
      duration: DELETE_UNDO_MS,
      action: {
        label: "Undo",
        onClick: () => {
          if (!restore()) toast("Too late to undo: it was already deleted")
        },
      },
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
  const workspaceId = useKnowledgeStore(
    (s) => s.topics[item.topicId]?.workspaceId
  )
  if (!useCanEdit(workspaceId)) return null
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

function download(item: Attachment) {
  downloadAttachment(item).catch(() =>
    toast.error(`Couldn't download “${item.file?.name ?? item.title}”`)
  )
}

function LinkItem({ item, onOpen }: { item: Attachment; onOpen?: () => void }) {
  const isFile = item.kind === "file"
  const value = item.value ?? ""
  const isUrl = /^https?:\/\//i.test(value)
  const name = item.title || item.file?.name || value
  const body = (
    <>
      <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground [&_svg]:size-4">
        {isFile ? <FileIcon /> : <GlobeIcon />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{name}</p>
        <p className="truncate text-xs text-muted-foreground">
          {item.file
            ? `${item.file.name} · ${formatSize(item.file.size_bytes)}`
            : isUrl
              ? hostOf(value)
              : value}
        </p>
      </div>
    </>
  )
  return (
    <li className="group/item flex items-center gap-2.5 rounded-lg border px-2.5 py-2 hover:bg-muted/40">
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Preview ${name}`}
          title="Preview"
          className="-my-1 -ml-1 flex min-w-0 flex-1 items-center gap-2.5 rounded-md py-1 pl-1 text-left focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {body}
        </button>
      ) : (
        body
      )}
      {item.file && (
        <button
          type="button"
          aria-label={`Download ${item.file.name}`}
          onClick={() => download(item)}
          className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
        >
          <DownloadIcon className="size-3.5" />
        </button>
      )}
      {isUrl && (
        <a
          href={value}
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

/** An uploaded image as an object URL (the download needs the token). */
function useFileUrl(item: Attachment) {
  const [state, setState] = useState<{ id: string; url: string | null }>()
  useEffect(() => {
    if (!item.file) return
    const controller = new AbortController()
    let url: string | null = null
    fileObjectUrl(item, controller.signal).then(
      (u) => {
        url = u
        setState({ id: item.id, url: u })
      },
      (error: unknown) => {
        if (!isAbort(error)) setState({ id: item.id, url: null })
      }
    )
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [item])
  if (!item.file) return { src: item.value ?? "", failed: false }
  return {
    src: state?.id === item.id ? (state.url ?? "") : "",
    failed: state?.id === item.id && state.url === null,
  }
}

function ImageItem({ item, onOpen }: { item: Attachment; onOpen: () => void }) {
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null)
  const { src, failed } = useFileUrl(item)
  const broken = failed || (src !== "" && brokenSrc === src)
  return (
    <figure className="group/item relative overflow-hidden rounded-lg border bg-muted">
      {!src && !broken ? (
        <div className="flex aspect-video items-center justify-center text-muted-foreground">
          <LoaderCircleIcon className="size-4 animate-spin" />
        </div>
      ) : broken ? (
        <div className="flex aspect-video items-center justify-center text-muted-foreground">
          <ImageIcon className="size-5" />
        </div>
      ) : (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Preview ${item.title || "image"}`}
          title="Preview"
          className="block w-full cursor-zoom-in focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset"
        >
          <img
            src={src}
            alt={item.title}
            loading="lazy"
            onError={() => setBrokenSrc(src)}
            className="aspect-video w-full object-cover"
          />
        </button>
      )}
      <figcaption className="flex items-center gap-1 border-t bg-card px-2 py-1 text-xs">
        <span className="min-w-0 flex-1 truncate">{item.title}</span>
        {item.file && (
          <button
            type="button"
            aria-label={`Download ${item.file.name}`}
            onClick={() => download(item)}
            className="rounded p-0.5 text-muted-foreground hover:text-foreground"
          >
            <DownloadIcon className="size-3" />
          </button>
        )}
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
      await navigator.clipboard.writeText(item.value ?? "")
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
  onUpload,
  onDone,
}: {
  topicId: string
  initialKind: AttachmentKind
  onUpload: (file: File) => void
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
            multiple
            className="sr-only"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])]
              if (!files.length) return
              files.forEach(onUpload)
              onDone()
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const files = [...e.dataTransfer.files]
              if (!files.length) return
              files.forEach(onUpload)
              onDone()
            }}
            className="flex flex-col items-center gap-1 rounded-lg border border-dashed bg-background py-4 text-xs text-muted-foreground hover:bg-muted"
          >
            <UploadIcon className="size-4" />
            Choose or drop files
            <span className="text-[11px] opacity-70">
              Up to 25 MB each. Images show as previews.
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
            type="text"
            inputMode="url"
            className="h-8 rounded-md border bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          />
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (optional)"
            aria-label="Title"
            className="h-8 rounded-md border bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          />
          {kind === "image" && (
            <button
              type="button"
              onClick={() => setKind("file")}
              className="self-start text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              Or upload an image from your computer
            </button>
          )}
        </>
      )}

      <div className="flex justify-end gap-1.5">
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          Cancel
        </Button>
        {kind !== "file" && (
          <Button type="submit" size="sm" disabled={!value.trim()}>
            Add {KINDS.find((k) => k.value === kind)!.label.toLowerCase()}
          </Button>
        )}
      </div>
    </form>
  )
}
