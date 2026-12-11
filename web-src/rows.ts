/**
 * Document lines ↔ map rows. Without folds or soft wrap every line is one row. A folded-away line takes no row and a
 * wrapped line as many as the editor gives it, so the map keeps the editor's proportions and its frame covers what
 * the editor shows. Fractional values are positions within a line, or within its rows.
 */
export class RowModel {
  readonly lines: number;
  readonly total: number;
  /** `start[i]`: rows before line `i`; null when every line is one row. */
  private readonly start: Float64Array | null;
  private readonly counts: Uint16Array | null;

  private constructor(lines: number, counts: Uint16Array | null) {
    this.lines = Math.max(1, lines);
    this.counts = counts;
    if (!counts) {
      this.start = null;
      this.total = this.lines;
      return;
    }
    const start = new Float64Array(this.lines + 1);
    for (let i = 0; i < this.lines; i++) start[i + 1] = start[i]! + counts[i]!;
    this.start = start;
    this.total = Math.max(1, start[this.lines]!);
  }

  static uniform(lines: number): RowModel {
    return new RowModel(lines, null);
  }

  /**
   * @param folds folded ranges: `fromLine` stays visible, the lines after it up to `toLine` are hidden
   * @param wrapped rows of each line from the editor (0 for hidden lines), or null while soft wrap is off; a list
   * of another length (the text changed since) is ignored
   */
  static of(lines: number, folds: readonly { fromLine: number; toLine: number }[], wrapped: ArrayLike<number> | null): RowModel {
    const n = Math.max(1, lines);
    const useWrap = !!wrapped && wrapped.length === n;
    if (!folds.length && !useWrap) return RowModel.uniform(n);
    const counts = new Uint16Array(n).fill(1);
    if (useWrap) for (let i = 0; i < n; i++) counts[i] = Math.min(4096, Math.max(0, Math.round(wrapped![i]!)));
    for (const f of folds) counts.fill(0, Math.max(0, f.fromLine + 1), Math.min(n, f.toLine + 1));
    // A line the editor shows takes at least one row, even when a stale wrap list says otherwise.
    let hidden = false;
    for (let i = 0; i < n; i++) {
      if (counts[i] === 0) hidden = true;
    }
    if (!hidden && !useWrap) return RowModel.uniform(n);
    return new RowModel(n, counts);
  }

  get uniform(): boolean {
    return this.start === null;
  }

  /** Rows line `line` takes. */
  count(line: number): number {
    if (line < 0 || line >= this.lines) return 0;
    return this.counts ? this.counts[line]! : 1;
  }

  /** The row at which (fractional) line `line` is. */
  rowOf(line: number): number {
    const l = Math.min(this.lines, Math.max(0, line));
    if (!this.start) return l;
    const i = Math.floor(l);
    if (i >= this.lines) return this.total;
    return this.start[i]! + (l - i) * this.counts![i]!;
  }

  /** The (fractional) line at row `row`; rows never fall in hidden lines, which take none. */
  lineAt(row: number): number {
    const r = Math.min(this.total, Math.max(0, row));
    if (!this.start) return r;
    let low = 0;
    let high = this.lines;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (this.start[mid + 1]! > r) high = mid;
      else low = mid + 1;
    }
    if (low >= this.lines) return this.lines;
    const c = this.counts![low]!;
    return low + (c > 0 ? (r - this.start[low]!) / c : 0);
  }

  /** The line holding row `row` and the row's index inside it. */
  locate(row: number): { line: number; sub: number } {
    if (!this.start) return { line: Math.min(this.lines - 1, Math.max(0, Math.floor(row))), sub: 0 };
    const at = this.lineAt(row);
    const line = Math.min(this.lines - 1, Math.floor(at));
    return { line, sub: Math.max(0, Math.floor(row - this.start[line]!)) };
  }
}
