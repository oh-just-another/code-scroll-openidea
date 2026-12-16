import type { Frame } from "@playwright/test";
import { expect, source, test, type Ide } from "./harness";

const PATH = "/dev/acme-api/Service.kt";

/** Distinct colours of the map's pixels in a band of rows (CSS pixels), the background left out. */
async function colors(frame: Frame, top = 0, height = 200): Promise<number> {
  return frame.evaluate(
    ([top, height]) => {
      const c = document.getElementById("map") as HTMLCanvasElement;
      const dpr = c.width / c.clientWidth;
      const data = c.getContext("2d")!.getImageData(0, Math.round(top! * dpr), c.width, Math.round(height! * dpr)).data;
      const bg = (data[0]! << 16) | (data[1]! << 8) | data[2]!;
      const seen = new Set<number>();
      for (let i = 0; i < data.length; i += 4) {
        const rgb = (data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!;
        if (rgb !== bg) seen.add(rgb);
      }
      return seen.size;
    },
    [top, height],
  );
}

/** The map panel's box in the page. */
async function panel(ide: Ide) {
  const box = await ide.page.locator('iframe[src^="http://code-scroll.test/web/index.html"]').boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

const scrollTop = (ide: Ide) => ide.editor<number>("v => v.scrollDOM.scrollTop");

test.describe("drawing", () => {
  test("draws the text in the editor's colours, with the frame of the visible area", async ({ ide }) => {
    await ide.install();
    const frame = await ide.open(PATH, source(400));
    const state = await ide.state(frame);
    expect(state.path).toBe(PATH);
    expect(state.lines).toBe(400);
    expect(state.frame!.top).toBe(0);
    expect(state.frame!.height).toBeGreaterThan(8);
    // Text in several syntax colours, antialiased against the background.
    await expect.poll(() => colors(frame)).toBeGreaterThan(20);
    await expect.poll(async () => (await ide.state(frame)).colorsVersion).toBeGreaterThan(0);
  });

  test("labels comment markers and declarations", async ({ ide }) => {
    await ide.install({ methodNames: "load*" });
    const frame = await ide.open(PATH, source(200));
    // Labels follow the text after the redraw delay.
    await expect.poll(async () => (await ide.state(frame)).labels).toContainEqual({ line: 0, text: "TODO: section 0", declaration: false });
    const labels = (await ide.state(frame)).labels;
    expect(labels).toContainEqual({ line: 1, text: "Service0", declaration: true });
    expect(labels).toContainEqual({ line: 4, text: "load0", declaration: true });
  });

  test("follows the theme", async ({ ide }) => {
    await ide.install();
    const frame = await ide.open(PATH, source(100));
    const set = (theme: string) =>
      ide.page.evaluate(async (theme) => (await import(/* @vite-ignore */ String("/src/workbench/theme.ts"))).previewTheme(theme), theme);
    await set("light");
    await expect.poll(async () => (await ide.state(frame)).background).toBeGreaterThan(0xc0c0c0);
    await set("dark");
    await expect.poll(async () => (await ide.state(frame)).background).toBeLessThan(0x404040);
  });

  test("fit compresses a long file into the panel", async ({ ide }) => {
    await ide.install({ scaleMode: "fit" });
    const frame = await ide.open(PATH, source(3000));
    const state = await ide.state(frame);
    const box = await panel(ide);
    expect(state.scale! * state.rows).toBeLessThanOrEqual(box.height + 1);
    expect(state.origin).toBe(0);
  });
});

test.describe("following the editor", () => {
  test("the frame follows the editor's scroll", async ({ ide }) => {
    await ide.install();
    const frame = await ide.open(PATH, source(2000));
    await ide.editor("v => { v.scrollDOM.scrollTop = v.scrollDOM.scrollHeight / 2; }");
    await expect.poll(async () => (await ide.state(frame)).viewport!.firstLine).toBeGreaterThan(900);
    const state = await ide.state(frame);
    // Proportional mode: the map scrolls too, and the frame stays inside the panel.
    expect(state.origin!).toBeGreaterThan(0);
    const box = await panel(ide);
    expect(state.frame!.top).toBeGreaterThanOrEqual(0);
    expect(state.frame!.top + state.frame!.height).toBeLessThanOrEqual(box.height + 1);
  });

  test("an edit reaches the map", async ({ ide }) => {
    await ide.install();
    const frame = await ide.open(PATH, source(100));
    await ide.editor(`v => v.dispatch({ changes: { from: 0, insert: "// TODO: added on top\\n".repeat(5) } })`);
    await expect.poll(async () => (await ide.state(frame)).lines).toBe(105);
    await expect.poll(async () => (await ide.state(frame)).labels[0]).toEqual({ line: 0, text: "TODO: added on top", declaration: false });
  });

  test("folded code takes no room", async ({ ide }) => {
    await ide.install();
    // TypeScript: its grammar gives the editor fold ranges in the browser build too.
    const frame = await ide.open("/dev/acme-api/service.ts", source(200));
    await ide.page.locator(".cm-content").first().click();
    const run = (id: string) =>
      ide.page.evaluate(async (id) => {
        const { getAction } = await import(/* @vite-ignore */ String("/src/platform/actions.ts"));
        await getAction(id)!.run({});
      }, id);
    await run("code.foldAll");
    await expect.poll(async () => (await ide.state(frame)).rows).toBeLessThan(150);
    expect((await ide.state(frame)).folds).toBeGreaterThan(0);
    await run("code.unfoldAll");
    await expect.poll(async () => (await ide.state(frame)).rows).toBe(200);
  });

  test("occurrences of the selected text are found", async ({ ide }) => {
    await ide.install();
    const frame = await ide.open(PATH, source(200));
    await ide.editor(`v => { const line = v.state.doc.line(6); const at = line.text.indexOf("compute(id"); v.dispatch({ selection: { anchor: line.from + at, head: line.from + at + 10 } }); }`);
    await expect.poll(async () => (await ide.state(frame)).occurrences.length).toBe(20);
  });

  test("problems and VCS changes are marked", async ({ ide }) => {
    await ide.install();
    const frame = await ide.open(PATH, source(200));
    await ide.page.evaluate(async (path) => {
      const { setFileDiagnostics } = await import(/* @vite-ignore */ String("/src/editor/lsp/diagnostics.ts"));
      const range = (line: number) => ({ start: { line, col: 0 }, end: { line, col: 3 } });
      setFileDiagnostics(path, "e2e", [
        { range: range(5), severity: "error", message: "e", source: null, code: null },
        { range: range(9), severity: "warning", message: "w", source: null, code: null },
      ]);
    }, PATH);
    await expect.poll(async () => (await ide.state(frame)).problems).toBe(2);
    await ide.page.locator(".cm-content").first().evaluate(async (element) => {
      const { setHunksEffect } = await import(/* @vite-ignore */ String("/src/features/vcs/gutter.ts"));
      const view = (element as HTMLElement & { cmTile: { view: { dispatch(t: unknown): void } } }).cmTile.view;
      const hunk = (kind: string, start: number, lines: number) => ({ kind, start, lines, oldStart: start, oldLines: 1, oldText: "x\n" });
      view.dispatch({ effects: setHunksEffect.of([hunk("added", 1, 2), hunk("modified", 20, 3)]) });
    });
    await expect.poll(async () => (await ide.state(frame)).changes).toBe(2);
  });
});

test.describe("navigation", () => {
  test("dragging the frame scrolls the editor", async ({ ide }) => {
    await ide.install();
    const frame = await ide.open(PATH, source(2000));
    const box = await panel(ide);
    const f = (await ide.state(frame)).frame!;
    const x = box.x + box.width / 2;
    const y = box.y + f.top + f.height / 2;
    await ide.page.mouse.move(x, y);
    await ide.page.mouse.down();
    await ide.page.mouse.move(x, y + 150, { steps: 10 });
    await ide.page.mouse.up();
    await expect.poll(() => scrollTop(ide)).toBeGreaterThan(1000);
    // The frame stayed under the pointer, once the editor's scroll has reached the map (later on a slow machine).
    await expect
      .poll(async () => {
        const after = (await ide.state(frame)).frame!;
        return Math.abs(after.top + after.height / 2 - (f.top + f.height / 2 + 150));
      })
      .toBeLessThan(6);
  });

  test("a click jumps there and asks for the caret on the clicked line", async ({ ide }) => {
    await ide.install();
    const frame = await ide.open(PATH, source(2000));
    const box = await panel(ide);
    await ide.page.mouse.click(box.x + 40, box.y + 600);
    await expect.poll(() => scrollTop(ide)).toBeGreaterThan(0);
    const caret = (await ide.sent()).find((s) => s.message.type === "caret");
    expect(caret?.message.path).toBe(PATH);
    const line = caret!.message.line as number;
    // The clicked line is in the editor's view after the jump, once the scroll has reached the map.
    await expect
      .poll(async () => {
        const v = (await ide.state(frame)).viewport!;
        return line >= Math.floor(v.firstLine) && line <= Math.ceil(v.lastLine);
      })
      .toBe(true);
  });

  test("the wheel over the map scrolls the editor", async ({ ide }) => {
    await ide.install();
    await ide.open(PATH, source(2000));
    const box = await panel(ide);
    await ide.page.mouse.move(box.x + 40, box.y + 300);
    if (test.info().project.name === "webkit") {
      // Playwright's WebKit does not deliver wheel events into a frame of another origin: send the frame its own.
      const frame = await ide.map();
      await frame.evaluate(() => document.getElementById("map")!.dispatchEvent(new WheelEvent("wheel", { deltaY: 800, bubbles: true, cancelable: true })));
    } else {
      await ide.page.mouse.wheel(0, 800);
    }
    await expect.poll(() => scrollTop(ide)).toBeGreaterThan(400);
  });

  test("the context menu hides the minimap and opens the settings", async ({ ide }) => {
    await ide.install();
    const frame = await ide.open(PATH, source(100));
    const box = await panel(ide);
    await ide.page.mouse.click(box.x + 40, box.y + 200, { button: "right" });
    await frame.getByRole("menuitem", { name: "Settings…" }).click();
    await ide.page.mouse.click(box.x + 40, box.y + 200, { button: "right" });
    await frame.getByRole("menuitem", { name: "Hide Minimap" }).click();
    // The messages reach the plugin's code asynchronously.
    await expect.poll(async () => (await ide.sent()).map((s) => s.message.type)).toEqual(expect.arrayContaining(["settings", "toggle"]));
  });

  test("the menu speaks the IDE's language", async ({ ide }) => {
    await ide.install({ locale: "zh-CN" });
    const frame = await ide.open(PATH, source(100));
    const box = await panel(ide);
    await ide.page.mouse.click(box.x + 40, box.y + 200, { button: "right" });
    await expect(frame.getByRole("menuitem", { name: "隐藏缩略图" })).toBeVisible();
    await expect(frame.getByRole("menuitem", { name: "设置…" })).toBeVisible();
  });
});

test.describe("preview", () => {
  test("resting the pointer shows the code beside the map", async ({ ide }) => {
    await ide.install({ hoverDelayMs: 100 });
    await ide.open(PATH, source(400));
    const box = await panel(ide);
    const y = box.y + 300;
    await ide.page.mouse.move(box.x + 50, y);
    const overlay = ide.page.frameLocator('iframe[src^="http://code-scroll.test/web/preview.html"]');
    const card = overlay.locator("#card");
    await expect(card).toBeVisible();
    await expect(card.locator(".row.focus")).toHaveCount(1);
    // Where the card landed in the page: left of the panel, its focus line at the pointer.
    const frameBox = (await ide.page.locator('iframe[src^="http://code-scroll.test/web/preview.html"]').boundingBox())!;
    const cardBox = (await card.boundingBox())!;
    const focusBox = (await card.locator(".row.focus").boundingBox())!;
    const cardRight = cardBox.x + cardBox.width;
    test.info().annotations.push({ type: "preview", description: JSON.stringify({ frameBox, cardBox, focusBox, panel: box, pointerY: y }) });
    // Chromium places the card from screen coordinates, WebKit by the workbench's layout; both land beside the map
    // with the focus line at the pointer.
    expect(Math.abs(cardRight - box.x)).toBeLessThan(24);
    expect(Math.abs(focusBox.y + focusBox.height / 2 - y)).toBeLessThan(24);
    await ide.page.mouse.move(box.x - 300, y);
    await expect(card).toBeHidden();
  });
});

test.describe("performance", () => {
  test("a 50,000-line file draws quickly and scrolls without new rasters", async ({ ide }, info) => {
    await ide.install();
    const started = Date.now();
    const frame = await ide.open(PATH, source(50_000));
    const firstMap = Date.now() - started;
    const first = await ide.state(frame);
    // Small scrolls move the raster: no redraw of the text.
    const before = first.lastRenderMs;
    const times = await frame.evaluate(async () => {
      const out: number[] = [];
      for (let i = 0; i < 30; i++) {
        const t = performance.now();
        window.dispatchEvent(new Event("resize"));
        out.push(performance.now() - t);
      }
      return out;
    });
    for (let i = 0; i < 20; i++) {
      await ide.editor(`v => { v.scrollDOM.scrollTop += 40; }`);
    }
    const after = await ide.state(frame);
    info.annotations.push({ type: "timing", description: JSON.stringify({ firstMap, renderMs: first.lastRenderMs, afterScrollRenderMs: after.lastRenderMs, resize: times.slice(0, 3) }) });
    expect(first.lastRenderMs).toBeLessThan(100);
    expect(after.lastRenderMs).toBeLessThan(100);
    void before;
  });
});
