import { parseColor } from "./colors";
import type { HighlightSpan } from "./bridge";
import type { LineEdit } from "./lines";

/** The IDE answers at most this many lines a call. */
export const MAX_LINES_PER_CALL = 2000;

/** What a request remembers, to tell whether its answer still fits the cache. */
export interface Ticket {
  clock: number;
  layout: number;
}

/**
 * The editor's colours of each line, as packed `[from, to, rgb, ...]` runs in UTF-16 columns, sorted by `from`.
 *
 * Asking the IDE is a round trip, so lines are fetched in blocks near what the map shows and kept. A line whose
 * colours may have changed stays drawn with its old ones, marked stale, until the new ones arrive: the map never
 * flashes to plain text while the editor re-parses. Each line remembers when it was last marked stale, so an answer
 * that crossed a newer change leaves just those lines stale instead of being thrown away: while the editor parses,
 * changes come every frame, and requests would otherwise never land.
 */
export class HighlightCache {
  private spans: (Int32Array | null | undefined)[] = [];
  private stale = new Uint8Array(0);
  private touched = new Uint32Array(0);
  private lines = 0;
  private clock = 0;
  /** Bumped when line numbers move (another file, an edit adding or removing lines): older answers don't fit. */
  private layout = 0;
  /** Bumped when stored colours change: what the map drew may be out of date. */
  version = 0;

  reset(lines: number): void {
    this.spans = new Array(lines);
    this.stale = new Uint8Array(lines);
    this.touched = new Uint32Array(lines);
    this.lines = lines;
    this.layout++;
    this.version++;
  }

  get lineCount(): number {
    return this.lines;
  }

  get(line: number): Int32Array | null {
    return this.spans[line] ?? null;
  }

  ticket(): Ticket {
    return { clock: this.clock, layout: this.layout };
  }

  /** Lines `[fromLine, toLine)` may have new colours. */
  invalidate(fromLine: number, toLine: number): void {
    const to = Math.min(this.lines, toLine);
    const from = Math.max(0, fromLine);
    if (from >= to) return;
    this.clock++;
    this.stale.fill(1, from, to);
    this.touched.fill(this.clock, from, to);
  }

  /**
   * The text changed: lines after the edit keep their colours at their new numbers, the edited ones keep their old
   * colours where they line up but are stale. The IDE also reports the lines it re-colours.
   */
  applyEdit(edit: LineEdit, lines: number): void {
    const removed = edit.oldTo - edit.from;
    const added = edit.newTo - edit.from;
    const inserted: (Int32Array | null | undefined)[] = new Array(added);
    for (let k = 0; k < Math.min(removed, added); k++) inserted[k] = this.spans[edit.from + k];
    this.spans.splice(edit.from, removed, ...inserted);
    this.spans.length = lines;
    this.clock++;
    const shift = <T extends Uint8Array | Uint32Array>(old: T, fresh: T, mark: number): T => {
      fresh.set(old.subarray(0, Math.min(edit.from, lines)));
      const tail = old.subarray(edit.oldTo, edit.oldTo + Math.max(0, lines - edit.newTo));
      fresh.set(tail, Math.min(edit.newTo, lines));
      fresh.fill(mark, edit.from, Math.min(edit.newTo, lines));
      return fresh;
    };
    this.stale = shift(this.stale, new Uint8Array(lines), 1);
    this.touched = shift(this.touched, new Uint32Array(lines), this.clock);
    this.lines = lines;
    if (added !== removed) this.layout++;
    this.version++;
  }

  /**
   * The next block of lines in `[from, to)` to ask for: up to `max` lines starting at the first line without
   * current colours; null when all are current.
   */
  missing(from: number, to: number, max = MAX_LINES_PER_CALL): [number, number] | null {
    const end = Math.min(this.lines, to);
    let start = Math.max(0, from);
    while (start < end && this.spans[start] !== undefined && !this.stale[start]) start++;
    if (start >= end) return null;
    // Asking for current lines on the way costs less than another round trip.
    return [start, Math.min(end, start + max)];
  }

  /** Whether every line of `[from, to)` has colours, current or not. */
  covered(from: number, to: number): boolean {
    for (let i = Math.max(0, from); i < Math.min(this.lines, to); i++) if (this.spans[i] === undefined) return false;
    return true;
  }

  /** Stores the IDE's answer for lines from `from`; returns whether anything was stored. */
  store(from: number, result: readonly HighlightSpan[][], ticket: Ticket): boolean {
    if (ticket.layout !== this.layout) return false;
    let stored = false;
    for (let k = 0; k < result.length; k++) {
      const line = from + k;
      if (line >= this.lines) break;
      // Marked stale after the request went out: this answer may predate the change.
      if (this.touched[line]! > ticket.clock) {
        if (this.spans[line] === undefined) this.spans[line] = pack(result[k]!);
        continue;
      }
      this.spans[line] = pack(result[k]!);
      this.stale[line] = 0;
      stored = true;
    }
    if (stored) this.version++;
    return stored;
  }

  /** The call failed: the lines are drawn without colours and not asked for again until they change. */
  giveUp(from: number, to: number): void {
    for (let i = from; i < Math.min(to, this.lines); i++) {
      if (this.spans[i] === undefined) this.spans[i] = null;
      this.stale[i] = 0;
    }
  }
}

export function pack(spans: readonly HighlightSpan[]): Int32Array | null {
  if (!spans.length) return null;
  const out = new Int32Array(spans.length * 3);
  let n = 0;
  let last = -1;
  for (const s of spans) {
    const rgb = parseColor(s.color);
    if (rgb < 0 || s.to <= s.from || s.from < last) continue;
    out[n++] = s.from;
    out[n++] = s.to;
    out[n++] = rgb;
    last = s.from;
  }
  return n ? out.subarray(0, n) : null;
}
