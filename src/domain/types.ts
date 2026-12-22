/**
 * Application-level data model.
 *
 * These types are deliberately independent of any UI or canvas library.
 * The canvas (React Flow) and the outline view map *from* these records;
 * they never own them. Every entity has a stable id so a topic keeps its
 * identity when it is moved, re-parented, or rearranged.
 *
 * Records are stored normalised (keyed by id). The store holds the open
 * workspace's content in memory; the API is the source of truth (see
 * src/sync and src/data).
 */
import type { JSONContent } from "@tiptap/react"

import type { FileInfo } from "@/lib/api/types"

export type ID = string

/** Epoch milliseconds. */
export type Timestamp = number

export type ColorToken =
  "slate" | "blue" | "violet" | "emerald" | "amber" | "rose" | "cyan"

/** Tags have more colors than topics: the topic colors plus these. */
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

/** A member's role in a workspace. */
export type Role = "owner" | "editor" | "viewer"

export interface Workspace {
  id: ID
  name: string
  description: string
  icon: string
  color: ColorToken
  starred: boolean
  archived: boolean
  createdAt: Timestamp
  updatedAt: Timestamp
  lastOpenedAt: Timestamp | null
  /** Number of topics, from the server (cards don't load the topics). */
  topicCount: number
  /** Up to 300 topic positions for the card's mini map. */
  preview: PreviewPoint[] | null
  /** My role here; null while unknown (treated as view-only). */
  role: Role | null
  /** The owner (a user id, not a record id). */
  owner: { id: string; fullName: string } | null
  memberCount: number
  /** My colour slot in this workspace (0-2). */
  myColor: 0 | 1 | 2 | null
}

export interface PreviewPoint {
  id: ID
  parentId: ID | null
  x: number
  y: number
}

export interface Point {
  x: number
  y: number
}

/** Which side of its parent a subtopic grows on (see domain/direction). */
export type Direction = "up" | "down" | "left" | "right"

/**
 * A topic (rendered as a card on the canvas).
 *
 * The *hierarchical* relationship lives here as `parentId` + `order`.
 * Independent relationships are stored separately in `Relationship`.
 */
export interface Topic {
  id: ID
  workspaceId: ID
  parentId: ID | null
  /** Sort order among siblings (ascending). */
  order: number
  title: string
  description: string
  icon: string | null
  color: ColorToken | null
  tagIds: ID[]
  position: Point
  /** Side of its parent it grows on; null means right (see domain/direction). */
  direction: Direction | null
  collapsed: boolean
  /** Locked against accidental moves: nothing moves it (see keepLockedInPlace). */
  locked: boolean
  /** Kept in step locally; exact once the topic's notes are loaded. */
  noteCount: number
  attachmentCount: number
  createdAt: Timestamp
  updatedAt: Timestamp
  /** User id of the last editor; null if unknown. */
  updatedBy: string | null
}

export type RelationshipType =
  | "related"
  | "depends-on"
  | "uses"
  | "references"
  | "prerequisite"
  | "implements"
  | "custom"

export type RelationshipDirection = "forward" | "backward" | "both" | "none"

export type LineStyle = "dashed" | "dotted" | "solid"

/** An independent (non-hierarchical) connection between any two topics. */
export interface Relationship {
  id: ID
  workspaceId: ID
  sourceId: ID
  targetId: ID
  type: RelationshipType
  label: string
  direction: RelationshipDirection
  lineStyle: LineStyle
  color: ColorToken | null
  createdAt: Timestamp
  updatedAt: Timestamp
}

export interface Note {
  id: ID
  topicId: ID
  title: string
  /** A TipTap JSON document. */
  content: JSONContent
  createdAt: Timestamp
  updatedAt: Timestamp
  /** User id of the last editor; null if unknown. */
  updatedBy: string | null
  /** The server's version of this note; 0 while unknown. */
  version: number
}

export interface Tag {
  id: ID
  workspaceId: ID
  name: string
  color: TagColor
}

export type AttachmentKind = "link" | "image" | "file" | "code"

export interface Attachment {
  id: ID
  topicId: ID
  kind: AttachmentKind
  title: string
  /** URL for links/images; source text for code; null for an uploaded file. */
  value: string | null
  /** Set for uploaded files and images. */
  file: FileInfo | null
  createdAt: Timestamp
  updatedAt: Timestamp
}

/** Everything the store holds. */
export interface KnowledgeData {
  workspaces: Record<ID, Workspace>
  topics: Record<ID, Topic>
  relationships: Record<ID, Relationship>
  notes: Record<ID, Note>
  tags: Record<ID, Tag>
  attachments: Record<ID, Attachment>
}
