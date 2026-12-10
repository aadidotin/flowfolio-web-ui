import { useEffect, useState } from "react"

import type { ColorToken } from "@/domain/types"
import { request } from "@/lib/api/client"
import { isAbort } from "@/lib/api/errors"
import type { TemplateSummary } from "@/lib/api/types"
import type { PreviewTopic } from "@/components/app/workspace-preview"

export interface Template {
  id: string
  name: string
  description: string
  icon: string
  color: ColorToken
  category: string
  topicCount: number
  relationshipCount: number
  preview: PreviewTopic[]
}

const toTemplate = (t: TemplateSummary): Template => ({
  id: t.id,
  name: t.name,
  description: t.description,
  icon: t.icon,
  color: t.color,
  category: t.category,
  topicCount: t.topic_count,
  relationshipCount: t.relationship_count,
  preview: t.preview.map((p) => ({
    id: String(p.key),
    parentId: p.parent_key === null ? null : String(p.parent_key),
    position: { x: p.x, y: p.y },
  })),
})

/** Fetched once per session. */
let cache: Promise<Template[]> | null = null

function fetchTemplates() {
  cache ??= request<{ items: TemplateSummary[] }>("/v1/templates")
    .then((res) => res.items.map(toTemplate))
    .catch((error: unknown) => {
      cache = null // try again next time
      throw error
    })
  return cache
}

export function useTemplates() {
  const [state, setState] = useState<{
    templates: Template[]
    status: "loading" | "ready" | "error"
  }>({ templates: [], status: "loading" })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    fetchTemplates().then(
      (templates) => live && setState({ templates, status: "ready" }),
      (error: unknown) =>
        live && !isAbort(error) && setState({ templates: [], status: "error" })
    )
    return () => {
      live = false
    }
  }, [attempt])

  const retry = () => {
    setState({ templates: [], status: "loading" })
    setAttempt((n) => n + 1)
  }
  return { ...state, retry }
}
