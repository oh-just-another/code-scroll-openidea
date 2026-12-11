# Proposals for OpenIDEA's editor panel API

Drafts of issues for [l0ng-ai/openidea](https://github.com/l0ng-ai/openidea), in the form its earlier editor panel
issues took (#3865, #3866, #3867, #3891, #3893). Nothing here is posted yet.

---

## Plugins: editor panels — a width the user can drag

### Problem

An editor panel's width is fixed by `width` in its declaration. A minimap is the typical editor panel, and users of
minimaps expect to drag its edge to make it wider or narrower, as tool windows can be. Today a plugin can only offer
fixed widths: one `[[contributes.editorPanels]]` per width, picked by a context key from a setting. Each change
destroys and reloads the panel's frame, and the user still cannot drag.

### Proposed solution

- `resizable = true` in `[[contributes.editorPanels]]`, with `minWidth` and `maxWidth` (40–400, `width` the default).
- The workbench draws a splitter on the panel's editor-side edge, like between tool windows, and keeps the width per
  panel id with the workbench layout, so every group and window shows the same width and it survives a restart.
- `openidea.editor.panel` on the page: `{ width }`, and `setWidth(px)` (clamped) for a page that offers its own
  presets. The page already hears the size change through `ResizeObserver`.

### Acceptance criteria

- [ ] A resizable panel can be dragged between `minWidth` and `maxWidth`; the frame is not reloaded
- [ ] The width is the same in every editor group and window, and is kept across restarts
- [ ] A panel without `resizable` behaves as today; manifests with the new keys require the new API version

---

## Plugins: editor panels — bookmarks, breakpoints and search matches

### Problem

A minimap shows where things are in a long file. Through `openidea.editor` it already marks problems, VCS changes,
folds and selections, but not the editor's bookmarks, breakpoints, or the matches of the find bar, which minimaps in
other IDEs mark and which are the places users jump between.

### Proposed solution

On `openidea.editor`, next to `problems()` / `onProblems`:

- `marks()` → `[{ line, lastLine, kind }]` for the group's file, in file order; `kind` is `bookmark`, `breakpoint`,
  `search` or `searchCurrent` (the match the find bar is on). Bookmarks could carry their mnemonic (`label`).
- `onMarks(fn)`: called with `marks()` when any of them change, when edits move them, and when the group shows
  another file; at most once a frame, like the other editor events.

The `editor.read` capability covers it: the user sees all of these in the editor's gutter and text. Since features
don't import each other, the bookmarks, debugger and find features could publish their marks through a workbench
service that the editor panel bridge reads.

### Acceptance criteria

- [ ] An editor panel's page reads the bookmarks, breakpoints and find matches of the group's file with their lines
- [ ] `onMarks` follows adding and removing them, edits, and typing in the find bar

---

## Plugins: editor panels — moving the caret, and placing a popup beside the panel

### Problem

1. A click on a minimap should move the caret there, as it does in other IDEs. The page can scroll the editor
   (`scrollTo`) but not place its caret; plugin code can (`TextEditor::set_selections`), but only in the window's
   active editor, so the other side of a split cannot be reached, and a page-only plugin needs code just for this.
2. A minimap shows a preview of the code under the pointer beside itself. A panel cannot draw outside its strip, and
   an overlay can only be anchored at nine places in the window; where a panel is in the window has to be worked out
   from the screen coordinates of pointer events.

### Proposed solution

- `openidea.editor.select(anchor, head?)`: sets the main selection (a caret when `head` is left out) in the group's
  editor, like a click in its text. Read-only panels stay read-only: this moves no text.
- `openidea.editor.panelRect()` → `{ x, y, width, height }` of the panel in the window, and `overlay.place({ x, y })`
  to put an overlay's top-left corner at a point of the window. A page could then place a preview card exactly.

### Acceptance criteria

- [ ] A panel's page can place the caret and selection in its group's editor, also when the group is not focused
- [ ] A panel knows its rectangle in the window, and an overlay can be placed at a point
