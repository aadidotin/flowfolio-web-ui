import type { ColorToken } from "./types"

/**
 * Restrained accent palette. Values are OKLCH so they can be mixed with
 * theme surfaces via `color-mix()` and look right in light and dark mode.
 */
export const COLORS: Record<ColorToken, { label: string; value: string }> = {
  slate: { label: "Slate", value: "oklch(0.55 0.02 260)" },
  blue: { label: "Blue", value: "oklch(0.6 0.15 255)" },
  violet: { label: "Violet", value: "oklch(0.58 0.17 295)" },
  emerald: { label: "Emerald", value: "oklch(0.62 0.13 165)" },
  amber: { label: "Amber", value: "oklch(0.72 0.14 75)" },
  rose: { label: "Rose", value: "oklch(0.62 0.17 15)" },
  cyan: { label: "Cyan", value: "oklch(0.65 0.11 215)" },
}

export const COLOR_TOKENS = Object.keys(COLORS) as ColorToken[]

export function colorValue(token: ColorToken | null | undefined): string {
  return COLORS[token ?? "slate"].value
}

/** A subtle tinted surface for the given color (works in both themes). */
export function tint(token: ColorToken | null | undefined, percent = 14) {
  return `color-mix(in oklch, ${colorValue(token)} ${percent}%, transparent)`
}
