// Takes the README's screenshots in a development build of OpenIDEA: `bun tools/screenshots.ts`.
// It opens this repository in the app, hides the tool windows, sizes the window like the JetBrains version's
// screenshots (1264 × 800) and captures the app window only, in the light and the dark theme, then the code preview
// under the real pointer. Start the app and link the plugin first, as for the desktop tests (tools/desktop-e2e.ts).
import { join } from "node:path";
import { connect, openidea, root, type Bridge } from "./desktop/bridge";

const docs = join(root, "docs");
const pointer = join(root, "build/pointer");

async function openFile(ide: Bridge, file: string, line: number): Promise<void> {
  await ide.js(`
    await (await import("/src/workbench/contributions.ts")).editorService().openFile(${JSON.stringify(join(root, file))}, { focus: true });
    await new Promise((r) => setTimeout(r, 500));
    const view = document.querySelector(".cm-content").cmTile.view;
    const at = view.state.doc.line(${line}).from;
    view.dispatch({ selection: { anchor: at }, scrollIntoView: false });
    view.scrollDOM.scrollTop = view.lineBlockAt(at).top - 40;
    return true;`);
}

/** Balloons such as "a language server is not installed" would cover the map. */
async function quiet(ide: Bridge): Promise<void> {
  await ide.js(`(await import("/src/workbench/notificationStore.ts")).clearNotifications(); return true;`);
  await Bun.sleep(300);
}

async function theme(ide: Bridge, id: "light" | "dark"): Promise<void> {
  await ide.js(`(await import("/src/workbench/theme.ts")).previewTheme(${JSON.stringify(id)}); return true;`);
  await Bun.sleep(1500);
}

function windowOrigin(): { x: number; y: number } {
  const binary = join(openidea, "target/debug/openidea");
  const pid = Bun.spawnSync(["ps", "-axo", "pid=,command="]).stdout.toString().split("\n")
    .map((l) => l.trim().split(/\s+(.*)/s))
    .find(([, command]) => command?.trim() === binary)?.[0];
  const r = Bun.spawnSync(["osascript", "-e", `tell application "System Events" to get position of window 1 of (first process whose unix id is ${pid})`]);
  const [x, y] = r.stdout.toString().split(",").map((v) => Number(v.trim()));
  return { x: x!, y: y! };
}

const ide = await connect();
await ide.call("set_window_state", { action: "focus" });
await ide.call("resize_window", { width: 1264, height: 800, logical: true });
await ide.js(`
  const { commands } = await import("/src/bindings.ts");
  await commands.projectTrustSet(${JSON.stringify(root)}, true, false);
  (await import("/src/platform/projectTrust.ts")).provideProjectTrustPrompt(async () => true);
  const p = await import("/src/platform/project.ts");
  if (p.useProject.getState().project?.root !== ${JSON.stringify(root)}) await p.openProject(${JSON.stringify(root)});
  return true;`, 120_000);
await Bun.sleep(2000);
await ide.js(`
  const { getContext } = await import("/src/platform/context.ts");
  const { executeAction } = await import("/src/platform/actions.ts");
  // Hide All Tool Windows toggles: only when some are open.
  if (Object.entries(getContext()).some(([k, v]) => /^toolWindow\\..*\\.visible$/.test(k) && v)) await executeAction("toolwindow.hideAll");
  return true;`);

await openFile(ide, "web-src/main.ts", 486);
// Frames already open keep the page they loaded: load the current build.
await ide.js(`for (const f of document.querySelectorAll("iframe")) if (f.src.includes("code-scroll")) { const u = new URL(f.src); u.searchParams.set("r", String(Date.now())); f.src = u.toString(); } return true;`);
await Bun.sleep(1500);
for (const id of ["light", "dark"] as const) {
  await theme(ide, id);
  await quiet(ide);
  await ide.screenshot(join(docs, `screenshot-${id}.png`));
  console.log(`docs/screenshot-${id}.png`);
}

// The preview, over the map of the README: headings are labelled on it.
await openFile(ide, "README.md", 1);
await Bun.sleep(1500);
const box = await ide.js<{ x: number; y: number; height: number }>(`
  const f = [...document.querySelectorAll("iframe")].find((f) => f.src.includes("editor-panel"));
  const r = f.getBoundingClientRect(); return { x: r.x, y: r.y, height: r.height };`);
const o = windowOrigin();
for (const dx of [40, 42]) {
  Bun.spawnSync([pointer, "move", String(Math.round(o.x + box.x + dx)), String(Math.round(o.y + box.y + box.height * 0.3))]);
  await Bun.sleep(400);
}
await quiet(ide);
await Bun.sleep(500);
await ide.screenshot(join(docs, "preview-dark.png"));
console.log("docs/preview-dark.png");
await theme(ide, "light");
process.exit(0);
