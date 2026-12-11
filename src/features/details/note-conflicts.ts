import type { JSONContent } from "@tiptap/react"
import { toast } from "sonner"
import { create } from "zustand"
import { fromApi } from "@/data/mappers"
import type { ID, Note } from "@/domain/types"
import type { NoteRead } from "@/lib/api/types"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { dropNoteOps } from "@/sync/queue"

export interface NoteConflict {
  /** My text: as refused, then as I keep typing. The only sure copy of it. */
  mine: { title: string; content: JSONContent }
  /** The version my text is based on. */
  base: number
  /** The server's copy, which someone changed meanwhile. */
  theirs: NoteRead
}

interface NoteConflictsState {
  conflicts: Record<ID, NoteConflict>
  /** The server refused my save of this note: someone changed it first. */
  record: (noteId: ID, theirs: NoteRead) => void
  /** A newer copy of theirs arrived (a reload) while the conflict is open. */
  refreshTheirs: (noteId: ID, theirs: NoteRead) => void
  /**
   * "theirs": take their copy (my unsent saves are dropped). "mine": put my
   * text back on top of their copy (a normal save, based on their version).
   */
  resolve: (noteId: ID, choice: "theirs" | "mine") => void
  /** Sign-out. */
  clear: () => void
}

const knowledge = () => useKnowledgeStore.getState()

/**
 * Notes whose save was refused because someone changed them meanwhile.
 * The editor keeps showing my text until the person chooses.
 */
export const useNoteConflicts = create<NoteConflictsState>()((set, get) => ({
  conflicts: {},

  record: (noteId, theirs) => {
    const note = knowledge().notes[noteId]
    const open = get().conflicts[noteId]
    const mine = note
      ? { title: note.title, content: note.content }
      : open?.mine
    if (!mine) return
    // Said once: the banner on the note carries it from there.
    if (!open)
      toast.warning(
        `Someone changed “${mine.title || "Untitled note"}” while you were editing`,
        { description: "Open the note to keep your version or theirs." }
      )
    set((s) => ({
      conflicts: {
        ...s.conflicts,
        [noteId]: { mine, base: open?.base ?? note?.version ?? 0, theirs },
      },
    }))
  },

  refreshTheirs: (noteId, theirs) =>
    set((s) => {
      const conflict = s.conflicts[noteId]
      if (!conflict || (conflict.theirs.version ?? 0) >= (theirs.version ?? 0))
        return s
      return {
        conflicts: { ...s.conflicts, [noteId]: { ...conflict, theirs } },
      }
    }),

  resolve: (noteId, choice) => {
    const conflict = get().conflicts[noteId]
    if (!conflict) return
    // (Typing after the conflict is already in `mine`: see below.)
    const { mine } = conflict
    // Saves of my text still waiting would land on top of theirs.
    dropNoteOps(noteId)
    knowledge().replaceNoteSilently(fromApi.note(conflict.theirs))
    if (choice === "mine") knowledge().updateNote(noteId, mine)
    set((s) => {
      const conflicts = { ...s.conflicts }
      delete conflicts[noteId]
      return { conflicts }
    })
  },

  clear: () => set({ conflicts: {} }),
}))

export const hasOpenConflicts = () =>
  Object.keys(useNoteConflicts.getState().conflicts).length > 0

/**
 * For a reload that brings the server's copy of a note while its conflict is
 * open: the note as I have it (my text, on my version), and theirs is kept
 * aside. Null when there's no conflict: use the server's copy.
 */
export function conflictedNote(server: Note, local: Note | undefined) {
  const state = useNoteConflicts.getState()
  const conflict = state.conflicts[server.id]
  if (!conflict) return null
  return (
    local ?? {
      ...server,
      title: conflict.mine.title,
      content: conflict.mine.content,
      version: conflict.base,
    }
  )
}

// Keep `mine` current while I type: a reload drops the workspace's notes
// from the store, and this is then the only copy of my text.
useKnowledgeStore.subscribe((s, prev) => {
  if (s.notes === prev.notes) return
  for (const [id, conflict] of Object.entries(
    useNoteConflicts.getState().conflicts
  )) {
    const note = s.notes[id]
    if (
      note &&
      note.version === conflict.base &&
      (note.title !== conflict.mine.title ||
        note.content !== conflict.mine.content)
    )
      useNoteConflicts.setState((st) => ({
        conflicts: {
          ...st.conflicts,
          [id]: {
            ...conflict,
            mine: { title: note.title, content: note.content },
          },
        },
      }))
  }
})

// Closing the tab would lose my text: ask first.
window.addEventListener("beforeunload", (event) => {
  if (hasOpenConflicts()) event.preventDefault()
})
