/** Plain-text preview of note HTML (for collapsed notes and search). */
export function plainText(html: string) {
  return html
    .replace(/<(br|\/p|\/li|\/h[1-6]|\/pre|\/blockquote)>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim()
}
