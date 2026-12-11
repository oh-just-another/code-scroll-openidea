# Code Scroll for OpenIDEA

A fast code minimap beside every editor in [OpenIDEA](https://github.com/l0ng-ai/openidea). It shows the whole file in
the editor's syntax colours, marks problems, VCS changes and the selection on it, labels TODO comments, regions,
declarations and Markdown headings, and scrolls the editor when you drag the frame of the visible area.

Code Scroll is also available for JetBrains IDEs on the
[JetBrains Marketplace](https://plugins.jetbrains.com/plugin/35118-code-scroll); this repository is the OpenIDEA
version, written for OpenIDEA's plugin API.

## Installation

Open **Settings › Plugins › Available**, search for **Code Scroll** and install it. You can also download the
`.oiplugin` package from [Releases](https://github.com/oh-just-another/code-scroll-openidea/releases) and install it
with **Install Plugin from Package File…**. Code Scroll needs OpenIDEA 0.1.58 or later (plugin API 1.21).

## Using the minimap

- **Drag the frame** to scroll the editor. The frame brightens while the pointer is over it and while you drag.
- **Click** elsewhere on the map: the frame lands under the pointer and the caret moves to the clicked line, and you
  can keep dragging without releasing. Shift-click selects up to the line. In the settings a click can also jump on
  release, or do nothing, and leave the caret where it is.
- **Wheel** over the map scrolls the editor.
- **Rest the pointer** on the map to see the code under it in a card beside the map.
- **Right-click** for **Hide Minimap** and **Settings…**. The hide button in the map's corner and the
  **Code Scroll: Show or Hide Minimap** action do the same.

What the map shows:

| | |
|---|---|
| Text | Every line in the editor's colours, semantic highlighting included, antialiased: lines thinner than a pixel fade in instead of flickering. **Clean** draws even strokes with a gap between lines; **Accurate** follows the letters' shapes. |
| Visible area | A translucent frame. On long files the map scrolls so that the frame travels from top to bottom with the editor. |
| Folding and soft wrap | Folded code takes no room, a wrapped line takes as many rows as in the editor, so the frame covers exactly what you see. |
| Problems | Errors and warnings (weak warnings optionally) at the right edge, or across the whole line. |
| VCS changes | Added, modified and deleted lines at the left edge, in the editor's gutter colours. |
| Selection | The selected lines, the caret line, and every line holding the selected text. |
| Labels | Comments with TODO, FIXME, MARK, region or your own words or pattern; classes, structs, interfaces and enums, and the functions you select by name or annotation; Markdown headings. |

### Settings

**Settings › Plugins › Code Scroll**: width (60 to 220 pixels), scale (fixed line height, fit long files, or fit and
fill), line height, text style and strength, which marks and labels are shown, custom colours, and the redraw delay
after typing. Changes apply at once.

## Capabilities

Code Scroll asks for two low-risk capabilities:

- **editor.read**: the minimap page reads the text, colours, problems, folds, selections and VCS changes of the files
  the editors show, to draw them.
- **events**: the plugin hears when its settings change, so the minimaps apply them at once.

It has no network, process or file system access, and nothing leaves the IDE.

## What OpenIDEA does not let a plugin do (yet)

- **Resize by dragging**: a panel's width is fixed by the plugin's manifest, so the width is a setting.
- **Bookmarks, breakpoints and search results** on the map: the editor panel API does not report them.
- **Where a wrapped line breaks**: the API says how many rows a line takes, not where it breaks, so its text is split
  evenly over them.
- **The caret on the other side of a split**: a click places the caret through the plugin's code, which only reaches
  the window's active editor; clicking the map of the other side of a split scrolls it without moving its caret.

## Building

You need [Bun](https://bun.sh) 1.1 or later and Rust with `rustup`.

```sh
bun install
bun run build        # the page into web/, the code into dist/plugin.wasm
bun run test         # page tests and the code's tests against the SDK's mock host
bun run typecheck
bun run check        # openidea-plugin check, as installing the plugin checks it
bun run e2e          # end-to-end tests in OpenIDEA's workbench, in WebKit and Chromium
bun run verify       # all of it: build, types, tests, check, end-to-end
bun run bench        # times the rasters, labels and searches on generated files
```

The end-to-end tests need an OpenIDEA checkout: `OPENIDEA_DIR` points at one, or `OPENIDEA_REF` clones a tag or
branch.

`tools/fetch-sdk.sh` downloads the OpenIDEA plugin SDK of the release the code is built for into `.sdk/`; the build
runs it when needed.

To try a change, link the folder to your OpenIDEA once with `bun tools/link.ts`, then after each build use
**Settings › Plugins › Reload**. A panel that is already open keeps its page: reopen the project window to see a
new one. `bun tools/link.ts --unlink` removes the link.

## Licence

[MIT](LICENSE)
