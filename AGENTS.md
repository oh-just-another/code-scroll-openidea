# Working in This Repository

Code Scroll for OpenIDEA is a code minimap plugin for [OpenIDEA](https://github.com/l0ng-ai/openidea). Rustam
Garifulin from Oh, just another! wrote it and publishes it under the MIT licence; plugin id
`oh-just-another.code-scroll`. User-facing documentation is in
`README.md`, translated in `README.zh-CN.md`, `README.tr.md`, `README.ru.md` and `README.ja.md`: a change to the README
goes to all five. The JetBrains version lives in its own repository; this one shares its behaviour, not its code.

## How the plugin works

An OpenIDEA plugin is a folder with a `plugin.toml`. This one has three parts:

- **The minimap page** (`web-src/main.ts`, built into `web/index.html`) is an editor panel
  (`[[contributes.editorPanels]]`): a sandboxed web page at the right edge of every editor group. It reads the editor
  through `window.openidea.editor` and draws the map on a canvas. It has no storage, cannot read settings and cannot
  move the caret, so it asks the code.
- **The preview page** (`web-src/preview.ts`, built into `web/preview.html`) is an overlay
  (`[[contributes.overlays]]`): a transparent frame over the window that lets clicks through and draws the code
  preview card. It sees nothing of the IDE; the minimap page sends it the lines and where the card goes.
- **The code** (`src/lib.rs`, built into `dist/plugin.wasm`) is a WebAssembly component. It reads the settings and
  posts them to the minimap page (the page asks with `{"type":"hello"}`), sets the `visible`, `width` and `preview`
  context keys the `when` clauses test, places the caret where the map was clicked (in the window's active editor
  only), relays the preview from the minimap page to the overlay, and runs the commands. A panel's width is fixed in
  the manifest, so there is one panel per width.

The manifest asks for plugin API 1.21 (`engines.openidea = "^1.21"`, OpenIDEA 0.1.58): the settings page uses its
sliders, colour pickers and conditions.

The plugin API reference is `plugins/README.md` of the OpenIDEA repository (sections _Editor panels_ and
_Overlays_). The SDK is pinned to OpenIDEA v0.1.58 in `tools/fetch-sdk.sh`, which downloads it into `.sdk/`: build
against the SDK of the oldest release `engines.openidea` admits, because a component built against a newer SDK may
import functions an older IDE lacks.

| File | What it does |
|------|--------------|
| `plugin.toml` | The manifest: panels, the overlay, commands, settings, capabilities and why they are needed. |
| `src/lib.rs` | The code: settings, context keys, caret, preview relay, commands; tests against the SDK's mock host. |
| `web-src/main.ts` | State, the IDE's events, scheduling, pointer and menu, the preview's hover, and painting of the marks and the frame. |
| `web-src/bridge.ts` | Types of `window.openidea` as the panel and the overlay get it. |
| `web-src/raster.ts` | Draws map rows into pixels: antialiased sampling, Clean and Accurate strokes, glyph measuring. |
| `web-src/geometry.ts` | Maps rows to panel pixels in proportional, fit and fill modes; places the frame. |
| `web-src/rows.ts` | Lines ↔ map rows with folds and soft wrap. |
| `web-src/lines.ts` | Line offsets of the text, and which lines an edit changed. |
| `web-src/highlights.ts` | The cache of the editor's colours, fetched in blocks and kept across edits. |
| `web-src/markers.ts` | Labels: comment markers, declarations, Markdown headings. |
| `web-src/occurrences.ts` | Lines holding the selected text. |
| `web-src/settings.ts` | Defaults and validation of the settings the code sends. |
| `web-src/colors.ts` | CSS colours from the IDE as numbers, blending. |
| `web-src/i18n.ts` | The page's own text (the map's menu) in the IDE's language, which the code sends with the settings. |
| `web-src/preview.ts`, `preview-protocol.ts` | The preview overlay's page, and the message and placement it shares with the minimap. |
| `e2e/` | End-to-end tests in OpenIDEA's workbench (see below). |
| `tools/` | Build, check, link and benchmark scripts, the desktop test driver and its bridge client (`desktop/`), `screenshots.ts` for the README's pictures, and `fetch-sdk.sh`. |
| `docs/` | The README's logo and screenshots, and drafts of proposals for OpenIDEA's plugin API. |
| `settings.schema.json` | The settings page. Its keys must match `SETTINGS` in `src/lib.rs` (a test checks). |
| `locales/*.json` | The manifest and the settings page in every language of OpenIDEA's interface (`zh-CN`, `zh-TW`, `ko`, `fr`, `pl`, `pt-BR`, `es`, `tr`, `ru`), keyed by the exact English text: change them together (a test checks). The page's own text is in `web-src/i18n.ts`. |

## Platform facts that shaped the code

- The page paints when the IDE's events arrive (they come at most once a frame) and merges repaints with a microtask,
  not with `requestAnimationFrame`: WebKit is reported to throttle it in sandboxed frames. Not measured here; keep
  painting off rAF unless a measurement says otherwise.
- When a panel's `when` turns false the IDE destroys its frame, and nothing brings it back until the clause turns
  true again. Use `when` only for global state (the settings, the session toggle), never per file.
- The frame is transparent: the page must paint the background (`--openidea-bg`), or it shows white.
- Every `openidea.editor` call is a round trip. Colours come at most 2000 lines a call; fetch them near what the map
  shows and keep them (`HighlightCache`).
- The text arrives whole on every change, with `\n` line breaks only.
- New regular expressions in the page must run on WebKit: no lookbehind and no inline flag groups such as `(?i:)`.

## Building and testing

| Command | What it does |
|---------|--------------|
| `bun run build` | Builds `web/` and `dist/plugin.wasm`. |
| `bun run typecheck` | TypeScript strict check of the page, the tools and the end-to-end tests. |
| `bun run test` | Page unit tests (`web-src/*.test.ts`) and the code's tests against the SDK's mock host. |
| `bun run check` | `openidea-plugin check` on the built plugin: what installing it checks, the component's links included. |
| `bun run e2e` | End-to-end tests in OpenIDEA's own workbench, in WebKit and Chromium (see below). |
| `bun run verify` | The five above, in that order: run it before a release. |
| `bun run e2e:desktop` | The same flows in a development build of the desktop app (see below). |
| `bun run bench` | Times rasters, labels and searches on generated files. |
| `bun tools/link.ts` | Links this folder to the installed OpenIDEA (`--unlink` removes it). |

### End-to-end tests

`e2e/` runs the minimap inside OpenIDEA's real workbench: OpenIDEA's Vite serves its UI in a browser with in-memory
backends (its own e2e mode), and `e2e/harness.ts` adds Code Scroll the way the desktop app does: the panels and the
overlay through OpenIDEA's own `projectEditorPanel` / `projectOverlay`, the pages from `web/` with the frame bridge
put first, as `src-tauri/src/plugin_web.rs` does. The harness plays the plugin's code: it answers `hello` with the
settings a test asks for, relays the preview, and records every message, so tests check what the code is asked to
do. The code itself is covered by `cargo test`.

The tests need an OpenIDEA checkout with its frontend dependencies: `OPENIDEA_DIR` (default
`../examples/openidea`), or `OPENIDEA_REF` to clone a tag or branch there. CI runs them against the oldest release
`engines.openidea` admits, the newest release (the plugin registry checks plugins against it) and OpenIDEA's
`main`, every week as well.

### Tests in the desktop app

`tools/desktop-e2e.ts` (`bun run e2e:desktop`) tests what only the desktop app has: the plugin's WebAssembly code in
OpenIDEA's own host (settings reaching the page, the Width setting switching panels through `when` keys, the caret,
the preview relay), WKWebView's coordinates under the real pointer, and timing. It drives a development build of
OpenIDEA over its Tauri MCP bridge (debug builds only), moves the real pointer with `tools/desktop/pointer.swift`
(the terminal needs the Accessibility permission), and reads the frames through the pages' read-only probe
(`codeScrollProbe` messages from the parent window). Screenshots and `results.json` go to `build/desktop-e2e`.

1. In the OpenIDEA checkout: `RUSTUP_TOOLCHAIN=<the rust of its mise.toml> pnpm dev:app`. The first build took about
   half an hour and 20 GB of `target/` here; `openidea-plugin` for `bun run check` builds in the same `target/`.
2. Link this folder to that app once: `OPENIDEA_PLUGINS_DIR="$HOME/Library/Application Support/<identifier>/plugins"
   bun tools/link.ts`. The identifier (`ai.l0ng.openidea.dev.w…`) is derived from the checkout's path as OpenIDEA's
   `scripts/dev-session.ts` does it; `tools/desktop-e2e.ts` prints it when it starts.
3. `bun run build && bun run e2e:desktop`.

What the desktop app taught: WKWebView gives frames no window position or size (`screenX` is 0, `screenY` the
screen's height, `outerWidth` 0), and WebKitGTK and Playwright's WebKit are off by their window's chrome, so in any
WebKit the preview is placed by the default layout (`placeCardByLayout`), and from screen coordinates only in Chromium; it keeps
a page's scripts cached by URL, so the build names them with a content hash; and synthetic wheel events from CGEvent
don't reach it, so the wheel is checked by hand.

Known differences of the browsers Playwright drives from the desktop app's: Playwright's WebKit delivers no wheel
events into a frame of another origin (the wheel test sends the frame its own event there). On the CI's Linux
machines WebKit hands the frame the editor's scroll later than locally, so tests wait for the map's state with
`expect.poll` instead of reading it once.

`web/`, `dist/`, `build/`, `target/`, `.sdk/` and `node_modules/` are generated. Don't edit or commit them. The page bundle is
not minified: the plugin registry refuses minified code that is not built from the repository.

## Making changes

Start with `git status --short`; changes you didn't make belong to the owner. The owner commits and signs commits.
For now the owner's own commits and pages carry no co-author lines and no mention of the tools used to write them;
how the repository is worked on is still to be settled. That is the owner's choice, not a rule for contributions:
pull requests from others may be made any way, with or without an agent or anyone's help. Don't copy code from other plugins or projects, and don't name them in
code, comments, documentation or commit messages. Keep signing keys (`*.key`) and packages out of the repository.
Ask the owner before adding a dependency to the page or the code.
