import { blend } from "./colors";
import type { LineIndex } from "./lines";
import type { RowModel } from "./rows";

/**
 * An antialiased raster of map rows, drawn straight into pixels.
 *
 * Each raster row samples the map rows it overlaps, up to eight, each by the share of the raster row it covers, so
 * thin or fractional lines fade in smoothly instead of flickering in and out of pixels. Where a map row sits inside
 * its line shapes the stroke: CLEAN keeps a light first row as the gap between lines; ACCURATE also uses each
 * glyph's ink in its upper and lower half, so capitals, ascenders and descenders read differently from lower case.
 *
 * A line drawn on several raster rows (any line taller than a pixel) is read once: its colour and ink per column
 * are summed into a profile that the following rows of the same line reuse.
 */

/** Map rows sampled per raster row when several share it; their coverage is averaged. */
const MAX_SAMPLES_PER_ROW = 8;
/** Characters of a line ever looked at: a minified megabyte line is not walked past what can be drawn. */
const MAX_LINE_SCAN = 100_000;
export const MAX_RASTER_HEIGHT = 4096;
export const MAX_RASTER_WIDTH = 1200;

/** Per-glyph ink in the upper and lower half, 0..256. */
export interface Glyphs {
  top: Uint16Array;
  bottom: Uint16Array;
  middle: Uint16Array;
  topFirstRow: Uint16Array;
  measured: boolean;
}

function derive(top: Uint16Array, bottom: Uint16Array, measured: boolean): Glyphs {
  const middle = new Uint16Array(128);
  const topFirstRow = new Uint16Array(128);
  for (let c = 0; c < 128; c++) {
    middle[c] = (top[c]! + bottom[c]!) >> 1;
    topFirstRow[c] = Math.floor(top[c]! / 6);
  }
  return { top, bottom, middle, topFirstRow, measured };
}

/** Every glyph alike: used until (or when) the font cannot be measured. */
export function uniformGlyphs(): Glyphs {
  return derive(new Uint16Array(128).fill(180), new Uint16Array(128).fill(180), false);
}

/** The minimal canvas a measurement needs. */
export interface MeasureContext {
  font: string;
  fillStyle: string | CanvasGradient | CanvasPattern;
  textBaseline: CanvasTextBaseline;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  measureText(text: string): TextMetrics;
  getImageData(x: number, y: number, w: number, h: number): ImageData;
}

/**
 * Draws printable ASCII in the monospaced font and measures the ink above and below the top of the x-height,
 * normalized so the inkiest glyph of each half is 256. A floor keeps dots and commas visible at map scale.
 */
export function measureGlyphs(ctx: MeasureContext, fontFamily: string): Glyphs {
  const size = 48;
  ctx.font = `${size}px ${fontFamily}`;
  ctx.textBaseline = "alphabetic";
  const x = ctx.measureText("x");
  const xHeight = Math.round(x.actualBoundingBoxAscent || size * 0.5);
  const ascent = Math.ceil(ctx.measureText("Hg").fontBoundingBoxAscent || size * 0.8);
  const descent = Math.ceil(ctx.measureText("Hg").fontBoundingBoxDescent || size * 0.25);
  const baseline = ascent;
  const height = ascent + descent;
  const split = Math.min(height - 1, Math.max(1, baseline - xHeight));
  const upper = new Float64Array(128);
  const lower = new Float64Array(128);
  for (let code = 33; code < 127; code++) {
    ctx.clearRect(0, 0, size, height);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, size, height);
    ctx.fillStyle = "#fff";
    ctx.fillText(String.fromCharCode(code), 0, baseline);
    const data = ctx.getImageData(0, 0, size, height).data;
    for (let y = 0; y < height; y++) {
      let sum = 0;
      for (let px = 0; px < size; px++) sum += data[(y * size + px) * 4]!;
      if (y < split) upper[code] = upper[code]! + sum;
      else lower[code] = lower[code]! + sum;
    }
  }
  let maxUpper = 0;
  let maxLower = 0;
  for (let c = 33; c < 127; c++) {
    maxUpper = Math.max(maxUpper, upper[c]!);
    maxLower = Math.max(maxLower, lower[c]!);
  }
  if (maxUpper <= 0 || maxLower <= 0) return uniformGlyphs();
  const top = new Uint16Array(128).fill(180);
  const bottom = new Uint16Array(128).fill(180);
  for (let c = 33; c < 127; c++) {
    top[c] = Math.max(40, Math.round((upper[c]! / maxUpper) * 256));
    bottom[c] = Math.max(40, Math.round((lower[c]! / maxLower) * 256));
  }
  return derive(top, bottom, true);
}

export interface RasterJob {
  index: LineIndex;
  rows: RowModel;
  /** Packed `[from, to, rgb, ...]` colours of a line, or null for none. */
  colors: (line: number) => Int32Array | null;
  /** Raster size in device pixels. */
  width: number;
  height: number;
  /** Device pixels per map row. */
  scale: number;
  /** Map y, in device pixels, of the raster's first row. */
  origin: number;
  /** Device pixels per character column. */
  charWidth: number;
  /** Left indent and right margin in device pixels. */
  indent: number;
  margin: number;
  tabSize: number;
  foreground: number;
  background: number;
  accurate: boolean;
  /** Text strength against the background, in percent. */
  intensity: number;
  glyphs: Glyphs;
}

/** Packs 0xRRGGBB into an `ImageData` pixel (little-endian 0xAABBGGRR). */
export function pixel(rgb: number): number {
  return (0xff000000 | ((rgb & 0xff) << 16) | (rgb & 0xff00) | ((rgb >> 16) & 0xff)) >>> 0;
}

const enum Table {
  Clean,
  CleanFirst,
  Middle,
  Top,
  Bottom,
  TopFirst,
}
const TABLES = 6;

function isBlank(c: number): boolean {
  return c <= 32 || c === 160 || c === 0x3000 || (c >= 0x2000 && c <= 0x200b) || c === 0xfeff;
}

/**
 * Renders `job` into `out` (width × height pixels, row-major). Returns the number of raster rows that hold map rows;
 * the rest is background.
 */
export function rasterize(job: RasterJob, out: Uint32Array): number {
  const width = Math.min(MAX_RASTER_WIDTH, Math.max(1, Math.floor(job.width)));
  const height = Math.min(MAX_RASTER_HEIGHT, Math.max(1, Math.floor(job.height)));
  const bg = job.background & 0xffffff;
  out.fill(pixel(bg), 0, width * height);
  const cell = Math.min(4, Math.max(1, Math.round(job.charWidth)));
  const left = Math.min(width >> 1, Math.max(0, Math.round(job.indent)));
  const columns = Math.max(0, Math.floor((width - left - Math.max(0, job.margin)) / cell));
  const scale = job.scale;
  const mapHeight = job.rows.total * scale;
  if (columns <= 0 || scale <= 0) return 0;

  const tab = Math.min(16, Math.max(1, Math.round(job.tabSize) || 4));
  const strength = Math.min(100, Math.max(0, job.intensity)) / 100;
  const { index, rows, glyphs } = job;
  const text = index.text;
  const foreground = job.foreground & 0xffffff;
  const fgR = (foreground >> 16) & 0xff;
  const fgG = (foreground >> 8) & 0xff;
  const fgB = foreground & 0xff;

  const red = new Float32Array(columns);
  const green = new Float32Array(columns);
  const blue = new Float32Array(columns);
  const ink = new Float32Array(columns);
  let used = 0;

  // One cached profile per stroke table: consecutive raster rows of a line hit it.
  const profileLine = new Int32Array(TABLES).fill(-1);
  const profileSub = new Int32Array(TABLES).fill(-1);
  const profileUsed = new Int32Array(TABLES);
  const pRed = Array.from({ length: TABLES }, () => new Float32Array(columns));
  const pGreen = Array.from({ length: TABLES }, () => new Float32Array(columns));
  const pBlue = Array.from({ length: TABLES }, () => new Float32Array(columns));
  const pInk = Array.from({ length: TABLES }, () => new Float32Array(columns));
  // Visual width of the last wrapped line, which decides where its rows break.
  let widthLine = -1;
  let widthValue = 0;

  const visualWidth = (start: number, end: number) => {
    let col = 0;
    const stop = Math.min(end, start + MAX_LINE_SCAN);
    for (let i = start; i < stop; i++) {
      const c = text.charCodeAt(i);
      if (c === 9) col += tab - (col % tab);
      else if (!(c >= 0xdc00 && c <= 0xdfff && i > start && text.charCodeAt(i - 1) >= 0xd800 && text.charCodeAt(i - 1) <= 0xdbff)) col++;
    }
    return col;
  };

  const profile = (line: number, sub: number, table: Table): number => {
    if (profileLine[table] === line && profileSub[table] === sub) return profileUsed[table]!;
    const r = pRed[table]!;
    const g = pGreen[table]!;
    const b = pBlue[table]!;
    const k = pInk[table]!;
    r.fill(0, 0, profileUsed[table]!);
    g.fill(0, 0, profileUsed[table]!);
    b.fill(0, 0, profileUsed[table]!);
    k.fill(0, 0, profileUsed[table]!);
    const start = index.start(line);
    const end = index.end(line);
    // A wrapped line's text is split evenly over its rows: the editor does not say where it breaks.
    const parts = rows.count(line);
    let from = 0;
    let to = Number.POSITIVE_INFINITY;
    if (parts > 1) {
      if (widthLine !== line) {
        widthLine = line;
        widthValue = visualWidth(start, end);
      }
      const per = Math.max(1, Math.ceil(widthValue / parts));
      from = sub * per;
      to = from + per;
    }
    const table0 =
      table === Table.Middle ? glyphs.middle : table === Table.Top ? glyphs.top : table === Table.Bottom ? glyphs.bottom : table === Table.TopFirst ? glyphs.topFirstRow : null;
    const flat = table === Table.CleanFirst ? 32 : 256;
    const other = table === Table.TopFirst ? 30 : 180;
    const spans = job.colors(line);
    const spanCount = spans ? spans.length : 0;
    let p = 0;
    let col = 0;
    let max = 0;
    const stop = Math.min(end, start + MAX_LINE_SCAN);
    for (let i = start; i < stop; i++) {
      const c = text.charCodeAt(i);
      if (c === 9) {
        col += tab - (col % tab);
        continue;
      }
      if (col >= to) break;
      const at = col - from;
      if (at >= columns) break;
      if (at >= 0 && !isBlank(c)) {
        const weight = (table0 ? (c < 128 ? table0[c]! : other) : flat) / 256;
        const offset = i - start;
        while (p + 3 < spanCount && spans![p + 3]! <= offset) p += 3;
        let cr = fgR;
        let cg = fgG;
        let cb = fgB;
        if (p < spanCount && spans![p]! <= offset && offset < spans![p + 1]!) {
          const rgb = spans![p + 2]!;
          cr = (rgb >> 16) & 0xff;
          cg = (rgb >> 8) & 0xff;
          cb = rgb & 0xff;
        }
        r[at] = r[at]! + cr * weight;
        g[at] = g[at]! + cg * weight;
        b[at] = b[at]! + cb * weight;
        k[at] = k[at]! + weight;
        if (at + 1 > max) max = at + 1;
      }
      // A supplementary character takes one cell, not two.
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < stop) {
        const d = text.charCodeAt(i + 1);
        if (d >= 0xdc00 && d <= 0xdfff) i++;
      }
      col++;
    }
    profileLine[table] = line;
    profileSub[table] = sub;
    profileUsed[table] = max;
    return max;
  };

  const flush = (y: number) => {
    const rowBase = y * width;
    for (let column = 0; column < used; column++) {
      const total = ink[column]!;
      if (total <= 0) continue;
      const rgb = ((red[column]! / total) << 16) | ((green[column]! / total) << 8) | (blue[column]! / total);
      const value = pixel(blend(rgb, bg, Math.min(256, Math.round(total * 256))));
      const x = left + column * cell;
      for (let dx = 0; dx < cell && x + dx < width; dx++) out[rowBase + x + dx] = value;
      red[column] = 0;
      green[column] = 0;
      blue[column] = 0;
      ink[column] = 0;
    }
    used = 0;
  };

  let filled = 0;
  for (let y = 0; y < height; y++) {
    const rowTop = y + job.origin;
    if (rowTop >= mapHeight) break;
    if (rowTop + 1 <= 0) continue;
    const first = Math.max(0, Math.floor(rowTop / scale));
    const last = Math.min(rows.total - 1, Math.floor((rowTop + 1 - 1e-9) / scale));
    const count = last - first + 1;
    if (count <= 0) continue;
    const taken = Math.min(count, MAX_SAMPLES_PER_ROW);
    // When more map rows share a raster row than are sampled, the sampled ones stand in for the rest.
    const stand = count / taken;
    for (let s = 0; s < taken; s++) {
      const unit = taken === count ? first + s : first + Math.floor((s * (count - 1)) / Math.max(1, taken - 1));
      const unitTop = unit * scale;
      const overlapTop = Math.max(rowTop, unitTop);
      const overlapBottom = Math.min(rowTop + 1, unitTop + scale);
      if (overlapBottom <= overlapTop) continue;
      const phase = Math.min(0.999, Math.max(0, ((overlapTop + overlapBottom) / 2 - unitTop) / scale));
      const cover = Math.min(1, (overlapBottom - overlapTop) * stand);
      const { line, sub } = rows.locate(unit);
      if (line >= index.count) continue;
      // With three or more raster rows per map row, the first stays light: the gap between code lines.
      const firstRow = scale >= 3 && phase < 1 / scale;
      const table = !job.accurate
        ? firstRow
          ? Table.CleanFirst
          : Table.Clean
        : scale < 2
          ? Table.Middle
          : firstRow
            ? Table.TopFirst
            : phase < 0.55
              ? Table.Top
              : Table.Bottom;
      const n = profile(line, sub, table);
      if (n === 0) continue;
      const f = strength * cover;
      const r = pRed[table]!;
      const g = pGreen[table]!;
      const b = pBlue[table]!;
      const k = pInk[table]!;
      for (let column = 0; column < n; column++) {
        const w = k[column]!;
        if (w <= 0) continue;
        red[column] = red[column]! + r[column]! * f;
        green[column] = green[column]! + g[column]! * f;
        blue[column] = blue[column]! + b[column]! * f;
        ink[column] = ink[column]! + w * f;
      }
      if (n > used) used = n;
    }
    if (used > 0) flush(y);
    filled = y + 1;
  }
  return filled;
}
