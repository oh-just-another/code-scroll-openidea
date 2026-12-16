<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
  <img src="docs/logo.svg" width="112" height="112" alt="Code Scroll logo">
</picture>

<h1>Code Scroll</h1>

<p><b>Oh, just another code minimap for OpenIDEA.</b></p>

<p>
  English · <a href="README.zh-CN.md">简体中文</a> · <a href="README.tr.md">Türkçe</a> · <a href="README.ru.md">Русский</a> · <a href="README.ja.md">日本語</a>
</p>

<p>
  <a href="https://github.com/oh-just-another/code-scroll-openidea/releases/latest"><img src="https://img.shields.io/github/v/release/oh-just-another/code-scroll-openidea?label=version" alt="Version"></a>
  <a href="https://github.com/oh-just-another/code-scroll-openidea/actions/workflows/verify.yml"><img src="https://github.com/oh-just-another/code-scroll-openidea/actions/workflows/verify.yml/badge.svg" alt="Verify Plugin"></a>
  <img src="https://img.shields.io/badge/OpenIDEA-0.1.58%2B-4E8CFF" alt="OpenIDEA 0.1.58+">
  <img src="https://img.shields.io/badge/plugin%20API-1.21%2B-4E8CFF" alt="Plugin API 1.21+">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-111111" alt="MIT License"></a>
</p>

<p>
  <a href="#installation">Installation</a> ·
  <a href="#using-the-minimap">Using the Minimap</a> ·
  <a href="#settings">Settings</a> ·
  <a href="#building">Building</a>
</p>

</div>

Code Scroll adds a minimap to the editors of [OpenIDEA](https://github.com/l0ng-ai/openidea). It shows the whole file
in the editor's syntax colors next to the code, marks problems, changes and the selection on it, labels TODO comments,
regions, declarations and Markdown headings, and lets you scroll by dragging the frame that shows where you are. It
works in OpenIDEA 0.1.58 and later.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <img src="docs/screenshot-light.png" alt="Code Scroll minimap next to a TypeScript file, with the frame of the visible area">
</picture>

Code Scroll is also available for JetBrains IDEs on
[JetBrains Marketplace](https://plugins.jetbrains.com/plugin/35118-code-scroll)
([source](https://github.com/oh-just-another/code-scroll)). This repository is the OpenIDEA version, written for
OpenIDEA's plugin API.

## Installation

Open **Settings › Plugins › Marketplace**, search for **Code Scroll** and click **Install**. The plugin is listed in
[OpenIDEA's plugin registry](https://github.com/l0ng-ai/openidea-plugins), so OpenIDEA offers its updates as they come.

To install a package yourself, download the `.oiplugin` file from
[Releases](https://github.com/oh-just-another/code-scroll-openidea/releases), open **Settings › Plugins**, click the
gear icon and choose **Install Plugin from Package File…**.

On install, OpenIDEA asks you to allow two low-risk capabilities:

- **editor.read**: the minimap reads the text, colors, problems, folds, selections and VCS changes of the files the
  editors show, to draw them.
- **events**: Code Scroll hears when its settings change, so open minimaps apply them at once.

Code Scroll is free and open source under the MIT license. It has no network, process or file system access, collects
no data and never goes online.

## Using the Minimap

Drag the frame to scroll the editor. When you press anywhere else on the map, the frame jumps there, the caret moves to
that line, and the frame keeps following the mouse while you hold the button. Hold **Shift** while clicking to select
up to that line, and use the mouse wheel over the map to scroll as in the editor.

Rest the pointer on the map to see the code under it in a card beside the map.

<img src="docs/preview-dark.png" alt="The code preview beside the minimap of a Markdown file, with its headings labelled on the map">

Right-click the map for **Hide Minimap** and **Settings…**. The × button in the map's corner and the **Code Scroll:
Show or Hide Minimap** action hide and show the map in every editor; **Code Scroll: Settings** opens its settings.
Both actions are in Search Everywhere and can get a shortcut in **Settings › Keymap**.

The map follows the editor's layout: folded code takes no room and a soft-wrapped line takes as many rows as in the
editor, so the frame covers exactly what you see. In Markdown files the map labels headings.

## Settings

All settings are in **Settings › Plugins › Code Scroll**. Every option has a short explanation under it, the settings
search finds them by name, and changes apply at once. When the IDE's language is Simplified Chinese, Russian or
Turkish, the settings, actions and the map's menu are in that language too.

| Setting | Default | What it does |
|---|---|---|
| **Map** | | |
| Show the minimap | on | Shows the minimap beside every text editor. |
| Width | 110 px | Width of the map: 60, 80, 110, 140, 180 or 220 px. |
| Scale | Lines at a fixed height | *Lines at a fixed height*: each line takes Line height pixels and a long file scrolls with the editor. *Fit long files*: a file taller than the map is compressed to fit it. *Fit and fill*: every file fills the map's height. |
| Line height | 3 px | Height of one line on the map, from 1 to 8. |
| Follow folding and soft wrap | on | Folded code takes no room and a wrapped line takes as many rows as in the editor. When off, every line takes one row. |
| Text style | Clean | *Clean* draws even strokes with a gap between lines. *Accurate* follows the letters' shapes, so capitals, ascenders and descenders are visible. |
| Syntax colors | on | Colors the text as the editor does. When off, the map is one color. |
| Text strength | 70 % | How strongly the text stands out from the background, from 20 to 100 %. |
| Text up to (lines) | 1,000,000 | Longer files get a map without text: the frame, problems and changes only. |
| No text for extensions | `ipynb` | File extensions whose map shows no text, separated by commas. |
| **Navigation** | | |
| Click on the map | Jumps on press | *Jumps on press*: the frame lands under the pointer and follows it while you hold the button. *Jumps on release*. *Does nothing*: only dragging the frame and the wheel scroll. |
| Click moves the caret | on | Places the caret on the clicked line, like a click in the editor. |
| Caret at the pointer's column | off | Puts the caret at the column under the pointer instead of the start of the line. |
| Hide button | on | Shows a × button in the map's corner while the pointer is over it. |
| **Preview** | | |
| Code preview on hover | on | Shows the code under the pointer beside the map. |
| Preview lines | 15 | Lines in the preview, from 5 to 41. |
| Preview width | 520 px | Width of the preview, from 240 to 760 px. |
| Preview delay | 250 ms | How long the pointer rests before the preview appears, from 0 to 2000 ms. |
| **Marks** | | |
| Errors | on | Marks errors at the right edge. |
| Warnings | on | Marks warnings. |
| Weak warnings | off | Marks weak warnings. |
| Problems across the whole line | off | Tints the lines with problems instead of marking the right edge. |
| VCS changes | on | Marks added, modified and deleted lines at the left edge, in the editor's gutter colors. |
| Selection and caret line | on | Marks the selected lines and the caret's line. |
| Occurrences of the selected text | on | Marks every line that holds the selected text (2 to 200 characters on one line). |
| **Labels** | | |
| Comment markers | on | Labels comments with the words below, and Markdown headings. |
| Marker words | `TODO,FIXME,MARK,region` | Words that turn a comment into a label. A word in capitals matches only in capitals. `region` and `MARK` count only at the start of a comment. |
| Marker pattern | empty | Your own pattern for comment labels, up to 256 characters: literals, classes and one quantifier, without groups or alternation. |
| Declarations | on | Labels classes, structs, interfaces and enums, and the functions chosen by the two filters below. |
| Functions by name | empty | Functions to label, separated by commas. `*` matches any text, `?` one character. When empty, no functions are labelled. |
| Functions by annotation | empty | Label only functions with these annotations. When empty, the annotation doesn't matter. |
| Label size | 10 | Size of the labels, from 6 to 20. |
| **Colors** | | |
| Custom colors | off | When off, every color follows the IDE theme. When on, the colors below are used. |
| Visible area | theme | Fill of the frame that shows the visible part of the file. |
| Visible area border | theme | Color of the frame's border. |
| Selection | theme | Marks of selected lines and occurrences. |
| Caret line | theme | Mark of the caret's line. |
| Marker labels | theme | Color of TODO, region and other comment labels. |
| Declaration labels | theme | Color of class and function labels. |
| Visible area opacity | 15 % | Opacity of the frame fill. The frame gets brighter while you hover or drag it. |
| Border opacity | 45 % | Opacity of the frame's border. |
| Border width | 0 px | Thickness of the border, from 0 to 8. At 0 the frame has no border. |
| **Performance** | | |
| Redraw delay after typing | 120 ms | How long the map waits after you type before drawing the text again, from 50 to 2000 ms. |

## Known Limits

OpenIDEA's plugin API doesn't let a plugin do these yet:

- **Resize the map by dragging**: a panel's width is fixed by the plugin's manifest, so the width is a setting.
- **Bookmarks, breakpoints and search results** on the map: the API doesn't report them.
- **Where a wrapped line breaks**: the API says how many rows a line takes, not where it breaks, so its text is split
  evenly over its rows.
- **The caret on the other side of a split editor**: a click moves the caret only in the window's active editor; on
  the other side it scrolls without moving the caret.
- **Place the preview exactly on macOS and Linux**: there OpenIDEA runs on WebKit, where a plugin's page can't learn
  where it is in the window, so the preview goes where the map sits in OpenIDEA's default layout. With a tool window
  open on the right, or on the left side of a split editor, it can land off the map. On Windows it is placed exactly.

Class and function labels come from the text of the file, not from the language's code model, so an unusual layout can
hide a label or add a wrong one. Labels are looked for in the first megabyte of a file.

## Building

You need [Bun](https://bun.sh) 1.1 or later and Rust with `rustup`. Build the plugin with:

```sh
bun install
bun run build
```

The page goes to `web/` and the plugin's code to `dist/plugin.wasm`; the folder is then an OpenIDEA plugin. To try
it, link the folder to your OpenIDEA once with `bun tools/link.ts`, then click **Reload from disk** on Code Scroll's page
in **Settings › Plugins › Installed** after each build. An editor that is already open keeps its map until you reopen the project window.

```sh
bun run test         # unit tests of the page and of the plugin's code
bun run check        # openidea-plugin check, as installing the plugin checks it
bun run e2e          # end-to-end tests in OpenIDEA's workbench, in WebKit and Chromium
bun run verify       # all of it: build, types, tests, check, end-to-end
bun run bench        # times the map's drawing, labels and searches on generated files
```

The end-to-end tests need an OpenIDEA checkout: `OPENIDEA_DIR` points at one, or `OPENIDEA_REF` clones a tag or
branch. `bun tools/screenshots.ts` retakes the pictures above in a development build of OpenIDEA.

## License

Code Scroll is released under the [MIT License](LICENSE). The plugin links the OpenIDEA plugin SDK, licensed under
the Apache License 2.0; [NOTICE](NOTICE) lists the third-party code in the package and their licenses.

Bug reports go to [GitHub issues](https://github.com/oh-just-another/code-scroll-openidea/issues) or
[rustam@n69.in](mailto:rustam@n69.in).
