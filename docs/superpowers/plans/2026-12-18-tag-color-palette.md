# Tag Color Palette Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 18 preset tag colors, chosen per tag from the Add tag menu.

**Spec:** `docs/superpowers/specs/2026-12-18-tag-color-palette-design.md`

## Review Focus

- A tag recolored to a new color, seen by a member on an older build (renders slate, no crash in the new build).
- Undo/redo of a recolor; a recolor while the tag is being created.
- The swatch grid by keyboard and screen reader.

### Task 1: Backend

`app/modules/tag/v1/schema.py`: `TagColor` literal (18 names) for create,
update and read. `service.py`: `TAG_COLORS` rotation of all 18 (order below).
Tests in `tests/test_tags.py` first: create and edit with a new color (e.g.
"teal") → saved; "chartreuse" → 422 on `color`; the 8th..18th new tags get
the rotation's next colors and the 19th wraps. Docs: tag color list.

Rotation order (shared with the web): blue, violet, emerald, amber, rose,
cyan (today's first 6, unchanged), then orange, indigo, lime, pink, teal, red,
purple, yellow, sky, brown, slate, stone.

### Task 2: Web

`src/domain/types.ts` `TagColor`; `src/domain/colors.ts` `TAG_PALETTE`
(18, current 7 values unchanged), `colorValue` looks up there with slate as
the fallback; `content-ops.ts` rotation; store `setTagColor(tagId, color)`
(undo label "Tag color"); `overview-tab.tsx` color button and swatch grid;
`lib/api/types.ts`. Browser test: recolor → saved, undo restores, another
member sees it live, viewer has no button; screenshot of the palette in
both themes. tsc/eslint/prettier clean.
