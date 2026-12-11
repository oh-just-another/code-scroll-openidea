/** Colours as 0xRRGGBB numbers; the IDE hands them over as CSS strings. */

const cache = new Map<string, number>();
/** Resolves colours the parser below does not read (named colours, `color()`, `oklch()`...): set by the page. */
let fallback: ((css: string) => number | null) | null = null;

export function setColorFallback(resolve: ((css: string) => number | null) | null): void {
  fallback = resolve;
  cache.clear();
}

const channel = (s: string) => {
  const t = s.trim();
  const v = t.endsWith("%") ? (parseFloat(t) * 255) / 100 : parseFloat(t);
  return Math.min(255, Math.max(0, Math.round(v)));
};

/** 0xRRGGBB of a CSS colour, or -1 when it can't be read. Alpha is ignored: the editor draws text opaque. */
export function parseColor(css: string | null | undefined): number {
  if (!css) return -1;
  const hit = cache.get(css);
  if (hit !== undefined) return hit;
  let value = -1;
  const s = css.trim().toLowerCase();
  if (s.startsWith("#")) {
    const hex = s.slice(1);
    if (/^[0-9a-f]{3,4}$/.test(hex)) {
      value = (parseInt(hex[0]! + hex[0]!, 16) << 16) | (parseInt(hex[1]! + hex[1]!, 16) << 8) | parseInt(hex[2]! + hex[2]!, 16);
    } else if (/^[0-9a-f]{6}([0-9a-f]{2})?$/.test(hex)) {
      value = parseInt(hex.slice(0, 6), 16);
    }
  } else {
    const m = /^rgba?\(([^)]*)\)$/.exec(s);
    if (m) {
      const parts = m[1]!.split(/[\s,/]+/).filter(Boolean);
      if (parts.length >= 3) value = (channel(parts[0]!) << 16) | (channel(parts[1]!) << 8) | channel(parts[2]!);
    }
  }
  if (value < 0 && fallback) value = fallback(css) ?? -1;
  if (cache.size > 4096) cache.clear();
  cache.set(css, value);
  return value;
}

/** `rgb` laid over `background` with `coverage` of 256. */
export function blend(rgb: number, background: number, coverage: number): number {
  const c = Math.min(256, Math.max(0, coverage));
  const r = (((rgb >> 16) & 0xff) * c + ((background >> 16) & 0xff) * (256 - c)) >> 8;
  const g = (((rgb >> 8) & 0xff) * c + ((background >> 8) & 0xff) * (256 - c)) >> 8;
  const b = ((rgb & 0xff) * c + (background & 0xff) * (256 - c)) >> 8;
  return (r << 16) | (g << 8) | b;
}

/** A canvas fill style for `rgb` at `alpha` (0..1). */
export function rgba(rgb: number, alpha: number): string {
  const a = Math.min(1, Math.max(0, alpha));
  return `rgba(${(rgb >> 16) & 0xff},${(rgb >> 8) & 0xff},${rgb & 0xff},${a.toFixed(3)})`;
}

/** Relative luminance, 0..1: whether a background is dark. */
export function luminance(rgb: number): number {
  return (0.2126 * ((rgb >> 16) & 0xff) + 0.7152 * ((rgb >> 8) & 0xff) + 0.0722 * (rgb & 0xff)) / 255;
}
