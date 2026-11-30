/**
 * Procedural pixel art for Penguin Slide: the penguin's sliding body (flippers
 * out, feet kicking), fish to collect, rings stuck in the snow, snow bumps to
 * jump off, sleepy snowdrifts to bump, snowy pines, the pool at the bottom,
 * and the Doll House button icon.
 *
 * The hill is seen from above, a little tilted: the penguin slides down the
 * screen head first. World art is drawn at one pixel size `W` in the game; the
 * penguin (critter head + body) at the critter size.
 */
import { dark, light, mix, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

const ink = palette.ink;
const white = 0xffffff;
const beak = 0xffa64d;
export const SNOW = 0xf4f9ff;
/** Soft outline for snow shapes, so the ground stays gentle. */
const snowEdge = 0xa9c4e6;
const snowShade = 0xdbe8f8;
export const WATER = 0x6cc4f0;

type Pt = [number, number];

// --- The penguin's body, behind the critter head

/** Body canvas; its centre column lines up with the head's (x = 24 on the 48×48 critter). */
export const BODY_W = 58;
export const BODY_H = 40;
/** Where the critter head's centre sits on the body canvas. */
export const HEAD_AT = { x: 29, y: 28 } as const;

/**
 * Seen from above while belly-sliding: a round back, flippers stretched out to
 * the sides (frame 0 low, 1 lifted) and two orange feet at the tail end.
 */
export function drawBody(color: number, frame: 0 | 1): PixelArt {
  const a = new PixelArt(BODY_W, BODY_H, 1);
  const cx = BODY_W / 2;
  // Feet first so the body overlaps them.
  const kick = frame ? 1 : 0;
  a.ellipse(cx - 5, 4 + kick, 3, 3.2, beak).ellipse(cx + 5, 4 + (1 - kick), 3, 3.2, beak);
  // Flippers: long tapering paddles reaching out past the head.
  for (const side of [-1, 1]) {
    const X = (x: number) => cx + side * x;
    const lift = frame ? -4 : 0;
    a.poly([[X(9), 16], [X(27), 25 + lift], [X(27.5), 28 + lift], [X(10), 25]], color);
    a.circle(X(26), 26.5 + lift, 2, color);
  }
  a.ellipse(cx, 19, 13, 14, color);
  a.outline();
  const on = onlyOn(color);
  // A darker stripe down the back and a shine on top.
  a.ellipse(cx, 16, 5, 9, dark(color, 0.12), on);
  a.ellipse(cx - 5, 12, 2.5, 3.5, light(color, 0.35), on);
  a.set(Math.round(cx - 6), 10, light(color, 0.65), on);
  for (const side of [-1, 1]) {
    const X = (x: number) => Math.round(cx + side * x);
    const lift = frame ? -4 : 0;
    a.line(X(13), 21, X(24), 25 + lift, dark(color, 0.18), on);
  }
  // Toes.
  a.set(Math.round(cx - 6), 1 + kick, dark(beak, 0.15)).set(Math.round(cx + 4), 2 - kick, dark(beak, 0.15));
  return a;
}

/** Soft oval shadow under the penguin (shown semi-transparent). */
export function drawShadow(w = 34, h = 12): PixelArt {
  const a = new PixelArt(w, h);
  a.ellipse(w / 2, h / 2, w / 2 - 0.5, h / 2 - 0.5, 0x8aa6cf);
  return a;
}

// --- Things on the hill

export const FISH_COLORS = [palette.sky, palette.pink, palette.lemon, palette.mint, palette.peach] as const;

/** A little fish with a happy face, to collect. */
export function drawFish(color: number = palette.sky): PixelArt {
  const a = new PixelArt(17, 11, 1);
  a.poly([[11, 5.5], [16, 1.5], [16, 9.5]], color);
  a.ellipse(7, 5.5, 6, 4, color);
  a.outline();
  const on = onlyOn(color);
  a.ellipse(7, 7.5, 4, 1.5, light(color, 0.5), on);
  a.line(14, 3, 14, 8, dark(color, 0.2), on);
  a.set(4, 4, ink).set(3, 6, palette.blush, on);
  a.grid(6, 6, ["k.k", ".k."], { k: ink });
  a.set(8, 3, white, on).set(9, 3, white, on);
  return a;
}

/** Ring standing in the snow, facing up the hill; the penguin slides through it. */
export const RING_W = 60;
export const RING_H = 44;
/** Half the width of the hole, in art pixels. */
export const RING_HOLE = 23;
export function drawRing(color: number = palette.lemon): PixelArt {
  const a = new PixelArt(RING_W, RING_H, 1);
  const cx = RING_W / 2;
  const cy = 26;
  const R = 28;
  const r = 22;
  for (let y = 0; y < RING_H - 6; y++)
    for (let x = 0; x < RING_W; x++) {
      const dx = (x + 0.5 - cx) / R;
      const dy = (y + 0.5 - cy) / (R * 0.88);
      const hx = (x + 0.5 - cx) / r;
      const hy = (y + 0.5 - cy) / (r * 0.86);
      if (dx * dx + dy * dy <= 1 && hx * hx + hy * hy > 1) a.set(x, y, color);
    }
  // Little snow heaps where it's stuck in.
  a.ellipse(cx - 24, RING_H - 6, 6, 3.4, SNOW).ellipse(cx + 24, RING_H - 6, 6, 3.4, SNOW);
  a.outline();
  const on = onlyOn(color);
  // Candy stripes and a shine along the top.
  for (let i = 0; i < 9; i++) {
    const ang = Math.PI * (0.98 + i * 0.13);
    const x = cx + Math.cos(ang) * 25;
    const y = cy + Math.sin(ang) * 25 * 0.87;
    a.circle(x, y, 1.6, white, on);
  }
  a.ellipse(cx, cy - 25, 8, 1, light(color, 0.6), on);
  a.ellipse(cx - 24, RING_H - 7, 3, 1, white, onlyOn(SNOW));
  a.ellipse(cx + 24, RING_H - 7, 3, 1, white, onlyOn(SNOW));
  return a;
}

/** Snow bump to jump off: a soft mound with a bright top. */
export const BUMP_W = 40;
export const BUMP_H = 16;
export function drawBump(): PixelArt {
  const a = new PixelArt(BUMP_W, BUMP_H, 1);
  a.ellipse(BUMP_W / 2, BUMP_H / 2 + 1, BUMP_W / 2 - 1, BUMP_H / 2 - 2, SNOW);
  a.outline(snowEdge);
  const on = onlyOn(SNOW);
  a.ellipse(BUMP_W / 2, BUMP_H - 4, BUMP_W / 2 - 4, 2.5, snowShade, on);
  a.ellipse(BUMP_W / 2 - 3, 5, 9, 1.6, white, on);
  // Speed chevrons so it reads as a jump.
  a.grid(BUMP_W / 2 - 3, 7, ["b.....b", ".b...b.", "..b.b..", "...b..."], { b: palette.sky });
  return a;
}

/** A snowdrift friend: a puffy pile with a face. */
export type DriftFace = "sleepy" | "surprised" | "happy";
export const DRIFT_W = 46;
export const DRIFT_H = 28;
export function drawDrift(face: DriftFace, seed = 1): PixelArt {
  const a = new PixelArt(DRIFT_W, DRIFT_H, 1);
  let s = seed || 1;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  a.ellipse(DRIFT_W / 2, DRIFT_H - 8, DRIFT_W / 2 - 1, 7.5, SNOW);
  a.circle(13, 14 + rnd() * 2, 8.5, SNOW).circle(25, 11, 10, SNOW).circle(35, 15 + rnd() * 2, 7.5, SNOW);
  a.outline();
  const on = onlyOn(SNOW);
  a.ellipse(DRIFT_W / 2 + 1, DRIFT_H - 4, DRIFT_W / 2 - 4, 2.6, snowShade, on);
  a.rect(10, 7, 3, 1, white, on).rect(22, 3, 4, 1, white, on).rect(33, 9, 2, 1, white, on);
  for (const [x, y] of [[8, 19], [38, 18], [30, 6]] as Pt[]) a.set(x, y, palette.sky, on);
  const cx = 24;
  const ey = 15;
  const k = { k: ink };
  if (face === "sleepy") {
    a.grid(cx - 7, ey, ["k..k", ".kk."], k).grid(cx + 3, ey, ["k..k", ".kk."], k);
    a.grid(cx - 1, ey + 3, ["kk"], k);
  } else if (face === "surprised") {
    a.grid(cx - 6, ey - 1, [".k.", "kkk", ".k."], k).grid(cx + 3, ey - 1, [".k.", "kkk", ".k."], k);
    a.grid(cx - 1, ey + 3, [".kk.", "k..k", ".kk."], k);
  } else {
    a.grid(cx - 7, ey, [".kk.", "k..k"], k).grid(cx + 3, ey, [".kk.", "k..k"], k);
    a.grid(cx - 2, ey + 3, ["k..k", ".kk."], k);
  }
  a.ellipse(cx - 9, ey + 3.5, 2, 1, palette.blush, on);
  a.ellipse(cx + 9, ey + 3.5, 2, 1, palette.blush, on);
  return a;
}

/** Snowy pine for the sides of the hill. */
export const TREE_W = 28;
export const TREE_H = 42;
export function drawTree(seed = 1): PixelArt {
  const a = new PixelArt(TREE_W, TREE_H, 1);
  const green = mix(0x6fc28f, palette.mint, (seed % 3) * 0.2);
  const cx = TREE_W / 2;
  a.rect(cx - 2, 34, 4, 6, 0xa86b4c);
  const tiers: [number, number, number][] = [
    [4, 13, 6],
    [11, 17, 9],
    [19, 21, 12],
  ];
  for (const [top, h, w] of tiers) a.poly([[cx, top - 4], [cx + w + 0.5, top + h - 4], [cx - w - 0.5, top + h - 4]], green);
  a.ellipse(cx, TREE_H - 3, 10, 2.5, SNOW);
  a.outline();
  const on = onlyOn(green);
  for (const [top, h, w] of tiers) {
    // Snow lying on each tier, and a darker side.
    a.poly([[cx, top - 4], [cx + w * 0.6, top + h * 0.45 - 4], [cx, top + h * 0.3 - 4], [cx - w * 0.6, top + h * 0.45 - 4]], white, on);
    a.poly([[cx + 1, top + h * 0.5 - 4], [cx + w, top + h - 4], [cx + 1, top + h - 4]], dark(green, 0.15), on);
  }
  return a;
}

/** Tiling snowy ground with faint sparkles. */
export const TILE = 48;
export function drawSnowTile(): PixelArt {
  const a = new PixelArt(TILE, TILE);
  a.rect(0, 0, TILE, TILE, SNOW);
  const dots: Pt[] = [[5, 7], [19, 3], [33, 11], [42, 26], [11, 30], [27, 39], [38, 44], [3, 43], [23, 22]];
  for (const [x, y] of dots) a.rect(x, y, 2, 1, snowShade);
  for (const [x, y] of [[14, 15], [37, 34]] as Pt[]) {
    a.set(x, y - 1, palette.sky).set(x - 1, y, palette.sky).set(x + 1, y, palette.sky).set(x, y + 1, palette.sky).set(x, y, white);
  }
  return a;
}

/** The pool at the bottom of the hill: a snowy rim, water and floating ice. */
export const POOL_W = 110;
export const POOL_H = 50;
export function drawPool(): PixelArt {
  const a = new PixelArt(POOL_W, POOL_H, 1);
  const cx = POOL_W / 2;
  const cy = POOL_H / 2;
  a.ellipse(cx, cy, cx - 1, cy - 1, SNOW);
  a.outline(snowEdge);
  a.ellipse(cx, cy + 1, cx - 7, cy - 6, WATER);
  const w = new PixelArt(POOL_W, POOL_H, 1);
  w.ellipse(cx, cy + 1, cx - 7, cy - 6, WATER);
  w.outline();
  a.stamp(w);
  const on = onlyOn(WATER);
  a.ellipse(cx, cy + 4, cx - 12, cy - 11, dark(WATER, 0.1), on);
  a.ellipse(cx, cy + 7, cx - 22, cy - 16, dark(WATER, 0.2), on);
  // Ripples and little ice floes.
  for (const [x, y, l] of [[22, 16, 8], [70, 13, 10], [38, 34, 7], [80, 32, 9]] as [number, number, number][]) a.rect(x, y, l, 1, light(WATER, 0.55), on);
  for (const [x, y, rx] of [[18, 26, 5], [92, 22, 4]] as [number, number, number][]) {
    const f = new PixelArt(POOL_W, POOL_H, 1);
    f.ellipse(x, y, rx, rx * 0.55, white);
    f.outline(snowEdge);
    a.stamp(f);
  }
  a.rect(cx - 30, 3, 12, 1, white, onlyOn(SNOW)).rect(cx + 14, 2, 8, 1, white, onlyOn(SNOW));
  return a;
}

/** Water ring in front of the penguin once it's bobbing in the pool. */
export function drawRipple(): PixelArt {
  const a = new PixelArt(54, 14, 1);
  const deep = dark(WATER, 0.2);
  a.ellipse(27, 7, 26, 6, deep);
  a.outline(light(WATER, 0.5));
  const on = onlyOn(deep);
  a.ellipse(27, 7, 23, 4.5, dark(WATER, 0.08), on).ellipse(27, 7, 19, 3.2, deep, on);
  a.rect(6, 6, 6, 1, white, on).rect(40, 5, 8, 1, white, on).rect(24, 11, 5, 1, light(WATER, 0.5), on);
  return a;
}

/** A splash drop. */
export function drawDrop(): PixelArt {
  const a = new PixelArt(7, 9, 1);
  a.poly([[3.5, 0], [6, 5], [1, 5]], light(WATER, 0.2));
  a.circle(3.5, 5.2, 2.5, light(WATER, 0.2));
  a.outline();
  a.set(2, 5, white);
  return a;
}

/** A small puff of snow. */
export function drawPuff(): PixelArt {
  const a = new PixelArt(12, 9, 1);
  a.circle(4, 5, 3, white).circle(7.5, 4, 3.4, white).circle(8, 6, 2.5, white);
  a.outline(snowEdge);
  a.rect(5, 3, 2, 1, SNOW);
  return a;
}

// --- HUD and hints

/** Finger with arrows to each side: "drag to steer". */
export function drawDragHand(): PixelArt {
  const a = new PixelArt(30, 20, 1);
  const h = new PixelArt(30, 20, 1);
  const o = 7;
  h.roundRect(o + 5, 0, 4, 11, 2, white);
  h.roundRect(o + 2, 8, 12, 11, 3, white);
  h.rect(o + 9, 6, 3, 5, white);
  h.rect(o + 12, 7, 2, 4, white);
  h.outline();
  h.line(o + 9, 9, o + 9, 11, light(ink, 0.6)).line(o + 12, 9, o + 12, 11, light(ink, 0.6));
  const ar = new PixelArt(30, 20, 1);
  ar.poly([[0, 5], [5, 1], [5, 9]], palette.pink).poly([[29, 5], [24, 1], [24, 9]], palette.pink);
  ar.outline();
  a.stamp(ar).stamp(h);
  return a;
}

/** Arrow button icon for "slide again". */
export function drawAgainIcon(): PixelArt {
  const a = new PixelArt(18, 16, 1);
  a.poly([[0, 5], [9, 5], [9, 0], [18, 8], [9, 16], [9, 11], [0, 11]], palette.mint);
  a.outline();
  a.rect(1, 6, 7, 1, light(palette.mint, 0.5), onlyOn(palette.mint));
  return a;
}

/** Tiny pool, the end flag on the progress track. */
export function drawPoolIcon(): PixelArt {
  const a = new PixelArt(22, 12, 1);
  a.ellipse(11, 6, 10, 5, SNOW);
  a.outline(snowEdge);
  const w = new PixelArt(22, 12, 1);
  w.ellipse(11, 6.5, 7.5, 3, WATER);
  w.outline();
  a.stamp(w);
  a.rect(7, 6, 4, 1, light(WATER, 0.55), onlyOn(WATER));
  return a;
}

/**
 * The Doll House button that opens Penguin Slide: a little penguin
 * belly-sliding down a snowy slope with speed lines behind it.
 */
export function drawPenguinSlideIcon(): PixelArt {
  const a = new PixelArt(20, 18, 1);
  const body = 0x4a4f7a;
  // Snowy slope.
  a.poly([[0, 9], [19, 16], [19, 17], [0, 17]], SNOW);
  a.outline(snowEdge);
  const p = new PixelArt(20, 18, 1);
  // Body lying down the slope, head first (to the right).
  p.poly([[3, 6], [12, 8.5], [11, 12.5], [2, 10]], body);
  p.circle(13, 10, 3.6, body);
  p.poly([[16, 10], [19, 11.5], [16, 12]], beak);
  p.ellipse(2, 7, 1.6, 1.2, beak);
  p.outline();
  const on = onlyOn(body);
  p.poly([[4, 9.5], [11, 11.5], [10, 12.5], [3, 10.5]], white, on);
  p.ellipse(13.5, 11, 2.2, 1.6, white, on);
  p.set(14, 10, ink).set(13, 11, palette.blush, onlyOn(white));
  p.line(5, 7, 9, 9, light(body, 0.3), on);
  a.stamp(p);
  // Speed lines.
  a.rect(0, 2, 3, 1, palette.sky).rect(1, 4, 2, 1, palette.sky);
  return a;
}
