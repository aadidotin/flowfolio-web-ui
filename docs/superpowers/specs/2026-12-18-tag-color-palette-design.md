# Tag colors: a larger preset palette — design

## Why

Tags get one of 7 colors automatically and can't be recolored, so from the
8th tag on colors repeat and none can be chosen. The user wants more color
options for tags; a custom picker only if a larger palette were too much.

## Approaches

- **A. 18 preset tag colors (chosen).** More choice, and every color is
  tuned to read well in light and dark mode.
- B. Any color by hex picker. Most freedom, but picks can be unreadable in
  one theme and tags harder to tell apart.
- C. Both. Roughly A + B in work; can be added later if 18 aren't enough.

## Design

- **Palette (18):** the current 7 (slate, blue, violet, emerald, amber, rose,
  cyan) with unchanged values, plus red, orange, yellow, lime, teal, sky,
  indigo, purple, pink, brown, stone. OKLCH values of similar lightness and
  chroma (builder's call; shown to the user in both themes before commit).
- **Recolor:** in the Add tag menu each tag row gets a color button next to
  delete. It opens a 9×2 swatch grid (each swatch named for screen readers,
  a check on the current one). Picking saves at once, is undoable ("Tag
  color"), and reaches others live. Not offered to viewers.
- **New tags:** the automatic rotation runs through all 18 in an order that
  keeps consecutive tags apart; the web and the server use the same order.
- **Backend:** tag create/edit accept the 18 names (`TagColor`); 422 for
  others. No migration (the column is a 16-char string without a check).
- **Robustness:** an unknown color name renders as slate.

## Non-goals

Card and connection colors stay at 7. No custom (hex) colors.
