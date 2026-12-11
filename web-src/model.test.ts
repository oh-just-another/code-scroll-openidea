import { expect, test } from "bun:test";
import { parseColor, blend, setColorFallback } from "./colors";
import { HighlightCache, pack } from "./highlights";
import { LineIndex, lineEdit } from "./lines";
import { occurrenceLines, selectedText } from "./occurrences";
import { RowModel } from "./rows";
import { DEFAULTS, extensions, validate } from "./settings";

test("line index", () => {
  const index = new LineIndex("ab\r\n\ncd");
  expect(index.count).toBe(3);
  expect(index.lineText(0)).toBe("ab");
  expect(index.lineText(1)).toBe("");
  expect(index.lineText(2)).toBe("cd");
  expect(index.lineOf(0)).toBe(0);
  expect(index.lineOf(4)).toBe(1);
  expect(index.lineOf(5)).toBe(2);
  expect(index.lineOf(99)).toBe(2);
  expect(new LineIndex("").count).toBe(1);
  expect(new LineIndex("x\n").count).toBe(2);
  const many = new LineIndex("a\n".repeat(100_000));
  expect(many.count).toBe(100_001);
  expect(many.lineOf(2 * 77_777)).toBe(77_777);
});

test("line edits", () => {
  const before = new LineIndex("a\nb\nc\nd");
  expect(lineEdit(before, new LineIndex("a\nb\nc\nd"))).toBeNull();
  // A character typed on line 1.
  expect(lineEdit(before, new LineIndex("a\nbx\nc\nd"))).toEqual({ from: 1, oldTo: 2, newTo: 2 });
  // A line inserted after line 1: the edit is found from the first differing character, so the line it starts in
  // counts as replaced. Not minimal, but every line after it keeps its number shift right.
  const inserted = lineEdit(before, new LineIndex("a\nb\nnew\nc\nd"))!;
  expect(inserted).toEqual({ from: 2, oldTo: 3, newTo: 4 });
  expect(inserted.newTo - inserted.oldTo).toBe(1);
  // Lines 1 and 2 removed.
  expect(lineEdit(before, new LineIndex("a\nd"))).toEqual({ from: 1, oldTo: 4, newTo: 2 });
  const long = "x".repeat(5000);
  expect(lineEdit(new LineIndex(long + "\n" + long), new LineIndex(long + "\n" + long + "!"))).toEqual({ from: 1, oldTo: 2, newTo: 2 });
});

test("rows follow folds and soft wrap", () => {
  const uniform = RowModel.of(10, [], null);
  expect(uniform.uniform).toBe(true);
  expect(uniform.rowOf(3.5)).toBe(3.5);
  // Lines 3..5 folded into line 2.
  const folded = RowModel.of(10, [{ fromLine: 2, toLine: 5 }], null);
  expect(folded.total).toBe(7);
  expect(folded.count(3)).toBe(0);
  expect(folded.rowOf(6)).toBe(3);
  expect(folded.lineAt(3)).toBe(6);
  expect(folded.locate(2.5)).toEqual({ line: 2, sub: 0 });
  // Line 1 wraps onto three rows.
  const wrapped = RowModel.of(4, [], [1, 3, 1, 1]);
  expect(wrapped.total).toBe(6);
  expect(wrapped.rowOf(2)).toBe(4);
  expect(wrapped.locate(3)).toEqual({ line: 1, sub: 2 });
  expect(wrapped.lineAt(2.5)).toBeCloseTo(1.5, 9);
  // A wrap list of another length (stale) is ignored.
  expect(RowModel.of(4, [], [1, 2]).uniform).toBe(true);
});

test("colours", () => {
  expect(parseColor("#fff")).toBe(0xffffff);
  expect(parseColor("#12345680")).toBe(0x123456);
  expect(parseColor("rgb(1, 2, 3)")).toBe(0x010203);
  expect(parseColor("rgba(255 0 0 / 50%)")).toBe(0xff0000);
  expect(parseColor("rgb(100%, 0%, 0%)")).toBe(0xff0000);
  expect(parseColor("")).toBe(-1);
  setColorFallback((css) => (css === "rebeccapurple" ? 0x663399 : null));
  expect(parseColor("rebeccapurple")).toBe(0x663399);
  setColorFallback(null);
  expect(blend(0xffffff, 0x000000, 128)).toBe(0x7f7f7f);
});

test("highlight cache keeps colours across edits and asks for what is missing", () => {
  const cache = new HighlightCache();
  cache.reset(5);
  expect(cache.missing(0, 5)).toEqual([0, 5]);
  const red = [{ from: 0, to: 1, color: "#ff0000" }];
  const ticket = cache.ticket();
  expect(cache.store(0, [red, [], red, [], red], ticket)).toBe(true);
  expect(cache.missing(0, 5)).toBeNull();
  expect(cache.get(0)).toEqual(new Int32Array([0, 1, 0xff0000]));
  expect(cache.get(1)).toBeNull();
  // A line inserted after line 0: later lines keep their colours at their new numbers.
  cache.applyEdit({ from: 0, oldTo: 1, newTo: 2 }, 6);
  expect(cache.get(3)).toEqual(new Int32Array([0, 1, 0xff0000]));
  expect(cache.missing(0, 6)).toEqual([0, 6]);
  expect(cache.missing(2, 6)).toBeNull();
  // An answer to a request sent before the line numbers moved is not stored.
  expect(cache.store(0, [red], ticket)).toBe(false);
  // An answer that crossed a newer change leaves the changed lines stale.
  const before = cache.ticket();
  cache.invalidate(4, 5);
  expect(cache.store(0, [red, red, red, red, red, red], before)).toBe(true);
  expect(cache.missing(0, 6)).toEqual([4, 6]);
  cache.giveUp(4, 5);
  expect(cache.missing(0, 6)).toBeNull();
});

test("packing drops unreadable and unsorted spans", () => {
  expect(pack([])).toBeNull();
  expect(pack([{ from: 0, to: 2, color: "nonsense" }])).toBeNull();
  expect(Array.from(pack([{ from: 3, to: 4, color: "#000001" }, { from: 1, to: 2, color: "#000002" }])!)).toEqual([3, 4, 1]);
});

test("occurrences", () => {
  const index = new LineIndex("foo bar\nbaz foo foo\nnone\nfoo");
  expect(Array.from(occurrenceLines(index, "foo"))).toEqual([0, 1, 3]);
  expect(Array.from(occurrenceLines(index, "foo", 2))).toEqual([0, 1]);
  expect(occurrenceLines(index, "f").length).toBe(0);
  expect(occurrenceLines(index, "  ").length).toBe(0);
  expect(occurrenceLines(index, "a\nb").length).toBe(0);
  expect(selectedText(index, { line: 1, column: 4 }, { line: 1, column: 7 })).toBe("foo");
  expect(selectedText(index, { line: 1, column: 7 }, { line: 1, column: 4 })).toBe("foo");
  expect(selectedText(index, { line: 0, column: 1 }, { line: 1, column: 1 })).toBeNull();
  expect(selectedText(index, { line: 0, column: 1 }, { line: 0, column: 1 })).toBeNull();
});

test("settings are checked and clamped", () => {
  expect(validate(null)).toEqual({ ...DEFAULTS, excludedExtensions: [...DEFAULTS.excludedExtensions] });
  const s = validate({
    pixelsPerLine: 99,
    textIntensity: "5",
    scaleMode: "weird",
    clickTiming: "up",
    viewportColor: "#ABCDEF",
    selectionColor: "red",
    excludedExtensions: " .IPYNB, min.js ,,",
    enabled: "yes",
  });
  expect(s.pixelsPerLine).toBe(8);
  expect(s.textIntensity).toBe(20);
  expect(s.scaleMode).toBe("proportional");
  expect(s.clickTiming).toBe("up");
  expect(s.viewportColor).toBe("#abcdef");
  expect(s.selectionColor).toBe(DEFAULTS.selectionColor);
  expect(s.excludedExtensions).toEqual(["ipynb", "min.js"]);
  expect(s.enabled).toBe(true);
  expect(extensions("")).toEqual([]);
});
