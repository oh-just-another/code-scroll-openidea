// Tests Code Scroll in the real desktop app: `bun tools/desktop-e2e.ts`.
//
// It drives a development build of OpenIDEA (started with `pnpm dev:app` in OPENIDEA_DIR, which has the Tauri MCP
// bridge) over the bridge's WebSocket: opens a project of generated files, grants the plugin, and checks what only
// the desktop app has: the plugin's WebAssembly code in OpenIDEA's own host (settings, the panels' `when` keys, the
// caret, the preview relay), WKWebView's screen coordinates under the real pointer, and the frames' timing. Pages are
// in frames of another origin, so the map is read through its read-only probe. Screenshots go to build/desktop-e2e.
//
// Before it:
// 1. In the OpenIDEA checkout: `RUSTUP_TOOLCHAIN=<the rust of its mise.toml> pnpm dev:app` (the first build takes
//    about half an hour and 20 GB of `target/`).
// 2. Link this folder to that app once: `OPENIDEA_PLUGINS_DIR="$HOME/Library/Application Support/<identifier>/plugins"
//    bun tools/link.ts`. The identifier (`ai.l0ng.openidea.dev.w…`) comes from the checkout's path; this script prints
//    it when it starts.
// 3. `bun run build`. Moving the pointer needs the Accessibility permission for the terminal.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Bridge, connect, identifier, openidea, root } from "./desktop/bridge";
const out = join(root, "build/desktop-e2e");
const project = join(root, "build/desktop-project");
const PLUGIN = "oh-just-another.code-scroll";
mkdirSync(out, { recursive: true });

// ---------------------------------------------------------------------------------------------------------------
// Checks

const results: { name: string; ok: boolean; skipped?: boolean; detail?: string }[] = [];
class Skip extends Error {}
async function check(name: string, body: () => Promise<string | void>): Promise<void> {
  try {
    const detail = await body();
    results.push({ name, ok: true, detail: detail ?? undefined });
    console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ""}`);
  } catch (e) {
    if (e instanceof Skip) {
      results.push({ name, ok: true, skipped: true, detail: e.message });
      console.log(`  – ${name} — skipped: ${e.message}`);
      return;
    }
    results.push({ name, ok: false, detail: (e as Error).message });
    console.log(`  ✘ ${name} — ${(e as Error).message}`);
  }
}
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
async function until<T>(read: () => Promise<T>, ok: (v: T) => boolean, what: string, timeout = 15_000): Promise<T> {
  const deadline = Date.now() + timeout;
  let last: T = await read();
  while (!ok(last)) {
    if (Date.now() > deadline) throw new Error(`${what}: last ${JSON.stringify(last)?.slice(0, 300)}`);
    await Bun.sleep(200);
    last = await read();
  }
  return last;
}

function source(lines: number): string {
  const out: string[] = [];
  for (let i = 0; out.length < lines; i++) {
    out.push(`// TODO: section ${i}`, `class Service${i} {`, `    private val cache = HashMap<String, Int>()`, ``, `    fun load${i}(id: String): Int {`,
      `        val value = cache[id] ?: compute(id, ${i})`, `        if (value > ${i % 97}) return value * 2 // fast path`, `\t\treturn value + "${"x".repeat(i % 40)}".length`, `    }`, `}`);
  }
  return out.slice(0, lines).join("\n");
}

const pointer = join(root, "build/pointer");
/**
 * The app window's top left on the screen, from macOS: WKWebView gives pages no window position (`screenX` is 0,
 * `screenY` the screen's height), so the page can't say where it is.
 */
function windowOrigin(): { x: number; y: number } {
  // The app itself, not the tools that started it: its command is the binary's path alone.
  const binary = join(openidea, "target/debug/openidea");
  const pid = Bun.spawnSync(["ps", "-axo", "pid=,command="]).stdout.toString().split("\n")
    .map((l) => l.trim().split(/\s+(.*)/s))
    .find(([, command]) => command?.trim() === binary)?.[0];
  if (!pid) throw new Error(`${binary} is not running`);
  const r = Bun.spawnSync(["osascript", "-e", `tell application "System Events" to get position of window 1 of (first process whose unix id is ${pid})`]);
  const [x, y] = r.stdout.toString().split(",").map((v) => Number(v.trim()));
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`no window position: ${r.stderr.toString()}`);
  return { x: x!, y: y! };
}
function move(kind: "move" | "click" | "scroll", x: number, y: number, dy?: number): void {
  const r = Bun.spawnSync([pointer, kind, String(Math.round(x)), String(Math.round(y)), ...(dy === undefined ? [] : [String(dy)])]);
  if (r.stdout.toString().trim() !== "ok") throw new Error("pointer events need the Accessibility permission for this terminal");
}

// ---------------------------------------------------------------------------------------------------------------

const PROBE = `
  const probe = (frame) => new Promise((resolve, reject) => {
    const id = Math.random().toString(36).slice(2);
    // A page still loading does not answer yet.
    const timer = setTimeout(() => resolve({}), 3000);
    const on = (e) => {
      if (e.source !== frame.contentWindow || e.data?.codeScrollProbe !== id) return;
      window.removeEventListener("message", on);
      clearTimeout(timer);
      resolve(e.data.state);
    };
    window.addEventListener("message", on);
    frame.contentWindow.postMessage({ codeScrollProbe: id }, "*");
  });
  const panels = () => [...document.querySelectorAll("iframe")].filter((f) => f.src.includes("${PLUGIN}") && f.src.includes("editor-panel"));
`;

async function main(): Promise<void> {
  for (const f of ["web/index.html", "dist/plugin.wasm"]) assert(existsSync(join(root, f)), `${f} is missing: bun run build`);
  if (!existsSync(pointer)) Bun.spawnSync(["swiftc", "-O", join(root, "tools/desktop/pointer.swift"), "-o", pointer]);
  mkdirSync(project, { recursive: true });
  writeFileSync(join(project, "Service.kt"), source(2000));
  writeFileSync(join(project, "big.kt"), source(50_000));
  writeFileSync(join(project, "notes.md"), Array.from({ length: 60 }, (_, i) => (i % 15 === 0 ? `# Heading ${i / 15}` : `Text line ${i}`)).join("\n"));

  console.log(`OpenIDEA development app ${identifier}`);
  const ide = await connect();
  const focus = () => ide.call("set_window_state", { action: "focus" }).catch(() => undefined);
  await focus();

  await check("opens the test project", async () => {
    await ide.js(`
      // A project in Restricted Mode can't change which plugin code runs: trust the generated one first.
      const { commands } = await import("/src/bindings.ts");
      const set = await commands.projectTrustSet(${JSON.stringify(project)}, true, false);
      if (set.status === "error") throw new Error(JSON.stringify(set.error));
      const trust = await import("/src/platform/projectTrust.ts");
      trust.provideProjectTrustPrompt(async () => true);
      const p = await import("/src/platform/project.ts");
      const open = p.useProject.getState().project;
      if (open?.root !== ${JSON.stringify(project)} || open?.trusted === false) await p.openProject(${JSON.stringify(project)});
      return true;`, 120_000);
    await until(() => ide.js<string | null>(`return (await import("/src/platform/project.ts")).useProject.getState().project?.root ?? null;`), (r) => r === project, "project root");
  });

  await check("the plugin is loaded and granted", async () => {
    const status = await ide.js<{ status: string; granted: string[] } | null>(`
      const { pluginsBackend } = await import("/src/features/plugins/backend.ts");
      const { usePlugins } = await import("/src/features/plugins/store.ts");
      let p = usePlugins.getState().plugins.find((x) => x.id === "${PLUGIN}");
      if (!p) return null;
      if (p.capabilities.some((c) => !c.granted)) p = await pluginsBackend().grant("${PLUGIN}", { optional: [] });
      if (!p.enabled) await pluginsBackend().setEnabled("${PLUGIN}", true);
      return { status: p.status, granted: p.capabilities.filter((c) => c.granted).map((c) => c.id), error: p.error ?? null };`);
    assert(status, "the plugin is not listed: is the folder linked to the development app?");
    assert(status.granted.includes("editor.read") && status.granted.includes("events"), `grants: ${status.granted}`);
    return `status ${status.status}`;
  });

  /** Changes one of the plugin's settings the way the settings page stores it (the app's `plugins` map). */
const setSetting = (ide: Bridge, key: string, value: unknown) =>
  ide.js(`const { commands } = await import("/src/bindings.ts");
    const current = await commands.settingsGetGlobal();
    const plugins = { ...(current.plugins ?? {}) };
    plugins["${PLUGIN}"] = { ...(plugins["${PLUGIN}"] ?? {}), [${JSON.stringify(key)}]: ${JSON.stringify(value)} };
    const r = await commands.settingsSet("global", "plugins", JSON.stringify(plugins));
    if (r.status === "error") throw new Error(JSON.stringify(r.error));
    return true;`);

const open = (file: string) => ide.js(`await (await import("/src/workbench/contributions.ts")).editorService().openFile(${JSON.stringify(join(project, file))}, { focus: true }); return true;`);
  // An empty object until a panel answers: the checks' conditions then simply don't hold yet.
  const state = () => ide.js<Record<string, any>>(`${PROBE} const f = panels()[0]; return f ? await probe(f) : {};`);

  await check("the map draws a file in the desktop app", async () => {
    await open("Service.kt");
    // Frames already open keep the page they loaded: load the current build.
    await ide.js(`for (const f of document.querySelectorAll("iframe")) if (f.src.includes("${PLUGIN}")) { const u = new URL(f.src); u.searchParams.set("r", String(Date.now())); f.src = u.toString(); } return true;`);
    const s = await until(state, (s) => !!s && s.lines === 2000 && !!s.raster && s.colorsVersion > 0, "map state", 30_000);
    await ide.screenshot(join(out, "01-map.png"));
    return `${s.lines} lines, render ${s.lastRenderMs.toFixed(1)} ms, dpr ${s.dpr}`;
  });

  await check("the plugin's code hands the page its settings, and applies changes at once", async () => {
    const setting = (key: string, value: unknown) => setSetting(ide, key, value);
    await setting("scaleMode", "fit");
    const s = await until(state, (s) => !!s && s.scale * s.rows <= 2000, "fit scale");
    await setting("scaleMode", "proportional");
    await until(state, (s) => !!s && s.scale === 3, "proportional scale");
    return `fit scale ${s.scale.toFixed(3)}`;
  });

  await check("the Width setting switches panels through the when keys", async () => {
    const width = () => ide.js<number | null>(`${PROBE} const f = panels()[0]; return f ? f.getBoundingClientRect().width : null;`);
    const before = await width();
    await setSetting(ide, "width", "180");
    const after = await until(width, (w) => w !== null && Math.abs(w - 180) < 2, "panel width");
    await setSetting(ide, "width", "110");
    await until(width, (w) => w !== null && Math.abs(w - 110) < 2, "panel width back");
    return `${before} → ${after}`;
  });

  await check("a click on the map moves the caret through the plugin's code", async () => {
    await focus();
    await Bun.sleep(300);
    const box = await ide.js<{ x: number; y: number; width: number; height: number }>(
      `${PROBE} const r = panels()[0].getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height,  };`);
    const o = windowOrigin();
    move("click", o.x + box.x + 50, o.y + box.y + box.height * 0.6);
    const caret = await until(
      () => ide.js<number>(`const v = document.querySelector(".cm-content").cmTile.view; return v.state.doc.lineAt(v.state.selection.main.head).number - 1;`),
      (line) => line > 100, "caret line");
    const s = await state();
    assert(caret >= Math.floor(s.viewport.firstLine) && caret <= Math.ceil(s.viewport.lastLine), `caret ${caret} outside the view`);
    return `caret on line ${caret + 1}`;
  });

  await check("the wheel over the map scrolls the editor", async () => {
    await focus();
    await Bun.sleep(300);
    const top = () => ide.js<number>(`return document.querySelector(".cm-content").cmTile.view.scrollDOM.scrollTop;`);
    // Synthetic wheel events from CGEvent don't reach WKWebView on every macOS: try them on the editor itself first.
    const o0 = windowOrigin();
    const editorBox = await ide.js<{ x: number; y: number; width: number; height: number }>(`const r = document.querySelector(".cm-scroller").getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height };`);
    const start = await top();
    move("scroll", o0.x + editorBox.x + editorBox.width / 2, o0.y + editorBox.y + editorBox.height / 2, -10);
    await Bun.sleep(600);
    if (Math.abs((await top()) - start) < 5) throw new Skip("this macOS drops synthetic wheel events before WKWebView; check the wheel over the map by hand");
    const before = await top();
    const box = await ide.js<{ x: number; y: number; height: number }>(
      `${PROBE} const r = panels()[0].getBoundingClientRect(); return { x: r.x, y: r.y, height: r.height,  };`);
    const o = windowOrigin();
    move("scroll", o.x + box.x + 50, o.y + box.y + box.height / 2, -10);
    const after = await until(top, (t) => Math.abs(t - before) > 50, "scrollTop").catch(async (e) => {
      const s = await state();
      throw new Error(`${(e as Error).message}; the map received ${s.wheels} wheel events`);
    });
    return `${before} → ${after}`;
  });

  await check("the preview lands beside the map under the real pointer", async () => {
    await focus();
    await Bun.sleep(300);
    const box = await ide.js<{ x: number; y: number; height: number }>(
      `${PROBE} const r = panels()[0].getBoundingClientRect(); return { x: r.x, y: r.y, height: r.height,  };`);
    const y = box.y + box.height * 0.4;
    const o = windowOrigin();
    move("move", o.x + box.x + 50, o.y + y);
    await Bun.sleep(150);
    move("move", o.x + box.x + 52, o.y + y);
    const card = await until(
      () => ide.js<Record<string, any>>(`${PROBE}
        const f = [...document.querySelectorAll("iframe")].find((f) => f.src.includes("${PLUGIN}") && f.src.includes("preview"));
        if (!f) return {};
        const r = f.getBoundingClientRect();
        const s = await probe(f);
        return { ...s, frame: { x: r.x, y: r.y, width: r.width, height: r.height } };`),
      (c) => c.shown === true && !!c.place, "preview card", 10_000);
    await ide.screenshot(join(out, "02-preview.png"));
    // The card in window coordinates: its right edge against the panel, its middle near the pointer.
    const right = card.frame.x + card.place.left + card.place.width;
    const middle = card.frame.y + card.place.top + card.place.height / 2;
    assert(Math.abs(right - box.x) < 30, `card's right edge ${right.toFixed(0)}, panel's left ${box.x.toFixed(0)}`);
    assert(Math.abs(middle - y) < card.place.height / 2, `card spans ${card.frame.y + card.place.top}..${card.frame.y + card.place.top + card.place.height}, pointer at ${y.toFixed(0)}`);
    return `${card.place.mode} placement: right edge ${right.toFixed(0)} vs panel ${box.x.toFixed(0)}, pointer y ${y.toFixed(0)} in card ${(card.frame.y + card.place.top).toFixed(0)}..${(card.frame.y + card.place.top + card.place.height).toFixed(0)}`;
  });

  await check("a 50,000-line file draws quickly", async () => {
    await open("big.kt");
    const started = Date.now();
    const s = await until(state, (s) => !!s && s.lines === 50_000 && !!s.raster, "big map", 30_000);
    await ide.screenshot(join(out, "03-big.png"));
    assert(s.lastRenderMs < 150, `render ${s.lastRenderMs} ms`);
    return `map in ${Date.now() - started} ms, render ${s.lastRenderMs.toFixed(1)} ms`;
  });

  await check("Markdown headings are labelled", async () => {
    await open("notes.md");
    const s = await until(state, (s) => !!s && s.lines === 60 && s.labels.length >= 4, "labels");
    return s.labels.map((l: { text: string }) => l.text).join(", ");
  });

  writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));
  const failed = results.filter((r) => !r.ok).length;
  const skipped = results.filter((r) => r.skipped).length;
  console.log(`\n${results.length - failed - skipped} passed, ${skipped} skipped, ${failed} failed; screenshots and results in ${out}`);
  process.exit(failed ? 1 : 0);
}

await main();
