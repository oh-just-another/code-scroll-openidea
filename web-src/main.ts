/**
 * The minimap page: one per editor group, kept while the group switches files.
 *
 * The text is drawn into a pixel raster that covers a window of the map around what the panel shows; scrolling
 * moves the raster, and only the marks and the frame are painted on every scroll event. Rasters are drawn again
 * when the text, the folds, the colours or the settings change, or when the shown part leaves the window. Long
 * files also get a coarse raster of the whole map, shown wherever the precise window does not reach yet.
 *
 * Nothing waits for `requestAnimationFrame`: WebKit throttles it in sandboxed frames and the map would lag the
 * editor. The IDE sends its events at most once a frame; the page paints when they arrive, merged per task.
 */
import { host, type Change, type EditorTarget, type EditorViewport, type Fold, type Problem, type Selection } from "./bridge";
import { luminance, parseColor, rgba, setColorFallback } from "./colors";
import { MapGeometry } from "./geometry";
import { HighlightCache, MAX_LINES_PER_CALL } from "./highlights";
import { pageText } from "./i18n";
import { LineIndex, lineEdit } from "./lines";
import { extensionOf, hashComments, isMarkdown, scan } from "./markers";
import { occurrenceLines, selectedText } from "./occurrences";
import type { PreviewLine, PreviewMessage } from "./preview-protocol";
import { MAX_RASTER_HEIGHT, measureGlyphs, rasterize, uniformGlyphs, type Glyphs } from "./raster";
import { RowModel } from "./rows";
import { rasterKey, validate, type Settings } from "./settings";

const api = host();
const editor = api?.editor ?? null;
const canvas = document.getElementById("map") as HTMLCanvasElement;
const ctx = canvas.getContext("2d", { alpha: false })!;
const menu = document.getElementById("menu") as HTMLDivElement;

/** Left indent of the text and the right margin kept for problem marks, in CSS pixels. */
const INDENT = 4;
const MARGIN = 4;
const LANE = 3;
const QUICK_HIDE = 12;
const OVERVIEW_ROWS = MAX_RASTER_HEIGHT;
/** Lines of colours asked for beyond each edge of the raster window. */
const COLOR_MARGIN = 200;
/** Colours of at most this many lines are fetched for the whole-file overview. */
const OVERVIEW_COLOR_LINES = 200_000;

interface Palette {
  background: number;
  foreground: number;
  viewport: number;
  viewportBorder: number;
  selection: number;
  caretLine: number;
  markerLabel: number;
  declarationLabel: number;
  border: number;
  error: number;
  warning: number;
  weakWarning: number;
  added: number;
  modified: number;
  deleted: number;
  mono: string;
  ui: string;
}

interface Raster {
  canvas: HTMLCanvasElement;
  /** The window, in CSS pixels of the map. */
  geometry: MapGeometry;
  dpr: number;
  stamp: string;
  colors: number;
  /** Lines the window shows, for colour updates. */
  fromLine: number;
  toLine: number;
}

interface Overview {
  canvas: HTMLCanvasElement;
  /** Device rows per map row. */
  rowsPerRow: number;
  stamp: string;
  doc: number;
  colors: number;
}

interface Label {
  line: number;
  text: string;
  declaration: boolean;
}

let settings: Settings = validate(null);
let palette = makePalette();
let glyphs: Glyphs = uniformGlyphs();

let generation = 0;
let target: EditorTarget | null = null;
let index = new LineIndex("");
let docVersion = 0;
let viewport: EditorViewport | null = null;
let problems: Problem[] = [];
let changes: Change[] = [];
let selections: Selection[] = [];
let folds: Fold[] = [];
let softWrap = false;
let wrapped: number[] | null = null;
let rows = RowModel.uniform(1);
let rowsVersion = 0;
let occurrences: Int32Array = new Int32Array(0);
let labels: Label[] = [];
const highlights = new HighlightCache();

let raster: Raster | null = null;
let overview: Overview | null = null;
let dpr = window.devicePixelRatio || 1;

// Pointer state.
let dragging = false;
let dragStartY = 0;
let dragStartFrameTop = 0;
let pendingClick = false;
let hoverFrame = false;
let inside = false;

// ---------------------------------------------------------------------------------------------------------------
// Colours and settings

function themeVar(name: string): string {
  return api?.theme?.vars[name] ?? "";
}

function themeColor(name: string, fallback: number): number {
  const c = parseColor(themeVar(name));
  return c >= 0 ? c : fallback;
}

function makePalette(): Palette {
  const dark = api?.theme?.dark ?? true;
  const background = themeColor("--openidea-bg", dark ? 0x1e1f22 : 0xffffff);
  const foreground = themeColor("--openidea-fg", luminance(background) < 0.5 ? 0xbcbec4 : 0x1e1f22);
  const accent = themeColor("--openidea-accent", 0x4e8cff);
  const warning = themeColor("--openidea-warning", 0xd9a343);
  const s = settings;
  const custom = (value: string, theme: number) => (s.customColors ? parseColor(value) : theme);
  return {
    background,
    foreground,
    viewport: custom(s.viewportColor, accent),
    viewportBorder: custom(s.viewportBorderColor, accent),
    selection: custom(s.selectionColor, accent),
    caretLine: custom(s.caretLineColor, foreground),
    markerLabel: custom(s.markerLabelColor, warning),
    declarationLabel: custom(s.declarationLabelColor, foreground),
    border: themeColor("--openidea-border", foreground),
    error: themeColor("--openidea-danger", 0xe55765),
    warning,
    weakWarning: themeColor("--openidea-info", 0x868a91),
    added: themeColor("--openidea-change-added", 0x5fb865),
    modified: themeColor("--openidea-change-modified", 0x548af7),
    deleted: themeColor("--openidea-change-deleted", 0x868a91),
    mono: themeVar("--openidea-font-mono") || "ui-monospace, Menlo, monospace",
    ui: themeVar("--openidea-font-ui") || "system-ui, sans-serif",
  };
}

/** Whether the file gets a map without text: too long, or an excluded extension. */
function textless(): boolean {
  if (!target) return true;
  if (index.count > settings.maxLines) return true;
  const path = target.path.toLowerCase();
  return settings.excludedExtensions.some((e) => path.endsWith("." + e)) || settings.excludedExtensions.includes(extensionOf(path));
}

function colorsWanted(): boolean {
  return settings.syntaxColors && !textless();
}

// ---------------------------------------------------------------------------------------------------------------
// Geometry

const cssWidth = () => canvas.clientWidth || 1;
const cssHeight = () => canvas.clientHeight || 1;

function visibleRows(): { top: number; span: number } {
  if (!viewport) return { top: 0, span: 1 };
  const top = rows.rowOf(viewport.firstLine);
  return { top, span: Math.max(0, rows.rowOf(viewport.lastLine) - top) };
}

function liveGeometry(): MapGeometry {
  const { top, span } = visibleRows();
  const fit = settings.scaleMode !== "proportional";
  return MapGeometry.forScroll(rows.total, cssHeight(), fit, settings.scaleMode === "fill", settings.pixelsPerLine, top, span);
}

/** Panel y of the top of `line` and of the end of `lastLine`. */
function lineSpan(g: MapGeometry, line: number, lastLine: number): [number, number] {
  const top = g.y(rows.rowOf(line));
  const bottom = g.y(rows.rowOf(lastLine + 1));
  return [top, Math.max(bottom, top + 1 / dpr)];
}

// ---------------------------------------------------------------------------------------------------------------
// Scheduling

let paintQueued = false;
function paintSoon(): void {
  if (paintQueued) return;
  paintQueued = true;
  queueMicrotask(() => {
    paintQueued = false;
    paint();
  });
}

let renderTimer: ReturnType<typeof setTimeout> | 0 = 0;
let renderDue = Number.POSITIVE_INFINITY;
/** Draws the raster again after `delay` ms, or sooner if already asked for sooner. */
function requestRender(delay: number): void {
  const due = performance.now() + delay;
  if (renderTimer && due >= renderDue) return;
  if (renderTimer) clearTimeout(renderTimer);
  renderDue = due;
  renderTimer = setTimeout(() => {
    renderTimer = 0;
    renderDue = Number.POSITIVE_INFINITY;
    render();
  }, Math.max(0, delay));
}

let overviewTimer: ReturnType<typeof setTimeout> | 0 = 0;
function requestOverview(delay: number): void {
  if (overviewTimer) return;
  overviewTimer = setTimeout(() => {
    overviewTimer = 0;
    renderOverview();
  }, delay);
}

let textTimer: ReturnType<typeof setTimeout> | 0 = 0;
/** Labels and occurrences follow the text after the redraw delay. */
function requestTextWork(delay: number): void {
  if (textTimer) clearTimeout(textTimer);
  textTimer = setTimeout(() => {
    textTimer = 0;
    findLabels();
    findOccurrences();
    paintSoon();
  }, delay);
}

let occurrenceTimer: ReturnType<typeof setTimeout> | 0 = 0;
function requestOccurrences(): void {
  if (occurrenceTimer) clearTimeout(occurrenceTimer);
  occurrenceTimer = setTimeout(() => {
    occurrenceTimer = 0;
    findOccurrences();
    paintSoon();
  }, 150);
}

// ---------------------------------------------------------------------------------------------------------------
// Rasters

function rasterStamp(): string {
  return [rowsVersion, rasterKey(settings), palette.background, palette.foreground, textless(), target?.tabSize ?? 4, glyphs.measured].join("|");
}

function newCanvas(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}

function draw(into: HTMLCanvasElement | null, width: number, height: number, scale: number, origin: number): HTMLCanvasElement {
  const c = into && into.width === width && into.height === height ? into : newCanvas(width, height);
  const g = c.getContext("2d", { alpha: false })!;
  const image = g.createImageData(width, height);
  const pixels = new Uint32Array(image.data.buffer);
  const colors = colorsWanted();
  rasterize(
    {
      index,
      rows,
      colors: (line) => (colors ? highlights.get(line) : null),
      width,
      height,
      scale,
      origin,
      charWidth: Math.max(1, Math.round(dpr)),
      indent: INDENT * dpr,
      margin: MARGIN * dpr,
      tabSize: target?.tabSize ?? 4,
      foreground: palette.foreground,
      background: palette.background,
      accurate: settings.renderStyle === "accurate",
      intensity: textless() ? 0 : settings.textIntensity,
      glyphs,
    },
    pixels,
  );
  g.putImageData(image, 0, 0);
  return c;
}

/** Whether `r` holds every map row the panel shows, plus `margin` CSS pixels beyond each edge. */
function covers(r: Raster, live: MapGeometry, margin: number): boolean {
  if (r.geometry.scale !== live.scale || r.geometry.rows !== live.rows || r.dpr !== dpr) return false;
  const top = Math.max(0, live.origin - margin);
  const bottom = Math.min(live.origin + live.height + margin, live.mapHeight);
  return top >= r.geometry.origin - 0.5 && bottom <= r.geometry.origin + r.geometry.height + 0.5;
}

let lastRenderMs = 0;
function render(): void {
  if (!target || !viewport) return;
  const started = performance.now();
  const live = liveGeometry();
  // A window up to the raster limit around the shown part, so scrolling just moves the image.
  const maxWindow = Math.floor(MAX_RASTER_HEIGHT / dpr);
  const mapHeight = live.mapHeight;
  const windowHeight = Math.min(maxWindow, Math.max(1, Math.ceil(mapHeight)));
  const windowOrigin =
    mapHeight <= maxWindow ? 0 : Math.floor(Math.min(mapHeight - windowHeight, Math.max(0, live.origin - (windowHeight - live.height) / 2)));
  const geometry = live.window(windowHeight, windowOrigin);
  const width = Math.max(1, Math.round(cssWidth() * dpr));
  const height = Math.max(1, Math.ceil(windowHeight * dpr));
  const c = draw(raster?.canvas ?? null, width, height, geometry.scale * dpr, geometry.origin * dpr);
  raster = {
    canvas: c,
    geometry,
    dpr,
    stamp: rasterStamp(),
    colors: highlights.version,
    fromLine: Math.floor(rows.lineAt(geometry.origin / geometry.scale)),
    toLine: Math.ceil(rows.lineAt((geometry.origin + windowHeight) / geometry.scale)) + 1,
  };
  lastRenderMs = performance.now() - started;
  if (mapHeight > maxWindow && !textless()) requestOverview(overview ? 250 : 30);
  else overview = null;
  pumpColors();
  paintSoon();
}

function renderOverview(): void {
  if (!target || !viewport || textless()) return;
  const live = liveGeometry();
  if (live.mapHeight <= MAX_RASTER_HEIGHT / dpr) {
    overview = null;
    return;
  }
  const stamp = rasterStamp();
  if (overview && overview.stamp === stamp && overview.doc === docVersion && overview.colors === highlights.version) return;
  const rowsPerRow = OVERVIEW_ROWS / rows.total;
  const width = Math.max(1, Math.round(cssWidth() * dpr));
  const c = draw(overview?.canvas ?? null, width, OVERVIEW_ROWS, rowsPerRow, 0);
  overview = { canvas: c, rowsPerRow, stamp, doc: docVersion, colors: highlights.version };
  paintSoon();
}

// ---------------------------------------------------------------------------------------------------------------
// Colours from the editor

let colorRequest = false;
/** Asks for the next block of missing colours: the raster window first, then the whole file for the overview. */
function pumpColors(): void {
  if (colorRequest || !editor || !target || !colorsWanted()) return;
  const lines = index.count;
  let range: [number, number] | null = null;
  if (raster) range = highlights.missing(Math.max(0, raster.fromLine - COLOR_MARGIN), Math.min(lines, raster.toLine + COLOR_MARGIN));
  if (!range && overview !== null) range = highlights.missing(0, Math.min(lines, OVERVIEW_COLOR_LINES));
  if (!range && raster && liveGeometry().mapHeight > MAX_RASTER_HEIGHT / dpr) range = highlights.missing(0, Math.min(lines, OVERVIEW_COLOR_LINES));
  if (!range) return;
  const [from, to] = range;
  const gen = generation;
  const ticket = highlights.ticket();
  colorRequest = true;
  editor.highlights(from, Math.min(to, from + MAX_LINES_PER_CALL)).then(
    (result) => {
      colorRequest = false;
      if (gen !== generation) return;
      if (highlights.store(from, result, ticket)) colorsArrived(from, from + result.length);
      else if (!result.length) highlights.giveUp(from, to);
      pumpColors();
    },
    () => {
      colorRequest = false;
      if (gen !== generation) return;
      highlights.giveUp(from, to);
      pumpColors();
    },
  );
}

function colorsArrived(from: number, to: number): void {
  if (raster && to > raster.fromLine && from < raster.toLine) requestRender(30);
  if (overview || liveGeometry().mapHeight > MAX_RASTER_HEIGHT / dpr) requestOverview(400);
}

// ---------------------------------------------------------------------------------------------------------------
// Text work

function findLabels(): void {
  if (!target || textless() || (!settings.showMarkers && !settings.showMethods)) {
    labels = [];
    return;
  }
  const found = scan(index.text, {
    markerWords: settings.showMarkers ? settings.markerWords : "",
    markerRegex: settings.showMarkers ? settings.markerRegex : "",
    methods: settings.showMethods,
    methodNames: settings.methodNames,
    methodAnnotations: settings.methodAnnotations,
    markdown: isMarkdown(target.path, target.language),
    hashComments: hashComments(target.path),
  });
  labels = found.map((m) => ({ line: index.lineOf(m.offset), text: m.label, declaration: m.declaration }));
}

function findOccurrences(): void {
  const main = selections[0];
  const needle = settings.showSelectionOccurrences && main && !textless() ? selectedText(index, main.anchor, main.head) : null;
  occurrences = needle ? occurrenceLines(index, needle) : new Int32Array(0);
}

/** @param fromText the text changed: its own delayed redraw follows, so the raster is not marked stale here */
function rebuildRows(fromText = false): void {
  rows = settings.visualRows ? RowModel.of(index.count, folds, softWrap ? wrapped : null) : RowModel.uniform(index.count);
  if (!fromText) rowsVersion++;
}

let wrapTimer: ReturnType<typeof setTimeout> | 0 = 0;
let wrapFetching = false;
let wrapAgain = false;
/** Rows of wrapped lines, asked for once the layout settles: the editor estimates them until it lays lines out. */
function requestWrapped(delay: number): void {
  if (!settings.visualRows || !softWrap || !editor) return;
  if (wrapTimer) clearTimeout(wrapTimer);
  wrapTimer = setTimeout(() => {
    wrapTimer = 0;
    void fetchWrapped();
  }, delay);
}

async function fetchWrapped(): Promise<void> {
  if (!editor) return;
  if (wrapFetching) {
    wrapAgain = true;
    return;
  }
  wrapFetching = true;
  try {
    do {
      wrapAgain = false;
      const gen = generation;
      const count = index.count;
      const parts: Promise<number[] | null>[] = [];
      for (let from = 0; from < count; from += MAX_LINES_PER_CALL) parts.push(editor.wrapped(from, Math.min(count, from + MAX_LINES_PER_CALL)));
      const got = await Promise.all(parts);
      if (gen !== generation || count !== index.count) {
        wrapAgain = gen === generation;
        continue;
      }
      wrapped = got.some((g) => !g) ? null : (got as number[][]).flat();
      rebuildRows();
      requestRender(0);
    } while (wrapAgain);
  } catch {
    // The map keeps one row per line.
  } finally {
    wrapFetching = false;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Painting

function band(g: MapGeometry, line: number, lastLine: number, x: number, width: number): void {
  const [top, bottom] = lineSpan(g, line, lastLine);
  if (bottom < 0 || top > g.height) return;
  ctx.fillRect(x * dpr, Math.floor(top * dpr), width * dpr, Math.max(1, Math.ceil((bottom - top) * dpr)));
}

function frameRect(g: MapGeometry): { top: number; height: number } {
  const { top, span } = visibleRows();
  return { top: g.frameTop(top, span) - g.origin, height: g.frameHeight(span) };
}

function paint(): void {
  const width = cssWidth();
  const height = cssHeight();
  const pixelWidth = Math.max(1, Math.round(width * dpr));
  const pixelHeight = Math.max(1, Math.round(height * dpr));
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const p = palette;
  ctx.globalAlpha = 1;
  ctx.fillStyle = rgba(p.background, 1);
  ctx.fillRect(0, 0, pixelWidth, pixelHeight);
  if (!target || !viewport) return;
  const s = settings;
  const g = liveGeometry();

  // The raster: drawn again when stale, or when the shown part is about to leave it.
  // A text change schedules its own, delayed redraw; anything else is drawn again at once.
  if (!raster || raster.stamp !== rasterStamp() || !covers(raster, g, height / 2)) requestRender(0);
  if (overview) {
    // The coarse whole-file raster, stretched under the part the precise window does not cover.
    const topRow = g.origin / g.scale;
    const bottomRow = (g.origin + height) / g.scale;
    const sourceTop = Math.min(overview.canvas.height - 1, Math.max(0, Math.floor(topRow * overview.rowsPerRow)));
    const sourceBottom = Math.min(overview.canvas.height, Math.max(sourceTop + 1, Math.ceil(bottomRow * overview.rowsPerRow)));
    const targetTop = ((sourceTop / overview.rowsPerRow) * g.scale - g.origin) * dpr;
    const targetBottom = ((sourceBottom / overview.rowsPerRow) * g.scale - g.origin) * dpr;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(overview.canvas, 0, sourceTop, overview.canvas.width, sourceBottom - sourceTop, 0, Math.round(targetTop), pixelWidth, Math.round(targetBottom - targetTop));
  }
  if (raster && raster.dpr === dpr) {
    // Until the next raster lands, one of another scale (the line count changed in Fit mode) is stretched.
    const ratio = g.scale / raster.geometry.scale;
    ctx.imageSmoothingEnabled = ratio !== 1;
    const top = Math.round((raster.geometry.origin * ratio - g.origin) * dpr);
    if (ratio === 1) ctx.drawImage(raster.canvas, 0, top);
    else ctx.drawImage(raster.canvas, 0, top, raster.canvas.width, Math.round(raster.canvas.height * ratio));
  }

  if (s.showSelection) {
    ctx.fillStyle = rgba(p.selection, 110 / 255);
    for (const sel of selections) {
      if (sel.anchor.line === sel.head.line && sel.anchor.column === sel.head.column) continue;
      band(g, Math.min(sel.anchor.line, sel.head.line), Math.max(sel.anchor.line, sel.head.line), 0, width);
    }
  }
  if (s.showSelectionOccurrences && occurrences.length) {
    ctx.fillStyle = rgba(p.selection, 170 / 255);
    for (const line of occurrences) band(g, line, line, 0, width);
  }
  if (s.showVcs) {
    for (const c of changes) {
      ctx.fillStyle = rgba(c.kind === "added" ? p.added : c.kind === "modified" ? p.modified : p.deleted, 1);
      if (c.kind === "deleted") {
        // A deletion sits between lines: a short tick at the top of the line below it.
        const y = g.y(rows.rowOf(c.line));
        if (y < -2 || y > height + 2) continue;
        ctx.fillRect(0, Math.round(y * dpr - dpr), LANE * 2 * dpr, Math.max(2, Math.round(2 * dpr)));
      } else {
        band(g, c.line, c.lastLine, 0, LANE);
      }
    }
  }
  const showSeverity = (sev: Problem["severity"]) => (sev === "error" ? s.showErrors : sev === "warning" ? s.showWarnings : s.showWeakWarnings);
  // Weakest first, so errors end up on top.
  for (const severity of ["weakWarning", "warning", "error"] as const) {
    if (!showSeverity(severity)) continue;
    const color = severity === "error" ? p.error : severity === "warning" ? p.warning : p.weakWarning;
    ctx.fillStyle = rgba(color, s.fullLineDiagnostics ? 110 / 255 : 1);
    for (const problem of problems) {
      if (problem.severity !== severity) continue;
      if (s.fullLineDiagnostics) band(g, problem.line, problem.lastLine, 0, width);
      else band(g, problem.line, Math.max(problem.lastLine, problem.line), width - LANE, LANE);
    }
  }

  // The frame brightens while hovered and more while dragged, so its state is visible.
  const frame = frameRect(g);
  const boost = dragging ? 2.3 : hoverFrame ? 1.6 : 1;
  ctx.fillStyle = rgba(p.viewport, Math.min(1, (s.viewportOpacity / 100) * boost));
  const frameTop = Math.floor(frame.top * dpr);
  const frameHeight = Math.max(1, Math.ceil(frame.height * dpr));
  ctx.fillRect(0, frameTop, pixelWidth, frameHeight);
  if (s.viewportBorderWidth > 0) {
    ctx.fillStyle = rgba(p.viewportBorder, s.viewportBorderOpacity / 100);
    const b = Math.max(1, Math.min(Math.round(s.viewportBorderWidth * dpr), frameHeight >> 1));
    ctx.fillRect(0, frameTop, pixelWidth, b);
    ctx.fillRect(0, frameTop + frameHeight - b, pixelWidth, b);
    ctx.fillRect(0, frameTop, b, frameHeight);
    ctx.fillRect(pixelWidth - b, frameTop, b, frameHeight);
  }
  if (s.showSelection) {
    ctx.fillStyle = rgba(p.caretLine, 120 / 255);
    for (const sel of selections) band(g, sel.head.line, sel.head.line, 0, width);
  }
  paintLabels(g, width, height);
  if (inside && s.showQuickHide) paintQuickHide(width);
}

function paintLabels(g: MapGeometry, width: number, height: number): void {
  if (!labels.length) return;
  const size = settings.labelFontSize;
  const labelHeight = size + 2;
  const plate = rgba(palette.background, 215 / 255);
  ctx.textBaseline = "alphabetic";
  // Overlaps are resolved on the map, not in the panel, so scrolling never changes which labels show.
  let nextFree = Number.NEGATIVE_INFINITY;
  for (const label of labels) {
    const top = rows.rowOf(label.line) * g.scale;
    if (top < nextFree) continue;
    if (rows.count(label.line) === 0) continue;
    nextFree = top + labelHeight + 1;
    const y = top - g.origin;
    if (y + labelHeight <= 0 || y >= height) continue;
    ctx.fillStyle = plate;
    ctx.fillRect(3 * dpr, Math.round(y * dpr), Math.max(0, width - 9) * dpr, labelHeight * dpr);
    ctx.font = `${label.declaration ? "bold " : ""}${size * dpr}px ${palette.mono}`;
    ctx.fillStyle = rgba(label.declaration ? palette.declarationLabel : palette.markerLabel, 1);
    ctx.fillText(fitted(label.text, Math.max(1, width - 10) * dpr), 4 * dpr, Math.round((y + size) * dpr));
  }
}

/** `text` cut to `width` device pixels with an ellipsis; `fillText`'s own limit would squeeze the letters instead. */
const fittedCache = new Map<string, string>();
function fitted(text: string, width: number): string {
  const key = `${ctx.font}|${width}|${text}`;
  const hit = fittedCache.get(key);
  if (hit !== undefined) return hit;
  let out = text;
  if (ctx.measureText(text).width > width) {
    let low = 0;
    let high = text.length;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (ctx.measureText(text.slice(0, mid) + "…").width <= width) low = mid;
      else high = mid - 1;
    }
    out = text.slice(0, low).trimEnd() + "…";
  }
  if (fittedCache.size > 4000) fittedCache.clear();
  fittedCache.set(key, out);
  return out;
}

function quickHideBox(width: number): { x: number; y: number; size: number } {
  return { x: width - QUICK_HIDE - 2, y: 2, size: QUICK_HIDE };
}

function paintQuickHide(width: number): void {
  const box = quickHideBox(width);
  const x = box.x * dpr;
  const y = box.y * dpr;
  const size = box.size * dpr;
  ctx.fillStyle = rgba(palette.background, 235 / 255);
  ctx.fillRect(x, y, size, size);
  ctx.strokeStyle = rgba(palette.declarationLabel, 200 / 255);
  ctx.lineWidth = Math.max(1, Math.round(dpr));
  ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  ctx.beginPath();
  ctx.moveTo(x + 3 * dpr, y + 3 * dpr);
  ctx.lineTo(x + size - 3 * dpr, y + size - 3 * dpr);
  ctx.moveTo(x + size - 3 * dpr, y + 3 * dpr);
  ctx.lineTo(x + 3 * dpr, y + size - 3 * dpr);
  ctx.stroke();
}

// ---------------------------------------------------------------------------------------------------------------
// The editor's events

/** A change of the text that arrived while a file was loading: newer than what the load returns, it wins. */
let changedWhileLoading: { version: number; text: string } | null = null;

async function retarget(next: EditorTarget | null): Promise<void> {
  const gen = ++generation;
  changedWhileLoading = null;
  hidePreview();
  target = null;
  viewport = null;
  raster = null;
  overview = null;
  dragging = false;
  problems = [];
  changes = [];
  selections = [];
  folds = [];
  wrapped = null;
  softWrap = false;
  labels = [];
  occurrences = new Int32Array(0);
  index = new LineIndex("");
  highlights.reset(1);
  rebuildRows();
  if (!next || !editor) {
    paintSoon();
    return;
  }
  try {
    const [doc, vp, p, f, sel, ch] = await Promise.all([
      editor.document.get(),
      editor.viewport(),
      editor.problems().catch(() => [] as Problem[]),
      editor.folded().catch(() => [] as Fold[]),
      editor.selections().catch(() => [] as Selection[]),
      editor.changes().catch(() => [] as Change[]),
    ]);
    if (gen !== generation) return;
    target = next;
    // The text may have changed between the request and now; its change event came before there was a target.
    // Set by the change handler during the await, which the compiler can't see.
    const pending = changedWhileLoading as { version: number; text: string } | null;
    const latest = pending && pending.version > doc.version ? pending : doc;
    changedWhileLoading = null;
    index = new LineIndex(latest.text);
    docVersion = latest.version;
    highlights.reset(index.count);
    viewport = vp;
    problems = p;
    folds = f;
    selections = sel;
    changes = ch;
    rebuildRows();
    findLabels();
    findOccurrences();
    // Soft wrap is not reported until the layout changes; ask once.
    const firstRows = await editor.wrapped(0, Math.min(index.count, 1)).catch(() => null);
    if (gen !== generation) return;
    softWrap = firstRows !== null;
    if (softWrap) requestWrapped(0);
    render();
  } catch {
    if (gen === generation) paintSoon();
  }
}

function attach(): void {
  if (!editor || !api) return;
  editor.onTarget((next) => {
    if (next && target && next.path === target.path && next.version === target.version) {
      // The same file with another tab size.
      target = next;
      requestRender(0);
      return;
    }
    void retarget(next);
  });
  editor.document.onChange((state) => {
    if (!target) {
      // A file is still loading: keep the change for when it has.
      changedWhileLoading = state;
      return;
    }
    const next = new LineIndex(state.text);
    const edit = lineEdit(index, next);
    if (edit) highlights.applyEdit(edit, next.count);
    index = next;
    docVersion = state.version;
    target = { ...target, version: state.version, lineCount: next.count };
    rebuildRows(true);
    requestRender(settings.debounceMs);
    requestTextWork(settings.debounceMs);
    pumpColors();
    if (softWrap) requestWrapped(200);
  });
  editor.onViewport((v) => {
    if (!target) return;
    viewport = v;
    paint();
    if (previewShown) sendPreview();
  });
  editor.onHighlights(({ fromLine, toLine }) => {
    if (!target) return;
    highlights.invalidate(fromLine, toLine);
    pumpColors();
  });
  editor.onProblems((p) => {
    if (!target) return;
    problems = p;
    paintSoon();
  });
  editor.onChanges((c) => {
    if (!target) return;
    changes = c;
    paintSoon();
  });
  editor.onSelections((sel) => {
    if (!target) return;
    selections = sel;
    requestOccurrences();
    paintSoon();
  });
  editor.onLayout((layout) => {
    if (!target) return;
    folds = layout.folded;
    if (!layout.softWrap) wrapped = null;
    softWrap = layout.softWrap;
    rebuildRows();
    requestRender(0);
    if (softWrap) requestWrapped(200);
  });
  api.onThemeChange(() => {
    setColorFallback(resolveColor);
    palette = makePalette();
    requestRender(0);
    paintSoon();
  });
  api.onMessage((text) => {
    let message: { type?: string; values?: Record<string, unknown> } | null = null;
    try {
      message = JSON.parse(text);
    } catch {
      return;
    }
    if (message?.type !== "settings") return;
    applySettings(validate(message.values));
  });
}

function applySettings(next: Settings): void {
  const before = settings;
  settings = next;
  if (before.locale !== next.locale) translatePage();
  palette = makePalette();
  if (before.visualRows !== next.visualRows) {
    rebuildRows();
    if (next.visualRows && softWrap) requestWrapped(0);
  }
  findLabels();
  findOccurrences();
  requestRender(0);
  pumpColors();
  paintSoon();
}

// ---------------------------------------------------------------------------------------------------------------
// The pointer

function overFrame(y: number): boolean {
  if (!viewport) return false;
  const f = frameRect(liveGeometry());
  return y >= f.top && y <= f.top + f.height;
}

/** Scrolls the editor so that the frame's top is at map y `frameTop`. */
function scrollToFrameTop(frameTop: number): void {
  if (!editor || !viewport) return;
  const g = liveGeometry();
  const { span } = visibleRows();
  const maxFrameTop = Math.max(0, g.mapHeight - g.frameHeight(span));
  const row = Math.min(maxFrameTop, Math.max(0, frameTop)) / g.scale;
  void editor.scrollTo(rows.lineAt(row));
}

/** Puts the frame centred under the pointer, as if grabbed by its middle; returns its new top on the map. */
function jump(y: number): number {
  const g = liveGeometry();
  const { span } = visibleRows();
  const height = g.frameHeight(span);
  const maxFrameTop = Math.max(0, g.mapHeight - height);
  const frameTop = Math.min(maxFrameTop, Math.max(0, g.mapDelta(height, y - height / 2)));
  scrollToFrameTop(frameTop);
  return frameTop;
}

/** The UTF-16 column of visual column `visual` on `line`, tabs expanded. */
function columnAt(line: number, visual: number): number {
  const start = index.start(line);
  const end = index.end(line);
  const tab = target?.tabSize ?? 4;
  let col = 0;
  for (let i = start; i < end; i++) {
    const next = index.text.charCodeAt(i) === 9 ? col + tab - (col % tab) : col + 1;
    if (next > visual) return i - start;
    col = next;
  }
  return end - start;
}

/**
 * Moves the caret to the line under the pointer once the frame is at `frameTop`: the map may scroll with the jump,
 * so the line is found where the map will be, not where it was.
 */
function placeCaret(x: number, y: number, frameTop: number, extend: boolean): void {
  if (!settings.moveCaret || !target || !viewport) return;
  const live = liveGeometry();
  const { span } = visibleRows();
  const fit = settings.scaleMode !== "proportional";
  const after = MapGeometry.forScroll(rows.total, cssHeight(), fit, settings.scaleMode === "fill", settings.pixelsPerLine, frameTop / live.scale, span);
  const line = Math.min(index.count - 1, Math.max(0, Math.floor(rows.lineAt(after.row(y)))));
  const column = settings.caretAtPointerColumn ? columnAt(line, Math.max(0, Math.floor(x - INDENT))) : 0;
  const message: Record<string, unknown> = { type: "caret", path: target.path, line, column };
  const anchor = selections[0]?.anchor;
  if (extend && anchor) {
    message.anchorLine = anchor.line;
    message.anchorColumn = anchor.column;
  }
  api?.postMessage(JSON.stringify(message));
}

// ---------------------------------------------------------------------------------------------------------------
// The code preview

const webKit = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg\//.test(navigator.userAgent);

/** Characters of a line the preview sends: the card is at most 760 pixels wide. */
const PREVIEW_COLUMNS = 240;
let previewTimer: ReturnType<typeof setTimeout> | 0 = 0;
let previewShown = false;
let previewKey = "";
/** The last pointer position over the map, in the frame and in the window. */
let hover: { x: number; y: number; windowX: number; windowY: number } | null = null;

function previewAllowed(): boolean {
  return settings.showPreview && !!target && !!viewport && !dragging && !textless() && menu.hidden;
}

function hidePreview(): void {
  if (previewTimer) clearTimeout(previewTimer);
  previewTimer = 0;
  if (previewShown) api?.postMessage(JSON.stringify({ type: "preview", show: false } satisfies PreviewMessage));
  previewShown = false;
  previewKey = "";
}

function sendPreview(): void {
  previewTimer = 0;
  if (!hover || !previewAllowed()) return hidePreview();
  const g = liveGeometry();
  const line = Math.min(index.count - 1, Math.max(0, Math.floor(rows.lineAt(g.row(hover.y)))));
  // Sent again only when the line or the pointer's height changed enough to show.
  const key = `${docVersion}|${line}|${Math.round(hover.windowY / 3)}|${highlights.version}`;
  if (previewShown && key === previewKey) return;
  previewKey = key;
  const count = settings.previewLines;
  const from = Math.max(0, Math.min(index.count - count, line - (count >> 1)));
  const to = Math.min(index.count, from + count);
  const lines: PreviewLine[] = [];
  for (let i = from; i < to; i++) {
    const text = index.lineText(i).slice(0, PREVIEW_COLUMNS);
    const packed = settings.syntaxColors ? highlights.get(i) : null;
    const spans: number[] = [];
    if (packed) for (let k = 0; k + 2 < packed.length && packed[k]! < text.length; k += 3) spans.push(packed[k]!, Math.min(text.length, packed[k + 1]!), packed[k + 2]!);
    lines.push({ line: i, text, spans });
  }
  // Only Chromium (WebView2 on Windows) puts the frame's screen coordinates and the window's together reliably.
  // WebKit doesn't: WKWebView on macOS gives frames no window position or size, and WebKitGTK on Linux and
  // Playwright's WebKit are off by their window's chrome. There the card goes by the workbench's layout.
  const exact = !webKit && window.outerWidth > 0 && window.outerHeight > 0;
  const message: PreviewMessage = {
    type: "preview",
    show: true,
    mode: exact ? "exact" : "layout",
    windowWidth: window.outerWidth,
    windowHeight: window.outerHeight,
    panelLeft: hover.windowX - hover.x,
    pointerY: hover.windowY,
    panelWidth: cssWidth(),
    panelY: hover.y,
    width: settings.previewWidth,
    tabSize: target?.tabSize ?? 4,
    lines,
    focus: line - from,
  };
  api?.postMessage(JSON.stringify(message));
  previewShown = true;
}

function trackPreview(e: PointerEvent): void {
  // The frame's own screen position is unknown, but the window's is: these are window coordinates.
  hover = { x: e.offsetX, y: e.offsetY, windowX: e.screenX - window.screenX, windowY: e.screenY - window.screenY };
  if (!previewAllowed()) return hidePreview();
  if (previewShown) sendPreview();
  else {
    if (previewTimer) clearTimeout(previewTimer);
    previewTimer = setTimeout(sendPreview, settings.hoverDelayMs);
  }
}

function inQuickHide(x: number, y: number): boolean {
  if (!settings.showQuickHide) return false;
  const box = quickHideBox(cssWidth());
  return x >= box.x && x <= box.x + box.size && y >= box.y && y <= box.y + box.size;
}

canvas.addEventListener("pointerdown", (e) => {
  hidePreview();
  if (e.button === 2) {
    e.preventDefault();
    return showMenu(e.offsetY);
  }
  hideMenu();
  if (e.button !== 0 || !viewport) return;
  if (inQuickHide(e.offsetX, e.offsetY)) {
    api?.postMessage(JSON.stringify({ type: "toggle" }));
    return;
  }
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    // Synthetic events have no pointer to capture.
  }
  const g = liveGeometry();
  if (overFrame(e.offsetY) && !e.shiftKey) {
    dragging = true;
    dragStartY = e.offsetY;
    dragStartFrameTop = frameRect(g).top + g.origin;
    paint();
    return;
  }
  if (settings.clickTiming === "down") {
    // The frame lands under the pointer; keep the button down to pull it on.
    dragStartFrameTop = jump(e.offsetY);
    placeCaret(e.offsetX, e.offsetY, dragStartFrameTop, e.shiftKey);
    dragStartY = e.offsetY;
    dragging = true;
    paint();
  } else if (settings.clickTiming === "up") {
    pendingClick = true;
  }
});

canvas.addEventListener("pointermove", (e) => {
  if (dragging) {
    const g = liveGeometry();
    const { span } = visibleRows();
    scrollToFrameTop(dragStartFrameTop + g.mapDelta(g.frameHeight(span), e.offsetY - dragStartY));
    return;
  }
  trackPreview(e);
  const over = overFrame(e.offsetY);
  canvas.style.cursor = inQuickHide(e.offsetX, e.offsetY) ? "default" : "pointer";
  if (over !== hoverFrame) {
    hoverFrame = over;
    paintSoon();
  }
});

function endPointer(e: PointerEvent): void {
  if (pendingClick && e.type === "pointerup" && e.offsetY >= 0 && e.offsetY <= cssHeight()) {
    placeCaret(e.offsetX, e.offsetY, jump(e.offsetY), e.shiftKey);
  }
  pendingClick = false;
  if (dragging) {
    dragging = false;
    paintSoon();
  }
}
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);
canvas.addEventListener("pointerenter", () => {
  inside = true;
  paintSoon();
});
canvas.addEventListener("pointerleave", () => {
  hover = null;
  hidePreview();
  inside = false;
  hoverFrame = false;
  paintSoon();
});
/** Wheel events the map received, for the desktop tests. */
let wheels = 0;
canvas.addEventListener(
  "wheel",
  (e) => {
    wheels++;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? (viewport?.clientHeight ?? 600) : 1;
    void editor?.scrollBy(e.deltaY * unit);
  },
  { passive: false },
);

// ---------------------------------------------------------------------------------------------------------------
// The context menu

/** Puts the page's own text in the IDE's language. */
function translatePage(): void {
  const text = pageText(settings.locale);
  document.documentElement.lang = settings.locale;
  canvas.setAttribute("aria-label", text.map);
  for (const button of menu.querySelectorAll<HTMLButtonElement>("button[data-action]")) {
    const label = button.dataset.action === "toggle" ? text.hide : button.dataset.action === "settings" ? text.settings : null;
    if (label) button.textContent = label;
  }
}

function hideMenu(): void {
  menu.hidden = true;
}

function showMenu(y: number): void {
  hidePreview();
  menu.hidden = false;
  menu.style.left = "0px";
  menu.style.maxWidth = `${cssWidth()}px`;
  menu.style.top = `${Math.min(Math.max(0, cssHeight() - menu.offsetHeight - 2), y)}px`;
  (menu.querySelector("button") as HTMLButtonElement | null)?.focus();
}

// The secondary button opens the menu on press, as menus do on macOS; not every engine follows a right press in a
// frame with `contextmenu`. A Control-click still arrives as `contextmenu`.
canvas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  if (menu.hidden) showMenu(e.offsetY);
});
menu.addEventListener("click", (e) => {
  const action = (e.target as HTMLElement).closest("button")?.dataset.action;
  if (action) api?.postMessage(JSON.stringify({ type: action }));
  hideMenu();
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") hideMenu();
});
window.addEventListener("blur", () => {
  hideMenu();
  hidePreview();
});

// ---------------------------------------------------------------------------------------------------------------
// Start

/** Resolves a CSS colour the parser does not read, through the canvas. */
function resolveColor(css: string): number | null {
  const probe = newCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  if (!probe) return null;
  probe.fillStyle = "#000";
  probe.fillStyle = css;
  probe.fillRect(0, 0, 1, 1);
  const d = probe.getImageData(0, 0, 1, 1).data;
  return (d[0]! << 16) | (d[1]! << 8) | d[2]!;
}

function measure(): void {
  try {
    const c = newCanvas(48, 96).getContext("2d", { willReadFrequently: true });
    if (c) glyphs = measureGlyphs(c, palette.mono);
  } catch {
    glyphs = uniformGlyphs();
  }
}

new ResizeObserver(() => {
  const next = window.devicePixelRatio || 1;
  if (next !== dpr) dpr = next;
  requestRender(0);
  paint();
}).observe(canvas);
window.matchMedia?.(`(resolution: ${dpr}dppx)`).addEventListener?.("change", () => {
  dpr = window.devicePixelRatio || 1;
  requestRender(0);
  paintSoon();
});

/** For diagnostics from the frame's console. */
/** For diagnostics from the frame's console and for the end-to-end tests: what the map holds and shows. */
(globalThis as Record<string, unknown>).codeScroll = {
  stats: () => ({ lastRenderMs, lines: index.count, rows: rows.total, labels: labels.length, colorsVersion: highlights.version }),
  settings: () => settings,
  state: () => {
    const g = viewport ? liveGeometry() : null;
    return {
      path: target?.path ?? null,
      lines: index.count,
      rows: rows.total,
      scale: g?.scale ?? null,
      origin: g?.origin ?? null,
      frame: g ? frameRect(g) : null,
      viewport,
      raster: raster ? { origin: raster.geometry.origin, height: raster.geometry.height, scale: raster.geometry.scale } : null,
      overview: !!overview,
      labels: labels.map((l) => ({ line: l.line, text: l.text, declaration: l.declaration })),
      occurrences: Array.from(occurrences),
      problems: problems.length,
      changes: changes.length,
      selections,
      softWrap,
      folds: folds.length,
      lastRenderMs,
      colorsVersion: highlights.version,
      background: palette.background,
      dpr,
      /** The last pointer position over the map: in the frame, and in the window as the screen coordinates put it. */
      pointer: hover,
      window: { screenX: window.screenX, screenY: window.screenY, outerWidth: window.outerWidth, outerHeight: window.outerHeight },
      previewShown,
      wheels,
    };
  },
};

// A read-only probe for tests of the desktop app: the workbench can't look into this frame (another origin), so it
// asks, and the page answers with what `codeScroll.state()` reports. Nothing else is accepted.
window.addEventListener("message", (e) => {
  const probe = (e.data as { codeScrollProbe?: unknown } | null)?.codeScrollProbe;
  if (e.source !== window.parent || typeof probe !== "string") return;
  const state = ((globalThis as Record<string, unknown>).codeScroll as { state(): unknown }).state();
  window.parent.postMessage({ codeScrollProbe: probe, state }, "*");
});

setColorFallback(resolveColor);
measure();
attach();
if (editor) {
  void editor.get().then(retarget, () => paintSoon());
  api?.postMessage(JSON.stringify({ type: "hello" }));
} else {
  paintSoon();
}
