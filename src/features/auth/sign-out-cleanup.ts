/**
 * What must not carry over from one account to the next in this browser.
 * Imported once from main.tsx.
 */
import { closeWorkspace } from "@/data/loaders"
import {
  hasOpenConflicts,
  useNoteConflicts,
} from "@/features/details/note-conflicts"
import { clearIds } from "@/sync/ids"
import { flush, stopQueue } from "@/sync/queue"
import { useCanvasStore } from "@/store/canvas-store"
import { clearHistory } from "@/store/history"
import { useKnowledgeStore } from "@/store/knowledge-store"
import { useUIStore } from "@/store/ui-store"
import { beforeSignOut, onSignOut } from "./session"

// Signing out on purpose: send unsaved changes first. Throws after 5 s, so
// the menu can offer "Sign out anyway".
beforeSignOut(() => flush(5_000))
// A note conflict not settled yet: my text exists only in this tab.
beforeSignOut(async () => {
  if (hasOpenConflicts()) throw new Error("A note conflict is still open")
})

onSignOut((reason) => {
  // Unsent changes are kept for this user's next sign-in (they're stored
  // per user), except after "Sign out anyway", which chose to drop them.
  stopQueue({ discard: reason === "user" })
  clearIds()
  clearHistory() // undo/redo must not cross accounts
  closeWorkspace()
  useKnowledgeStore.getState().reset()
  useNoteConflicts.getState().clear()
  useCanvasStore.getState().clearSelection()
  useUIStore.setState({
    viewports: {},
    viewModes: {},
    commandOpen: false,
    confirm: null,
  })
})
