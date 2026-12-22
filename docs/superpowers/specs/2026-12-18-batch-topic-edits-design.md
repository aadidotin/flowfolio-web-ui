# Batch topic edits — design

## Why

Changing the color (or lock) of N selected cards sends N `PATCH /v1/topics/{id}`
requests, one after another. On a slow connection the last card saves
seconds after the first, others get N live updates, undo sends N more, and a
dropped connection can leave the selection half changed. Positions already
go in one batch; other fields should too.

## Approaches

1. **A batch endpoint for topic fields, used for every topic field edit**
   (chosen). One request per change, whatever the number of cards.
2. Batch only when two or more cards change, single PATCH otherwise. Rejected:
   a waiting single PATCH and a later batch for the same card can be sent in
   the wrong order (red, then all blue, then green ends blue on the server).
3. Send the single PATCHes in parallel. Rejected: still N requests and N live
   events, no atomicity, and the queue's ordering guarantees are lost.

## Backend

`PATCH /api/v1/workspaces/{workspace_id}/topics`, body
`{"topics": [{"topic_id": "…", <TopicUpdate fields>}]}`.

- Item fields and their rules are TopicUpdate's: `icon`, `color`, `direction`
  accept null; other fields don't; `is_collapsed` is the caller's folding.
- 1 to 5000 items; each topic once (422 otherwise).
- All or nothing: any topic not in the workspace → 422 with
  `topics.{i}.topic_id`, nothing saved.
- Rights: viewer if every item sends only `is_collapsed`, else editor.
- Per topic, as the single PATCH: content fields (title, description, icon,
  color) bump the topic's `updated_at`/`updated_by`; layout and lock don't.
  The workspace's `updated_at` changes once if any field changed.
- One `topic.upserted` event with every changed topic; none if nothing changed.
- 204 No Content.

## Web

- `syncTopics` puts every topic field edit of one change into one batch op per
  workspace (key `topics:{workspaceId}`, new merge mode `topics`: items merge
  by `topic_id`, later fields win).
- An item for a card whose create is still waiting joins the create's body
  instead (as single PATCHes do today).
- If a create is refused, only items about that card are removed from waiting
  batches (topics and positions); other cards' changes still go.
- `pendingFields` and "Edited by you" understand batch items.
- If the server refuses a batch only because some topics are gone (someone
  deleted them meanwhile: 422 on `topics.{i}.topic_id`), the rest is sent
  again without them, with no error shown (the same for positions). The server
  stays all-or-nothing.
- A refused copy (paste, duplicate) removes its cards from waiting batches,
  as a refused create does.

## Non-goals

Server-side refusal of moves of locked cards; batching notes, tags or
relationships.
