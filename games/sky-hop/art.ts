/**
 * Procedural pixel art for Sky Hop: flapping wings for the flyer, sleepy
 * clouds to bump, rings, stars, the floating island at the end of a flight,
 * and the wings icon for the Doll House button.
 *
 * World art (clouds, rings, stars, island) is drawn at one pixel size `W` in
 * the game; critters and their wings at the critter size.
 */
import type { CritterLook } from "@shared/critter";
import { dark, light, mix, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

const ink = palette.ink;
const white = 0xffffff;
const horn = 0xfff0c0;

// --- Wings

export type WingKind = "feather" | "dragon";

export interface WingStyle {
  kind: WingKind;
  color: number;
}

/** Wings that match the critter: dragon wings, owl feathers, or the white wings accessory. */
export function wingStyle(look: CritterLook): WingStyle {
  if (look.accessory === "wings") return { kind: "feather", color: white };
  if (look.species === "dragon") return { kind: "dragon", color: look.color };
  return { kind: "feather", color: look.color };
}

/** Wing angles for the flap frames, tip up to tip down (radians, + is up). */
export const WING_FRAMES = [0.75, 0.35, -0.05, -0.45] as const;

/** Wing canvas size and where the shoulder (pivot) sits in it, in art pixels. */
export const WING_W = 26;
export const WING_H = 44;
export const WING_PIVOT = { x: 23, y: 22 } as const;
/** Where the left shoulder sits on the 48×48 critter, in critter art pixels. */
export const SHOULDER = { x: 13, y: 29 } as const;

type Pt = [number, number];

/** Rotate pivot-relative points by `ang` (+ lifts a left wing's tip) and move them onto the canvas. */
const place = (pts: Pt[], ang: number, scale = 1): Pt[] => {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return pts.map(([x, y]) => [WING_PIVOT.x + (x * c - y * s) * scale, WING_PIVOT.y + (x * s + y * c) * scale] as Pt);
};

/**
 * The left wing at angle `ang`, drawn fresh for each frame so it stays
 * pixel-crisp instead of rotating a sprite. Mirror it for the right wing.
 */
export function drawWing(style: WingStyle, ang: number): PixelArt {
  const a = new PixelArt(WING_W, WING_H, 1);
  if (style.kind === "feather") {
    const c = style.color;
    // The wings accessory's shape, a bit bigger: a long leading edge and
    // round feather tips along the bottom.
    const S = 1.3;
    a.poly(place([[1, -5], [-11, -13], [-13, -5], [-11, 3], [1, 7]], ang, S), c);
    for (const [x, y] of [[-10, 3], [-6, 5.5], [-2, 7]] as Pt[]) {
      const [px, py] = place([[x, y]], ang, S)[0];
      a.circle(px, py, 2.6, c);
    }
    a.outline();
    const vein = c === white ? light(palette.sky, 0.3) : dark(c, 0.25);
    const on = onlyOn(c);
    for (const [[x0, y0], [x1, y1]] of [
      [[-10, -8], [-2, -3]],
      [[-10, -2], [-2, 1]],
      [[-8, 3], [-2, 4]],
    ] as [Pt, Pt][]) {
      const [p, q] = place([[x0, y0], [x1, y1]], ang, S);
      a.line(p[0], p[1], q[0], q[1], vein, on);
    }
    const [hx, hy] = place([[-9, -9]], ang, S)[0];
    a.set(Math.round(hx), Math.round(hy), light(c, 0.7), on);
  } else {
    // Bat-like dragon wing: a horn-coloured arm out to the tip and a
    // scalloped membrane between the finger spars.
    const m = dark(style.color, 0.25);
    const S = 1.25;
    const tip: Pt = [-14, -12];
    a.poly(place([[1, -4], tip, [-15, -2], [-11, 0], [-10, 5], [-6, 4], [-3, 8], [1, 5]], ang, S), m);
    a.outline();
    const on = onlyOn(m);
    const [sh, t] = place([[0, -3], tip], ang, S);
    a.line(sh[0], sh[1], t[0], t[1], horn);
    for (const f of [[-14, -2], [-10, 4], [-4, 7]] as Pt[]) {
      const [p, q] = place([[-12, -10], f], ang, S);
      a.line(p[0], p[1], q[0], q[1], dark(m, 0.25), on);
    }
    const [hx, hy] = place([[-6, -4]], ang, S)[0];
    a.circle(hx, hy, 1.4, light(m, 0.35), on);
  }
  return a;
}

/** The look without its own (static) wings accessory, since the flyer gets flapping ones. */
export const flightLook = (look: CritterLook): CritterLook => (look.accessory === "wings" ? { ...look, accessory: "none" } : look);

// --- World

/** A fluffy cloud from overlapping puffs. Sleepy ones get a face (they're the ones you bump). */
export type CloudFace = "none" | "sleepy" | "surprised" | "happy";

export function drawCloud(w: number, h: number, seed: number, face: CloudFace = "none", tint = white): PixelArt {
  const a = new PixelArt(w, h, 1);
  let s = seed || 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const base = h * 0.62;
  a.ellipse(w / 2, base, w / 2 - 0.5, h * 0.36, tint);
  const bumps = Math.max(3, Math.round(w / 12));
  for (let i = 0; i < bumps; i++) {
    const t = (i + 0.5) / bumps;
    const x = w * (0.16 + t * 0.68);
    const mid = 1 - Math.abs(t - 0.5) * 1.6;
    const r = h * (0.24 + mid * 0.2 + rnd() * 0.08);
    a.circle(x, Math.max(r, base - r * 0.55), r, tint);
  }
  a.outline(face === "none" ? light(palette.sky, 0.1) : ink);
  const shade = mix(tint, palette.lavender, 0.35);
  a.ellipse(w / 2 + 1, h - 3, w / 2 - 3, 2.6, shade, onlyOn(tint));
  for (let i = 0; i < bumps; i++) {
    const t = (i + 0.5) / bumps;
    const x = w * (0.16 + t * 0.68);
    a.rect(Math.round(x - 2), Math.round(h * 0.25 + (i % 2)), 2, 1, light(palette.sky, 0.85), onlyOn(tint));
  }
  if (face !== "none") {
    const cx = Math.round(w / 2);
    const ey = Math.round(h * 0.55);
    const k = { k: ink, p: palette.pinkDark };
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
    a.ellipse(cx - 9, ey + 3.5, 2, 1, palette.blush, onlyOn(tint, shade));
    a.ellipse(cx + 9, ey + 3.5, 2, 1, palette.blush, onlyOn(tint, shade));
  }
  return a;
}

/** Ring seen from the side; drawn in two halves so the flyer passes through it. */
export const RING_W = 16;
export const RING_H = 62;
export function drawRing(half: "back" | "front", color: number = palette.lemon): PixelArt {
  const a = new PixelArt(RING_W, RING_H, 1);
  const cx = RING_W / 2;
  const cy = RING_H / 2;
  const keep = (x: number) => (half === "back" ? x < cx : x >= cx);
  for (let y = 0; y < RING_H; y++)
    for (let x = 0; x < RING_W; x++) {
      const dx = (x + 0.5 - cx) / (RING_W / 2);
      const dy = (y + 0.5 - cy) / (RING_H / 2);
      const hx = (x + 0.5 - cx) / (RING_W / 2 - 4);
      const hy = (y + 0.5 - cy) / (RING_H / 2 - 4);
      if (dx * dx + dy * dy <= 1 && hx * hx + hy * hy > 1 && keep(x)) a.set(x, y, half === "back" ? dark(color, 0.18) : color);
    }
  a.outline();
  if (half === "front") {
    for (let y = 8; y < RING_H - 8; y += 9) a.set(RING_W - 3, y, white, onlyOn(color));
    a.rect(cx + 1, 3, 2, 1, white, onlyOn(color));
  }
  return a;
}

/** Little star with a face, to collect. */
export function drawStar(color: number = palette.lemon): PixelArt {
  const a = new PixelArt(15, 15, 1);
  const pts: Pt[] = [];
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 3.4 : 7.6;
    pts.push([7.5 + Math.cos(ang) * r, 8 + Math.sin(ang) * r]);
  }
  a.poly(pts, color);
  a.outline();
  a.set(5, 7, ink).set(9, 7, ink);
  a.grid(6, 9, ["k.k", ".k."], { k: ink });
  a.set(4, 9, palette.blush).set(10, 9, palette.blush);
  a.rect(6, 3, 1, 2, white, onlyOn(color));
  return a;
}

/** Floating island at the end of a flight: grass, flowers, a heart flag and a little nest to land in. */
export const ISLAND_W = 76;
export const ISLAND_H = 58;
/** Where the flyer lands, in island art pixels. */
export const ISLAND_LAND = { x: 40, y: 24 } as const;
export function drawIsland(flower: number = palette.pink): PixelArt {
  const a = new PixelArt(ISLAND_W, ISLAND_H, 1);
  const grass = 0x8fdc8a;
  const soil = 0xd9b08c;
  // Rocky underside tapering to a point, then the grassy top.
  a.poly([[4, 30], [72, 30], [62, 42], [50, 50], [40, 57], [30, 50], [16, 42]], soil);
  a.ellipse(38, 30, 34, 7, grass);
  a.outline();
  const on = onlyOn(soil);
  a.poly([[8, 36], [68, 36], [60, 42], [16, 42]], dark(soil, 0.12), on);
  a.poly([[22, 46], [56, 46], [44, 53], [36, 53]], dark(soil, 0.22), on);
  for (const [x, y] of [[20, 39], [48, 44], [34, 49]] as Pt[]) a.rect(x, y, 3, 1, light(soil, 0.35), on);
  a.ellipse(38, 32, 33, 4, dark(grass, 0.12), onlyOn(grass));
  a.ellipse(36, 28.5, 30, 3, light(grass, 0.3), onlyOn(grass));
  // Little grass drips over the edge.
  for (const x of [10, 22, 31, 52, 63]) a.rect(x, 36, 2, 2 + (x % 3), grass, on);

  // Flag on a pole, at the left.
  const fl = new PixelArt(ISLAND_W, ISLAND_H, 1);
  fl.rect(14, 4, 2, 26, 0xa86b4c);
  fl.poly([[16, 4], [28, 8], [16, 13]], palette.pink);
  fl.outline();
  fl.grid(18, 7, ["p.p", "ppp", ".p."], { p: white });
  a.stamp(fl);

  // Nest in the middle where the flyer lands.
  const ne = new PixelArt(ISLAND_W, ISLAND_H, 1);
  ne.ellipse(ISLAND_LAND.x, 29, 13, 4.5, 0xc98f5e);
  ne.outline();
  for (let x = ISLAND_LAND.x - 11; x < ISLAND_LAND.x + 11; x += 3) ne.line(x, 27, x + 2, 31, dark(0xc98f5e, 0.2), onlyOn(0xc98f5e));
  ne.rect(ISLAND_LAND.x - 9, 26, 18, 1, light(0xc98f5e, 0.3), onlyOn(0xc98f5e));
  a.stamp(ne);

  // Flowers on the right.
  for (const [x, y] of [[58, 26], [65, 29], [52, 30]] as Pt[]) {
    const f = new PixelArt(ISLAND_W, ISLAND_H, 1);
    f.rect(x, y, 1, 4, dark(grass, 0.3));
    f.circle(x - 1.5, y - 1, 1.6, flower).circle(x + 2.5, y - 1, 1.6, flower).circle(x + 0.5, y - 3, 1.6, flower).circle(x + 0.5, y + 1, 1.6, flower);
    f.outline();
    f.set(x, y - 1, palette.lemon);
    a.stamp(f);
  }
  return a;
}

/** A soft sea of clouds along the bottom, tiling left to right. */
export const SEA_W = 64;
export function drawCloudSea(tint = white): PixelArt {
  const a = new PixelArt(SEA_W, 30);
  a.rect(0, 14, SEA_W, 16, tint);
  for (const [x, y, r] of [[0, 14, 9], [14, 10, 10], [30, 13, 8], [44, 9, 11], [58, 13, 8], [64, 14, 9]] as [number, number, number][]) a.circle(x, y, r, tint);
  const edge = light(palette.sky, 0.25);
  for (let x = 0; x < SEA_W; x++) {
    let y = 0;
    while (y < 30 && a.get(x, y) === -1) y++;
    if (y < 30) a.set(x, y, edge);
  }
  return a;
}

// --- HUD and hints

/** Finger tapping, for the "tap to flap" hint. */
export function drawTapHand(): PixelArt {
  const a = new PixelArt(16, 20, 1);
  a.roundRect(5, 0, 4, 11, 2, white);
  a.roundRect(2, 8, 12, 11, 3, white);
  a.rect(9, 6, 3, 5, white);
  a.rect(12, 7, 2, 4, white);
  a.outline();
  a.line(9, 9, 9, 11, light(ink, 0.6)).line(12, 9, 12, 11, light(ink, 0.6));
  a.rect(6, 1, 1, 2, light(palette.sky, 0.6), onlyOn(white));
  return a;
}

/** Arrow button icon for "fly again". */
export function drawAgainIcon(): PixelArt {
  const a = new PixelArt(18, 16, 1);
  a.poly([[0, 5], [9, 5], [9, 0], [18, 8], [9, 16], [9, 11], [0, 11]], palette.mint);
  a.outline();
  a.rect(1, 6, 7, 1, light(palette.mint, 0.5), onlyOn(palette.mint));
  return a;
}

/** A small pair of white wings: the Doll House button that opens Sky Hop. */
export function drawWingsIcon(): PixelArt {
  const a = new PixelArt(30, 18, 1);
  for (const side of [-1, 1]) {
    const X = (x: number) => 15 + side * (x - 15);
    a.poly([[X(14), 6], [X(2), 0], [X(0), 6], [X(3), 13], [X(14), 15]].map(([x, y]) => [x, y] as Pt), white);
    a.circle(X(4), 13, 2, white).circle(X(8), 15, 2, white);
  }
  a.outline();
  for (const side of [-1, 1]) {
    const X = (x: number) => 15 + side * (x - 15);
    a.line(X(3), 5, X(10), 8, light(palette.sky, 0.3), onlyOn(white));
    a.line(X(4), 10, X(10), 12, light(palette.sky, 0.3), onlyOn(white));
  }
  return a;
}
