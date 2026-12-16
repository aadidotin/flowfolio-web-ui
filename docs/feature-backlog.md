# Flowfolio feature backlog

Ideas from feature research (December 2026), checked against what the app
already does. Nothing here is designed or scheduled yet.

## Chosen

### 1. Comments and @mentions

Discussion that lives next to the work, without editing it. Comments and
mentions work in three places: on a **topic**, inside a **note**, and inside
a topic's **description**.

Core
- **Topic comments:** a comment thread per topic, shown in the details
  panel. A count badge on the card shows open comments.
- **Inline comments in notes:** select text in a note and comment on it,
  as in Google Docs. The text stays highlighted while the thread is open.
  If the text is deleted, the comment stays on the note as "text removed".
- **Comments on descriptions:** the same inline comments on a topic's
  description.
- **@mentions in comments, notes and descriptions:** type `@` to pick a
  workspace member. The person gets notified and the mention links to
  their name.
- **Threads:** replies, edit or delete your own comment, resolve and
  reopen, and a "show resolved" filter.

Found in research, worth adding
- **Notifications inbox:** a bell in the sidebar with an unread count,
  covering mentions, replies to your threads and comments on your topics.
  Clicking one opens the right topic, note and comment.
- **Email notifications with a daily digest option.** Figma users ask for
  digests because one email per comment is too many. The backend already
  has an email outbox.
- **Browser notifications** for mentions, as in Miro, with per-type
  preferences in Settings.
- **Emoji reactions** on comments.
- **Live delivery:** new comments and replies arrive over the existing
  workspace WebSocket, with no refresh.
- **Comments on the canvas:** a comment badge on cards, plus a filter that
  shows only topics with open comments.
- **Commenter role:** can read and comment but not edit, alongside
  owner / editor / viewer. Open question: may viewers comment?
- **Mentioning someone without access:** offer to invite them.
- **Assign a topic to a person**, which pairs naturally with mentions and
  gives each user a "My topics" list.
- **Activity feed:** who changed, commented on or resolved what, per
  workspace.

### 2. Public read-only link

Show a map to people outside the workspace, without an account.

Core
- **Turn on "Anyone with the link can view"** in the Share dialog, and turn
  it off again at any time.
- **Public viewer page:** the map and outline views, read-only, with no
  sign-in needed.

Found in research, worth adding
- **Regenerate the link** so the old one stops working.
- **What's visible:** map only, or map plus notes and attachments.
  Comments are always hidden.
- **Share one branch:** publish a topic and its subtopics instead of the
  whole workspace. Heptabase added live public links for single cards
  in May 2026.
- **Link expiry date**, as Notion offers.
- **Optional password.** Notion lacks this natively, and people use
  third-party tools for it.
- **"Duplicate to my account":** a signed-in visitor copies the map as a
  starting point. Notion calls this "allow duplicate as template", and the
  backend already has a duplicate endpoint.
- **Embed code** (an iframe) for blogs, docs and wikis.
- **Live or snapshot:** the link shows changes as they happen, or a frozen
  copy taken when it was published.
- **Request access:** a signed-in visitor asks the owner for edit access.
- **Hidden from search engines by default**, plus a preview image of the
  map when the link is pasted into chat apps.
- **View count** for the owner.

## Other ideas (not chosen yet)

From the first round of research:
- Export (PNG, SVG, PDF, Markdown, OPML, JSON backup) and import (Markdown,
  OPML, Xmind).
- Trash for topics and notes, and workspace version history.
- AI assistant that edits the map: suggest subtopics, turn a document or
  URL into a branch, summarize a branch.
- `[[links]]` between notes, with backlinks.
- Presentation mode: step through topics as slides.
- Focus mode for one branch.
- Topic status and due dates, frames or zones, sticky notes, paste a link
  or image to create a topic, installable app (PWA), mobile outline.

From the second round:
- Snap-to-grid and alignment guides when dragging cards (Heptabase, 2026).
- Follow a collaborator's view during live sessions.
- Export tasks to CSV or a calendar (Xmind, 2026).
