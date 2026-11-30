/**
 * Procedural pixel art for Crystal Cave: the singing crystals (asleep and
 * lit), the cave backdrop, the critter's glow, a music note for "your turn",
 * and the crystal icon for the Doll House button.
 *
 * Everything in the world is drawn at one pixel size `W` in the game; the
 * critter at the critter size.
 */
import { dark, light, mix, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

const white = 0xffffff;

/** Crystal colours from the lowest note to the highest: a rainbow. */
export const CRYSTALS = [0xff7a9a, 0xffa463, palette.lemon, palette.mint, 0x7fe0d8, palette.sky, palette.lavender, 0xf59bff] as const;

/** The cave's own colours. */
export const CAVE = {
  deep: 0x1a1230,
  wall: 0x30244c,
  wallLight: 0x3d2f5e,
  rock: 0x4a3a6e,
  rockLight: 0x5d4a86,
  floor: 0x43345f,
  floorLip: 0x65528e,
} as const;

/**
 * One crystal shard: a leaning hexagonal prism with a pointed roof, shaded in
 * three facets (light left, colour middle, dark right).
 */
function shard(a: PixelArt, cx: number, baseY: number, w: number, h: number, tilt: number, color: number, glint: number) {
  const roofY = (f: number) => baseY - h + (w / 2) * Math.abs(2 * f - 1);
  const xAt = (f: number, y: number) => cx - w / 2 + f * w + (tilt * (baseY - y)) / h;
  const facet = (f0: number, f1: number, c: number) => {
    const pts: [number, number][] = [[xAt(f0, baseY), baseY]];
    pts.push([xAt(f0, roofY(f0)), roofY(f0)]);
    if (f0 < 0.5 && f1 > 0.5) pts.push([xAt(0.5, roofY(0.5)), roofY(0.5)]);
    pts.push([xAt(f1, roofY(f1)), roofY(f1)]);
    pts.push([xAt(f1, baseY), baseY]);
    a.poly(pts, c);
  };
  facet(0, 0.36, light(color, 0.35));
  facet(0.36, 0.72, color);
  facet(0.72, 1, dark(color, 0.18));
  // A glint running up the light facet.
  const gy0 = baseY - h * 0.3;
  const gy1 = baseY - h * 0.75;
  a.line(Math.round(xAt(0.18, gy0)), Math.round(gy0), Math.round(xAt(0.18, gy1)), Math.round(gy1), glint);
}

/** Crystal canvas size in art pixels (margin included). */
export const CRYSTAL_W = 24;
export const CRYSTAL_H = 32;

/**
 * A cluster of three shards on a rock. Lower notes grow taller (like the bars
 * of a xylophone). Asleep it is dusky; lit it glows bright with sparkles.
 */
export function drawCrystal(index: number, lit: boolean): PixelArt {
  const a = new PixelArt(CRYSTAL_W - 2, CRYSTAL_H - 2, 1);
  const base = CRYSTALS[index % CRYSTALS.length];
  const color = lit ? light(base, 0.15) : mix(base, CAVE.wall, 0.5);
  const glint = lit ? white : mix(base, white, 0.25);
  const k = index / (CRYSTALS.length - 1);
  const tall = Math.round(25 - k * 8);
  shard(a, 5.5, 26, 5, Math.round(tall * 0.55), -3, color, glint);
  shard(a, 16.5, 26, 5, Math.round(tall * 0.68), 3, color, glint);
  shard(a, 11, 25, 7, tall, 0, color, glint);
  // The rock it grows from.
  const rock = lit ? CAVE.rockLight : CAVE.rock;
  a.ellipse(11, 27, 9.5, 2.6, rock);
  a.rect(4, 27, 14, 2, dark(rock, 0.15), onlyOn(rock));
  a.outline(lit ? dark(base, 0.55) : palette.ink);
  if (lit) {
    // Twinkles at the tips.
    a.set(11, 25 - tall - 1, white);
    a.set(10, 25 - tall + 2, white).set(9, 25 - tall + 3, white);
  }
  return a;
}

/** A tiny seeded random, so the cave looks the same every time it is drawn. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * The cave backdrop, `w` × `h` art pixels with the floor starting at row
 * `floor`: banded walls, rocks, stalactites hanging from the top, a bumpy
 * floor and little crystal specks in the walls.
 */
export function drawCave(w: number, h: number, floor: number): PixelArt {
  const r = seeded(7);
  const a = new PixelArt(w, h);
  // Walls: darker at the top, a little lighter near the floor.
  const bands = [CAVE.deep, mix(CAVE.deep, CAVE.wall, 0.5), CAVE.wall, CAVE.wallLight];
  for (let i = 0; i < bands.length; i++) {
    const y0 = Math.floor((floor * i) / bands.length);
    a.rect(0, y0, w, floor - y0 + 1, bands[i]);
  }
  // Rock lumps in the walls.
  const lumps = new PixelArt(w, h);
  for (let i = 0; i < Math.round(w / 14); i++) {
    const x = r() * w;
    const y = floor * (0.3 + r() * 0.6);
    lumps.ellipse(x, y, 5 + r() * 9, 3 + r() * 5, mix(CAVE.wall, CAVE.rock, 0.6));
  }
  lumps.outline(CAVE.deep);
  a.stamp(lumps);
  // Crystal specks that catch the light.
  for (let i = 0; i < Math.round(w / 9); i++) {
    const x = Math.floor(r() * w);
    const y = Math.floor(r() * floor * 0.95);
    const c = CRYSTALS[Math.floor(r() * CRYSTALS.length)];
    a.set(x, y, mix(c, CAVE.wall, 0.35));
    if (r() < 0.4) a.set(x, y - 1, mix(c, white, 0.3));
  }
  // The floor: a bumpy edge with a lighter lip and pebbles.
  const ground = new PixelArt(w, h);
  for (let x = 0; x < w; x++) {
    const top = Math.round(floor + Math.sin(x * 0.11) * 1.5 + Math.sin(x * 0.037 + 1) * 2);
    ground.rect(x, top, 1, h - top, CAVE.floor);
    ground.rect(x, top, 1, 2, CAVE.floorLip);
  }
  for (let i = 0; i < Math.round(w / 6); i++) {
    const x = r() * w;
    const y = floor + 5 + r() * (h - floor);
    ground.ellipse(x, y, 1.5 + r() * 2.5, 1 + r() * 1.2, r() < 0.5 ? CAVE.rock : dark(CAVE.floor, 0.12), onlyOn(CAVE.floor));
  }
  // Stalagmites growing up at the sides.
  for (const side of [0, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = side ? w - 6 - i * 11 - r() * 5 : 6 + i * 11 + r() * 5;
      const hh = 10 + r() * 18 - i * 3;
      const ww = 4 + r() * 3;
      ground.poly([[x - ww, floor + 2], [x, floor - hh], [x + ww, floor + 2]], CAVE.rock);
      ground.line(Math.round(x - 1), Math.round(floor - hh + 3), Math.round(x - ww + 2), floor, CAVE.rockLight);
    }
  }
  ground.outline(CAVE.deep);
  a.stamp(ground);
  // Stalactites hanging from the ceiling.
  const top = new PixelArt(w, h);
  top.rect(0, 0, w, 3, CAVE.rock);
  for (let x = -4; x < w; ) {
    const ww = 3 + r() * 6;
    const len = 6 + r() * 26;
    top.poly([[x, 0], [x + ww * 2, 0], [x + ww, len]], CAVE.rock);
    top.line(Math.round(x + ww * 0.6), 2, Math.round(x + ww - 0.5), Math.round(len - 3), CAVE.rockLight);
    x += ww * 2 + r() * 8;
  }
  top.outline(CAVE.deep);
  a.stamp(top);
  return a;
}

/** A soft round glow in stepped rings, for the shiny critter (shown additive). */
export function drawGlow(r: number, color: number): PixelArt {
  const a = new PixelArt(r * 2, r * 2);
  const steps = [1, 0.78, 0.56, 0.34];
  steps.forEach((s, i) => a.circle(r - 0.5, r - 0.5, r * s, mix(0x000000, color, 0.22 + i * 0.16)));
  return a;
}

/** A plump music note: "now you play!" */
export function drawNote(): PixelArt {
  const a = new PixelArt(13, 16, 1);
  a.ellipse(3.5, 12.5, 3.5, 2.8, palette.lemon);
  a.ellipse(10.5, 10.5, 3.5, 2.8, palette.lemon);
  a.rect(5, 2, 2, 11, palette.lemon);
  a.rect(12, 0, 2, 11, palette.lemon);
  a.poly([[5, 1], [14, -1], [14, 3], [5, 5]], palette.lemon);
  a.outline();
  a.set(2, 11, white).set(9, 9, white);
  return a;
}

/** Three crystals and a twinkle: the Doll House button that opens Crystal Cave. */
export function drawCrystalCaveIcon(): PixelArt {
  const a = new PixelArt(18, 18, 1);
  shard(a, 4, 17, 5, 9, -2, palette.pink, white);
  shard(a, 14, 17, 5, 11, 2, palette.lavender, white);
  shard(a, 9, 17, 6, 16, 0, palette.sky, white);
  a.dots([[2, 2], [1, 3], [2, 3], [3, 3], [2, 4]], white);
  a.outline();
  return a;
}
