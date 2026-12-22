/**
 * API ⇄ domain conversion. Every ID that comes from the server passes
 * through `toLocal()`, so a record this browser created keeps its local key.
 */
import type {
  Attachment,
  Note,
  Relationship,
  Tag,
  Topic,
  Workspace,
} from "@/domain/types"
import type * as W from "@/lib/api/types"
import { toLocal } from "@/sync/ids"

const time = (iso: string) => Date.parse(iso)

export const fromApi = {
  workspace: (
    w: W.WorkspaceRead & { preview?: W.PreviewTopic[] | null }
  ): Workspace => ({
    id: toLocal(w.id),
    name: w.name,
    description: w.description,
    icon: w.icon,
    color: w.color,
    starred: w.is_starred,
    archived: w.is_archived,
    createdAt: time(w.created_at),
    updatedAt: time(w.updated_at),
    lastOpenedAt: w.last_opened_at ? time(w.last_opened_at) : null,
    topicCount: w.topic_count,
    // User ids aren't record ids: they stay as the server sends them.
    role: w.role ?? null,
    owner: w.owner ? { id: w.owner.id, fullName: w.owner.full_name } : null,
    memberCount: w.member_count ?? 1,
    myColor: w.my_color ?? null,
    preview: w.preview
      ? w.preview.map((p) => ({
          id: toLocal(p.id),
          parentId: p.parent_id && toLocal(p.parent_id),
          x: p.x,
          y: p.y,
        }))
      : null,
  }),

  topic: (t: W.TopicRead): Topic => ({
    id: toLocal(t.id),
    workspaceId: toLocal(t.workspace_id),
    parentId: t.parent_id && toLocal(t.parent_id),
    order: t.sort_order,
    title: t.title,
    description: t.description,
    icon: t.icon,
    color: t.color,
    tagIds: t.tag_ids.map(toLocal),
    position: { x: t.position_x, y: t.position_y },
    direction: t.direction ?? null,
    collapsed: t.is_collapsed,
    locked: t.is_locked ?? false,
    noteCount: t.note_count,
    attachmentCount: t.attachment_count,
    createdAt: time(t.created_at),
    updatedAt: time(t.updated_at),
    updatedBy: t.updated_by ?? null,
  }),

  relationship: (r: W.RelationshipRead): Relationship => ({
    id: toLocal(r.id),
    workspaceId: toLocal(r.workspace_id),
    sourceId: toLocal(r.source_topic_id),
    targetId: toLocal(r.target_topic_id),
    type: r.relationship_type,
    label: r.label,
    direction: r.direction,
    lineStyle: r.line_style,
    color: r.color,
    createdAt: time(r.created_at),
    updatedAt: time(r.updated_at),
  }),

  note: (n: W.NoteRead): Note => ({
    id: toLocal(n.id),
    topicId: toLocal(n.topic_id),
    title: n.title,
    content: n.content,
    createdAt: time(n.created_at),
    updatedAt: time(n.updated_at),
    updatedBy: n.updated_by ?? null,
    version: n.version ?? 0,
  }),

  tag: (t: W.TagRead): Tag => ({
    id: toLocal(t.id),
    workspaceId: toLocal(t.workspace_id),
    name: t.name,
    color: t.color,
  }),

  attachment: (a: W.AttachmentRead): Attachment => ({
    id: toLocal(a.id),
    topicId: toLocal(a.topic_id),
    kind: a.kind,
    title: a.title,
    value: a.value,
    file: a.file,
    createdAt: time(a.created_at),
    updatedAt: time(a.updated_at),
  }),
}

/** Drops undefined keys (null stays: it means "clear"). */
export function compact<T extends Record<string, unknown>>(o: T) {
  return Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined)
  ) as Partial<T>
}

/** Domain records → API bodies, for creates. */
export const toApi = {
  topicCreate: (t: Topic, index: number) => ({
    parent_id: t.parentId,
    index,
    title: t.title,
    description: t.description,
    icon: t.icon,
    color: t.color,
    position_x: t.position.x,
    position_y: t.position.y,
    direction: t.direction ?? undefined,
    is_collapsed: t.collapsed,
    is_locked: t.locked,
  }),
  relationshipCreate: (r: Relationship) => ({
    source_topic_id: r.sourceId,
    target_topic_id: r.targetId,
    relationship_type: r.type,
    label: r.label,
    direction: r.direction,
    line_style: r.lineStyle,
    color: r.color,
  }),
  noteCreate: (n: Note) => ({ title: n.title, content: n.content }),
  attachmentCreate: (a: Attachment) => ({
    kind: a.kind,
    title: a.title,
    value: a.value,
  }),
  tagCreate: (t: Tag) => ({ name: t.name, color: t.color }),
}
