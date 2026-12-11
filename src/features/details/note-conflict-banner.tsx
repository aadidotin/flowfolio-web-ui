import { TriangleAlertIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import type { ID } from "@/domain/types"
import { usePersonName } from "@/features/members/person-name"
import { plainText } from "@/lib/text"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { useNoteConflicts } from "./note-conflicts"

/**
 * Shown on a note whose save was refused because someone changed it first.
 * The editor keeps my text (and stays editable) until I choose.
 */
export function NoteConflictBanner({
  noteId,
  workspaceId,
}: {
  noteId: ID
  workspaceId: ID
}) {
  const conflict = useNoteConflicts((s) => s.conflicts[noteId])
  const resolve = useNoteConflicts((s) => s.resolve)
  const name = usePersonName(workspaceId, conflict?.theirs.updated_by ?? null)
  if (!conflict) return null

  const copyMine = async () => {
    const note = useKnowledgeStore.getState().notes[noteId]
    try {
      await navigator.clipboard.writeText(plainText(note?.content))
      toast.success("Your text is copied")
    } catch {
      toast.error("Couldn't copy the text")
    }
  }

  return (
    <div
      role="alert"
      className="mx-3 mt-2 rounded-lg border border-amber-300/70 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-100"
    >
      <p className="flex items-start gap-1.5 font-medium">
        <TriangleAlertIcon className="mt-px size-3.5 shrink-0" />
        {name === "you"
          ? "You changed this note in another tab"
          : `${name ?? "Someone"} changed this note while you were editing`}
      </p>
      <p className="mt-0.5 pl-5 text-amber-900/80 dark:text-amber-100/70">
        You're seeing your version. Keep it, or switch to theirs.
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5 pl-5">
        <Button size="xs" onClick={() => resolve(noteId, "mine")}>
          Keep mine
        </Button>
        <Button
          size="xs"
          variant="outline"
          onClick={() => resolve(noteId, "theirs")}
        >
          Use theirs
        </Button>
        <Button size="xs" variant="ghost" onClick={() => void copyMine()}>
          Copy my text
        </Button>
      </div>
    </div>
  )
}
