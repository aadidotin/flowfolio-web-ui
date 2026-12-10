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
