import { emptyData, mergeData } from "./factory"
import { buildWorkspace } from "./operations"
import type { KnowledgeData } from "./types"

const HOUR = 3_600_000
const DAY = 24 * HOUR

/** Demo content shown on first launch (and after "Reset demo data"). */
export function createSeedData(now = Date.now()): KnowledgeData {
  let data = emptyData()

  const add = (
    input: Parameters<typeof buildWorkspace>[0],
    opts: {
      age: number
      opened?: number
      starred?: boolean
      archived?: boolean
    }
  ) => {
    const { workspace, data: wsData } = buildWorkspace(input, now - opts.age)
    workspace.starred = !!opts.starred
    workspace.archived = !!opts.archived
    workspace.lastOpenedAt = opts.opened != null ? now - opts.opened : null
    data = mergeData(data, wsData)
  }

  add(
    {
      name: "Computer Science",
      description: "Languages, frameworks and databases I work with.",
      icon: "💻",
      color: "blue",
      templateId: "programming",
    },
    { age: 2 * HOUR, opened: 1 * HOUR, starred: true }
  )
  add(
    {
      name: "Platform Architecture",
      description: "Service map for the core platform.",
      icon: "🏗️",
      color: "violet",
      templateId: "software-architecture",
    },
    { age: 1 * DAY, opened: 20 * HOUR }
  )
  add(
    {
      name: "Sleep & Memory Research",
      description: "Thesis literature map.",
      icon: "🔬",
      color: "cyan",
      templateId: "research-mapping",
    },
    { age: 3 * DAY, opened: 2 * DAY, starred: true }
  )
  add(
    {
      name: "Personal Knowledge Base",
      description: "Areas, projects and resources.",
      icon: "🧠",
      color: "slate",
      templateId: "pkm",
    },
    { age: 6 * DAY }
  )
  add(
    {
      name: "Biology 101 (Spring)",
      description: "Last semester's study notes.",
      icon: "🧬",
      color: "amber",
      templateId: "study-notes",
    },
    { age: 40 * DAY, archived: true }
  )

  return data
}
