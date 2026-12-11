import type { ColorToken } from "./types"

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

export function colorValue(token: ColorToken | null | undefined): string {
  return COLORS[token ?? "slate"].value
}

/** A subtle tinted surface for the given color (works in both themes). */
export function tint(token: ColorToken | null | undefined, percent = 14) {
  return `color-mix(in oklab, ${colorValue(token)} ${percent}%, transparent)`
}

/**
 * Text in the given color that stays readable on the theme's surfaces:
 * pulled toward the foreground (dark in light mode, light in dark mode).
 */
export function ink(token: ColorToken | null | undefined, percent = 62) {
  return `color-mix(in oklab, ${colorValue(token)} ${percent}%, var(--foreground))`
}

/** Style for a small colored label (tags, relationship types). */
export function chipStyle(
  token: ColorToken | null | undefined,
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
