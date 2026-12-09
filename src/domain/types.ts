/**
 * Application-level data model.
 *
 * These types are deliberately independent of any UI or canvas library.
 * The canvas (React Flow) and the outline view map *from* these records;
 * they never own them. Every entity has a stable id so a topic keeps its
 * identity when it is moved, re-parented, or rearranged.
 *
 * Records are stored normalised (keyed by id) which mirrors how a REST/
 * GraphQL backend would return them and keeps future API integration simple.
 */

export type ID = string

/** Epoch milliseconds. */
export type Timestamp = number

export type ColorToken =
  | "slate"
  | "blue"
  | "violet"
  | "emerald"
  | "amber"
  | "rose"
  | "cyan"

export interface Workspace {
  id: ID
  name: string
  description: string
  icon: string
  color: ColorToken
  starred: boolean
  archived: boolean
  /** Template this workspace was created from, if any. */
  templateId: string | null
  createdAt: Timestamp
  updatedAt: Timestamp
  lastOpenedAt: Timestamp | null
}

export interface Point {
  x: number
  y: number
}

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
  collapsed: boolean
  createdAt: Timestamp
  updatedAt: Timestamp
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
  /** Rich text stored as HTML (TipTap-compatible). */
  content: string
  createdAt: Timestamp
  updatedAt: Timestamp
}

export interface Tag {
  id: ID
  workspaceId: ID
  name: string
  color: ColorToken
}

export type AttachmentKind = "link" | "image" | "file" | "code"

export interface Attachment {
  id: ID
  topicId: ID
  kind: AttachmentKind
  title: string
  /** URL for links/images/files; source text for code references. */
  value: string
  createdAt: Timestamp
}

/** The full persisted document set. */
export interface KnowledgeData {
  workspaces: Record<ID, Workspace>
  topics: Record<ID, Topic>
  relationships: Record<ID, Relationship>
  notes: Record<ID, Note>
  tags: Record<ID, Tag>
  attachments: Record<ID, Attachment>
}
