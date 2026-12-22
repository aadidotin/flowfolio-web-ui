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

/** POST /auth/register: a pending sign-up (no account yet). Also the `data`
 * of a 403 `signup_pending` from POST /auth/login (with `code`). */
export interface SignupStarted {
  signup_ticket: string
  email: string
  /** Seconds until another code may be asked for. */
  resend_in: number
}

export interface UserRead {
  id: string
  email: string
  full_name: string
  /** Always true: an account is created only once its sign-up code is entered. */
  email_verified?: boolean
  created_at: string
  updated_at: string
}

export interface ErrorBody {
  message?: string
  data?: unknown
  errors?: { field: string; message: string }[]
}

// ---- Content (Part 2) ------------------------------------------------------

export type Role = "owner" | "editor" | "viewer"

// ---- Members and invites (collaboration) -----------------------------------

export interface MemberRead {
  user_id: string
  full_name: string
  email: string
  role: Role
  color: 0 | 1 | 2
  joined_at: string
}

export interface InviteRead {
  id: string
  email: string
  role: Exclude<Role, "owner">
  invited_by: string
  created_at: string
  expires_at: string
  email_status: "queued" | "sent" | "failed"
}

export interface MembersResponse {
  members: MemberRead[]
  /** Pending invites; only filled for the owner. */
  invites: InviteRead[]
  limit: number
}

export interface InviteCreated {
  invite: InviteRead
  invite_url: string
}

export interface InvitePreview {
  status: "pending" | "expired" | "revoked" | "accepted" | "full"
  email: string
  role: Exclude<Role, "owner">
  workspace: { id: string; name: string; icon: string; color: ColorToken }
  invited_by: { full_name: string }
}

export type ColorToken =
  "slate" | "blue" | "violet" | "emerald" | "amber" | "rose" | "cyan"

/** Tags: the topic colors plus 11 more (see src/domain/colors.ts). */
export type TagColor =
  | ColorToken
  | "red"
  | "orange"
  | "yellow"
  | "lime"
  | "teal"
  | "sky"
  | "indigo"
  | "purple"
  | "pink"
  | "brown"
  | "stone"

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
  /** The caller's role (sharing). Absent before the backend ships it. */
  role?: Role
  owner?: { id: string; full_name: string }
  member_count?: number
  /** The caller's colour slot in this workspace. */
  my_color?: 0 | 1 | 2
  /** Newest live event of this workspace when read: where live updates resume. */
  last_event_id?: number | null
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
  /** Locked against accidental moves; any editor can unlock it. */
  is_locked: boolean
  tag_ids: string[]
  note_count: number
  attachment_count: number
  created_at: string
  updated_at: string
  /** Who last edited it (user id); null if unknown. */
  updated_by?: string | null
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
  updated_by?: string | null
  /** Increases with every save; sent back as base_version. */
  version?: number
}

export interface TagRead {
  id: string
  workspace_id: string
  name: string
  color: TagColor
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
