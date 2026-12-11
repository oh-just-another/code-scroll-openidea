/**
 * Maps map rows to panel pixels.
 *
 * `scale` is pixels per row and `origin` the map y shown at the top of the panel. The viewport frame is the editor's
 * visible area at map scale, kept inside the map. When the map is taller than the panel it scrolls so that the frame
 * travels from the panel's top to its bottom in step with the editor instead of staying centred.
 */
export class MapGeometry {
  /** Fit and fill never stretch a row beyond this: a three-line file must not turn into three solid blocks. */
  static readonly MAX_FILL_SCALE = 16;
  /** The frame never gets thinner than this, unless the map itself is shorter. */
  static readonly MIN_FRAME = 8;

  constructor(
    readonly rows: number,
    readonly height: number,
    readonly scale: number,
    readonly origin: number,
  ) {}

  get mapHeight(): number {
    return this.rows * this.scale;
  }

  /** Panel y of row `row`. */
  y(row: number): number {
    return row * this.scale - this.origin;
  }

  /** The row at panel y `y`, fractional. */
  row(y: number): number {
    return Math.min(this.rows, Math.max(0, (y + this.origin) / this.scale));
  }

  frameHeight(spanRows: number): number {
    return frameHeight(this.mapHeight, spanRows * this.scale);
  }

  /** Map y (not panel y) of the frame's top for an editor showing `spanRows` rows from `topRow`. */
  frameTop(topRow: number, spanRows: number): number {
    return Math.min(Math.max(0, topRow * this.scale), Math.max(0, this.mapHeight - this.frameHeight(spanRows)));
  }

  /** The same mapping for a raster covering part of the map. */
  window(height: number, origin: number): MapGeometry {
    return new MapGeometry(this.rows, Math.max(1, height), this.scale, origin);
  }

  /**
   * @param fit compress a map taller than the panel to fit it
   * @param fill with `fit`, also stretch a short map to the panel's height
   */
  static forScroll(rows: number, height: number, fit: boolean, fill: boolean, pixelsPerRow: number, topRow: number, spanRows: number): MapGeometry {
    const count = Math.max(1, rows);
    const panel = Math.min(8192, Math.max(1, height));
    const perRow = Math.min(8, Math.max(1, pixelsPerRow));
    const available = panel / count;
    const scale = !fit ? perRow : fill ? Math.min(MapGeometry.MAX_FILL_SCALE, available) : Math.min(perRow, available);
    const mapHeight = count * scale;
    const maxOrigin = Math.max(0, mapHeight - panel);
    let origin = 0;
    if (maxOrigin > 0) {
      const frame = frameHeight(mapHeight, spanRows * scale);
      const maxFrameTop = Math.max(0, mapHeight - frame);
      const frameTop = Math.min(Math.max(0, topRow * scale), maxFrameTop);
      // Move the map at the rate that keeps the frame's place in the panel proportional to the scroll...
      origin = maxFrameTop > 0 ? (frameTop / maxFrameTop) * maxOrigin : 0;
      // ...but keep the whole frame inside the panel; a frame taller than the panel shows its top.
      const lowest = Math.max(0, frameTop + frame - panel);
      const highest = Math.min(frameTop, maxOrigin);
      origin = lowest > highest ? highest : Math.min(highest, Math.max(lowest, origin));
    }
    return new MapGeometry(count, panel, scale, origin);
  }

  /**
   * Turns a pointer movement on the panel into a movement of the frame on the map. When the map scrolls, the frame
   * crosses the whole map while travelling only the panel's height.
   */
  mapDelta(frame: number, panelDelta: number): number {
    const maxFrameTop = Math.max(0, this.mapHeight - frame);
    const travel = Math.min(this.height, this.mapHeight) - frame;
    return this.mapHeight <= this.height || travel <= 0 ? panelDelta : (panelDelta * maxFrameTop) / travel;
  }
}

function frameHeight(mapHeight: number, frame: number): number {
  return Math.min(mapHeight, Math.max(MapGeometry.MIN_FRAME, frame));
}
