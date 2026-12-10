/**
 * Search runs on the server (GET /search), across all workspaces. Changes
 * still in the queue show up once they're sent, typically within a second.
 */
import { useEffect, useMemo, useState } from "react"

import type { ID, Tag, Topic, Workspace } from "@/domain/types"
import { request } from "@/lib/api/client"
import { isAbort } from "@/lib/api/errors"
import type {
  ListOf,
  SearchField,
  SearchResults,
  TagRead,
} from "@/lib/api/types"
import { toServer } from "@/sync/ids"
import { fromApi } from "./mappers"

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

export function terms(query: string) {
  return query.toLowerCase().split(/\s+/).filter(Boolean)
}

export interface TopicHit {
  topic: Topic
  workspace: Workspace
  field: SearchField
  snippet: string | null
  noteTitle: string | null
}

export interface SearchOutcome {
  topics: TopicHit[]
  workspaces: Workspace[]
  status: "loading" | "ready" | "error"
}

const DEBOUNCE_MS = 150

export function searchApi(
  q: string,
  filters: SearchFilters,
  opts: { limit?: number; signal?: AbortSignal } = {}
) {
  const workspaceId = filters.workspaceId && toServer(filters.workspaceId)
  // The server allows at most 10 terms and 200 characters.
  const query = terms(q).slice(0, 10).join(" ").slice(0, 200)
  return request<SearchResults>("/v1/search", {
    signal: opts.signal,
    query: {
      q: query || undefined,
      workspace_id: workspaceId || undefined,
      starred: filters.starred || undefined,
      has_notes: filters.hasNotes || undefined,
      has_subtopics: filters.hasSubtopics || undefined,
      recent: filters.recent || undefined,
      tag: filters.tags.length ? filters.tags : undefined,
      limit: opts.limit,
    },
  }).then((res) => ({
    topics: res.topics.map((t) => ({
      topic: fromApi.topic(t.topic),
      workspace: fromApi.workspace(t.workspace),
      field: t.field,
      snippet: t.snippet,
      noteTitle: t.note_title,
    })),
    workspaces: res.workspaces.map((w) => fromApi.workspace(w.workspace)),
  }))
}

/** Debounced search; the previous request is cancelled. */
export function useSearch(
  q: string,
  filters: SearchFilters,
  limit?: number
): SearchOutcome {
  const key = JSON.stringify([q, filters, limit])
  const [result, setResult] = useState<
    { key: string } & Omit<SearchOutcome, "status"> & {
        status: "ready" | "error"
      }
  >()

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      searchApi(q, filters, { limit, signal: controller.signal }).then(
        (res) => setResult({ key, status: "ready", ...res }),
        (error: unknown) => {
          if (!isAbort(error))
            setResult({ key, status: "error", topics: [], workspaces: [] })
        }
      )
    }, DEBOUNCE_MS)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
    // `key` covers q, filters and limit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  // Keep showing the last results while the next ones load.
  if (!result) return { topics: [], workspaces: [], status: "loading" }
  return {
    topics: result.topics,
    workspaces: result.workspaces,
    status: result.key === key ? result.status : "loading",
  }
}

/** All the user's tags (active workspaces), for the tag filter. */
export function useAllTags() {
  const [tags, setTags] = useState<Tag[]>([])
  useEffect(() => {
    const controller = new AbortController()
    request<ListOf<TagRead>>("/v1/tags", { signal: controller.signal }).then(
      (res) => setTags(res.items.map(fromApi.tag)),
      () => undefined
    )
    return () => controller.abort()
  }, [])
  return useMemo(() => {
    const byId: Record<ID, Tag> = {}
    for (const t of tags) byId[t.id] = t
    return { list: tags, byId }
  }, [tags])
}

/** Distinct tag names, optionally of one workspace. */
export function tagNames(tags: Tag[], workspaceId: ID | null) {
  const seen = new Map<string, string>()
  for (const t of tags)
    if (!workspaceId || t.workspaceId === workspaceId)
      if (!seen.has(t.name.toLowerCase()))
        seen.set(t.name.toLowerCase(), t.name)
  return [...seen.values()].sort((a, b) => a.localeCompare(b))
}
