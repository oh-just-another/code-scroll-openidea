/**
 * The part of `window.openidea` an editor panel page gets (plugin API 1.10 and later). Lines are 0-based, columns
 * UTF-16. Every call goes to the IDE and back, so they all return promises; events arrive at most once a frame.
 */

export interface EditorTarget {
  path: string;
  language: string;
  version: number;
  lineCount: number;
  tabSize?: number;
}

export interface EditorViewport {
  /** Fractional: the position within a line. */
  firstLine: number;
  lastLine: number;
  lineCount: number;
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

export interface HighlightSpan {
  from: number;
  to: number;
  color: string;
}

export interface Problem {
  line: number;
  lastLine: number;
  severity: "error" | "warning" | "weakWarning";
}

export interface Fold {
  fromLine: number;
  toLine: number;
}

export interface Position {
  line: number;
  column: number;
}

export interface Selection {
  anchor: Position;
  head: Position;
}

export interface Change {
  line: number;
  lastLine: number;
  kind: "added" | "modified" | "deleted";
}

export interface DocumentState {
  version: number;
  text: string;
}

export interface Theme {
  dark: boolean;
  vars: Record<string, string>;
}

export interface EditorApi {
  get(): Promise<EditorTarget | null>;
  onTarget(fn: (target: EditorTarget | null) => void): void;
  document: {
    get(): Promise<DocumentState & { readOnly?: boolean; name?: string }>;
    onChange(fn: (state: DocumentState) => void): void;
  };
  viewport(): Promise<EditorViewport | null>;
  onViewport(fn: (viewport: EditorViewport) => void): void;
  scrollTo(line: number): Promise<void>;
  scrollBy(pixels: number): Promise<void>;
  /** At most 2000 lines a call. */
  highlights(fromLine: number, toLine: number): Promise<HighlightSpan[][]>;
  onHighlights(fn: (range: { fromLine: number; toLine: number }) => void): void;
  problems(): Promise<Problem[]>;
  onProblems(fn: (problems: Problem[]) => void): void;
  folded(): Promise<Fold[]>;
  /** At most 2000 lines a call; null while soft wrap is off. */
  wrapped(fromLine: number, toLine: number): Promise<number[] | null>;
  onLayout(fn: (layout: { folded: Fold[]; softWrap: boolean }) => void): void;
  selections(): Promise<Selection[]>;
  onSelections(fn: (selections: Selection[]) => void): void;
  changes(): Promise<Change[]>;
  onChanges(fn: (changes: Change[]) => void): void;
}

export interface Host {
  readonly theme: Theme | null;
  onThemeChange(fn: (theme: Theme) => void): void;
  postMessage(text: string): void;
  onMessage(fn: (text: string) => void): void;
  editor?: EditorApi;
  /** An overlay's page only. */
  overlay?: {
    get(): Promise<{ anchor: string; width: number; height: number }>;
    place(p: { anchor?: string; width?: number; height?: number }): Promise<{ anchor: string; width: number; height: number }>;
  };
}

/** The IDE's bridge, or null outside the IDE. */
export function host(): Host | null {
  return (globalThis as { openidea?: Host }).openidea ?? null;
}
