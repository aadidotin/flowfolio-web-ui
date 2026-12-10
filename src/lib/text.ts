import type { JSONContent } from "@tiptap/react"

const BLOCKS = new Set([
  "paragraph",
  "heading",
  "listItem",
  "taskItem",
  "codeBlock",
  "blockquote",
  "hardBreak",
])

/** Plain-text preview of a note (TipTap JSON) for collapsed notes. */
export function plainText(doc: JSONContent | null | undefined): string {
  const parts: string[] = []
  const walk = (node: JSONContent) => {
    if (node.text) parts.push(node.text)
    node.content?.forEach(walk)
    if (node.type && BLOCKS.has(node.type)) parts.push(" ")
  }
  if (doc) walk(doc)
  return parts.join("").replace(/\s+/g, " ").trim()
}

/** A file size for people: "240 KB", "3.4 MB". */
export function formatSize(bytes: number) {
  const kb = bytes / 1024
  return kb > 1024
    ? `${(kb / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(kb))} KB`
}
