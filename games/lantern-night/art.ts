/**
 * Procedural pixel art for Lantern Night: sleepy paper lanterns that wake up
 * smiling when lit, night trees to hang them from, string posts, the pond with
 * its floating lanterns, hills, the moon, fireflies and the Doll House icon.
 *
 * Everything in the garden is drawn at one pixel size `W` in the game; the
 * dragon at the critter size.
 */
import { dark, light, mix, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

const ink = palette.ink;
const wood = 0x7a4b3a;
const tassel = 0xe0628f;
/** Warm candle light inside a lit lantern. */
export const CANDLE = 0xfff3c4;

/** Paper colours for the lanterns. */
export const LANTERN_COLORS = [palette.pink, palette.peach, palette.lemon, palette.mint, palette.sky, palette.lavender] as const;

/** Paper of a lantern that is still asleep: dusky, but easy to spot. */
const sleepy = (c: number) => mix(c, 0x9a92b8, 0.45);

/** The face: closed sleepy eyes when unlit, open happy eyes and blush when lit. */
function face(a: PixelArt, cx: number, eyeY: number, paper: number, lit: boolean) {
  const on = onlyOn(paper, light(paper, 0.55), CANDLE);
  if (lit) {
    for (const x of [cx - 3, cx + 3]) {
      a.rect(x, eyeY - 1, 1, 2, ink, on);
    }
    a.dots([[cx - 1, eyeY + 2], [cx, eyeY + 3], [cx + 1, eyeY + 2]], ink, on);
    a.dots([[cx - 4, eyeY + 2], [cx + 4, eyeY + 2]], palette.pinkDark, on);
  } else {
    for (const x of [cx - 3, cx + 3]) a.dots([[x - 1, eyeY], [x, eyeY + 1], [x + 1, eyeY]], dark(paper, 0.5), on);
    a.dots([[cx, eyeY + 3]], dark(paper, 0.5), on);
  }
}

/** Round lantern canvas (margin included) and where its centre sits from the top. */
export const LANTERN_W = 18;
export const LANTERN_H = 24;
export const LANTERN_MID = 12;

/** A round paper lantern that hangs from its top hook (pixel (8, 0) of the area). */
export function drawLantern(color: number, lit: boolean): PixelArt {
  const a = new PixelArt(16, 22, 1);
  const paper = lit ? light(color, 0.15) : sleepy(color);
  a.line(8, 0, 8, 1, ink);
  a.rect(5, 2, 7, 2, wood);
  a.ellipse(8.5, 11, 7.5, 7, paper);
  a.rect(5, 17, 7, 2, wood);
  a.line(8, 19, 8, 21, tassel);
  a.outline();
  const on = onlyOn(paper);
  if (lit) {
    a.ellipse(8.5, 11, 5, 5, light(paper, 0.55), on);
    a.ellipse(8.5, 11, 2.5, 2.5, CANDLE, onlyOn(light(paper, 0.55)));
  }
  // Paper ribs.
  const rib = lit ? light(color, 0.05) : dark(paper, 0.18);
  for (const x of [3, 14]) a.line(x, 7, x, 15, rib, onlyOn(paper, light(paper, 0.55)));
  a.line(5, 5, 12, 5, rib, on);
  a.line(5, 16, 12, 16, rib, on);
  face(a, 8, 10, paper, lit);
  // A glint on the paper.
  a.dots([[5, 7], [4, 8]], lit ? 0xffffff : light(paper, 0.35), onlyOn(paper, light(paper, 0.55)));
  return a;
}

/** Floating lantern canvas (margin included) and the waterline from the top. */
export const FLOAT_W = 23;
export const FLOAT_H = 20;
export const FLOAT_WATER = 16;

/** A little square lantern sitting on a lily pad on the pond. */
export function drawFloatLantern(color: number, lit: boolean): PixelArt {
  const a = new PixelArt(21, 18, 1);
  const paper = lit ? light(color, 0.15) : sleepy(color);
  const pad = 0x4f9a6e;
  a.ellipse(10.5, 15, 10.5, 3, pad);
  a.roundRect(4, 3, 13, 11, 2, paper);
  a.rect(5, 1, 11, 2, wood);
  a.outline();
  const on = onlyOn(paper);
  if (lit) {
    a.ellipse(10.5, 8.5, 4.5, 4, light(paper, 0.55), on);
    a.ellipse(10.5, 8.5, 2, 2, CANDLE, onlyOn(light(paper, 0.55)));
  }
  const rib = lit ? light(color, 0.05) : dark(paper, 0.18);
  for (const x of [6, 14]) a.line(x, 4, x, 12, rib, onlyOn(paper, light(paper, 0.55)));
  face(a, 10, 7, paper, lit);
  // Lily pad: a notch and a vein.
  a.line(16, 14, 19, 15, light(pad, 0.3), onlyOn(pad));
  a.line(2, 15, 5, 16, dark(pad, 0.2), onlyOn(pad));
  return a;
}

/** A lit floating lantern without its lily pad, to show upside down in the pond. */
export function drawFloatReflection(color: number): PixelArt {
  return drawFloatLantern(color, true).filter((_x, y) => y < 13);
}

// --- Garden

/** Tree area size in art pixels, and where lanterns hang from its branch tips. */
export const TREE_W = 46;
export const TREE_H = 60;
export const TREE_HANGS: readonly [number, number][] = [
  [5, 37],
  [40, 37],
];

/** A round night tree with two branches reaching out for lanterns. */
export function drawTree(leaf: number, seed: number): PixelArt {
  const a = new PixelArt(TREE_W, TREE_H, 1);
  const bark = 0x6b4a3e;
  // Branches first so the canopy overlaps their roots.
  a.poly([[22, 40], [4, 35], [4, 38], [22, 44]], bark);
  a.poly([[24, 40], [41, 35], [41, 38], [24, 44]], bark);
  a.poly([[19, 60], [20, 30], [26, 30], [27, 60]], bark);
  a.rect(17, 57, 12, 3, bark);
  a.circle(23, 18, 15, leaf);
  a.circle(11, 25, 9, leaf);
  a.circle(35, 25, 9, leaf);
  a.circle(16, 9, 8, leaf);
  a.circle(30, 9, 8, leaf);
  a.outline();
  const on = onlyOn(leaf);
  const hi = light(leaf, 0.22);
  a.circle(18, 10, 4, hi, on).circle(30, 7, 3, hi, on).circle(9, 22, 3, hi, on);
  // Dots of tiny blossoms or leaves, a little different on every tree.
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const dot = leaf === TREE_LEAVES[1] ? light(palette.pink, 0.2) : light(leaf, 0.4);
  for (let i = 0; i < 12; i++) a.set(Math.floor(4 + rnd() * 38), Math.floor(3 + rnd() * 28), dot, on);
  a.line(23, 32, 23, 56, dark(bark, 0.2), onlyOn(bark));
  return a;
}
export const TREE_LEAVES = [0x3f7a66, 0x7a5a8c, 0x4d6f8f] as const;

/** Post holding one end of the lantern string; the string ties on at its top. */
export const POST_H = 46;
export function drawPost(): PixelArt {
  const a = new PixelArt(6, POST_H, 1);
  a.rect(1, 4, 4, POST_H - 4, wood);
  a.circle(3, 3, 3, light(wood, 0.15));
  a.outline();
  a.line(2, 6, 2, POST_H - 2, light(wood, 0.2), onlyOn(wood));
  a.set(2, 2, light(wood, 0.5));
  return a;
}

/** Shepherd's hook on the lawn; a lantern hangs from the end of its arm. */
export const HOOK_W = 14;
export const HOOK_H = 42;
export const HOOK_HANG = { x: 11, y: 5 } as const;
export function drawHook(): PixelArt {
  const a = new PixelArt(HOOK_W, HOOK_H, 1);
  a.rect(1, 3, 3, HOOK_H - 3, wood);
  a.rect(1, 1, 11, 2, wood);
  a.circle(2.5, 2.5, 2.5, wood);
  a.rect(0, HOOK_H - 2, 5, 2, wood);
  a.outline();
  a.line(11, 3, 11, 4, ink);
  a.line(2, 5, 2, HOOK_H - 3, light(wood, 0.2), onlyOn(wood));
  a.line(3, 1, 10, 1, light(wood, 0.2), onlyOn(wood));
  return a;
}

/** The pond: dark water ringed with round stones, a few reeds at one end. */
export function drawPond(w: number, h: number): PixelArt {
  const a = new PixelArt(w, h + 8, 1);
  const water = 0x35558a;
  const stone = 0x8c8aa6;
  const cx = w / 2;
  const cy = 8 + h / 2;
  for (let i = 0; i < 22; i++) {
    const ang = (i / 22) * Math.PI * 2;
    a.circle(cx + Math.cos(ang) * (w / 2 - 3), cy + Math.sin(ang) * (h / 2 - 2), i % 3 ? 3 : 2.5, i % 2 ? stone : light(stone, 0.15));
  }
  a.ellipse(cx, cy, w / 2 - 4, h / 2 - 3.5, water);
  // Reeds with cattails at the right end.
  const reed = 0x4f8a5e;
  for (const [x, top] of [[w - 12, 0], [w - 9, 3], [w - 15, 4]] as [number, number][]) {
    a.rect(x, top + 3, 1, cy - top - 3, reed);
    a.roundRect(x - 1, top, 3, 5, 1, 0x8a5a44);
  }
  a.outline();
  const on = onlyOn(water);
  a.ellipse(cx, cy + 1, w / 2 - 8, h / 2 - 7, dark(water, 0.12), on);
  for (const [x, y, l] of [[0.3, 0.35, 6], [0.62, 0.62, 8], [0.45, 0.8, 4]]) {
    a.line(Math.round(w * x), Math.round(8 + h * y), Math.round(w * x + l), Math.round(8 + h * y), light(water, 0.3), onlyOn(water, dark(water, 0.12)));
  }
  return a;
}
/** Water colours, for the pond's reflection mask and shimmer. */
export const POND_TOP = 8;

/** Rolling hills along the horizon, `w` art pixels wide. */
export function drawHills(w: number, seed: number): PixelArt {
  const h = 26;
  const a = new PixelArt(w, h);
  const far = 0x3b3a6e;
  const near = 0x34565a;
  for (let x = 0; x < w; x++) {
    const y1 = 8 + Math.sin((x + seed) / 13) * 4 + Math.sin((x + seed * 3) / 5.3) * 1.5;
    a.rect(x, Math.round(y1), 1, h, far);
    const y2 = 15 + Math.sin((x + seed * 2) / 9) * 3;
    a.rect(x, Math.round(y2), 1, h, near);
  }
  return a;
}

/** Grass tuft for the lawn. */
export function drawTuft(color = 0x4f8a5e): PixelArt {
  const a = new PixelArt(7, 5);
  a.dots([[1, 2], [1, 3], [3, 0], [3, 1], [3, 2], [3, 3], [5, 1], [5, 2], [5, 3], [2, 4], [3, 4], [4, 4], [0, 4], [6, 4], [1, 4], [5, 4]], color);
  a.dots([[3, 0], [5, 1]], light(color, 0.3));
  return a;
}

/** A tiny closed night flower. */
export function drawFlower(color: number): PixelArt {
  const a = new PixelArt(5, 7, 1);
  a.rect(2, 3, 1, 4, 0x4f8a5e);
  a.circle(2.5, 2, 2, color);
  a.outline();
  a.set(2, 1, light(color, 0.5));
  return a;
}

/** The round moon with a sleepy smile. */
export function drawMoon(): PixelArt {
  const a = new PixelArt(22, 22, 1);
  const moon = 0xfff1b8;
  a.circle(11, 11, 11, moon);
  a.outline();
  const on = onlyOn(moon);
  a.circle(6, 7, 2, dark(moon, 0.08), on).circle(16, 15, 1.5, dark(moon, 0.08), on).circle(15, 5, 1, dark(moon, 0.08), on);
  for (const x of [7, 15]) a.dots([[x - 1, 11], [x, 12], [x + 1, 11]], ink, on);
  a.dots([[10, 14], [11, 15], [12, 14]], ink, on);
  a.dots([[4, 14], [5, 14], [17, 14], [18, 14]], palette.blush, on);
  return a;
}

/** Twinkly star (3×3 plus). */
export function drawStar(): PixelArt {
  const a = new PixelArt(3, 3);
  a.dots([[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]], 0xfff6d0);
  a.set(1, 1, 0xffffff);
  return a;
}

/** A firefly: a glowing dot with little wings. */
export function drawFirefly(): PixelArt {
  const a = new PixelArt(5, 4);
  a.dots([[0, 0], [4, 0]], 0xd8e6ff);
  a.dots([[1, 1], [3, 1]], 0xd8e6ff);
  a.rect(2, 1, 1, 3, 0xeaff8a);
  a.set(2, 2, 0xfdffd0);
  return a;
}

/**
 * Stepped round glow, `r` art pixels across its radius, white with alpha
 * falling off in a few hard rings (tint it; draw it additive).
 */
export function glowCanvas(r: number, steps = 4): HTMLCanvasElement {
  const size = r * 2;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - r, y + 0.5 - r) / r;
      if (d >= 1) continue;
      const k = Math.ceil((1 - d) * steps) / steps;
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(255 * k * k);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** A lit lantern with a spark: the Doll House button that opens Lantern Night. */
export function drawLanternNightIcon(): PixelArt {
  const a = new PixelArt(18, 22, 1);
  a.stamp(drawLantern(palette.peach, true), 0, 0);
  a.dots([[16, 1], [15, 2], [16, 2], [17, 2], [16, 3]], palette.pinkDark);
  a.set(16, 2, 0xffffff);
  return a;
}
