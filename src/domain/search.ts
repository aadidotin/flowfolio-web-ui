/**
 * Global search over workspaces, topics, tags and notes. Pure: takes the
 * data and returns ranked results with a snippet explaining each match.
 */
import { plainText } from "@/lib/text"
import type { ID, KnowledgeData, Topic, Workspace } from "./types"

export interface SearchFilters {
  /** Restrict to one workspace. */
  workspaceId: ID | null
  /** Only topics in starred workspaces (and only starred workspaces). */
  starred: boolean
  hasNotes: boolean
  hasSubtopics: boolean
  /** Modified in the last 7 days. */
  recent: boolean
  /** Tag names (case-insensitive); a topic must carry at least one. */
  tags: string[]
}

export const NO_FILTERS: SearchFilters = {
  workspaceId: null,
  starred: false,
  hasNotes: false,
  hasSubtopics: false,
  recent: false,
  tags: [],
}

export const isFiltering = (f: SearchFilters) =>
  !!f.workspaceId ||
  f.starred ||
  f.hasNotes ||
  f.hasSubtopics ||
  f.recent ||
  f.tags.length > 0

export type MatchField = "title" | "tag" | "description" | "note" | "filter"

export interface TopicResult {
  topic: Topic
  workspace: Workspace
  field: MatchField
  score: number
  /** Text around the match (description or note), if not in the title. */
  snippet?: string
  noteTitle?: string
}

const WEEK = 7 * 24 * 60 * 60 * 1000

export function terms(query: string) {
  return query.toLowerCase().split(/\s+/).filter(Boolean)
}

/** Index of a term at the start of a word, or -1. */
function wordIndex(text: string, term: string) {
  const lower = text.toLowerCase()
  if (lower.startsWith(term)) return 0
  const re = new RegExp(
    `[\\s\\-_/.(]${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`
  )
  const m = re.exec(lower)
  return m ? m.index + 1 : -1
}

function snippetAround(text: string, at: number, length: number) {
  const start = Math.max(0, at - 36)
  const end = Math.min(text.length, at + length + 70)
  return `${start > 0 ? "…" : ""}${text.slice(start, end).trim()}${end < text.length ? "…" : ""}`
}

export function searchWorkspaces(
  data: KnowledgeData,
  query: string,
  filters: SearchFilters
) {
  const ts = terms(query)
  return Object.values(data.workspaces)
    .filter(
      (w) =>
        (!filters.starred || w.starred) &&
        (!filters.workspaceId || w.id === filters.workspaceId)
    )
    .map((w) => {
      if (!ts.length) return { workspace: w, score: 1 }
      let score = 0
      for (const t of ts) {
        if (wordIndex(w.name, t) >= 0) score += 2
        else if (wordIndex(w.description, t) >= 0) score += 1
        else return null
      }
      return { workspace: w, score }
    })
    .filter((x): x is { workspace: Workspace; score: number } => !!x)
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(a.workspace.archived) - Number(b.workspace.archived) ||
        b.workspace.updatedAt - a.workspace.updatedAt
    )
}

export function searchTopics(
  data: KnowledgeData,
  query: string,
  filters: SearchFilters,
  now = Date.now(),
  limit = 60
): TopicResult[] {
  const ts = terms(query)
  const wantTags = filters.tags.map((t) => t.toLowerCase())

  // Pre-index notes and child counts.
  const notesByTopic = new Map<ID, { title: string; text: string }[]>()
  for (const n of Object.values(data.notes)) {
    const list = notesByTopic.get(n.topicId) ?? []
    list.push({ title: n.title, text: plainText(n.content) })
    notesByTopic.set(n.topicId, list)
  }
  const hasChildren = new Set<ID>()
  for (const t of Object.values(data.topics))
    if (t.parentId) hasChildren.add(t.parentId)

  const results: TopicResult[] = []
  for (const topic of Object.values(data.topics)) {
    const workspace = data.workspaces[topic.workspaceId]
    if (!workspace) continue
    if (
      filters.workspaceId
        ? topic.workspaceId !== filters.workspaceId
        : workspace.archived
    )
      continue
    if (filters.starred && !workspace.starred) continue
    if (filters.recent && now - topic.updatedAt > WEEK) continue
    const notes = notesByTopic.get(topic.id) ?? []
    if (filters.hasNotes && notes.length === 0) continue
    if (filters.hasSubtopics && !hasChildren.has(topic.id)) continue
    const tagNames = topic.tagIds
      .map((id) => data.tags[id]?.name ?? "")
      .filter(Boolean)
    if (
      wantTags.length &&
      !tagNames.some((n) => wantTags.includes(n.toLowerCase()))
    )
      continue

    if (!ts.length) {
      results.push({
        topic,
        workspace,
        field: "filter",
        score: topic.updatedAt,
      })
      continue
    }

    // Every term must match somewhere; the weakest field decides the label.
    let score = 0
    let field = "title" as MatchField
    let snippet: string | undefined
    let noteTitle: string | undefined
    const rank: MatchField[] = ["title", "tag", "description", "note"]
    const worse = (f: MatchField) => {
      if (rank.indexOf(f) > rank.indexOf(field)) field = f
    }
    let ok = true
    for (const term of ts) {
      const ti = wordIndex(topic.title, term)
      if (ti === 0) {
        score += 100
        continue
      }
      if (ti > 0) {
        score += 80
        continue
      }
      if (tagNames.some((n) => wordIndex(n, term) >= 0)) {
        score += 60
        worse("tag")
        continue
      }
      const di = wordIndex(topic.description, term)
      if (di >= 0) {
        score += 40
        worse("description")
        snippet ??= snippetAround(topic.description, di, term.length)
        continue
      }
      const note = notes
        .map((n) => ({ n, i: wordIndex(`${n.title} ${n.text}`, term) }))
        .find((x) => x.i >= 0)
      if (note) {
        score += 25
        worse("note")
        if (!snippet || field === "note") {
          const full = `${note.n.title} ${note.n.text}`
          snippet = snippetAround(full, note.i, term.length)
          noteTitle = note.n.title || "Untitled note"
        }
        continue
      }
      ok = false
      break
    }
    if (!ok) continue
    // Small boost for recently modified topics.
    score += Math.max(0, 5 - (now - topic.updatedAt) / WEEK)
    results.push({ topic, workspace, field, score, snippet, noteTitle })
  }
  return results.sort((a, b) => b.score - a.score).slice(0, limit)
}

/** All tag names in scope, de-duplicated, for the tag filter. */
export function tagNamesInScope(data: KnowledgeData, workspaceId: ID | null) {
  const names = new Map<string, string>()
  for (const tag of Object.values(data.tags)) {
    if (workspaceId && tag.workspaceId !== workspaceId) continue
    if (
      !data.workspaces[tag.workspaceId] ||
      (!workspaceId && data.workspaces[tag.workspaceId].archived)
    )
      continue
    names.set(tag.name.toLowerCase(), tag.name)
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b))
}
