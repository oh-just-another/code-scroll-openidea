/**
 * The page's settings. The plugin's code sends the stored values; they are not necessarily written by the settings
 * page (another version, a hand-edited file), so every value is checked and clamped here, and anything unknown or
 * invalid falls back to its default.
 */

export type ScaleMode = "proportional" | "fit" | "fill";
export type RenderStyle = "clean" | "accurate";
export type ClickTiming = "down" | "up" | "none";

export interface Settings {
  enabled: boolean;
  /** The session's Show or Hide Minimap state. */
  hidden: boolean;
  /** The IDE's UI language as a BCP 47 tag, for the text the page builds itself. */
  locale: string;
  scaleMode: ScaleMode;
  pixelsPerLine: number;
  visualRows: boolean;
  renderStyle: RenderStyle;
  syntaxColors: boolean;
  /** Percent. */
  textIntensity: number;
  maxLines: number;
  /** Lower-case, without the leading dot. */
  excludedExtensions: string[];
  clickTiming: ClickTiming;
  moveCaret: boolean;
  caretAtPointerColumn: boolean;
  showPreview: boolean;
  previewLines: number;
  previewWidth: number;
  hoverDelayMs: number;
  showQuickHide: boolean;
  showErrors: boolean;
  showWarnings: boolean;
  showWeakWarnings: boolean;
  fullLineDiagnostics: boolean;
  showVcs: boolean;
  showSelection: boolean;
  showSelectionOccurrences: boolean;
  showMarkers: boolean;
  markerWords: string;
  markerRegex: string;
  showMethods: boolean;
  methodNames: string;
  methodAnnotations: string;
  labelFontSize: number;
  customColors: boolean;
  viewportColor: string;
  viewportBorderColor: string;
  selectionColor: string;
  caretLineColor: string;
  markerLabelColor: string;
  declarationLabelColor: string;
  /** Percent. */
  viewportOpacity: number;
  /** Percent. */
  viewportBorderOpacity: number;
  viewportBorderWidth: number;
  debounceMs: number;
}

export const DEFAULTS: Readonly<Settings> = Object.freeze({
  enabled: true,
  hidden: false,
  locale: "en",
  scaleMode: "proportional",
  pixelsPerLine: 3,
  visualRows: true,
  renderStyle: "clean",
  syntaxColors: true,
  textIntensity: 70,
  maxLines: 1_000_000,
  excludedExtensions: ["ipynb"],
  clickTiming: "down",
  moveCaret: true,
  caretAtPointerColumn: false,
  showPreview: true,
  previewLines: 15,
  previewWidth: 520,
  hoverDelayMs: 250,
  showQuickHide: true,
  showErrors: true,
  showWarnings: true,
  showWeakWarnings: false,
  fullLineDiagnostics: false,
  showVcs: true,
  showSelection: true,
  showSelectionOccurrences: true,
  showMarkers: true,
  markerWords: "TODO,FIXME,MARK,region",
  markerRegex: "",
  showMethods: true,
  methodNames: "",
  methodAnnotations: "",
  labelFontSize: 10,
  customColors: false,
  viewportColor: "#4e8cff",
  viewportBorderColor: "#4e8cff",
  selectionColor: "#4e8cff",
  caretLineColor: "#8c8c8c",
  markerLabelColor: "#d9a343",
  declarationLabelColor: "#8c8c8c",
  viewportOpacity: 15,
  viewportBorderOpacity: 45,
  viewportBorderWidth: 0,
  debounceMs: 120,
} satisfies Settings);

const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const int = (v: unknown, min: number, max: number, d: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d;
};
const oneOf = <T extends string>(v: unknown, values: readonly T[], d: T): T =>
  typeof v === "string" && (values as readonly string[]).includes(v) ? (v as T) : d;
/** Bounded like the Kotlin version's: these strings feed scanners and regular expressions. */
const text = (v: unknown, d: string) => (typeof v === "string" ? v.slice(0, 4096) : d);
const color = (v: unknown, d: string) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim().toLowerCase() : d);

export function extensions(value: string): string[] {
  return value
    .split(",")
    .map((e) => e.trim().replace(/^\.+/, "").toLowerCase())
    .filter((e) => e.length > 0)
    .slice(0, 128);
}

export function validate(raw: Record<string, unknown> | null | undefined): Settings {
  const r = raw ?? {};
  const d = DEFAULTS;
  return {
    enabled: bool(r.enabled, d.enabled),
    hidden: bool(r.hidden, d.hidden),
    locale: typeof r.locale === "string" && /^[A-Za-z0-9-]{1,35}$/.test(r.locale) ? r.locale : d.locale,
    scaleMode: oneOf(r.scaleMode, ["proportional", "fit", "fill"], d.scaleMode),
    pixelsPerLine: int(r.pixelsPerLine, 1, 8, d.pixelsPerLine),
    visualRows: bool(r.visualRows, d.visualRows),
    renderStyle: oneOf(r.renderStyle, ["clean", "accurate"], d.renderStyle),
    syntaxColors: bool(r.syntaxColors, d.syntaxColors),
    textIntensity: int(r.textIntensity, 20, 100, d.textIntensity),
    maxLines: int(r.maxLines, 1000, 5_000_000, d.maxLines),
    excludedExtensions: typeof r.excludedExtensions === "string" ? extensions(r.excludedExtensions) : [...d.excludedExtensions],
    clickTiming: oneOf(r.clickTiming, ["down", "up", "none"], d.clickTiming),
    moveCaret: bool(r.moveCaret, d.moveCaret),
    caretAtPointerColumn: bool(r.caretAtPointerColumn, d.caretAtPointerColumn),
    showPreview: bool(r.showPreview, d.showPreview),
    previewLines: int(r.previewLines, 5, 41, d.previewLines),
    previewWidth: int(r.previewWidth, 240, 760, d.previewWidth),
    hoverDelayMs: int(r.hoverDelayMs, 0, 2000, d.hoverDelayMs),
    showQuickHide: bool(r.showQuickHide, d.showQuickHide),
    showErrors: bool(r.showErrors, d.showErrors),
    showWarnings: bool(r.showWarnings, d.showWarnings),
    showWeakWarnings: bool(r.showWeakWarnings, d.showWeakWarnings),
    fullLineDiagnostics: bool(r.fullLineDiagnostics, d.fullLineDiagnostics),
    showVcs: bool(r.showVcs, d.showVcs),
    showSelection: bool(r.showSelection, d.showSelection),
    showSelectionOccurrences: bool(r.showSelectionOccurrences, d.showSelectionOccurrences),
    showMarkers: bool(r.showMarkers, d.showMarkers),
    markerWords: text(r.markerWords, d.markerWords),
    markerRegex: text(r.markerRegex, d.markerRegex).slice(0, 256),
    showMethods: bool(r.showMethods, d.showMethods),
    methodNames: text(r.methodNames, d.methodNames),
    methodAnnotations: text(r.methodAnnotations, d.methodAnnotations),
    labelFontSize: int(r.labelFontSize, 6, 20, d.labelFontSize),
    customColors: bool(r.customColors, d.customColors),
    viewportColor: color(r.viewportColor, d.viewportColor),
    viewportBorderColor: color(r.viewportBorderColor, d.viewportBorderColor),
    selectionColor: color(r.selectionColor, d.selectionColor),
    caretLineColor: color(r.caretLineColor, d.caretLineColor),
    markerLabelColor: color(r.markerLabelColor, d.markerLabelColor),
    declarationLabelColor: color(r.declarationLabelColor, d.declarationLabelColor),
    viewportOpacity: int(r.viewportOpacity, 0, 100, d.viewportOpacity),
    viewportBorderOpacity: int(r.viewportBorderOpacity, 0, 100, d.viewportBorderOpacity),
    viewportBorderWidth: int(r.viewportBorderWidth, 0, 8, d.viewportBorderWidth),
    debounceMs: int(r.debounceMs, 50, 2000, d.debounceMs),
  };
}

/** The settings a raster depends on: when these change, the text is drawn again. */
export function rasterKey(s: Settings): string {
  return [s.scaleMode, s.pixelsPerLine, s.visualRows, s.renderStyle, s.syntaxColors, s.textIntensity, s.maxLines].join("|");
}
