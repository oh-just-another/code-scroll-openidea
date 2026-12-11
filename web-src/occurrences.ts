import type { LineIndex } from "./lines";

/** Selections outside this length are not looked for. */
export const MIN_NEEDLE = 2;
export const MAX_NEEDLE = 200;
export const MAX_OCCURRENCES = 2000;

/**
 * The lines holding `needle`, in order and each once, at most `limit` of them. One match per line is enough: the
 * search goes on from the next line.
 */
export function occurrenceLines(index: LineIndex, needle: string, limit = MAX_OCCURRENCES): Int32Array {
  if (needle.length < MIN_NEEDLE || needle.length > MAX_NEEDLE || needle.includes("\n") || !needle.trim() || limit <= 0) {
    return new Int32Array(0);
  }
  const text = index.text;
  const out = new Int32Array(Math.min(limit, index.count));
  let count = 0;
  let from = 0;
  while (count < out.length) {
    const at = text.indexOf(needle, from);
    if (at < 0) break;
    const line = index.lineOf(at);
    out[count++] = line;
    from = index.starts[line + 1]!;
  }
  return out.subarray(0, count);
}

/** The selected text of a one-line selection, or null. */
export function selectedText(index: LineIndex, anchor: { line: number; column: number }, head: { line: number; column: number }): string | null {
  if (anchor.line !== head.line || anchor.column === head.column || anchor.line >= index.count) return null;
  const start = index.start(anchor.line);
  const end = index.end(anchor.line);
  const a = Math.min(end, start + Math.min(anchor.column, head.column));
  const b = Math.min(end, start + Math.max(anchor.column, head.column));
  return b > a ? index.text.slice(a, b) : null;
}
