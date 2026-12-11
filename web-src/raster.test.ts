import { expect, test } from "bun:test";
import { blend } from "./colors";
import { LineIndex } from "./lines";
import { pixel, rasterize, uniformGlyphs, type RasterJob } from "./raster";
import { RowModel } from "./rows";

const FG = 0xa0a0a0;
const BG = 0x101010;

function job(text: string, over: Partial<RasterJob> = {}): RasterJob {
  const index = new LineIndex(text);
  return {
    index,
    rows: RowModel.uniform(index.count),
    colors: () => null,
    width: 40,
    height: 1,
    scale: 1,
    origin: 0,
    charWidth: 1,
    indent: 4,
    margin: 6,
    tabSize: 4,
    foreground: FG,
    background: BG,
    accurate: false,
    intensity: 100,
    glyphs: uniformGlyphs(),
    ...over,
  };
}

function render(j: RasterJob): (x: number, y: number) => number {
  const out = new Uint32Array(j.width * j.height);
  rasterize(j, out);
  return (x, y) => out[y * j.width + x]!;
}

test("an empty file is all background", () => {
  const at = render(job("", { height: 3 }));
  for (let y = 0; y < 3; y++) for (let x = 0; x < 40; x++) expect(at(x, y)).toBe(pixel(BG));
});

test("syntax colours apply by column, with the text colour in gaps", () => {
  const colors = (line: number) => (line === 1 ? new Int32Array([2, 4, 0x00ff00, 5, 6, 0x0000ff]) : null);
  const at = render(job("ignored\na bcde", { colors, origin: 1 }));
  expect(at(4, 0)).toBe(pixel(FG));
  expect(at(5, 0)).toBe(pixel(BG));
  expect(at(6, 0)).toBe(pixel(0x00ff00));
  expect(at(7, 0)).toBe(pixel(0x00ff00));
  expect(at(8, 0)).toBe(pixel(FG));
  expect(at(9, 0)).toBe(pixel(0x0000ff));
});

test("tabs follow the tab size, a surrogate pair takes one cell, the margins stay clear", () => {
  const at = render(job("\na\tb\t😀", { height: 2 }));
  expect(at(4, 1)).toBe(pixel(FG));
  expect(at(8, 1)).toBe(pixel(FG));
  expect(at(12, 1)).toBe(pixel(FG));
  expect(at(13, 1)).toBe(pixel(BG));
  for (let x = 0; x < 40; x++) expect(at(x, 0)).toBe(pixel(BG));
  for (let x = 34; x < 40; x++) expect(at(x, 1)).toBe(pixel(BG));
  const wide = render(job("a\tb", { tabSize: 2 }));
  expect(wide(6, 0)).toBe(pixel(FG));
});

test("compressed lines blend by how many of them have ink", () => {
  // Four lines share one row; two have text in column 0.
  const at = render(job("x\n\nx\n", { scale: 0.25 }));
  expect(at(4, 0)).toBe(pixel(blend(FG, BG, 128)));
});

test("clean strokes leave a light first row between lines", () => {
  const at = render(job("x", { height: 4, scale: 4 }));
  const first = at(4, 0);
  expect(first).not.toBe(pixel(FG));
  for (let y = 1; y < 4; y++) expect(at(4, y)).toBe(pixel(FG));
});

test("text strength fades the text toward the background", () => {
  const at = render(job("x", { intensity: 50 }));
  expect(at(4, 0)).toBe(pixel(blend(FG, BG, 128)));
  const none = render(job("x", { intensity: 0 }));
  expect(none(4, 0)).toBe(pixel(BG));
});

test("a wrapped line is split over its rows", () => {
  const index = new LineIndex("abcdefgh");
  const rows = RowModel.of(1, [], [2]);
  const at = render({ ...job("abcdefgh", { height: 2 }), index, rows });
  // First row: columns 0..3, second row: 4..7 starting at the indent again.
  expect(at(4, 0)).toBe(pixel(FG));
  expect(at(7, 0)).toBe(pixel(FG));
  expect(at(8, 0)).toBe(pixel(BG));
  expect(at(4, 1)).toBe(pixel(FG));
  expect(at(8, 1)).toBe(pixel(BG));
});

test("folded lines take no rows", () => {
  const text = "a\n  b\n  c\nd";
  const index = new LineIndex(text);
  const rows = RowModel.of(4, [{ fromLine: 0, toLine: 2 }], null);
  const at = render({ ...job(text, { height: 2 }), index, rows });
  expect(at(4, 0)).toBe(pixel(FG));
  // The second row is line 3, "d" at column 0, not line 1's indented "b".
  expect(at(4, 1)).toBe(pixel(FG));
  expect(at(6, 1)).toBe(pixel(BG));
});

test("huge lines are bounded", () => {
  const text = "x".repeat(2_000_000);
  const started = performance.now();
  const at = render(job(text, { width: 300 }));
  expect(performance.now() - started).toBeLessThan(200);
  expect(at(4, 0)).toBe(pixel(FG));
  expect(at(299, 0)).toBe(pixel(BG));
});
