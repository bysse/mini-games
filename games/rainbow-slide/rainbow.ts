/**
 * The rainbow drawn under the finger: a smooth stroke turned into chunky
 * pixel bands. Each art pixel remembers the nearest stroke point and which
 * side of the stroke it lies on, so the bands stay parallel through curves
 * and the rainbow can be drawn a little at a time while the finger moves.
 */
import { Texture } from "pixi.js";
import { palette } from "@shared/theme";
import { BANDS } from "./art";

/** Width of one band, in art pixels; the rainbow is half `HALF` on each side of the stroke. */
export const BAND = 3;
export const HALF = (BAND * BANDS.length) / 2;

export interface Pt {
  x: number;
  y: number;
}

const rgb = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255] as const;
const bandRgb = BANDS.map(rgb);
const inkRgb = rgb(palette.ink);

/** Pixel canvas covering a rectangle of the scene (design units), `px` design units per art pixel. */
export class RainbowCanvas {
  readonly texture: Texture;
  private readonly canvas = document.createElement("canvas");
  private readonly ctx: CanvasRenderingContext2D;
  private readonly img: ImageData;
  private readonly dist: Float32Array;
  private readonly side: Float32Array;
  readonly w: number;
  readonly h: number;
  private dirty: { x0: number; y0: number; x1: number; y1: number } | null = null;

  constructor(
    readonly ox: number,
    readonly oy: number,
    width: number,
    height: number,
    readonly px: number,
  ) {
    this.w = Math.ceil(width / px) + 2;
    this.h = Math.ceil(height / px) + 2;
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    this.ctx = this.canvas.getContext("2d")!;
    this.img = this.ctx.createImageData(this.w, this.h);
    this.dist = new Float32Array(this.w * this.h).fill(Infinity);
    this.side = new Float32Array(this.w * this.h);
    this.texture = Texture.from(this.canvas);
    this.texture.source.scaleMode = "nearest";
  }

  /** Forget everything drawn (e.g. when the stroke turns around and its top side flips). */
  clear() {
    this.dist.fill(Infinity);
    this.img.data.fill(0);
    this.dirty = { x0: 0, y0: 0, x1: this.w - 1, y1: this.h - 1 };
  }

  /** Paint the bands around stroke point `p` (design units); `n` is the unit normal toward the top (red) side. */
  stamp(p: Pt, n: Pt) {
    const cx = (p.x - this.ox) / this.px;
    const cy = (p.y - this.oy) / this.px;
    const r = HALF + 1.2;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + r));
    if (x0 > x1 || y0 > y1) return;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const d = Math.hypot(dx, dy);
        const i = y * this.w + x;
        // Later points win ties, so a point stamped again with a better normal takes over.
        if (d <= this.dist[i]) {
          this.dist[i] = d;
          this.side[i] = dx * n.x + dy * n.y;
        }
      }
    const dt = this.dirty;
    this.dirty = dt
      ? { x0: Math.min(dt.x0, x0), y0: Math.min(dt.y0, y0), x1: Math.max(dt.x1, x1), y1: Math.max(dt.y1, y1) }
      : { x0, y0, x1, y1 };
  }

  /** Colour the pixels changed since the last flush and upload them. */
  flush() {
    const dt = this.dirty;
    if (!dt) return;
    this.dirty = null;
    const data = this.img.data;
    for (let y = dt.y0; y <= dt.y1; y++)
      for (let x = dt.x0; x <= dt.x1; x++) {
        const i = y * this.w + x;
        const d = this.dist[i];
        const o = i * 4;
        if (d < HALF) {
          const band = Math.max(0, Math.min(BANDS.length - 1, Math.floor((HALF - this.side[i]) / BAND)));
          const c = bandRgb[band];
          data[o] = c[0];
          data[o + 1] = c[1];
          data[o + 2] = c[2];
          data[o + 3] = 255;
        } else if (d < HALF + 1.2) {
          data[o] = inkRgb[0];
          data[o + 1] = inkRgb[1];
          data[o + 2] = inkRgb[2];
          data[o + 3] = 255;
        } else data[o + 3] = 0;
      }
    this.ctx.putImageData(this.img, 0, 0, dt.x0, dt.y0, dt.x1 - dt.x0 + 1, dt.y1 - dt.y0 + 1);
    this.texture.source.update();
  }

  destroy() {
    this.texture.destroy(true);
  }
}

/** Resampled, smoothed stroke points `STEP` design units apart. */
export const STEP = 3;

/**
 * A finger stroke: raw pointer positions are smoothed by distance (so slow
 * and fast drawing look alike) and resampled at even spacing.
 */
export class Stroke {
  readonly pts: Pt[] = [];
  private f: Pt;
  private raw: Pt;
  length = 0;

  constructor(start: Pt) {
    this.f = { ...start };
    this.raw = { ...start };
    this.pts.push({ ...start });
  }

  /** Follow the finger to `p`; returns how many new points were added. */
  moveTo(p: Pt, maxLength = Infinity): number {
    const before = this.pts.length;
    const d = Math.hypot(p.x - this.raw.x, p.y - this.raw.y);
    const steps = Math.max(1, Math.ceil(d / 4));
    for (let s = 1; s <= steps; s++) {
      const tx = this.raw.x + ((p.x - this.raw.x) * s) / steps;
      const ty = this.raw.y + ((p.y - this.raw.y) * s) / steps;
      this.f.x += (tx - this.f.x) * 0.3;
      this.f.y += (ty - this.f.y) * 0.3;
      this.resample(maxLength);
    }
    this.raw = { ...p };
    return this.pts.length - before;
  }

  /** Let the smoothed point catch up with the finger at the end of the stroke. */
  finish(maxLength = Infinity) {
    for (let i = 0; i < 12; i++) {
      this.f.x += (this.raw.x - this.f.x) * 0.3;
      this.f.y += (this.raw.y - this.f.y) * 0.3;
      this.resample(maxLength);
    }
  }

  private resample(maxLength: number) {
    let last = this.pts[this.pts.length - 1];
    let d = Math.hypot(this.f.x - last.x, this.f.y - last.y);
    while (d >= STEP && this.length < maxLength) {
      const k = STEP / d;
      last = { x: last.x + (this.f.x - last.x) * k, y: last.y + (this.f.y - last.y) * k };
      this.pts.push(last);
      this.length += STEP;
      d -= STEP;
    }
  }

  /** Unit direction of travel around point `i`, averaged over a few neighbours. */
  tangent(i: number): Pt {
    const n = this.pts.length;
    const a = this.pts[Math.max(0, i - 4)];
    const b = this.pts[Math.min(n - 1, i + 4)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: dx / l, y: dy / l };
  }

  /** Strokes drawn left to right have their top on the left of travel; right to left, on the right. */
  get sign(): number {
    const a = this.pts[0];
    const b = this.pts[this.pts.length - 1];
    return b.x - a.x >= 0 ? 1 : -1;
  }

  /** Unit normal at point `i` pointing to the rainbow's top (red) side. */
  normal(i: number): Pt {
    const t = this.tangent(i);
    const s = this.sign;
    return { x: t.y * s, y: -t.x * s };
  }
}
