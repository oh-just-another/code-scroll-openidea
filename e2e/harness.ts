/**
 * Puts Code Scroll into OpenIDEA's workbench running in a browser.
 *
 * The desktop app loads a plugin's pages from its own URL scheme, with the frame bridge (`window.openidea`) as their
 * first script, and runs the plugin's code in its WebAssembly host. Here the pages come from `web/` through a routed
 * host, with the same bridge put in the same place, and the plugin's code is played by the harness: it answers the
 * page's `hello` with the settings the test asks for, relays the preview to the overlay, and records every message
 * so the tests can check what the code would have been asked to do. The code itself is tested with the SDK's mock
 * host (`cargo test`).
 */
import { test as base, expect, type Frame, type Page } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
export const ROOT = resolve(HERE, "..");
export const OPENIDEA = resolve(process.env.OPENIDEA_DIR ?? join(ROOT, "../examples/openidea"));
export const PLUGIN = "oh-just-another.code-scroll";
const HOST = "http://code-scroll.test";
const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
};

/** The bridge source the desktop app puts first into every plugin page (`src-tauri/src/plugin_web.rs`). */
function bridgeScript(): string {
  const source = readFileSync(join(OPENIDEA, "src/features/plugins/views/frame-bridge.js"), "utf8").trim().replace(/;$/, "");
  return `<script>(${source})(null);</script>`;
}

function withBridge(html: string): string {
  const head = /<head[^>]*>/i.exec(html);
  return head ? html.slice(0, head.index + head[0].length) + bridgeScript() + html.slice(head.index + head[0].length) : bridgeScript() + html;
}

/** A message the page sent to the plugin's code. */
export interface Sent {
  view: string;
  message: Record<string, unknown>;
  /** The window's active editor the IDE hands the code with the message. */
  editor: { path: string } | null;
}

export interface Ide {
  page: Page;
  /** Installs the plugin; `settings` are what its code would read from the settings page. */
  install(settings?: Record<string, unknown>): Promise<void>;
  /** Sends new settings to every panel, as the code does when they change. */
  settings(values: Record<string, unknown>): Promise<void>;
  /** Opens `path` (in the sample project) with `text`, and waits for its minimap. */
  open(path: string, text: string): Promise<Frame>;
  /** The minimap frame of the editor group showing a file. */
  map(): Promise<Frame>;
  /** The map's own report of what it holds (`codeScroll.state()` in the page). */
  state(frame?: Frame): Promise<MapState>;
  sent(): Promise<Sent[]>;
  /** Runs `fn` with the editor's CodeMirror view. */
  editor<T>(fn: string): Promise<T>;
}

export interface MapState {
  path: string | null;
  lines: number;
  rows: number;
  scale: number | null;
  origin: number | null;
  frame: { top: number; height: number } | null;
  viewport: { firstLine: number; lastLine: number; scrollTop: number; scrollHeight: number; clientHeight: number } | null;
  raster: { origin: number; height: number; scale: number } | null;
  overview: boolean;
  labels: { line: number; text: string; declaration: boolean }[];
  occurrences: number[];
  problems: number;
  changes: number;
  softWrap: boolean;
  folds: number;
  lastRenderMs: number;
  colorsVersion: number;
  background: number;
  dpr: number;
}

export const test = base.extend<{ ide: Ide }>({
  page: async ({ page }, provide) => {
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "platform", { get: () => "MacIntel" }));
    await provide(page);
  },
  ide: async ({ page }, provide) => {
    for (const built of ["web/index.html", "web/code-scroll.js", "web/preview.html"]) {
      if (!existsSync(join(ROOT, built))) throw new Error(`${built} is missing: run bun run build:web first`);
    }
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.stack ?? e.message));
    // Plugin pages: from web/, with the bridge, readable from the frames' opaque origin.
    await page.route(`${HOST}/**`, async (route) => {
      const url = new URL(route.request().url());
      const file = join(ROOT, decodeURIComponent(url.pathname));
      if (!file.startsWith(ROOT) || !existsSync(file)) return route.fulfill({ status: 404, body: "not found" });
      const type = TYPES[extname(file)] ?? "application/octet-stream";
      const body = type === "text/html" ? withBridge(readFileSync(file, "utf8")) : readFileSync(file);
      await route.fulfill({ status: 200, body, headers: { "content-type": type, "access-control-allow-origin": "*" } });
    });
    await page.goto("/");
    await expect(page.getByRole("tree", { name: "Project" })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("#splash")).toHaveCount(0);

    const ide: Ide = {
      page,
      async install(settings = {}) {
        await page.evaluate(
          async ({ plugin, host, settings }) => {
            const imp = (path: string) => import(/* @vite-ignore */ path);
            const backend = await imp("/src/features/plugins/backend.ts");
            const { usePlugins } = await imp("/src/features/plugins/store.ts");
            const { deliverViewMessage } = await imp("/src/features/plugins/views/viewStore.ts");
            const { projectEditorPanel } = await imp("/src/features/plugins/views/editorPanel.tsx");
            const { projectOverlay } = await imp("/src/features/plugins/views/overlay.tsx");
            const state = { settings, sent: [] as unknown[] };
            (window as unknown as { __codeScroll: typeof state }).__codeScroll = state;
            const settingsMessage = () => JSON.stringify({ type: "settings", values: state.settings });
            const memory = backend.createMemoryPluginsBackend([]);
            backend.setPluginsBackend({
              ...memory,
              webPageUrl: async (_id: string, view: string) => `${host}/web/${view === "preview" ? "preview" : "index"}.html`,
              viewEvent: async (pluginId: string, view: string, event: { kind: string; text?: string }, _doc: unknown, editor?: { path: string }) => {
                if (event.kind !== "message" || !event.text) return;
                const message = JSON.parse(event.text);
                const active = (await imp("/src/workbench/contributions.ts")).editorService?.()?.activeFile?.() ?? null;
                state.sent.push({ view, message, editor: editor ?? (active ? { path: active } : null) });
                // What the plugin's code does with each message (src/lib.rs).
                if (message.type === "hello") deliverViewMessage(pluginId, view, settingsMessage());
                if (message.type === "preview") deliverViewMessage(pluginId, "preview", event.text);
              },
            });
            const sample = (await memory.list()).plugins?.[0];
            usePlugins.setState({
              plugins: [
                {
                  ...(sample ?? {}),
                  id: plugin,
                  name: "Code Scroll",
                  enabled: true,
                  status: "active",
                  hasCode: true,
                  capabilities: [
                    { id: "editor.read", granted: true },
                    { id: "events", granted: true },
                  ],
                },
              ],
            });
            projectEditorPanel(plugin, { id: "map", web: "web/index.html", width: 110, when: null });
            projectOverlay(plugin, { id: "preview", web: "web/preview.html", width: 800, height: 800, anchor: "middle-right", when: null, interactive: false });
          },
          { plugin: PLUGIN, host: HOST, settings },
        );
      },
      async settings(values) {
        await page.evaluate(
          async ({ plugin, values }) => {
            const { deliverViewMessage } = await import(/* @vite-ignore */ String("/src/features/plugins/views/viewStore.ts"));
            const state = (window as unknown as { __codeScroll: { settings: Record<string, unknown> } }).__codeScroll;
            state.settings = { ...state.settings, ...values };
            deliverViewMessage(plugin, "map", JSON.stringify({ type: "settings", values: state.settings }));
          },
          { plugin: PLUGIN, values },
        );
      },
      async open(path, text) {
        await page.evaluate(async (path) => {
          const { editorService } = await import(/* @vite-ignore */ String("/src/workbench/contributions.ts"));
          await editorService().openFile(path, { focus: true });
        }, path);
        await page.locator(".cm-content").first().evaluate((element, text) => {
          const view = (element as HTMLElement & { cmTile: { view: { state: { doc: { length: number } }; dispatch(t: unknown): void } } }).cmTile.view;
          view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor: 0 } });
        }, text);
        const frame = await ide.map();
        await expect.poll(async () => (await ide.state(frame)).lines, { timeout: 15_000 }).toBe(text.split("\n").length);
        await expect.poll(async () => (await ide.state(frame)).raster !== null).toBe(true);
        return frame;
      },
      async map() {
        const handle = await page.waitForSelector(`iframe[src^="${HOST}/web/index.html"]`, { timeout: 15_000 });
        const frame = (await handle.contentFrame())!;
        await frame.waitForFunction(() => "codeScroll" in globalThis);
        return frame;
      },
      async state(frame) {
        const f = frame ?? (await ide.map());
        return f.evaluate(() => (globalThis as unknown as { codeScroll: { state(): MapState } }).codeScroll.state());
      },
      async sent() {
        return page.evaluate(() => (window as unknown as { __codeScroll: { sent: Sent[] } }).__codeScroll.sent);
      },
      async editor<T>(fn: string) {
        return page.locator(".cm-content").first().evaluate((element, fn) => {
          const view = (element as HTMLElement & { cmTile: { view: unknown } }).cmTile.view;
          return new Function("view", `return (${fn})(view)`)(view) as T;
        }, fn);
      },
    };
    await provide(ide);
    expect(errors, "uncaught page errors").toEqual([]);
  },
});

export { expect };

/** Generated Kotlin-like code: classes, functions, TODO comments, tabs. */
export function source(lines: number): string {
  const out: string[] = [];
  for (let i = 0; out.length < lines; i++) {
    out.push(
      `// TODO: section ${i}`,
      `class Service${i} {`,
      `    private val cache = HashMap<String, Int>()`,
      ``,
      `    fun load${i}(id: String): Int {`,
      `        val value = cache[id] ?: compute(id, ${i})`,
      `        if (value > ${i % 97}) return value * 2 // fast path`,
      `\t\treturn value + "${"x".repeat(i % 40)}".length`,
      `    }`,
      `}`,
    );
  }
  return out.slice(0, lines).join("\n");
}
