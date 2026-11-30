/** Procedural pixel art for Egg Hatchery: eggs (with cracks and shell halves), nests, hearts, a book. */
import { dark, light, mix, onlyOn, PixelArt } from "@shared/pixel-draw";
import { pick } from "@shared/random";
import { palette } from "@shared/theme";

export const EGG_W = 32;
export const EGG_H = 40;

export type EggPattern = "spots" | "zigzag" | "stripes" | "dots" | "hearts" | "sparkles" | "stars";

export interface EggSpec {
  base: number;
  accent: number;
  pattern: EggPattern;
  /** A special egg (golden or starry) with a rare critter inside. */
  special?: boolean;
}

/** Egg colours hint at the critter inside; special eggs are golden or starry. */
export function eggFor(critterColor: number, special = false): EggSpec {
  if (special)
    return Math.random() < 0.5
      ? { base: 0xffd86b, accent: 0xffffff, pattern: "sparkles", special }
      : { base: 0x7b83d6, accent: palette.lemon, pattern: "stars", special };
  return {
    base: light(critterColor, 0.6),
    accent: critterColor === 0xfaf6f0 ? palette.lavender : dark(critterColor, 0.05),
    pattern: pick(["spots", "zigzag", "stripes", "dots", "hearts"] as const),
  };
}

const eggShape = (a: PixelArt, c: number, mask?: Parameters<PixelArt["ellipse"]>[5]) => {
  a.ellipse(16, 25, 13, 14, c, mask);
  a.ellipse(16, 18, 10.5, 15, c, mask);
};

/** Crack line control points across the egg, left to right. */
const crackPoints: [number, number][] = [];
for (let x = 3, i = 0; x <= 29; x += 3, i++) crackPoints.push([x, i % 2 === 0 ? 19 : 23]);

/** y of the crack line at column x (for splitting the shell). */
function crackY(x: number): number {
  for (let i = 0; i < crackPoints.length - 1; i++) {
    const [x0, y0] = crackPoints[i];
    const [x1, y1] = crackPoints[i + 1];
    if (x >= x0 && x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return 21;
}

/** Egg with `stage` cracks (0–3). */
export function drawEgg(spec: EggSpec, stage = 0): PixelArt {
  const a = new PixelArt(EGG_W, EGG_H);
  const { base, accent } = spec;
  eggShape(a, base);
  a.outline();

  const on = onlyOn(base);
  switch (spec.pattern) {
    case "spots":
      [[10, 14, 2.5], [21, 11, 2], [19, 24, 3], [9, 29, 2], [24, 32, 2.2], [13, 36, 1.6]].forEach(([x, y, r]) => a.circle(x, y, r, accent, on));
      break;
    case "dots":
      for (let y = 8; y < 40; y += 5) for (let x = (y / 5) % 2 ? 4 : 6; x < 30; x += 5) a.rect(x, y, 2, 2, accent, on);
      break;
    case "stripes":
      [12, 26].forEach((y) => a.rect(0, y, EGG_W, 3, accent, on));
      [17, 31].forEach((y) => a.rect(0, y, EGG_W, 1, light(accent, 0.4), on));
      break;
    case "zigzag":
      for (let x = 0; x < EGG_W; x++) {
        const y = 26 + (Math.floor(x / 3) % 2 === 0 ? x % 3 : 2 - (x % 3));
        a.rect(x, y, 1, 3, accent, on);
        a.rect(x, y - 12, 1, 2, light(accent, 0.3), on);
      }
      break;
    case "sparkles":
      for (const [x, y] of [[9, 12], [21, 9], [18, 21], [8, 27], [24, 30], [14, 35]]) a.grid(x - 1, y - 1, [".a.", "aaa", ".a."], { a: accent });
      break;
    case "stars":
      for (const [x, y] of [[10, 13], [21, 10], [19, 23], [8, 29], [24, 32], [14, 36]]) a.grid(x - 2, y - 2, ["..a..", ".aaa.", "aaaaa", ".aaa.", ".a.a."], { a: accent });
      break;
    case "hearts":
      for (const [x, y] of [[9, 13], [20, 19], [10, 28], [22, 31]]) {
        a.circle(x - 1, y, 1.6, accent, on);
        a.circle(x + 2, y, 1.6, accent, on);
        a.poly([[x - 3, y + 0.5], [x + 4, y + 0.5], [x + 0.5, y + 4]], accent, on);
      }
      break;
  }

  // Shading: darker right/bottom rim, glossy highlight top-left.
  const shade = dark(base, 0.12);
  const shadeAccent = dark(accent, 0.12);
  for (let y = 0; y < EGG_H; y++) {
    for (let x = 0; x < EGG_W; x++) {
      const c = a.get(x, y);
      if (c !== base && c !== accent) continue;
      const inShade = (x - 13) ** 2 / 12 ** 2 + (y - 20) ** 2 / 17 ** 2 > 1;
      if (inShade) a.set(x, y, c === base ? shade : shadeAccent);
    }
  }
  a.ellipse(10, 11, 2.5, 4, mix(base, 0xffffff, 0.75), onlyOn(base, accent));
  a.rect(9, 17, 1, 2, mix(base, 0xffffff, 0.75), onlyOn(base, accent));

  // Cracks grow from the right.
  if (stage > 0) {
    const segs = crackPoints.length - 1;
    const n = stage >= 3 ? segs : Math.ceil((segs * stage) / 3.2);
    for (let i = segs - n; i < segs; i++) {
      const [x0, y0] = crackPoints[i];
      const [x1, y1] = crackPoints[i + 1];
      a.line(x0, y0, x1, y1, palette.ink, onlyOn(base, accent, shade, shadeAccent));
    }
    if (stage >= 2) a.line(24, 23, 26, 27, palette.ink, onlyOn(base, accent, shade, shadeAccent));
    if (stage >= 3) a.line(9, 19, 7, 15, palette.ink, onlyOn(base, accent, shade, shadeAccent));
  }
  return a;
}

/** Split a cracked egg into top and bottom shell halves along the crack. */
export function shellHalves(spec: EggSpec): { top: PixelArt; bottom: PixelArt } {
  const egg = drawEgg(spec, 3);
  return {
    top: egg.filter((x, y) => y <= crackY(x)),
    bottom: egg.filter((x, y) => y > crackY(x)),
  };
}

export const NEST_W = 60;
export const NEST_H = 22;
const straw = 0xe9c27f;

/** Back of the nest (behind the egg). */
export function drawNestBack(): PixelArt {
  const a = new PixelArt(NEST_W, NEST_H);
  a.ellipse(30, 9, 27, 7, dark(straw, 0.35));
  a.outline();
  return a;
}

/** Front lip of the nest (in front of the egg's bottom). */
export function drawNestFront(): PixelArt {
  const a = new PixelArt(NEST_W, NEST_H);
  a.ellipse(30, 11, 28.5, 9.5, straw);
  const front = a.filter((_x, y) => y >= 9);
  front.outline();
  // straw strokes
  for (let i = 0; i < 18; i++) {
    const x = 5 + i * 3 + (i % 2);
    const y = 11 + (i % 3);
    front.line(x, y, x + 3, y + 2, dark(straw, 0.18), onlyOn(straw));
  }
  front.rect(0, 10, NEST_W, 1, light(straw, 0.4), onlyOn(straw));
  return front;
}

export const CLOCK_FRAMES = 24;

/**
 * A little clock above a resting nest, 24×24 (plus outline margin). The face
 * fills clockwise with mint as `frac` (0–1) goes round, so it reads without words.
 */
export function drawClock(frac: number): PixelArt {
  const a = new PixelArt(24, 24, 1);
  const c = 12;
  a.circle(c, c, 12, palette.paper);
  const fill = palette.mint;
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      if (a.get(x, y) !== palette.paper) continue;
      const dx = x + 0.5 - c;
      const dy = y + 0.5 - c;
      // Angle from twelve o'clock, clockwise, 0–1.
      const t = (Math.atan2(dx, -dy) / (Math.PI * 2) + 1) % 1;
      if (t < frac) a.set(x, y, fill);
    }
  }
  a.ring(c, c, 12, 1.6, light(palette.lavender, 0.2));
  // Hour ticks at 12, 3, 6 and 9.
  for (const [x, y, w, h] of [[11, 2, 2, 2], [20, 11, 2, 2], [11, 20, 2, 2], [2, 11, 2, 2]]) a.rect(x, y, w, h, dark(palette.lavender, 0.2));
  // Hands: a long one up, a short one right.
  a.rect(11, 5, 2, 7, palette.ink);
  a.rect(11, 11, 6, 2, palette.ink);
  a.outline();
  return a;
}

/** Big arrow for paging, 20×20, pointing right (flip for left). */
export function drawArrow(): PixelArt {
  const a = new PixelArt(20, 20);
  a.poly([[4, 2], [17, 10], [4, 18]], palette.ink);
  return a;
}

/** A sleepy "z" floating up from a brooding critter, 9×9. */
export function drawZ(): PixelArt {
  const a = new PixelArt(9, 9, 1);
  a.rect(1, 1, 7, 2, palette.sky).rect(1, 6, 7, 2, palette.sky);
  a.line(6, 3, 2, 6, palette.sky).line(7, 3, 3, 6, palette.sky);
  a.outline();
  return a;
}
