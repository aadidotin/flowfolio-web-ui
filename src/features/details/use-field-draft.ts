import { useState } from "react"

/**
 * A text field's draft. While I'm not editing it, it follows the stored value
 * (someone else's change shows at once); while I am, it keeps what I type,
 * and `changed` says whether I changed anything since I started (so leaving
 * the field untouched never puts back the value it had before their change).
 */
export function useFieldDraft(source: string) {
  const [value, setValue] = useState(source)
  const [editing, setEditing] = useState(false)
  /** The stored value when I started editing. */
  const [base, setBase] = useState(source)
  if (!editing && source !== base) {
    setBase(source)
    setValue(source)
  }
  return {
    value,
    setValue,
    changed: value !== base,
    start: () => setEditing(true),
    end: () => setEditing(false),
  }
}
