import {
  ChevronDownIcon,
  FileTextIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import type { Note, Topic } from "@/domain/types"
import { DELETE_UNDO_MS } from "@/sync/queue"
import { plainText } from "@/lib/text"
import { timeAgo, useNow } from "@/lib/time"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { ContentGate } from "./content-gate"
import { useCanEdit } from "@/features/workspace/use-can-edit"
import { NoteConflictBanner } from "./note-conflict-banner"
import { NoteEditor } from "./note-editor"
import { useFieldDraft } from "./use-field-draft"
import { NoteLockBanner } from "./note-lock-banner"
import type { Editor } from "@tiptap/react"
import { saveNoteContent } from "@/live/note-lock"
import { useNoteLock } from "@/live/use-note-lock"
import { useTopicNotes } from "./use-topic-content"
import { usePersonName } from "@/features/members/person-name"

export function NotesTab({ topic }: { topic: Topic }) {
  return (
    <ContentGate topicId={topic.id} what="notes">
      <NotesList topic={topic} />
    </ContentGate>
  )
}

function NotesList({ topic }: { topic: Topic }) {
  const notes = useTopicNotes(topic.id)
  const addNote = useKnowledgeStore((s) => s.addNote)
  const editable = useCanEdit(topic.workspaceId)
  const [fresh, setFresh] = useState<string | null>(null)

  const create = () => setFresh(addNote(topic.id))

  if (notes.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-[2px] border border-dashed border-foreground/20 px-6 py-10 text-center">
        <div className="flex size-10 items-center justify-center rounded-full bg-muted">
          <FileTextIcon className="size-5 text-muted-foreground" />
        </div>
        <div>
          <p className="text-sm font-medium">No notes yet</p>
          {editable && (
            <p className="mt-1 text-xs text-muted-foreground">
              Capture explanations, checklists, code and links for “
              {topic.title || "this topic"}”.
            </p>
          )}
        </div>
        {editable && (
          <Button size="sm" onClick={create}>
            <PlusIcon /> New note
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {notes.map((note) => (
        <NoteCard
          key={note.id}
          note={note}
          autoFocus={note.id === fresh}
          editable={editable}
        />
      ))}
      {editable && (
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          onClick={create}
        >
          <PlusIcon /> New note
        </Button>
      )}
    </div>
  )
}

function NoteCard({
  note,
  autoFocus,
  editable,
}: {
  note: Note
  autoFocus: boolean
  editable: boolean
}) {
  const updateNote = useKnowledgeStore((s) => s.updateNote)
  const deleteNote = useKnowledgeStore((s) => s.deleteNote)
  // The title changed elsewhere (others, undo): shown unless I'm typing it.
  const titleDraft = useFieldDraft(note.title)
  const { value: title, setValue: setTitle } = titleDraft
  const [open, setOpen] = useState(true)
  const now = useNow()
  const workspaceId = useKnowledgeStore(
    (s) => s.topics[note.topicId]?.workspaceId ?? ""
  )
  const editedBy = usePersonName(workspaceId, note.updatedBy)
  // One editor at a time: who holds this note, if not me here.
  const { view, lock } = useNoteLock(note.id)
  const editorRef = useRef<Editor | null>(null)
  const takenByOther = view.kind === "other" || view.kind === "refused"
  const copyMine = async () => {
    try {
      await navigator.clipboard.writeText(editorRef.current?.getText() ?? "")
      toast.success("Your text is copied")
    } catch {
      toast.error("Couldn't copy the text")
    }
  }

  const remove = () => {
    const { restore } = deleteNote(note.id)
    toast("Note deleted", {
      duration: DELETE_UNDO_MS,
      action: {
        label: "Undo",
        onClick: () => {
          if (!restore()) toast("Too late to undo: it was already deleted")
        },
      },
    })
  }

  return (
    <article
      aria-label={note.title || "Untitled note"}
      className="group/note rounded-md border bg-card shadow-xs transition-[box-shadow,border-color] focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/15"
    >
      <header className="flex items-center gap-1 px-3 pt-2">
        <button
          type="button"
          aria-label={open ? "Collapse note" : "Expand note"}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="-ml-1 rounded p-0.5 text-muted-foreground hover:bg-muted"
        >
          <ChevronDownIcon
            className={cn("size-4 transition-transform", !open && "-rotate-90")}
          />
        </button>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onFocus={titleDraft.start}
          onBlur={() => {
            if (titleDraft.changed && title.trim() !== note.title)
              updateNote(note.id, { title: title.trim() })
            titleDraft.end()
          }}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          readOnly={!editable || takenByOther}
          placeholder="Untitled note"
          aria-label="Note title"
          maxLength={120}
          className="h-7 min-w-0 flex-1 rounded bg-transparent px-1 text-sm font-medium outline-none placeholder:text-muted-foreground/70 focus-visible:bg-muted/60"
        />
        <span
          title={editedBy ? `Edited by ${editedBy}` : undefined}
          className="max-w-[45%] shrink-0 truncate text-[11px] text-muted-foreground tabular-nums"
        >
          {editedBy && `Edited by ${editedBy} · `}
          {timeAgo(note.updatedAt, now)}
        </span>
        {editable && (
          <button
            type="button"
            aria-label="Delete note"
            onClick={remove}
            className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2Icon className="size-3.5" />
          </button>
        )}
      </header>
      <NoteConflictBanner noteId={note.id} workspaceId={workspaceId} />
      {editable && <NoteLockBanner view={view} onCopy={copyMine} />}
      {open ? (
        <div className="px-3 pt-1 pb-2">
          <NoteEditor
            content={note.content}
            autoFocus={autoFocus}
            editable={editable}
            locked={view.kind === "other"}
            frozen={view.kind === "refused"}
            onFocus={editable ? lock.focus : undefined}
            onKeystroke={editable ? lock.keystroke : undefined}
            onBlur={editable ? lock.blur : undefined}
            editorRef={editorRef}
            onChange={(content) => saveNoteContent(note.id, content)}
          />
        </div>
      ) : (
        <p className="line-clamp-2 px-3 pt-0.5 pb-2.5 pl-8 text-xs text-muted-foreground">
          {plainText(note.content) || "Empty note"}
        </p>
      )}
    </article>
  )
}
