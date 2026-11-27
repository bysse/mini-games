/**
 * Shared juice: floating hearts, sparkle bursts, pixel confetti. Every game
 * uses these so celebrations look the same across the collection.
 *
 * All effects add short-lived sprites to `parent` (usually an fx layer above
 * the scene) and clean up after themselves.
 */
import { Container, Rectangle, Sprite, Texture } from "pixi.js";
import { artTexture } from "./pixel";
import { light, PixelArt } from "./pixel-draw";
import { pick, rand } from "./random";
import { palette } from "./theme";
import { ease, tween } from "./tween";

export const partyColors = [palette.pink, palette.lemon, palette.mint, palette.sky, palette.lavender, palette.peach];

/** Plump 20×19 heart with a shine. White makes a nice "empty" heart. */
export function heartArt(color: number = palette.pink): PixelArt {
  const a = new PixelArt(20, 19);
  a.circle(6, 6.5, 4.6, color);
  a.circle(14, 6.5, 4.6, color);
  a.poly([[1.5, 7.5], [18.5, 7.5], [10, 17.5]], color);
  a.outline();
  a.rect(4, 4, 2, 2, light(color, 0.6));
  a.set(4, 6, light(color, 0.6));
  return a;
}

/** 9×9 four-point sparkle. */
export function sparkleArt(color: number = palette.lemon): PixelArt {
  const a = new PixelArt(9, 9);
  a.line(4, 0, 4, 8, color);
  a.line(0, 4, 8, 4, color);
  a.rect(3, 3, 3, 3, color);
  a.set(4, 4, 0xffffff).set(4, 2, 0xffffff).set(4, 6, 0xffffff).set(2, 4, 0xffffff).set(6, 4, 0xffffff);
  return a;
}

const cache = new Map<string, Texture>();
function cached(key: string, draw: () => PixelArt): Texture {
  let t = cache.get(key);
  if (!t) {
    t = artTexture(draw());
    cache.set(key, t);
  }
  return t;
}

export const heartTexture = (color: number = palette.pink): Texture => cached(`heart-${color}`, () => heartArt(color));
export const sparkleTexture = (color: number = palette.lemon): Texture => cached(`sparkle-${color}`, () => sparkleArt(color));

export interface HeartOptions {
  count?: number;
  /** Horizontal spread around x. */
  spread?: number;
  /** Size of one art pixel. */
  scale?: number;
  /** How far they rise. */
  rise?: number;
  colors?: number[];
}

/** Hearts that pop in, wobble upwards and fade. */
export function floatHearts(parent: Container, x: number, y: number, opts: HeartOptions = {}): void {
  const { count = 1, spread = 0, scale = 2.5, rise = 140, colors = [palette.pink, palette.pinkDark] } = opts;
  for (let i = 0; i < count; i++) {
    const h = new Sprite(heartTexture(colors[i % colors.length]));
    h.anchor.set(0.5);
    const s = scale * rand(0.85, 1.15);
    const x0 = x + (spread ? rand(-spread, spread) : 0);
    const y0 = y + (spread ? rand(-spread * 0.3, spread * 0.3) : 0);
    const drift = rand(-30, 30);
    h.position.set(x0, y0);
    h.scale.set(0);
    parent.addChild(h);
    setTimeout(() => {
      if (h.destroyed) return;
      void tween(
        900,
        (t) => {
          h.position.set(x0 + drift * t + Math.sin(t * 9) * 6, y0 - rise * t);
          h.alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
          h.scale.set(s * Math.min(1, t * 5));
        },
        ease.outQuad,
        h,
      ).then(() => h.destroy());
    }, i * 70);
  }
}

export interface BurstOptions {
  count?: number;
  /** How far particles fly. */
  dist?: number;
  colors?: number[];
  /** Size of one art pixel (sparkles) or particle size (squares). */
  scale?: number;
}

/** Four-point sparkles flying outwards. */
export function sparkleBurst(parent: Container, x: number, y: number, opts: BurstOptions = {}): void {
  const { count = 10, dist = 160, colors = [palette.lemon], scale = 4 } = opts;
  for (let i = 0; i < count; i++) {
    const p = new Sprite(sparkleTexture(colors[i % colors.length]));
    p.anchor.set(0.5);
    p.scale.set(scale);
    p.position.set(x, y);
    parent.addChild(p);
    const angle = (i / count) * Math.PI * 2 + rand(-0.3, 0.3);
    const d = dist * rand(0.75, 1.15);
    void tween(
      520,
      (t) => {
        p.position.set(x + Math.cos(angle) * d * t, y + Math.sin(angle) * d * t * 0.85);
        p.alpha = 1 - t * t;
        p.rotation = t * 1.5;
      },
      ease.outQuad,
      p,
    ).then(() => p.destroy());
  }
}

/** Square pixel confetti bursting out with a little gravity (pops, shells, matches). */
export function pixelBurst(parent: Container, x: number, y: number, opts: BurstOptions = {}): void {
  const { count = 12, dist = 130, colors = partyColors, scale = 8 } = opts;
  for (let i = 0; i < count; i++) {
    const p = new Sprite(Texture.WHITE);
    p.tint = colors[i % colors.length];
    p.width = p.height = scale * pick([0.75, 1, 1.25]);
    p.anchor.set(0.5);
    p.position.set(x, y);
    parent.addChild(p);
    const angle = (i / count) * Math.PI * 2 + rand(-0.2, 0.2);
    const d = dist * rand(0.5, 1);
    void tween(
      rand(400, 650),
      (t) => {
        p.position.set(x + Math.cos(angle) * d * t, y + Math.sin(angle) * d * t + 50 * t * t);
        p.alpha = 1 - t;
      },
      ease.outQuad,
      p,
    ).then(() => p.destroy());
  }
}

/** Confetti raining over the whole visible area (`view` from createGame). */
export function confettiRain(parent: Container, view: Rectangle, count = 40): void {
  for (let i = 0; i < count; i++) {
    const p = new Sprite(Texture.WHITE);
    p.tint = pick(partyColors);
    p.width = p.height = pick([10, 12, 14]);
    p.anchor.set(0.5);
    const x0 = rand(view.x, view.x + view.width);
    const y0 = view.y - 20 - rand(0, 200);
    const fall = rand(500, 900);
    const sway = rand(20, 60);
    p.position.set(x0, y0);
    parent.addChild(p);
    void tween(
      rand(1100, 1700),
      (t) => {
        p.position.set(x0 + Math.sin(t * 8 + i) * sway, y0 + fall * t);
        p.rotation = t * 6;
        p.alpha = t < 0.8 ? 1 : 1 - (t - 0.8) / 0.2;
      },
      ease.linear,
      p,
    ).then(() => p.destroy());
  }
}
