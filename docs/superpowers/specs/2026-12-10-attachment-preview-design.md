# Attachment preview

## Why

The details panel's Files tab lists uploads but you can't see them: images
are small cropped thumbnails and other files show only a name, size and a
download button.

## Approaches

- **A. A large viewer over the page (chosen).** Click an attachment and it
  opens near full screen; ← / → step through the topic's attachments.
- B. A preview area inside the panel (about 400 px wide): too small for PDFs
  and detailed screenshots.

## Design

- **Opens from:** an image thumbnail, or a file row (its name area).
  Website links and code snippets don't open in it (most sites refuse to be
  embedded; snippets are already shown in full).
- **Steps through:** the topic's images, then files, in the panel's order.
  ← / → keys and arrow buttons; Esc or ✕ closes.
- **Header:** title, then file name · type · size, "2 of 5", Download, Close.
- **Shows:**
  - Images (uploaded or by URL): whole image, fitted to the viewer.
  - PDF: the browser's own PDF viewer.
  - TXT and Markdown: plain text (Markdown isn't rendered: no new
    dependency). CSV: a simple table. Large text: the first 1 MB, with a note.
  - Word, Excel, PowerPoint, ZIP: an icon, the file's type and size, and a
    Download button ("No preview for Word documents").
- **Loading:** the file is downloaded with the signed-in request the
  thumbnails use (no backend change); spinner while loading; "Couldn't load
  the preview" with Retry and Download on failure. The temporary file URL is
  released when the viewer moves on or closes.
- Map shortcuts are off while the viewer is open.

## Calls I made

- Links and code snippets aren't in the viewer.
- Markdown shows as plain text; CSV as a table (first 500 rows).
