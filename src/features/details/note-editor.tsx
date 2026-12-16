import Highlight from "@tiptap/extension-highlight"
import Placeholder from "@tiptap/extension-placeholder"
import TaskItem from "@tiptap/extension-task-item"
import TaskList from "@tiptap/extension-task-list"
import {
  EditorContent,
  useEditor,
  useEditorState,
  type Editor,
  type JSONContent,
} from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import {
  BoldIcon,
  CodeXmlIcon,
  HighlighterIcon,
  ItalicIcon,
  Heading2Icon,
  LinkIcon,
  ListChecksIcon,
  ListIcon,
  ListOrderedIcon,
  QuoteIcon,
  UnlinkIcon,
} from "lucide-react"
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"
import { cn } from "cn"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { MOD_KEY } from "@/components/app/app-sidebar"

/** Save after a short pause in typing… */
const SAVE_DELAY = 350
/** …but at least this often while typing without pause. */
const SAVE_MAX_WAIT = 1000

/** Empty documents compare equal however TipTap shapes them. */
const isEmptyDoc = (doc: JSONContent) =>
  (doc.content ?? []).every(
    (node) => node.type === "paragraph" && !node.content?.length
  )
const key = (doc: JSONContent) => (isEmptyDoc(doc) ? "" : JSON.stringify(doc))

/**
 * Rich-text editor for a single note. Content is a TipTap JSON document;
 * changes are saved (debounced) through `onChange`, and flushed when the
 * editor unmounts.
 */
export function NoteEditor({
  content,
  onChange,
  placeholder = "Write something…",
  autoFocus = false,
  editable = true,
  locked = false,
  frozen = false,
  onFocus,
  onKeystroke,
  onBlur,
  editorRef,
}: {
  content: JSONContent
  onChange: (doc: JSONContent) => void
  placeholder?: string
  autoFocus?: boolean
  /** False: read only (a view-only workspace), with no toolbar. */
  editable?: boolean
  /** Someone else is editing it: read only, following their text. */
  locked?: boolean
  /** My typing was refused: read only, my text kept on screen, unsaved. */
  frozen?: boolean
  onFocus?: () => void
  onKeystroke?: () => void
  /** After the last change is flushed. */
  onBlur?: () => void
  editorRef?: RefObject<Editor | null>
}) {
  const canType = editable && !locked && !frozen
  const timer = useRef<number | undefined>(undefined)
  const pending = useRef<JSONContent | null>(null)
  /** When the unsaved change started (for SAVE_MAX_WAIT). */
  const pendingSince = useRef<number | null>(null)
  /** The last document sent or received, serialised for comparison. */
  const lastSaved = useRef(key(content))
  const onChangeRef = useRef(onChange)
  const activity = useRef({ onFocus, onKeystroke, onBlur })
  const frozenRef = useRef(frozen)
  useEffect(() => {
    onChangeRef.current = onChange
    activity.current = { onFocus, onKeystroke, onBlur }
    frozenRef.current = frozen
  })

  const flush = () => {
    window.clearTimeout(timer.current)
    if (frozenRef.current) {
      // Refused: what I typed stays on screen only.
      pending.current = null
      pendingSince.current = null
      return
    }
    if (
      pending.current !== null &&
      key(pending.current) !== lastSaved.current
    ) {
      lastSaved.current = key(pending.current)
      onChangeRef.current(pending.current)
    }
    pending.current = null
    pendingSince.current = null
  }
  const flushRef = useRef(flush)
  useEffect(() => {
    flushRef.current = flush
  })

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
      }),
      Highlight,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder }),
    ],
    content,
    editable: canType,
    autofocus: autoFocus && canType ? "end" : false,
    editorProps: {
      attributes: { class: "note-content", "aria-label": "Note content" },
    },
    onUpdate: ({ editor }) => {
      activity.current.onKeystroke?.()
      pending.current = editor.getJSON()
      const now = Date.now()
      pendingSince.current ??= now
      window.clearTimeout(timer.current)
      if (now - pendingSince.current >= SAVE_MAX_WAIT) flushRef.current()
      else
        timer.current = window.setTimeout(() => flushRef.current(), SAVE_DELAY)
    },
    onFocus: () => activity.current.onFocus?.(),
    onBlur: () => {
      flushRef.current()
      activity.current.onBlur?.()
    },
  })
  useEffect(() => {
    if (editorRef) editorRef.current = editor
  }, [editor, editorRef])

  // The role, or who is editing, can change while the note is open.
  useEffect(() => {
    if (editor && editor.isEditable !== canType)
      editor.setEditable(canType, false)
  }, [editor, canType])

  // No longer refused: show the note as it is now (my typing was dropped).
  const wasFrozen = useRef(frozen)
  useEffect(() => {
    if (!editor || frozen === wasFrozen.current) return
    wasFrozen.current = frozen
    if (frozen) return
    lastSaved.current = key(content)
    editor.commands.setContent(content, { emitUpdate: false })
  }, [frozen, content, editor])

  // Flush unsaved changes when the editor goes away.
  useEffect(() => () => flushRef.current(), [])

  // Content changed elsewhere (undo, someone else typing): load it unless
  // I'm typing, or my refused text is on screen.
  useEffect(() => {
    if (!editor || frozen || key(content) === lastSaved.current) return
    if (editor.isFocused && canType) return
    lastSaved.current = key(content)
    editor.commands.setContent(content, { emitUpdate: false })
  }, [content, editor, frozen, canType])

  if (!editor) return null
  return (
    <div className="group/editor flex flex-col">
      {canType && <Toolbar editor={editor} />}
      <EditorContent editor={editor} />
    </div>
  )
}

function ToolButton({
  label,
  shortcut,
  active,
  onClick,
  children,
}: {
  label: string
  shortcut?: string
  active?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          aria-pressed={active}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClick}
          className={cn(
            "flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground [&_svg]:size-3.5",
            active && "bg-muted text-foreground"
          )}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {label}
        {shortcut && <span className="ml-1.5 opacity-60">{shortcut}</span>}
      </TooltipContent>
    </Tooltip>
  )
}

function Toolbar({ editor }: { editor: Editor }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      highlight: e.isActive("highlight"),
      h2: e.isActive("heading", { level: 2 }),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      codeBlock: e.isActive("codeBlock"),
      link: e.isActive("link"),
      href: (e.getAttributes("link").href as string | undefined) ?? "",
    }),
  })
  const [linkOpen, setLinkOpen] = useState(false)
  const chain = () => editor.chain().focus()
  const mod = MOD_KEY === "⌘" ? "⌘" : "Ctrl+"

  return (
    // Only the note being edited shows its toolbar (focus stays inside the
    // card while using it, since buttons don't take focus).
    <div className="sticky top-0 z-10 -mx-1 mb-1 hidden flex-col bg-card/85 backdrop-blur-md group-focus-within/note:flex">
      <div
        role="toolbar"
        aria-label="Formatting"
        className="flex flex-wrap items-center gap-0.5 border-b pb-1"
      >
        <ToolButton
          label="Heading"
          shortcut="## "
          active={s.h2}
          onClick={() => chain().toggleHeading({ level: 2 }).run()}
        >
          <Heading2Icon />
        </ToolButton>
        <span className="mx-0.5 h-4 w-px bg-border" />
        <ToolButton
          label="Bold"
          shortcut={`${mod}B`}
          active={s.bold}
          onClick={() => chain().toggleBold().run()}
        >
          <BoldIcon />
        </ToolButton>
        <ToolButton
          label="Italic"
          shortcut={`${mod}I`}
          active={s.italic}
          onClick={() => chain().toggleItalic().run()}
        >
          <ItalicIcon />
        </ToolButton>
        <ToolButton
          label="Highlight"
          active={s.highlight}
          onClick={() => chain().toggleHighlight().run()}
        >
          <HighlighterIcon />
        </ToolButton>
        <ToolButton
          label={s.link ? "Edit link" : "Link"}
          active={s.link || linkOpen}
          onClick={() => setLinkOpen((o) => !o)}
        >
          <LinkIcon />
        </ToolButton>
        <span className="mx-0.5 h-4 w-px bg-border" />
        <ToolButton
          label="Bulleted list"
          active={s.bullet}
          onClick={() => chain().toggleBulletList().run()}
        >
          <ListIcon />
        </ToolButton>
        <ToolButton
          label="Numbered list"
          active={s.ordered}
          onClick={() => chain().toggleOrderedList().run()}
        >
          <ListOrderedIcon />
        </ToolButton>
        <ToolButton
          label="Checklist"
          active={s.task}
          onClick={() => chain().toggleTaskList().run()}
        >
          <ListChecksIcon />
        </ToolButton>
        <ToolButton
          label="Quote"
          active={s.quote}
          onClick={() => chain().toggleBlockquote().run()}
        >
          <QuoteIcon />
        </ToolButton>
        <ToolButton
          label="Code block"
          active={s.codeBlock}
          onClick={() => chain().toggleCodeBlock().run()}
        >
          <CodeXmlIcon />
        </ToolButton>
      </div>
      {linkOpen && (
        <LinkInput
          key={s.href}
          initial={s.href}
          hasLink={s.link}
          onApply={(href) => {
            if (href) chain().extendMarkRange("link").setLink({ href }).run()
            else chain().extendMarkRange("link").unsetLink().run()
            setLinkOpen(false)
          }}
          onCancel={() => {
            setLinkOpen(false)
            editor.commands.focus()
          }}
        />
      )}
    </div>
  )
}

function LinkInput({
  initial,
  hasLink,
  onApply,
  onCancel,
}: {
  initial: string
  hasLink: boolean
  onApply: (href: string) => void
  onCancel: () => void
}) {
  const [value, setValue] = useState(initial)
  const normalize = (v: string) => {
    const t = v.trim()
    if (!t) return ""
    return /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`
  }
  return (
    <div className="flex items-center gap-1 border-b py-1">
      <input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === "Enter") {
            e.preventDefault()
            onApply(normalize(value))
          }
          if (e.key === "Escape") onCancel()
        }}
        placeholder="Paste or type a link"
        aria-label="Link URL"
        className="h-7 min-w-0 flex-1 rounded-md border bg-transparent px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      />
      <button
        type="button"
        onClick={() => onApply(normalize(value))}
        className="h-7 rounded-md bg-primary px-2 text-xs font-medium text-primary-foreground"
      >
        Apply
      </button>
      {hasLink && (
        <button
          type="button"
          aria-label="Remove link"
          title="Remove link"
          onClick={() => onApply("")}
          className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
        >
          <UnlinkIcon className="size-3.5" />
        </button>
      )}
    </div>
  )
}
