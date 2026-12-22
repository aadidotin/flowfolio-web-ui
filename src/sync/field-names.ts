/**
 * The server's field names in PATCH bodies → the store's (see `syncChanges`).
 * Names that are the same in both (title, color…) aren't listed.
 */
export const SERVER_TO_LOCAL: Record<string, string> = {
  is_collapsed: "collapsed",
  is_locked: "locked",
  is_starred: "starred",
  is_archived: "archived",
  relationship_type: "type",
  line_style: "lineStyle",
  source_topic_id: "sourceId",
  target_topic_id: "targetId",
}
