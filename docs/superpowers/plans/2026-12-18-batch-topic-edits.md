# Batch Topic Edits Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** One request for a field change to any number of cards.

**Architecture:** A backend batch endpoint with TopicUpdate's rules per item;
the web queue sends all topic field edits through it, merged per topic.

**Tech Stack:** FastAPI/SQLModel/pytest (backend); React/Zustand/TS (web).

**Spec:** `docs/superpowers/specs/2026-12-18-batch-topic-edits-design.md`

## Review Focus

- A card created in this browser and edited before its create is sent.
- Undo of a multi-card color change: one request back.
- A viewer folding several cards (viewer rights only).
- A live update from someone else while my batch waits must not overwrite my pending fields.
- A refused create must not drop other cards' edits.

### Task 1: Backend endpoint

**Files:** `app/modules/topic/v1/schema.py` (`TopicBatchItem(TopicUpdate)` with
`topic_id`, `TopicBatch{topics: 1..5000, unique}`), `service.py`
(`update_many(user, workspace_id, data) -> None`; `update` shares the per-topic
logic), `router.py` (`PATCH /{workspace_id}/topics`, 204),
`tests/test_topic_batch.py`, `tests/test_permissions.py` (payload),
`docs/Frontend_API_Integration.md`.

Tests (write first, watch fail): saves fields on many topics; content bumps
topic `updated_at` but lock/direction don't; unchanged values → no event and
no workspace bump; all-or-nothing with unknown/other-workspace topic → 422
`topics.1.topic_id`; duplicate → 422; null title → 422; viewer: fold-only 204,
color 403; outsider 404; one live event carrying all changed topics.

Run: `.venv/bin/python -m pytest -q tests/test_topic_batch.py tests/test_permissions.py`, then the full suite.

### Task 2: Web

**Files:** `src/sync/changes.ts` (`syncTopics` → one op per workspace),
`src/sync/queue.ts` (merge mode `topics`; items for a waiting create join it;
refused create removes only its items from `topics`/`positions` ops;
`pendingFields` reads batch items), `src/data/sync-wiring.ts` (edited-by for
batch items), `src/lib/api/types.ts`, `docs/api_integration/Frontend_API_Integration.md`.

Verify with a browser test: color of 3 selected cards → exactly 1 request to
`PATCH …/topics` and 0 to `/v1/topics/{id}`; saved; undo → 1 request; a new
card colored before its create returns is saved with the color; another
member sees the change; tsc/eslint/prettier clean.
