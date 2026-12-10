import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Kbd } from "@/components/ui/kbd"
import { useUIStore } from "@/store/ui-store"
import { MOD_KEY } from "./app-sidebar"

const mod = MOD_KEY === "⌘" ? "⌘" : "Ctrl"

const GROUPS: { title: string; items: [string, string[]][] }[] = [
  {
    title: "General",
    items: [
      ["Search everything", [mod, "K"]],
      ["Undo", [mod, "Z"]],
      ["Redo", [mod, "Shift", "Z"]],
      ["Toggle details panel", ["I"]],
      ["Keyboard shortcuts", ["?"]],
      ["Toggle dark mode", ["D"]],
      ["Close / clear selection", ["Esc"]],
    ],
  },
  {
    title: "Topics (map & outline)",
    items: [
      ["New subtopic", ["Tab"]],
      ["New sibling", ["Enter"]],
      ["Rename", ["F2"]],
      ["Delete", ["Del"]],
      ["Duplicate", [mod, "D"]],
      ["Move to…", ["M"]],
      ["Walk the hierarchy", ["←", "↑", "↓", "→"]],
    ],
  },
  {
    title: "Map",
    items: [
      ["New topic", ["N"]],
      ["New sibling before (left or above)", ["Shift", "Enter"]],
      ["Edit card", ["E"]],
      ["Connect to another topic", ["C"]],
      ["Collapse / expand branch", ["."]],
      ["Reorder among siblings", [mod, "↑ / ↓"]],
      ["Copy / paste", [mod, "C / V"]],
      ["Select all", [mod, "A"]],
      ["Fit to screen", ["Shift", "1"]],
      ["Zoom to selection", ["Shift", "2"]],
      ["Zoom in / out", ["+ / −"]],
      ["Pan", ["Space", "drag"]],
      ["Multi-select / box select", ["Shift", "click / drag"]],
      ["Move a card in a straight line", ["Shift", "drag a card"]],
    ],
  },
  {
    title: "Outline",
    items: [
      ["Reorder", ["Alt", "↑ / ↓"]],
      ["Indent / outdent", ["Alt", "→ / ←"]],
      ["Collapse / expand", ["← / →"]],
    ],
  },
  {
    title: "Notes editor",
    items: [
      ["Bold / italic", [mod, "B / I"]],
      ["Heading", ["##", "Space"]],
      ["Bulleted / numbered list", ["- / 1.", "Space"]],
      ["Checklist", ["[ ]", "Space"]],
      ["Code block", ["```"]],
    ],
  },
]

export function ShortcutsDialog() {
  const open = useUIStore((s) => s.shortcutsOpen)
  const setOpen = useUIStore((s) => s.setShortcutsOpen)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[85svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            Shortcuts never fire while you are typing in a field or note.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {GROUPS.map((g) => (
            <section key={g.title}>
              <h3 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {g.title}
              </h3>
              <dl className="flex flex-col gap-1.5">
                {g.items.map(([label, keys]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <dt>{label}</dt>
                    <dd className="flex shrink-0 items-center gap-1">
                      {keys.map((k) => (
                        <Kbd key={k}>{k}</Kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
