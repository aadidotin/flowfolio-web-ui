import type { ColorToken, TagColor } from "./types"

/**
 * Restrained accent palette. Values are OKLCH so they can be mixed with
 * theme surfaces via `color-mix()` and look right in light and dark mode.
 */
export const COLORS: Record<ColorToken, { label: string; value: string }> = {
  // Similar lightness and chroma, so no color shouts louder than the others.
  slate: { label: "Slate", value: "oklch(0.58 0.03 264)" },
  blue: { label: "Blue", value: "oklch(0.62 0.15 258)" },
  violet: { label: "Violet", value: "oklch(0.62 0.15 295)" },
  emerald: { label: "Emerald", value: "oklch(0.64 0.13 163)" },
  amber: { label: "Amber", value: "oklch(0.7 0.14 70)" },
  rose: { label: "Rose", value: "oklch(0.63 0.16 15)" },
  cyan: { label: "Cyan", value: "oklch(0.65 0.11 218)" },
}

export const COLOR_TOKENS = Object.keys(COLORS) as ColorToken[]

/**
 * Tag colors: the topic colors plus 11 more, at a similar lightness and
 * chroma. In hue order, as the picker shows them (9 × 2).
 */
export const TAG_PALETTE: Record<TagColor, { label: string; value: string }> = {
  red: { label: "Red", value: "oklch(0.6 0.19 28)" },
  orange: { label: "Orange", value: "oklch(0.68 0.15 50)" },
  amber: COLORS.amber,
  yellow: { label: "Yellow", value: "oklch(0.78 0.14 95)" },
  lime: { label: "Lime", value: "oklch(0.72 0.15 128)" },
  emerald: COLORS.emerald,
  teal: { label: "Teal", value: "oklch(0.64 0.1 185)" },
  cyan: COLORS.cyan,
  sky: { label: "Sky", value: "oklch(0.68 0.11 235)" },
  blue: COLORS.blue,
  indigo: { label: "Indigo", value: "oklch(0.56 0.15 275)" },
  violet: COLORS.violet,
  purple: { label: "Purple", value: "oklch(0.6 0.16 315)" },
  pink: { label: "Pink", value: "oklch(0.67 0.15 350)" },
  rose: COLORS.rose,
  brown: { label: "Brown", value: "oklch(0.55 0.07 55)" },
  stone: { label: "Stone", value: "oklch(0.6 0.015 70)" },
  slate: COLORS.slate,
}

export const TAG_COLORS = Object.keys(TAG_PALETTE) as TagColor[]

/** Any topic or tag color; an unknown name (a newer palette) shows as slate. */
export function colorValue(token: TagColor | null | undefined): string {
  return (TAG_PALETTE[token ?? "slate"] ?? COLORS.slate).value
}

/** A subtle tinted surface for the given color (works in both themes). */
export function tint(token: TagColor | null | undefined, percent = 14) {
  return `color-mix(in oklab, ${colorValue(token)} ${percent}%, transparent)`
}

/**
 * Text in the given color that stays readable on the theme's surfaces:
 * pulled toward the foreground (dark in light mode, light in dark mode).
 */
export function ink(token: TagColor | null | undefined, percent = 62) {
  return `color-mix(in oklab, ${colorValue(token)} ${percent}%, var(--foreground))`
}

/** Style for a small colored label (tags, relationship types). */
export function chipStyle(
  token: TagColor | null | undefined,
  { border = false }: { border?: boolean } = {}
) {
  return {
    background: tint(token, 14),
    color: ink(token),
    ...(border && {
      borderColor: `color-mix(in oklab, ${colorValue(token)} 32%, transparent)`,
    }),
  }
}

/** A workspace member's colour, from their slot (0–2): never the selection blue. */
export const MEMBER_COLORS: ColorToken[] = ["violet", "amber", "cyan"]
export const memberColor = (slot: number | null | undefined) =>
  colorValue(MEMBER_COLORS[slot ?? 0] ?? "slate")
