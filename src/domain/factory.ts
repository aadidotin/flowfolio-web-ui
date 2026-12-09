import { nanoid } from "nanoid"

import { layoutTree } from "./layout"
import type { TemplateNode, WorkspaceTemplate } from "./templates"
import type {
  Attachment,
  ColorToken,
  ID,
  KnowledgeData,
  Note,
  Relationship,
  Tag,
  Topic,
  Workspace,
} from "./types"

export const newId = (prefix: string): ID => `${prefix}_${nanoid(10)}`

export function emptyData(): KnowledgeData {
  return {
    workspaces: {},
    topics: {},
    relationships: {},
    notes: {},
    tags: {},
    attachments: {},
  }
}

export interface NewWorkspaceInput {
  name: string
  description?: string
  icon?: string
  color?: ColorToken
  templateId?: string | null
}

export function makeWorkspace(
  input: NewWorkspaceInput,
  now = Date.now()
): Workspace {
  return {
    id: newId("ws"),
    name: input.name.trim() || "Untitled workspace",
    description: input.description?.trim() ?? "",
    icon: input.icon ?? "🗂️",
    color: input.color ?? "blue",
    starred: false,
    archived: false,
    templateId: input.templateId ?? null,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: null,
  }
}

const TAG_COLORS: ColorToken[] = [
  "blue",
  "violet",
  "emerald",
  "amber",
  "rose",
  "cyan",
]

/**
 * Turns a declarative template into concrete records scoped to a workspace.
 * Every topic gets a fresh stable id; hierarchy and independent
 * relationships are produced as separate record sets.
 */
export function instantiateTemplate(
  workspaceId: ID,
  template: WorkspaceTemplate,
  now = Date.now()
): Omit<KnowledgeData, "workspaces"> {
  const out = emptyData()
  const idByTitle = new Map<string, ID>()
  const tagIdByName = new Map<string, ID>()

  const ensureTag = (name: string): ID => {
    const existing = tagIdByName.get(name)
    if (existing) return existing
    const tag: Tag = {
      id: newId("tag"),
      workspaceId,
      name,
      color: TAG_COLORS[tagIdByName.size % TAG_COLORS.length],
    }
    tagIdByName.set(name, tag.id)
    out.tags[tag.id] = tag
    return tag.id
  }

  // Stagger timestamps slightly so "recently modified" ordering is stable.
  let tick = 0
  const visit = (node: TemplateNode, parentId: ID | null, order: number) => {
    const ts = now - tick++ * 60_000
    const topic: Topic = {
      id: newId("tp"),
      workspaceId,
      parentId,
      order,
      title: node.title,
      description: node.description ?? "",
      icon: node.icon ?? null,
      color: node.color ?? null,
      tagIds: (node.tags ?? []).map(ensureTag),
      position: { x: 0, y: 0 },
      collapsed: false,
      createdAt: ts,
      updatedAt: ts,
    }
    out.topics[topic.id] = topic
    idByTitle.set(node.title, topic.id)

    for (const n of node.notes ?? []) {
      const note: Note = {
        id: newId("nt"),
        topicId: topic.id,
        ...n,
        createdAt: ts,
        updatedAt: ts,
      }
      out.notes[note.id] = note
    }
    for (const l of node.links ?? []) {
      const att: Attachment = {
        id: newId("at"),
        topicId: topic.id,
        kind: "link",
        title: l.title,
        value: l.url,
        createdAt: ts,
      }
      out.attachments[att.id] = att
    }
    node.children?.forEach((child, i) => visit(child, topic.id, i))
  }
  template.roots.forEach((root, i) => visit(root, null, i))

  const positions = layoutTree(Object.values(out.topics))
  for (const id of Object.keys(positions))
    out.topics[id].position = positions[id]

  for (const rel of template.relations) {
    const sourceId = idByTitle.get(rel.from)
    const targetId = idByTitle.get(rel.to)
    if (!sourceId || !targetId) continue
    const r: Relationship = {
      id: newId("rl"),
      workspaceId,
      sourceId,
      targetId,
      type: rel.type,
      label: rel.label ?? "",
      direction: rel.type === "related" ? "none" : "forward",
      lineStyle: "dashed",
      color: null,
      createdAt: now,
      updatedAt: now,
    }
    out.relationships[r.id] = r
  }

  return out
}

/** Creates a blank workspace's single starting topic. */
export function makeRootTopic(workspace: Workspace, now = Date.now()): Topic {
  return {
    id: newId("tp"),
    workspaceId: workspace.id,
    parentId: null,
    order: 0,
    title: workspace.name,
    description: "",
    icon: workspace.icon,
    color: workspace.color,
    tagIds: [],
    position: { x: 0, y: 0 },
    collapsed: false,
    createdAt: now,
    updatedAt: now,
  }
}

export function mergeData(
  target: KnowledgeData,
  source: Partial<KnowledgeData>
): KnowledgeData {
  return {
    workspaces: { ...target.workspaces, ...source.workspaces },
    topics: { ...target.topics, ...source.topics },
    relationships: { ...target.relationships, ...source.relationships },
    notes: { ...target.notes, ...source.notes },
    tags: { ...target.tags, ...source.tags },
    attachments: { ...target.attachments, ...source.attachments },
  }
}
