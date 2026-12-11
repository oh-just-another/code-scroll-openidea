import { expect, test } from "bun:test";
import { MapGeometry } from "./geometry";

/** Whole visible rows `[start, end)`. */
const at = (rows: number, height: number, fit: boolean, perRow: number, start: number, end: number, fill = false) =>
  MapGeometry.forScroll(rows, height, fit, fill, perRow, start, end - start);
const row = (g: MapGeometry, y: number) => Math.min(g.rows - 1, Math.floor(g.row(y)));

test("fit maps the whole map into the panel and round-trips", () => {
  const g = at(1000, 100, true, 3, 200, 300);
  expect(g.scale).toBeCloseTo(0.1, 12);
  expect(g.origin).toBe(0);
  expect(g.y(0)).toBe(0);
  expect(g.y(1000)).toBeCloseTo(100, 9);
  for (const r of [0, 1, 99, 500, 999]) expect(row(g, g.y(r) + 1e-9)).toBe(r);
  expect(row(g, -100)).toBe(0);
  expect(row(g, 100)).toBe(999);
  expect(row(g, Number.MAX_VALUE)).toBe(999);
});

test("short maps in fit keep the requested row height", () => {
  const g = at(10, 100, true, 2, 0, 10);
  expect(g.scale).toBe(2);
  expect(g.y(10)).toBe(20);
  expect(row(g, 99)).toBe(9);
});

test("fill stretches short maps within the cap", () => {
  const filled = at(10, 100, true, 2, 0, 10, true);
  expect(filled.scale).toBe(10);
  expect(filled.y(10)).toBe(100);
  expect(at(2, 100, true, 2, 0, 2, true).scale).toBe(MapGeometry.MAX_FILL_SCALE);
  expect(at(1000, 100, true, 2, 0, 10, true).scale).toBeCloseTo(0.1, 12);
  // Fill only changes fit; proportional keeps the row height.
  expect(at(10, 100, false, 2, 0, 10, true).scale).toBe(2);
});

test("in proportional mode the frame travels from top to bottom with the scroll", () => {
  // 1000 rows at 2 px: a 2000 px map through a 400 px panel, 50 visible rows = a 100 px frame.
  const top = MapGeometry.forScroll(1000, 400, false, false, 2, 0, 50);
  expect(top.origin).toBe(0);
  expect(top.frameTop(0, 50)).toBe(0);
  expect(top.frameHeight(50)).toBe(100);
  const middle = MapGeometry.forScroll(1000, 400, false, false, 2, 475, 50);
  expect(middle.origin).toBeCloseTo(800, 9);
  expect(middle.frameTop(475, 50) - middle.origin).toBeCloseTo(150, 9);
  const bottom = MapGeometry.forScroll(1000, 400, false, false, 2, 950, 50);
  expect(bottom.origin).toBeCloseTo(1600, 9);
  expect(bottom.frameTop(950, 50) - bottom.origin).toBeCloseTo(300, 9);
});

test("the frame stays inside the map and has a minimum height", () => {
  const short = MapGeometry.forScroll(9, 600, false, false, 3, 0, 44);
  expect(short.frameHeight(44)).toBe(27);
  expect(short.frameTop(0, 44)).toBe(0);
  const fit = MapGeometry.forScroll(26_000, 800, true, false, 3, 13_000, 44);
  expect(fit.frameHeight(44)).toBe(MapGeometry.MIN_FRAME);
  expect(fit.frameTop(26_000, 44) + fit.frameHeight(44)).toBeLessThanOrEqual(800 + 1e-9);
});

test("origins clamp at the start and the end", () => {
  expect(at(1000, 100, false, 2, 0, 10).origin).toBe(0);
  const end = at(1000, 100, false, 2, 990, 1000);
  expect(end.origin).toBeCloseTo(1900, 9);
  expect(end.y(1000)).toBeCloseTo(100, 9);
  expect(row(end, 0)).toBe(950);
  expect(at(1000, 100, false, 2, 2000, 2010).origin).toBeCloseTo(end.origin, 9);
});

test("a frame taller than the panel shows its top", () => {
  const small = at(1000, 100, false, 3, 400, 450);
  expect(small.origin).toBeCloseTo(1200, 9);
  expect(small.frameTop(400, 50) - small.origin).toBeCloseTo(0, 9);
});

test("huge maps stay finite", () => {
  const rows = 2 ** 31 - 1;
  const fit = at(rows, 4096, true, 3, rows - 100, rows);
  expect(fit.y(rows)).toBeCloseTo(4096, 6);
  const proportional = at(rows, 4096, false, 3, rows - 100, rows);
  expect(Number.isFinite(proportional.origin)).toBe(true);
  expect(proportional.y(rows)).toBeCloseTo(4096, 3);
});

test("empty maps and odd heights are clamped", () => {
  const empty = at(0, 0, true, 2, 0, 0);
  expect(empty.rows).toBe(1);
  expect(empty.height).toBe(1);
});

test("dragging covers the whole map within the panel's height", () => {
  const g = MapGeometry.forScroll(1000, 400, false, false, 2, 0, 50);
  // The frame (100 px) travels 300 px of panel for 1900 px of map.
  expect(g.mapDelta(100, 300)).toBeCloseTo(1900, 9);
  const short = MapGeometry.forScroll(100, 400, false, false, 2, 0, 50);
  expect(short.mapDelta(100, 30)).toBe(30);
});
