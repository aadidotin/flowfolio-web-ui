import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  FileIcon,
  ImageIcon,
  LoaderCircleIcon,
  RotateCwIcon,
  XIcon,
} from "lucide-react"
import { useEffect, useState, type ReactNode } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import type { Attachment } from "@/domain/types"
import { downloadAttachment, fileBlob } from "@/lib/api/endpoints"
import { isAbort } from "@/lib/api/errors"
import { formatSize } from "@/lib/text"

/** Text files are shown up to this size. */
const MAX_TEXT_BYTES = 1024 * 1024
const MAX_CSV_ROWS = 500

type PreviewKind = "image" | "pdf" | "text" | "csv" | "none"

function previewKind(item: Attachment): PreviewKind {
  if (item.kind === "image") return "image"
  const type = item.file?.content_type ?? ""
  if (type.startsWith("image/")) return "image"
  if (type === "application/pdf") return "pdf"
  if (type === "text/csv") return "csv"
  if (type.startsWith("text/")) return "text"
  return "none"
}

/** Images (uploaded or by URL) and uploaded files open in the viewer. */
export function isPreviewable(item: Attachment) {
  return item.kind === "image"
    ? !!(item.file || item.value)
    : item.kind === "file" && !!item.file
}

const TYPE_NAMES: [RegExp, string][] = [
  [/pdf/, "PDF"],
  [/wordprocessingml|msword/, "Word document"],
  [/spreadsheetml|ms-excel/, "Excel spreadsheet"],
  [/presentationml|ms-powerpoint/, "PowerPoint presentation"],
  [/zip/, "ZIP archive"],
  [/csv/, "CSV"],
  [/markdown/, "Markdown"],
  [/^text\//, "Text"],
  [/^image\//, "Image"],
]

function typeName(item: Attachment) {
  const type = item.file?.content_type ?? ""
  return TYPE_NAMES.find(([re]) => re.test(type))?.[1] ?? "File"
}

type Content =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; url?: string; text?: string; truncated?: boolean }

/** Fetches what the viewer shows for `item` (the download needs the token). */
function usePreview(item: Attachment, attempt: number): Content {
  const kind = previewKind(item)
  const key = `${item.id}:${attempt}`
  const needsFetch = !!item.file && kind !== "none"
  const [state, setState] = useState<{ key: string; content: Content }>()

  useEffect(() => {
    if (!needsFetch) return
    const controller = new AbortController()
    let url: string | undefined
    fileBlob(item, controller.signal)
      .then(async (blob) => {
        if (kind === "image" || kind === "pdf") {
          url = URL.createObjectURL(blob)
          return { status: "ready" as const, url }
        }
        const text = await blob.slice(0, MAX_TEXT_BYTES).text()
        return {
          status: "ready" as const,
          text,
          truncated: blob.size > MAX_TEXT_BYTES,
        }
      })
      .then(
        (content) => setState({ key, content }),
        (error: unknown) => {
          if (!isAbort(error)) setState({ key, content: { status: "error" } })
        }
      )
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [item, kind, key, needsFetch])

  if (!needsFetch) return { status: "ready", url: item.value ?? undefined }
  return state?.key === key ? state.content : { status: "loading" }
}

/** Splits CSV text into rows of cells (quoted fields, "" escapes, CRLF). */
function parseCsv(text: string, maxRows: number): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  for (let i = 0; i < text.length && rows.length < maxRows; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ",") {
      row.push(cell)
      cell = ""
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
    } else cell += ch
  }
  if ((cell || row.length) && rows.length < maxRows) rows.push([...row, cell])
  return rows
}

function download(item: Attachment) {
  downloadAttachment(item).catch(() =>
    toast.error(`Couldn't download “${item.file?.name ?? item.title}”`)
  )
}

/**
 * A large viewer for a topic's attachments: images, PDFs, text and CSV are
 * shown; other files get their details and a Download button. ← / → step
 * through `items`.
 */
export function AttachmentViewer({
  items,
  openId,
  onOpenIdChange,
}: {
  items: Attachment[]
  openId: string | null
  onOpenIdChange: (id: string | null) => void
}) {
  const index = openId ? items.findIndex((a) => a.id === openId) : -1
  const item = index >= 0 ? items[index] : undefined
  const go = (delta: number) => {
    const next = items[index + delta]
    if (next) onOpenIdChange(next.id)
  }

  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onOpenIdChange(null)}>
      {item && (
        <DialogContent
          showCloseButton={false}
          data-shortcuts-off
          // Focus the viewer itself (keys work), not the first button.
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            ;(e.currentTarget as HTMLElement | null)?.focus()
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") go(-1)
            else if (e.key === "ArrowRight") go(1)
            else return
            e.preventDefault()
          }}
          className="flex h-[calc(100dvh-4rem)] w-[min(1100px,calc(100vw-4rem))] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
        >
          <header className="flex items-center gap-3 border-b px-4 py-2.5">
            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate text-sm">
                {item.title || item.file?.name || "Image"}
              </DialogTitle>
              <DialogDescription className="truncate text-xs">
                {item.file
                  ? `${item.file.name} · ${typeName(item)} · ${formatSize(item.file.size_bytes)}`
                  : (item.value ?? "")}
              </DialogDescription>
            </div>
            {items.length > 1 && (
              <span className="text-xs text-muted-foreground tabular-nums">
                {index + 1} of {items.length}
              </span>
            )}
            {item.file && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => download(item)}
              >
                <DownloadIcon /> Download
              </Button>
            )}
            <DialogClose asChild>
              <Button size="icon-sm" variant="ghost" aria-label="Close">
                <XIcon />
              </Button>
            </DialogClose>
          </header>

          <div className="relative flex min-h-0 flex-1 items-center justify-center bg-muted/40">
            {/* Keyed: each attachment starts with a fresh retry count. */}
            <PreviewBody key={item.id} item={item} />
            {index > 0 && <StepButton side="left" onClick={() => go(-1)} />}
            {index < items.length - 1 && (
              <StepButton side="right" onClick={() => go(1)} />
            )}
          </div>
        </DialogContent>
      )}
    </Dialog>
  )
}

function StepButton({
  side,
  onClick,
}: {
  side: "left" | "right"
  onClick: () => void
}) {
  const Icon = side === "left" ? ChevronLeftIcon : ChevronRightIcon
  return (
    <Button
      size="icon"
      variant="outline"
      aria-label={side === "left" ? "Previous attachment" : "Next attachment"}
      onClick={onClick}
      className={`absolute top-1/2 -translate-y-1/2 rounded-full bg-background/90 shadow-md ${side === "left" ? "left-3" : "right-3"}`}
    >
      <Icon />
    </Button>
  )
}

function PreviewBody({ item }: { item: Attachment }) {
  const [attempt, setAttempt] = useState(0)
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null)
  const kind = previewKind(item)
  const content = usePreview(item, attempt)

  // Some browsers can't show PDFs inline (or have it turned off).
  const pdfBlocked = kind === "pdf" && navigator.pdfViewerEnabled === false
  if (kind === "none" || pdfBlocked) {
    return (
      <Message
        icon={<FileIcon />}
        title={
          pdfBlocked
            ? "This browser can't show PDFs here"
            : `No preview for ${typeName(item)}s`
        }
      >
        {item.file && (
          <Button onClick={() => download(item)}>
            <DownloadIcon /> Download {item.file.name}
          </Button>
        )}
      </Message>
    )
  }
  if (content.status === "loading") {
    return (
      <LoaderCircleIcon
        role="status"
        aria-label="Loading preview"
        className="size-5 animate-spin text-muted-foreground"
      />
    )
  }
  if (
    content.status === "error" ||
    (kind === "image" && content.url && brokenSrc === content.url)
  ) {
    return (
      <Message icon={<ImageIcon />} title="Couldn't load the preview">
        <div className="flex gap-2">
          {item.file && (
            <Button
              variant="outline"
              onClick={() => {
                setBrokenSrc(null)
                setAttempt((n) => n + 1)
              }}
            >
              <RotateCwIcon /> Retry
            </Button>
          )}
          {item.file && (
            <Button onClick={() => download(item)}>
              <DownloadIcon /> Download
            </Button>
          )}
        </div>
      </Message>
    )
  }

  if (kind === "image")
    return (
      <img
        src={content.url}
        alt={item.title}
        onError={() => setBrokenSrc(content.url ?? null)}
        className="max-h-full max-w-full object-contain p-4"
      />
    )
  if (kind === "pdf")
    return (
      <iframe
        src={content.url}
        title={item.title || item.file?.name}
        className="size-full border-0 bg-background"
      />
    )

  const note = content.truncated && (
    <p className="border-b bg-amber-500/10 px-4 py-1.5 text-xs">
      Showing the first 1 MB. Download the file to see all of it.
    </p>
  )
  if (kind === "csv") {
    const rows = parseCsv(content.text ?? "", MAX_CSV_ROWS)
    const [head, ...body] = rows
    return (
      <div className="flex size-full flex-col bg-background">
        {note}
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-max min-w-full border-collapse text-xs">
            {head && (
              <thead className="sticky top-0 bg-muted">
                <tr>
                  {head.map((c, i) => (
                    <th
                      key={i}
                      className="border px-2 py-1.5 text-left font-medium"
                    >
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {body.map((r, i) => (
                <tr key={i} className="even:bg-muted/30">
                  {r.map((c, j) => (
                    <td key={j} className="border px-2 py-1 align-top">
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length >= MAX_CSV_ROWS && (
            <p className="px-4 py-2 text-xs text-muted-foreground">
              Showing the first {MAX_CSV_ROWS} rows.
            </p>
          )}
        </div>
      </div>
    )
  }
  return (
    <div className="flex size-full flex-col bg-background">
      {note}
      <pre className="min-h-0 flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap">
        {content.text}
      </pre>
    </div>
  )
}

function Message({
  icon,
  title,
  children,
}: {
  icon: ReactNode
  title: string
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-3 p-6 text-center">
      <div className="flex size-12 items-center justify-center rounded-xl bg-background text-muted-foreground shadow-xs [&_svg]:size-6">
        {icon}
      </div>
      <p className="text-sm font-medium">{title}</p>
      {children}
    </div>
  )
}
