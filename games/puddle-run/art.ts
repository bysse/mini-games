/**
 * Procedural pixel art for Puddle Run: the garden in four seasons (sky,
 * hills, trees, fence, path, grass) as seamless strips for parallax, and the
 * things on the path: puddles, snails, mushrooms, berries, the critter's house.
 */
import type { Season } from "@shared/season";
import { dark, light, mix, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

const white = 0xffffff;
const cream = 0xfff1e0;

/** Seeded so a strip looks the same every time it's drawn. */
export function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 2 ** 32;
}

export type BerryKind = "strawberry" | "raspberry" | "blueberry" | "lingon";
export type Weather = "petals" | "butterflies" | "leaves" | "snow";

/** Colours and extras for one season of the garden. */
export interface Theme {
  season: Season;
  skyTop: number;
  skyBottom: number;
  hillFar: number;
  hillNear: number;
  /** Grass by the fence and in front of the path (snow in winter). */
  grass: number;
  path: number;
  crown: number;
  crownLight: number;
  /** Little dots in the tree crowns: blossom, apples, red leaves. */
  crownDots: number[];
  flowers: number[];
  berry: BerryKind;
  weather: Weather;
  snow: boolean;
}

export const THEMES: Record<Season, Theme> = {
  spring: {
    season: "spring",
    skyTop: 0x9fd8ff,
    skyBottom: 0xe2f4ff,
    hillFar: 0xc4ecb4,
    hillNear: 0xa4e09a,
    grass: 0x92d987,
    path: 0xf0d3a4,
    crown: 0xffc4dc,
    crownLight: 0xffe3ee,
    crownDots: [white, palette.pink],
    flowers: [palette.pink, white, palette.lemon, palette.lavender],
    berry: "strawberry",
    weather: "petals",
    snow: false,
  },
  summer: {
    season: "summer",
    skyTop: 0x7cc6ff,
    skyBottom: 0xd2efff,
    hillFar: 0xa6e295,
    hillNear: 0x84d47c,
    grass: 0x7ccd70,
    path: 0xf2d29a,
    crown: 0x6fc46c,
    crownLight: 0x9ade8c,
    crownDots: [0xff6b6b, palette.pink],
    flowers: [palette.lemon, palette.pink, white, palette.sky],
    berry: "raspberry",
    weather: "butterflies",
    snow: false,
  },
  autumn: {
    season: "autumn",
    skyTop: 0xc6c4f2,
    skyBottom: 0xffe4cc,
    hillFar: 0xecc98a,
    hillNear: 0xdcab68,
    grass: 0xbcc66c,
    path: 0xe2bd8e,
    crown: 0xf5964f,
    crownLight: 0xffc56c,
    crownDots: [0xe5604e, palette.lemon],
    flowers: [0xe5604e, palette.lemon, 0xf5964f],
    berry: "blueberry",
    weather: "leaves",
    snow: false,
  },
  winter: {
    season: "winter",
    skyTop: 0xb4d2f2,
    skyBottom: 0xf0f6ff,
    hillFar: 0xeef4ff,
    hillNear: 0xfafcff,
    grass: 0xffffff,
    path: 0xdfe2f3,
    crown: 0x5fae84,
    crownLight: 0x7fc79c,
    crownDots: [0xe5604e],
    flowers: [0xe5604e, palette.sky],
    berry: "lingon",
    weather: "snow",
    snow: true,
  },
};

/**
 * A strip that tiles left to right without a seam. `shapes` paints the
 * silhouette at a given x offset (called once per copy, so things that cross
 * the edge wrap round), then it gets an outline, then `details` paints on top.
 */
function strip(
  w: number,
  h: number,
  shapes: (a: PixelArt, ox: number) => void,
  details?: (a: PixelArt, ox: number) => void,
  ink: number = palette.ink,
): PixelArt {
  const pad = 16;
  const big = new PixelArt(w + pad * 2, h);
  for (const ox of [pad - w, pad, pad + w]) shapes(big, ox);
  big.outline(ink);
  if (details) for (const ox of [pad - w, pad, pad + w]) details(big, ox);
  const out = new PixelArt(w, h);
  out.stamp(big, -pad, 0);
  return out;
}

// --- Background strips (all tile horizontally)

export function drawClouds(): PixelArt {
  const w = 300;
  const rnd = seeded(11);
  const clouds = [0, 1, 2, 3].map((i) => ({ x: i * 75 + rnd() * 30, y: 6 + rnd() * 14, s: 0.8 + rnd() * 0.5 }));
  return strip(
    w,
    34,
    (a, ox) => {
      for (const c of clouds) {
        const x = ox + c.x;
        a.ellipse(x, c.y + 6, 12 * c.s, 4.5 * c.s, white);
        a.circle(x - 4 * c.s, c.y + 3, 5 * c.s, white);
        a.circle(x + 4 * c.s, c.y + 1.5, 6.5 * c.s, white);
      }
    },
    (a, ox) => {
      for (const c of clouds) a.rect(ox + c.x - 10 * c.s, c.y + 8 * c.s, 20 * c.s, 1, 0xe4eefb, onlyOn(white));
    },
    0xbcd4ee,
  );
}

/** Rolling hills: a far, pale row and a nearer one, 70 px tall. */
export function drawHills(t: Theme, near: boolean): PixelArt {
  const w = near ? 320 : 384;
  const h = near ? 50 : 70;
  const color = near ? t.hillNear : t.hillFar;
  const k1 = near ? 3 : 2;
  const k2 = near ? 5 : 3;
  const top = (x: number) =>
    Math.round(h * (near ? 0.42 : 0.3) + Math.sin((x / w) * Math.PI * 2 * k1) * h * 0.16 + Math.sin((x / w) * Math.PI * 2 * k2 + 1.3) * h * 0.08);
  const rnd = seeded(near ? 5 : 3);
  const bumps = Array.from({ length: near ? 9 : 6 }, () => ({ x: rnd() * w, y: rnd() }));
  return strip(
    w,
    h,
    (a, ox) => {
      for (let x = 0; x < w; x++) a.rect(ox + x, top(x), 1, h, color);
    },
    (a, ox) => {
      // Light rim along the top and a few bushes or snowy dots on the slopes.
      for (let x = 0; x < w; x++) a.set(ox + x, top(x), light(color, 0.35), onlyOn(color));
      for (const b of bumps) {
        const y = top(Math.floor(b.x)) + 6 + b.y * (h * 0.35);
        if (t.snow) a.rect(ox + b.x, y, 3, 1, dark(color, 0.08), onlyOn(color));
        else {
          a.circle(ox + b.x, y, 2.4, dark(color, 0.12), onlyOn(color));
          a.set(ox + b.x - 1, y - 1, light(color, 0.2));
        }
      }
    },
    dark(color, 0.32),
  );
}

/** A row of trees, 80 px tall: blossom, leafy, autumn-coloured, or snowy pines. */
export function drawTrees(t: Theme): PixelArt {
  const w = 288;
  const h = 80;
  const rnd = seeded(21 + t.season.length);
  const trees = [0, 1, 2, 3].map((i) => ({ x: i * 72 + 14 + rnd() * 40, s: 0.8 + rnd() * 0.35, seed: rnd() * 1e6 }));
  const trunk = 0xa77658;
  const shapes = (a: PixelArt, ox: number) => {
    for (const tr of trees) {
      const x = ox + tr.x;
      if (t.snow) {
        a.rect(x - 2, h - 10, 4, 10, trunk);
        for (let i = 0; i < 3; i++) {
          const yb = h - 8 - i * 15 * tr.s;
          const half = (16 - i * 4) * tr.s;
          a.poly([[x - half, yb], [x, yb - 22 * tr.s], [x + half, yb]], t.crown);
        }
      } else {
        a.rect(x - 2.5, h - 24 * tr.s, 5, 24 * tr.s, trunk);
        const cy = h - 36 * tr.s;
        a.circle(x, cy - 6 * tr.s, 13 * tr.s, t.crown);
        a.circle(x - 10 * tr.s, cy + 2, 10 * tr.s, t.crown);
        a.circle(x + 10 * tr.s, cy + 1, 10.5 * tr.s, t.crown);
      }
    }
  };
  const details = (a: PixelArt, ox: number) => {
    for (const tr of trees) {
      const x = ox + tr.x;
      const r = seeded(tr.seed);
      if (t.snow) {
        // Snow on each layer of the pine.
        for (let i = 0; i < 3; i++) {
          const yb = h - 8 - i * 15 * tr.s;
          const tip = yb - 22 * tr.s;
          a.poly([[x - 5 * tr.s, tip + 9 * tr.s], [x, tip + 1], [x + 5 * tr.s, tip + 9 * tr.s]], white, onlyOn(t.crown));
          a.rect(x - (14 - i * 4) * tr.s, yb - 2, (28 - i * 8) * tr.s, 1, white, onlyOn(t.crown));
        }
        for (let i = 0; i < 3; i++) a.set(x + (r() - 0.5) * 16 * tr.s, h - 14 - r() * 30 * tr.s, t.crownDots[0], onlyOn(t.crown));
      } else {
        const cy = h - 36 * tr.s;
        a.circle(x - 3 * tr.s, cy - 11 * tr.s, 6 * tr.s, t.crownLight, onlyOn(t.crown));
        a.circle(x - 12 * tr.s, cy - 2, 4 * tr.s, t.crownLight, onlyOn(t.crown));
        for (let i = 0; i < 9; i++) {
          const dx = (r() - 0.5) * 36 * tr.s;
          const dy = (r() - 0.5) * 26 * tr.s;
          const c = t.crownDots[i % t.crownDots.length];
          a.set(x + dx, cy + dy, c, onlyOn(t.crown, t.crownLight));
          if (i % 3 === 0) a.set(x + dx + 1, cy + dy, c, onlyOn(t.crown, t.crownLight));
        }
        a.rect(x - 1.5, h - 20 * tr.s, 1, 18 * tr.s, light(trunk, 0.25), onlyOn(trunk));
      }
    }
  };
  return strip(w, h, shapes, details, dark(t.crown, 0.45));
}

/** Picket fence with bushes along the back of the path, 26 px tall. */
export function drawFence(t: Theme): PixelArt {
  const w = 192;
  const h = 26;
  const wood = t.snow ? 0xf2e6da : white;
  const bush = t.snow ? 0x6fb892 : dark(t.grass, 0.08);
  const rnd = seeded(31);
  const bushes = [0, 1].map((i) => ({ x: i * 96 + 20 + rnd() * 50, s: 0.85 + rnd() * 0.3 }));
  return strip(
    w,
    h,
    (a, ox) => {
      for (let x = 0; x < w; x += 12) {
        a.rect(ox + x + 1, 6, 6, h - 6, wood);
        a.poly([[ox + x + 1, 6], [ox + x + 4, 2], [ox + x + 7, 6]], wood);
      }
      a.rect(ox, 11, w, 3, wood);
      a.rect(ox, 19, w, 3, wood);
      for (const b of bushes) {
        a.circle(ox + b.x, h - 6, 9 * b.s, bush);
        a.circle(ox + b.x + 9 * b.s, h - 4, 7 * b.s, bush);
        a.circle(ox + b.x - 9 * b.s, h - 3, 6 * b.s, bush);
      }
    },
    (a, ox) => {
      for (let x = 0; x < w; x += 12) a.rect(ox + x + 6, 6, 1, h - 6, dark(wood, 0.1), onlyOn(wood));
      for (const b of bushes) {
        a.circle(ox + b.x - 2, h - 10, 3.5 * b.s, light(bush, 0.25), onlyOn(bush));
        if (t.snow) {
          a.ellipse(ox + b.x, h - 13 * b.s, 7 * b.s, 2, white, onlyOn(bush));
        } else {
          const fl = t.flowers;
          for (let i = 0; i < 4; i++) a.set(ox + b.x + (i - 1.5) * 4 * b.s, h - 5 - (i % 2) * 5, fl[i % fl.length], onlyOn(bush, light(bush, 0.25)));
        }
      }
      if (t.snow) for (let x = 0; x < w; x += 12) a.rect(ox + x + 1, 3, 6, 2, white, onlyOn(wood));
    },
  );
}

/** Grass tufts standing along an edge, 64×10; bottom rows are solid grass. */
export function drawGrassEdge(t: Theme, seed: number): PixelArt {
  const w = 64;
  const h = 10;
  const rnd = seeded(seed);
  const tufts = Array.from({ length: 9 }, () => ({ x: Math.floor(rnd() * w), tall: 2 + Math.floor(rnd() * 3) }));
  return strip(
    w,
    h,
    (a, ox) => {
      a.rect(ox, 5, w, h - 5, t.grass);
      for (const tf of tufts) {
        if (t.snow) a.ellipse(ox + tf.x, 5, 3, tf.tall * 0.8, t.grass);
        else {
          a.rect(ox + tf.x, 5 - tf.tall, 1, tf.tall, t.grass);
          a.rect(ox + tf.x + 2, 6 - tf.tall, 1, tf.tall, t.grass);
        }
      }
    },
    (a, ox) => {
      for (let x = 0; x < w; x++) if (a.get(ox + x, 5) === t.grass && a.get(ox + x, 4) !== t.grass) a.set(ox + x, 5, light(t.grass, 0.3));
      if (t.snow) for (const tf of tufts) a.set(ox + tf.x + 1, 7, 0xe6eefa);
    },
    t.snow ? 0xa9b8d8 : palette.ink,
  );
}

/** The path: packed earth (trampled snow in winter) with pebbles, 32×32, tiles both ways. */
export function drawPath(t: Theme): PixelArt {
  const a = new PixelArt(32, 32);
  a.rect(0, 0, 32, 32, t.path);
  const rnd = seeded(41);
  for (let i = 0; i < 7; i++) {
    const x = Math.floor(rnd() * 31);
    const y = Math.floor(rnd() * 31);
    a.rect(x, y, 2, 1, dark(t.path, 0.1));
    a.set(x, y + 1, dark(t.path, 0.18));
  }
  for (let i = 0; i < 6; i++) a.set(rnd() * 32, rnd() * 32, light(t.path, 0.3));
  return a;
}

/** Grass in front of the path, 32×32, tiles both ways. */
export function drawLawn(t: Theme): PixelArt {
  const a = new PixelArt(32, 32);
  a.rect(0, 0, 32, 32, t.grass);
  const rnd = seeded(43);
  const shade = t.snow ? 0xe6eefa : dark(t.grass, 0.08);
  for (let i = 0; i < 10; i++) {
    const x = Math.floor(rnd() * 31);
    const y = Math.floor(rnd() * 31);
    if (t.snow) a.rect(x, y, 2, 1, shade);
    else a.set(x, y, shade).set(x + 1, y - 1, shade);
  }
  return a;
}

/** Flowers, pebbles and tufts dotted on the front lawn, 256×24, moving faster than the path. */
export function drawFrontDecor(t: Theme): PixelArt {
  const w = 256;
  const h = 24;
  const rnd = seeded(51);
  const items = Array.from({ length: 7 }, (_, i) => ({ x: i * 36 + rnd() * 20, y: 8 + rnd() * 12, c: t.flowers[i % t.flowers.length], kind: i % 3 }));
  return strip(
    w,
    h,
    (a, ox) => {
      for (const it of items) {
        const x = ox + it.x;
        if (t.snow) {
          if (it.kind === 0) a.ellipse(x, it.y + 1, 4, 2, white);
          else if (it.kind === 1) a.rect(x - 1, it.y - 4, 1, 5, 0x9a7a62).rect(x - 3, it.y - 3, 2, 1, 0x9a7a62); // twig
          else a.circle(x, it.y, 1.6, it.c);
        } else if (it.kind === 2) {
          a.ellipse(x, it.y + 1, 3, 2, 0xc9bfd6); // pebble
        } else {
          a.rect(x, it.y - 1, 1, 4, dark(t.grass, 0.25));
          a.rect(x - 1, it.y - 4, 3, 3, it.c);
          a.set(x, it.y - 5, it.c).set(x - 2, it.y - 3, it.c).set(x + 2, it.y - 3, it.c);
        }
      }
    },
    (a, ox) => {
      for (const it of items) {
        const x = ox + it.x;
        if (!t.snow && it.kind !== 2) a.set(x, it.y - 3, palette.lemon === it.c ? 0xf2a640 : palette.lemon);
        if (!t.snow && it.kind === 2) a.set(x - 1, it.y, white);
      }
    },
  );
}

/** Smiling sun, 24×24. */
export function drawSun(): PixelArt {
  const a = new PixelArt(24, 24, 1);
  const c = 0xffd95a;
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    a.circle(12 + Math.cos(ang) * 10, 12 + Math.sin(ang) * 10, 1.6, c);
  }
  a.circle(12, 12, 7.5, c);
  a.outline();
  a.circle(10, 9.5, 2.5, light(c, 0.5), onlyOn(c));
  a.set(9, 12, palette.ink).set(15, 12, palette.ink);
  a.set(11, 15, palette.ink).set(12, 16, palette.ink).set(13, 15, palette.ink);
  a.set(8, 14, palette.blush).set(16, 14, palette.blush);
  return a;
}

// --- Things on the path (shown at the world pixel size)

/** A puddle to jump over, 32×9 (an icy one in winter). */
export function drawPuddle(t: Theme): PixelArt {
  const water = t.snow ? 0xcfe9ff : 0x8fcff7;
  const a = new PixelArt(32, 9, 1);
  a.ellipse(16, 4.5, 16, 4.5, water);
  a.outline(t.snow ? 0x7d98c8 : 0x4f79b8);
  a.ellipse(16, 5.5, 13, 3, t.snow ? light(water, 0.3) : dark(water, 0.08), onlyOn(water));
  a.rect(7, 2, 5, 1, white).rect(13, 2, 2, 1, white).rect(20, 6, 4, 1, light(water, 0.5));
  if (t.snow) a.line(9, 6, 13, 4, white).line(19, 3, 24, 5, white);
  return a;
}

/** A friendly snail to hop over, 22×16, facing left; hiding in its shell when bumped. In winter it wears a scarf. */
export function drawSnail(t: Theme, hiding = false): PixelArt {
  const body = 0xffe2a6;
  const shell = t.season === "autumn" ? 0xc9a3ff : 0xffa98a;
  const a = new PixelArt(22, 16, 1);
  if (hiding) {
    a.roundRect(5, 13, 13, 3, 1, body);
    a.circle(11.5, 9.5, 6.5, shell);
  } else {
    a.line(3, 7, 2, 1, body).line(6, 7, 7, 1, body);
    a.circle(2, 1.5, 1.6, body).circle(7, 1.5, 1.6, body);
    a.roundRect(1, 6, 7, 10, 3, body);
    a.roundRect(1, 12, 20, 4, 2, body);
    a.circle(13, 8, 6.5, shell);
  }
  a.outline();
  const cx = hiding ? 11.5 : 13;
  const cy = hiding ? 9.5 : 8;
  a.ring(cx, cy, 4.2, 1, dark(shell, 0.3), onlyOn(shell));
  a.ring(cx + 0.5, cy + 0.5, 1.8, 1, dark(shell, 0.3), onlyOn(shell));
  a.set(cx - 3, cy - 4, light(shell, 0.5)).set(cx - 4, cy - 3, light(shell, 0.5));
  if (!hiding) {
    a.set(2, 1, palette.ink).set(7, 1, palette.ink);
    a.set(3, 10, palette.ink).set(5, 10, palette.ink);
    a.set(4, 11, palette.ink);
    a.set(2, 11, palette.blush).set(6, 11, palette.blush);
    if (t.snow) a.rect(1, 12, 7, 1, 0xe5604e).rect(5, 13, 2, 2, 0xe5604e).set(1, 12, dark(0xe5604e, 0.2));
  }
  a.rect(2, 15, 17, 1, dark(body, 0.12), onlyOn(body));
  return a;
}

/** A bouncy mushroom with a sleepy smile, 22×20. */
export function drawMushroom(): PixelArt {
  const cap = 0xf2707f;
  const stem = cream;
  const a = new PixelArt(22, 20, 1);
  a.roundRect(6, 9, 10, 11, 3, stem);
  a.ellipse(11, 10, 11, 9, cap, (_x, y) => y <= 10);
  a.outline();
  a.rect(7, 11, 8, 1, dark(stem, 0.15), onlyOn(stem));
  a.circle(6, 5, 2, white, onlyOn(cap)).circle(13, 3, 1.6, white, onlyOn(cap)).circle(16.5, 7, 1.8, white, onlyOn(cap));
  a.circle(10, 8, 1.2, white, onlyOn(cap));
  a.rect(3, 4, 1, 2, light(cap, 0.4), onlyOn(cap));
  a.set(8, 14, palette.ink).set(13, 14, palette.ink);
  a.set(10, 16, palette.ink).set(11, 16, palette.ink);
  a.set(7, 15, palette.blush).set(14, 15, palette.blush);
  return a;
}

/** A berry to collect, 10×11. */
export function drawBerry(kind: BerryKind): PixelArt {
  const a = new PixelArt(10, 11, 1);
  const leaf = 0x6cc46a;
  if (kind === "strawberry") {
    const red = 0xff5a6e;
    a.ellipse(5, 5, 5, 3.5, red);
    a.poly([[0.2, 5], [9.8, 5], [5, 11]], red);
    a.rect(2, 0, 6, 2, leaf).rect(4, 0, 2, 3, leaf);
    a.outline();
    for (const [x, y] of [[3, 5], [6, 4], [5, 7], [2, 3], [7, 7], [4, 9]] as [number, number][]) a.set(x, y, palette.lemon, onlyOn(red));
    a.set(2, 3, white);
  } else if (kind === "raspberry") {
    const pink = 0xf2557a;
    a.ellipse(5, 6.5, 4.5, 4.5, pink);
    a.rect(3, 0, 4, 2, leaf).rect(4, 0, 2, 3, leaf);
    a.outline();
    for (let y = 3; y < 11; y += 2) for (let x = 1 + (y % 4 === 1 ? 1 : 0); x < 10; x += 2) a.set(x, y, light(pink, 0.3), onlyOn(pink));
    a.set(3, 4, white);
  } else if (kind === "blueberry") {
    const blue = 0x6f86e8;
    a.circle(5, 6, 4.8, blue);
    a.outline();
    a.rect(4, 2, 3, 1, dark(blue, 0.35)).set(5, 3, dark(blue, 0.35)).set(3, 2, dark(blue, 0.35)).set(7, 2, dark(blue, 0.35));
    a.set(2, 5, white).set(3, 4, white);
  } else {
    const red = 0xe8414f;
    a.circle(3.2, 7, 3.2, red).circle(7, 7.5, 3, red);
    a.ellipse(6, 1.5, 3.5, 1.5, leaf);
    a.rect(5, 2, 1, 3, 0x8d6b55);
    a.outline();
    a.set(2, 6, white).set(6, 6, white);
  }
  return a;
}

/** Where the door is in the house art (drawing coordinates): centre x and bottom y. */
export const HOUSE_DOOR = { x: 30, y: 53 };

/**
 * The critter's own house at the end of the run, 60×54: the roof in the
 * critter's colour, a round door, and something for the season.
 */
export function drawHouse(t: Theme, roofColor: number): PixelArt {
  const a = new PixelArt(60, 54, 1);
  const roof = mix(roofColor, palette.pinkDark, roofColor > 0xf0f0f0 ? 0.6 : 0.15);
  const brick = 0xd98a7a;
  a.rect(42, 4, 7, 14, brick);
  a.rect(7, 22, 46, 32, cream);
  a.poly([[1, 25], [30, 2], [59, 25]], roof);
  a.outline();
  // Roof rows and the eaves line.
  for (let y = 8; y < 24; y += 4) a.rect(0, y, 60, 1, dark(roof, 0.12), onlyOn(roof));
  a.rect(7, 25, 46, 1, palette.ink);
  a.rect(8, 26, 44, 1, dark(cream, 0.08));
  a.rect(43, 4, 5, 1, dark(brick, 0.15));
  // Heart in the gable.
  a.circle(28.5, 15, 1.6, palette.pink).circle(31.5, 15, 1.6, palette.pink).poly([[26.6, 15.5], [33.4, 15.5], [30, 19]], palette.pink);
  // Door.
  a.roundRect(23, 33, 14, 21, 6, palette.ink);
  a.roundRect(24, 34, 12, 20, 5, palette.lavender);
  a.rect(29, 35, 2, 19, dark(palette.lavender, 0.12));
  a.set(33, 44, palette.lemon).set(33, 45, palette.lemon);
  // Windows with flower boxes.
  for (const wx of [11, 41]) {
    a.rect(wx - 1, 29, 10, 9, palette.ink);
    a.rect(wx, 30, 8, 7, light(palette.sky, 0.25));
    a.rect(wx + 3, 30, 1, 7, white).rect(wx, 33, 8, 1, white);
    a.set(wx + 1, 31, white);
    a.rect(wx - 1, 39, 10, 3, palette.ink);
    a.rect(wx, 40, 8, 1, 0xb07a5c);
    if (!t.snow) for (let i = 0; i < 4; i++) a.set(wx + 1 + i * 2, 38, t.flowers[i % t.flowers.length]);
  }
  if (t.snow) {
    // Snow on the roof, chimney and sills, and icicles.
    for (let x = 1; x < 60; x++) {
      const top = 25 - Math.round((30 - Math.abs(x - 30)) * (23 / 29));
      for (let y = top; y < top + 3; y++) if (a.get(x, y) !== -1 && a.get(x, y) !== palette.ink) a.set(x, y, white);
    }
    a.rect(42, 4, 7, 2, white);
    for (const x of [6, 14, 21, 39, 46, 53]) a.rect(x, 26, 1, 2 + (x % 3), 0xd8ecff);
    for (const wx of [11, 41]) a.rect(wx - 1, 38, 10, 1, white);
  }
  return a;
}

/** Something by the door for the season: a pumpkin, a snowman, a flower pot. */
export function drawPorch(t: Theme): PixelArt {
  const a = new PixelArt(14, 14, 1);
  if (t.season === "autumn") {
    const o = 0xf5964f;
    a.ellipse(7, 9, 7, 5, o);
    a.rect(6, 2, 2, 3, 0x7a9a4a);
    a.outline();
    a.rect(4, 5, 1, 9, dark(o, 0.15), onlyOn(o)).rect(9, 5, 1, 9, dark(o, 0.15), onlyOn(o));
    a.set(3, 7, light(o, 0.4));
  } else if (t.snow) {
    a.circle(7, 10, 4, white).circle(7, 4, 3, white);
    a.outline();
    a.set(6, 3, palette.ink).set(8, 3, palette.ink).set(7, 5, 0xf5964f).set(8, 5, 0xf5964f);
    a.rect(4, 6, 6, 1, 0xe5604e);
  } else {
    a.poly([[3, 8], [11, 8], [10, 14], [4, 14]], 0xd98a7a);
    a.circle(5, 5, 2.5, t.flowers[0]).circle(9, 4, 2.5, t.flowers[1]).circle(7, 2, 2.2, t.flowers[2]);
    a.rect(6, 5, 2, 3, 0x6cc46a);
    a.outline();
    a.set(5, 5, palette.lemon).set(9, 4, palette.lemon).set(7, 2, palette.lemon);
    a.rect(3, 8, 8, 1, dark(0xd98a7a, 0.2));
  }
  return a;
}

// --- Effects and UI

/** Small things drifting by, by season: petals, butterflies, leaves, snowflakes. */
export function drawWeatherBit(w: Weather, color: number): PixelArt {
  if (w === "snow") {
    const a = new PixelArt(3, 3);
    a.grid(0, 0, [".w.", "www", ".w."], { w: white });
    return a;
  }
  if (w === "butterflies") {
    const a = new PixelArt(7, 4);
    a.grid(0, 0, ["pp.k.pp", "ppplppp", ".ppkpp.", "pp.k.pp"], { p: color, l: light(color, 0.5), k: palette.ink });
    return a;
  }
  if (w === "leaves") {
    const a = new PixelArt(5, 4);
    a.grid(0, 0, [".ll..", "lllll", ".llld", "...d."], { l: color, d: dark(color, 0.3) });
    return a;
  }
  const a = new PixelArt(4, 3);
  a.grid(0, 0, [".pp.", "pppp", ".p.."], { p: color });
  return a;
}

/** A soft puff of dust (or snow) kicked up by running feet, 6×5. */
export function drawPuff(color: number): PixelArt {
  const a = new PixelArt(6, 5);
  a.circle(3, 2.5, 2.6, color);
  a.set(2, 1, light(color, 0.5));
  return a;
}

/** Pointing hand for "tap!", 14×17. */
export function drawHand(): PixelArt {
  const skin = 0xffe0cc;
  const a = new PixelArt(14, 17, 1);
  a.roundRect(4, 0, 4, 10, 2, skin);
  a.roundRect(2, 7, 11, 10, 3, skin);
  a.roundRect(0, 8, 4, 4, 2, skin);
  a.outline();
  a.rect(8, 9, 1, 3, dark(skin, 0.2)).rect(10, 9, 1, 3, dark(skin, 0.2));
  a.rect(5, 1, 1, 3, white);
  return a;
}

/** Progress track bead, 7×7. */
export function drawDot(color: number): PixelArt {
  const a = new PixelArt(7, 7, 1);
  a.circle(3.5, 3.5, 3, color);
  a.outline();
  return a;
}

/** Overview card icon, 40×32: a garden path with a puddle, a berry and a mushroom. */
export function drawPuddleRunCard(): PixelArt {
  const t = THEMES.summer;
  const a = new PixelArt(40, 32);
  a.rect(0, 0, 40, 32, t.skyBottom);
  a.rect(0, 0, 40, 8, mix(t.skyTop, t.skyBottom, 0.3));
  const hills = new PixelArt(40, 20);
  hills.ellipse(8, 18, 16, 9, t.hillFar).ellipse(34, 19, 14, 7, t.hillNear);
  hills.outline(dark(t.hillNear, 0.32));
  a.stamp(hills, 0, 4);
  a.rect(0, 22, 40, 10, t.path);
  a.rect(0, 20, 40, 2, t.grass).rect(0, 20, 40, 1, palette.ink);
  a.rect(0, 29, 40, 3, t.grass).rect(0, 29, 40, 1, palette.ink);
  const puddle = new PixelArt(14, 4, 1);
  puddle.ellipse(7, 2, 7, 2, 0x8fcff7);
  puddle.outline(0x4f79b8);
  puddle.rect(3, 1, 3, 1, white);
  a.stamp(puddle, 14, 23);
  const mush = new PixelArt(10, 9, 1);
  mush.roundRect(3, 4, 4, 5, 1, cream);
  mush.ellipse(5, 4.5, 5, 4.5, 0xf2707f, (_x, y) => y <= 4);
  mush.outline();
  mush.set(3, 2, white).set(6, 1, white);
  a.stamp(mush, 29, 15);
  a.stamp(drawBerry("strawberry"), 15, 4);
  return a;
}
