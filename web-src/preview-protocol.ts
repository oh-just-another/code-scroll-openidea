/**
 * The code preview: the panel measures and colours the lines under the pointer and says where it is in the window;
 * the overlay, which floats over the whole window but cannot see the editor, draws the card beside the panel.
 *
 * Where things are: a frame cannot ask where it sits in the window, but its pointer events carry screen coordinates,
 * and `window.screenX`/`screenY` are the window's own, so the panel knows its left edge and the pointer's height in
 * the window. The overlay is anchored at the window's right middle: its right edge is `OVERLAY_INSET` from the
 * window's, and it is centred vertically, so its origin follows from the window's size and its own.
 */

/** The workbench keeps overlays this far from the window's side edges (its `--space-4`). */
export const OVERLAY_INSET = 16;
/**
 * Where an editor panel sits when the window can't say (WebKit: no usable window position or size in frames):
 * its right edge this far from the window's right edge, and the top of the overlay anchored top-right this far above
 * the panel's top, in the workbench's default layout. Measured in OpenIDEA 0.1.58; the right side of a split, a tool
 * window on the right or another density moves the card off by that much.
 */
export const PANEL_RIGHT_INSET = 40;
export const PANEL_BELOW_OVERLAY = 31;
/** Space between the card and the minimap. */
export const CARD_GAP = 6;

export interface PreviewLine {
  /** 0-based line number. */
  line: number;
  text: string;
  /** Packed `[from, to, rgb, ...]` colours in UTF-16 columns of `text`. */
  spans: number[];
}

export interface PreviewMessage {
  type: "preview";
  show: boolean;
  /**
   * `exact`: the window's size and the panel's place in it are known (Chromium, WebView2). `layout`: they are not
   * (WebKit: WKWebView, WebKitGTK), and the card is placed by the workbench's default layout from the panel's width
   * and the pointer's height in the panel.
   */
  mode?: "exact" | "layout";
  panelWidth?: number;
  /** The pointer's height in the panel. */
  panelY?: number;
  /** The window's size, CSS pixels. */
  windowWidth?: number;
  windowHeight?: number;
  /** The panel's left edge and the pointer's height, in window coordinates. */
  panelLeft?: number;
  pointerY?: number;
  /** The card's width. */
  width?: number;
  tabSize?: number;
  lines?: PreviewLine[];
  /** Index in `lines` of the line under the pointer. */
  focus?: number;
}

/**
 * The card's place inside the overlay frame (`frameWidth` × `frameHeight`): its right edge `CARD_GAP` left of the
 * panel, its focus line at the pointer's height, kept inside the frame.
 */
export function placeCard(
  m: Required<Pick<PreviewMessage, "windowWidth" | "windowHeight" | "panelLeft" | "pointerY">>,
  frameWidth: number,
  frameHeight: number,
  cardWidth: number,
  cardHeight: number,
  focusCenter: number,
): { left: number; top: number } {
  const originX = m.windowWidth - OVERLAY_INSET - frameWidth;
  const originY = (m.windowHeight - frameHeight) / 2;
  const left = m.panelLeft - CARD_GAP - cardWidth - originX;
  const top = m.pointerY - focusCenter - originY;
  return {
    left: Math.round(Math.min(Math.max(0, frameWidth - cardWidth), Math.max(0, left))),
    top: Math.round(Math.min(Math.max(0, frameHeight - cardHeight), Math.max(0, top))),
  };
}

/** The card's place for a `layout` message, in an overlay anchored top-right. */
export function placeCardByLayout(
  m: Required<Pick<PreviewMessage, "panelWidth" | "panelY">>,
  frameWidth: number,
  frameHeight: number,
  cardWidth: number,
  cardHeight: number,
  focusCenter: number,
): { left: number; top: number } {
  const right = frameWidth - (PANEL_RIGHT_INSET - OVERLAY_INSET) - m.panelWidth - CARD_GAP;
  const top = m.panelY + PANEL_BELOW_OVERLAY - focusCenter;
  return {
    left: Math.round(Math.min(Math.max(0, frameWidth - cardWidth), Math.max(0, right - cardWidth))),
    top: Math.round(Math.min(Math.max(0, frameHeight - cardHeight), Math.max(0, top))),
  };
}

/** Leading whitespace all non-blank lines share, in UTF-16 units, so the card does not waste its width. */
export function commonIndent(lines: readonly PreviewLine[]): number {
  let indent = Number.POSITIVE_INFINITY;
  for (const l of lines) {
    if (!l.text.trim()) continue;
    const own = l.text.length - l.text.trimStart().length;
    if (own < indent) indent = own;
  }
  return Number.isFinite(indent) ? indent : 0;
}
