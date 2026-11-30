/**
 * Procedural pixel art. Paint shapes onto a small pixel grid with no
 * anti-aliasing, add an automatic ink outline around the silhouette, then
 * hand the canvas to Pixi (see pixel.ts `artTexture`) or the DOM.
 *
 * This is how the higher-resolution art (≈48 px critters) is made: drawing
 * shapes scales much better than hand-written text grids.
 *
 * Pixi-free so DOM pages can use it too.
 */
import { palette } from "./theme";

export type Mask = (x: number, y: number, current: number) => boolean;

/** Only paint where the pixel already has one of these colours. */
export const onlyOn =
  (...colors: number[]): Mask =>
  (_x, _y, cur) =>
    cur !== EMPTY && colors.includes(cur);

/** Only paint over pixels that are already filled. */
export const inside: Mask = (_x, _y, cur) => cur !== EMPTY;

/** Sentinel for a transparent pixel. Real colours are 0xRRGGBB. */
export const EMPTY = -1;

export class PixelArt {
  readonly px: Int32Array;
  /** Full size of the canvas, margin included. */
  readonly w: number;
  readonly h: number;

  /**
   * A `w` × `h` drawing area. With `margin`, the canvas gets that many spare
   * pixels on every side that only `outline()` paints into, so shapes may fill
   * the area right to its edges and still get an outline all the way round.
   * Drawing coordinates stay those of the area; `w`/`h` include the margin.
   */
  constructor(
    w: number,
    h: number,
    readonly margin = 0,
  ) {
    this.w = w + margin * 2;
    this.h = h + margin * 2;
    this.px = new Int32Array(this.w * this.h).fill(EMPTY);
  }

  /** Is (x, y), in drawing coordinates, inside the drawing area? */
  private inArea(x: number, y: number): boolean {
    const m = this.margin;
    return x >= 0 && y >= 0 && x < this.w - 2 * m && y < this.h - 2 * m;
  }

  /** Pixel at canvas coordinates (margin included). */
  private at(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return EMPTY;
    return this.px[y * this.w + x];
  }

  get(x: number, y: number): number {
    return this.at(x + this.margin, y + this.margin);
  }

  set(x: number, y: number, color: number, mask?: Mask): this {
    x = Math.floor(x);
    y = Math.floor(y);
    if (!this.inArea(x, y)) return this;
    const i = (y + this.margin) * this.w + x + this.margin;
    if (mask && !mask(x, y, this.px[i])) return this;
    this.px[i] = color;
    return this;
  }

  clear(x: number, y: number): this {
    if (this.inArea(x, y)) this.px[(y + this.margin) * this.w + x + this.margin] = EMPTY;
    return this;
  }

  rect(x: number, y: number, w: number, h: number, color: number, mask?: Mask): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, color, mask);
    return this;
  }

  /** Filled ellipse centred on (cx, cy); half-pixel centres allowed for even sizes. */
  ellipse(cx: number, cy: number, rx: number, ry: number, color: number, mask?: Mask): this {
    const x0 = Math.floor(cx - rx);
    const x1 = Math.ceil(cx + rx);
    const y0 = Math.floor(cy - ry);
    const y1 = Math.ceil(cy + ry);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, color, mask);
      }
    }
    return this;
  }

  circle(cx: number, cy: number, r: number, color: number, mask?: Mask): this {
    return this.ellipse(cx, cy, r, r, color, mask);
  }

  /** Ellipse ring of the given thickness. */
  ring(cx: number, cy: number, r: number, thickness: number, color: number, mask?: Mask): this {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= r && d > r - thickness) this.set(x, y, color, mask);
      }
    }
    return this;
  }

  /** Filled polygon (pixel centres inside). */
  poly(points: [number, number][], color: number, mask?: Mask): this {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
        if (pointInPoly(x + 0.5, y + 0.5, points)) this.set(x, y, color, mask);
      }
    }
    return this;
  }

  /** 1 px Bresenham line. */
  line(x0: number, y0: number, x1: number, y1: number, color: number, mask?: Mask): this {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, color, mask);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
    return this;
  }

  /** Filled rectangle with rounded corners of radius r. */
  roundRect(x: number, y: number, w: number, h: number, r: number, color: number, mask?: Mask): this {
    this.rect(x + r, y, w - 2 * r, h, color, mask);
    this.rect(x, y + r, w, h - 2 * r, color, mask);
    for (const [cx, cy] of [
      [x + r, y + r],
      [x + w - r, y + r],
      [x + r, y + h - r],
      [x + w - r, y + h - r],
    ]) {
      this.circle(cx, cy, r, color, mask);
    }
    return this;
  }

  /**
   * Stamp a small text grid for hand-placed details: each character maps
   * through `colors`; characters without a colour (e.g. `.`) are skipped.
   */
  grid(x: number, y: number, rows: readonly string[], colors: Record<string, number>): this {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const c = colors[row[i]];
        if (c !== undefined) this.set(x + i, y + j, c);
      }
    });
    return this;
  }

  /** Mirrored copy (left ↔ right). */
  flipX(): PixelArt {
    const out = this.blank();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) out.px[y * this.w + x] = this.at(this.w - 1 - x, y);
    return out;
  }

  /** Paint a list of [x, y] pixels. */
  dots(points: [number, number][], color: number, mask?: Mask): this {
    for (const [x, y] of points) this.set(x, y, color, mask);
    return this;
  }

  /**
   * Draw a 1 px outline around everything painted so far (4-neighbour, so
   * corners stay soft and round). Call after the silhouette, before details.
   */
  outline(color: number = palette.ink): this {
    const edge: number[] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.at(x, y) !== EMPTY) continue;
        if (this.at(x - 1, y) !== EMPTY || this.at(x + 1, y) !== EMPTY || this.at(x, y - 1) !== EMPTY || this.at(x, y + 1) !== EMPTY) {
          edge.push(y * this.w + x);
        }
      }
    }
    for (const i of edge) this.px[i] = color;
    return this;
  }

  /** Paint another art's filled pixels on top of this one at (dx, dy). */
  stamp(other: PixelArt, dx = 0, dy = 0, mask?: Mask): this {
    // Canvas to canvas, so a stamped art keeps its outline even out in this one's margin.
    const ox = dx - other.margin + this.margin;
    const oy = dy - other.margin + this.margin;
    for (let y = 0; y < other.h; y++) {
      for (let x = 0; x < other.w; x++) {
        const c = other.at(x, y);
        const X = x + ox;
        const Y = y + oy;
        if (c === EMPTY || X < 0 || Y < 0 || X >= this.w || Y >= this.h) continue;
        const i = Y * this.w + X;
        if (mask && !mask(X - this.margin, Y - this.margin, this.px[i])) continue;
        this.px[i] = c;
      }
    }
    return this;
  }

  /** New art with only the pixels where `keep(x, y)` is true. */
  filter(keep: (x: number, y: number) => boolean): PixelArt {
    const out = this.blank();
    const m = this.margin;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (keep(x - m, y - m)) out.px[y * this.w + x] = this.at(x, y);
    return out;
  }

  /** Copy with every pixel run through `fn` (e.g. recolour). */
  map(fn: (color: number, x: number, y: number) => number): PixelArt {
    const out = this.blank();
    const m = this.margin;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const c = this.at(x, y);
        out.px[y * this.w + x] = c === EMPTY ? EMPTY : fn(c, x - m, y - m);
      }
    }
    return out;
  }

  /** An empty canvas the same size, with the same margin. */
  private blank(): PixelArt {
    return new PixelArt(this.w - 2 * this.margin, this.h - 2 * this.margin, this.margin);
  }

  toCanvas(): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.width = this.w;
    canvas.height = this.h;
    const ctx = canvas.getContext("2d")!;
    const img = ctx.createImageData(this.w, this.h);
    for (let i = 0; i < this.px.length; i++) {
      const c = this.px[i];
      if (c === EMPTY) continue;
      img.data[i * 4] = (c >> 16) & 255;
      img.data[i * 4 + 1] = (c >> 8) & 255;
      img.data[i * 4 + 2] = c & 255;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }
}

function pointInPoly(x: number, y: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// --- Colour helpers

export function mix(a: number, b: number, t: number): number {
  const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
  const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
  const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
  return (r << 16) | (g << 8) | bl;
}

/** Lighter tint, towards white. */
export const light = (c: number, t = 0.45): number => mix(c, 0xffffff, t);

/** Darker shade, towards the plum ink so shadows stay on-palette. */
export const dark = (c: number, t = 0.22): number => mix(c, palette.ink, t);
