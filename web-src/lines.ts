/**
 * Line offsets of a document's text. The editor hands the panel its text with `\n` line breaks only (it joins its
 * lines with them), so a line ends at the next `\n` and a `\r` before it, if any, is not part of the line.
 */
export class LineIndex {
  readonly text: string;
  /** `starts[i]`: offset of line `i`; one more entry holds `text.length + 1`, so `starts[i + 1] - 1` ends line `i`. */
  readonly starts: Int32Array;
  readonly count: number;

  constructor(text: string) {
    this.text = text;
    let capacity = Math.max(16, (text.length >> 5) + 2);
    let starts = new Int32Array(capacity);
    let count = 1;
    starts[0] = 0;
    let at = text.indexOf("\n");
    while (at >= 0) {
      if (count + 1 >= capacity) {
        capacity *= 2;
        const grown = new Int32Array(capacity);
        grown.set(starts);
        starts = grown;
      }
      starts[count++] = at + 1;
      at = text.indexOf("\n", at + 1);
    }
    starts[count] = text.length + 1;
    this.starts = starts.subarray(0, count + 1);
    this.count = count;
  }

  start(line: number): number {
    return this.starts[line]!;
  }

  /** End of line `line`, before its `\n` (and a `\r` in front of it). */
  end(line: number): number {
    let end = this.starts[line + 1]! - 1;
    if (end > this.starts[line]! && this.text.charCodeAt(end - 1) === 13) end--;
    return end;
  }

  lineText(line: number): string {
    return this.text.slice(this.start(line), this.end(line));
  }

  /** The line holding `offset`. */
  lineOf(offset: number): number {
    let low = 0;
    let high = this.count - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (this.starts[mid]! <= offset) low = mid;
      else high = mid - 1;
    }
    return low;
  }
}

/** The lines an edit replaced: `[from, oldTo)` of the old text became `[from, newTo)` of the new one. */
export interface LineEdit {
  from: number;
  oldTo: number;
  newTo: number;
}

/**
 * Compares two versions of a text by their common start and end, and returns the lines between, or null when the
 * texts are equal. Lines are compared whole, so the result is in lines of both versions.
 */
export function lineEdit(before: LineIndex, after: LineIndex): LineEdit | null {
  const a = before.text;
  const b = after.text;
  if (a === b) return null;
  const shorter = Math.min(a.length, b.length);
  let prefix = 0;
  // Bulk compares first: on a long text most of the time goes here.
  const step = 1024;
  while (prefix + step <= shorter && a.slice(prefix, prefix + step) === b.slice(prefix, prefix + step)) prefix += step;
  while (prefix < shorter && a.charCodeAt(prefix) === b.charCodeAt(prefix)) prefix++;
  let suffix = 0;
  const room = shorter - prefix;
  while (suffix + step <= room && a.slice(a.length - suffix - step, a.length - suffix) === b.slice(b.length - suffix - step, b.length - suffix)) {
    suffix += step;
  }
  while (suffix < room && a.charCodeAt(a.length - 1 - suffix) === b.charCodeAt(b.length - 1 - suffix)) suffix++;
  const from = before.lineOf(prefix);
  // The last changed character of each version; an insertion or deletion at a line break ends before it.
  const oldLast = before.lineOf(Math.max(prefix, a.length - suffix));
  const newLast = after.lineOf(Math.max(prefix, b.length - suffix));
  return { from, oldTo: oldLast + 1, newTo: newLast + 1 };
}
