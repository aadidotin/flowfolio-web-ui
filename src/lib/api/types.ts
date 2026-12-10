import type { JSONContent } from "@tiptap/react"

/** Wire types: exactly what the API sends (snake_case). */

export interface TokenResponse {
  access_token: string
  token_type: "bearer"
  /** Seconds until the access token expires. */
  expires_in: number
  refresh_token: string
  /** Seconds until the refresh token expires. */
  refresh_token_expires_in: number
}

export interface UserRead {
  id: string
  email: string
  full_name: string
  created_at: string
  updated_at: string
}

export interface ErrorBody {
  message?: string
  data?: unknown
  errors?: { field: string; message: string }[]
}

// ---- Content (Part 2) ------------------------------------------------------

export type ColorToken =
  "slate" | "blue" | "violet" | "emerald" | "amber" | "rose" | "cyan"

export interface WorkspaceRead {
  id: string
  name: string
  description: string
  icon: string
  color: ColorToken
  is_starred: boolean
  is_archived: boolean
  last_opened_at: string | null
  created_at: string
  updated_at: string
  topic_count: number
}
export interface WorkspaceCreated extends WorkspaceRead {
  root_topic_id: string
}
export interface PreviewTopic {
  id: string
  parent_id: string | null
  x: number
  y: number
}
export interface WorkspaceListItem extends WorkspaceRead {
  preview: PreviewTopic[] | null
}
export interface WorkspacePage {
  items: WorkspaceListItem[]
  total: number
  limit: number
  offset: number
}
export interface ViewportRead {
  x: number
  y: number
  zoom: number
  updated_at: string
}

export interface TopicRead {
  id: string
  workspace_id: string
  parent_id: string | null
  title: string
  description: string
  icon: string | null
  color: ColorToken | null
  sort_order: number
  position_x: number
  position_y: number
  /** Side of its parent: up, down, left, right; null means right. */
  direction: "up" | "down" | "left" | "right" | null
  is_collapsed: boolean
  tag_ids: string[]
  note_count: number
  attachment_count: number
  created_at: string
  updated_at: string
}

export interface RelationshipRead {
  id: string
  workspace_id: string
  source_topic_id: string
  target_topic_id: string
  relationship_type:
    | "related"
    | "depends-on"
    | "uses"
    | "references"
    | "prerequisite"
    | "implements"
    | "custom"
  label: string
  direction: "forward" | "backward" | "both" | "none"
  line_style: "dashed" | "dotted" | "solid"
  color: ColorToken | null
  created_at: string
  updated_at: string
}

export interface NoteRead {
  id: string
  topic_id: string
  title: string
  content: JSONContent
  content_format: "tiptap"
  /** Plain text, derived by the server (read-only). */
  content_text: string
  created_at: string
  updated_at: string
}

export interface TagRead {
  id: string
  workspace_id: string
  name: string
  color: ColorToken
  created_at: string
  updated_at: string
}

export interface FileInfo {
  name: string
  content_type: string
  size_bytes: number
  download_url: string
}

export interface AttachmentRead {
  id: string
  topic_id: string
  kind: "link" | "image" | "file" | "code"
  title: string
  /** URL or code; null for an uploaded file. */
  value: string | null
  file: FileInfo | null
  created_at: string
  updated_at: string
}

export interface ListOf<T> {
  items: T[]
  total: number
}

export interface TemplateSummary {
  id: string
  name: string
  description: string
  icon: string
  color: ColorToken
  category: string
  topic_count: number
  relationship_count: number
  preview: { key: number; parent_key: number | null; x: number; y: number }[]
}

export interface TopicCopyResult {
  root_topic_ids: string[]
  topics: TopicRead[]
  relationships: RelationshipRead[]
  notes: NoteRead[]
  attachments: AttachmentRead[]
  tags_created: TagRead[]
  /** Source id → new id (topics, notes, attachments, relationships, tags). */
  id_map: Record<string, string>
  skipped_attachment_ids: string[]
}

export type SearchField = "title" | "tag" | "description" | "note" | "filter"

export interface SearchResults {
  terms: string[]
  workspaces: { workspace: WorkspaceRead; score: number }[]
  topics: {
    topic: TopicRead
    workspace: WorkspaceRead
    field: SearchField
    score: number
    snippet: string | null
    note_title: string | null
  }[]
}
