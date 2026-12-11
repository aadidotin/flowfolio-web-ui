/**
 * Requests that don't go through the change queue: uploads (files can't be
 * stored in localStorage, and need progress) and file downloads.
 */
import type { Attachment } from "@/domain/types"
import { getAccessToken, refreshAccessToken } from "@/features/auth/session"
import { waitForServerId } from "@/sync/ids"
import { CLIENT_ID_HEADER, getTabId } from "@/sync/tab-id"
import { request } from "./client"
import { API_BASE_URL } from "./config"
import { ApiError } from "./errors"
import type { AttachmentRead } from "./types"

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024

export async function uploadAttachment(
  topicLocalId: string,
  file: File,
  opts: {
    title?: string
    onProgress?: (fraction: number) => void
    signal?: AbortSignal
  } = {}
): Promise<AttachmentRead> {
  if (file.size > MAX_UPLOAD_BYTES)
    throw new ApiError({
      status: 413,
      message: "That file is larger than 25 MB.",
    })
  // A topic created a moment ago may not exist on the server yet.
  const topicId = await waitForServerId(topicLocalId)
  try {
    return await send(topicId, file, await getAccessToken(), opts)
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error
    return send(topicId, file, await refreshAccessToken(), opts)
  }
}

async function send(
  topicId: string,
  file: File,
  token: string,
  opts: Parameters<typeof uploadAttachment>[2] = {}
): Promise<AttachmentRead> {
  const tab = await getTabId()
  const form = new FormData()
  form.append("file", file)
  if (opts.title) form.append("title", opts.title)

  // XMLHttpRequest, because fetch() can't report upload progress.
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("POST", `${API_BASE_URL}/v1/topics/${topicId}/attachments/upload`)
    xhr.setRequestHeader("Authorization", `Bearer ${token}`)
    xhr.setRequestHeader(CLIENT_ID_HEADER, tab)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) opts.onProgress?.(e.loaded / e.total)
    }
    xhr.onload = () => {
      let body: { message?: string } & Partial<AttachmentRead> = {}
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : {}
      } catch {
        // Not JSON (a proxy error page): use the generic message.
      }
      if (xhr.status === 201) resolve(body as AttachmentRead)
      else
        reject(
          new ApiError({
            status: xhr.status,
            message:
              xhr.status === 413
                ? "That file is larger than 25 MB."
                : (body.message ?? "Upload failed"),
            requestId: xhr.getResponseHeader("X-Request-ID"),
          })
        )
    }
    xhr.onerror = () =>
      reject(new ApiError({ status: 0, message: "Can't reach the server." }))
    xhr.onabort = () =>
      reject(new DOMException("Upload cancelled", "AbortError"))
    opts.signal?.addEventListener("abort", () => xhr.abort())
    xhr.send(form)
  })
}

/** download_url starts at the server root ("/api/v1/…"); keep "/v1/…". */
const downloadPath = (a: Attachment) =>
  a.file!.download_url.replace(/^.*?\/api(?=\/)/, "")

/**
 * The file as an object URL (the download needs the Authorization header,
 * so it can't be an <img src> or a plain link). Revoke it when done.
 */
/** An uploaded file's contents (the download needs the token). */
export function fileBlob(
  attachment: Attachment,
  signal?: AbortSignal
): Promise<Blob> {
  return request<Blob>(downloadPath(attachment), {
    responseType: "blob",
    signal,
  })
}

export async function fileObjectUrl(
  attachment: Attachment,
  signal?: AbortSignal
): Promise<string> {
  return URL.createObjectURL(await fileBlob(attachment, signal))
}

export async function downloadAttachment(attachment: Attachment) {
  const url = await fileObjectUrl(attachment)
  const a = Object.assign(document.createElement("a"), {
    href: url,
    download: attachment.file!.name,
  })
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
