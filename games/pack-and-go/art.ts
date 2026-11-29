/**
 * Procedural pixel art for Pack & Go: clothing pieces made of 16 px cells
 * (each garment's shape is its footprint in the suitcase), destination
 * pictures for the wish bubble and postcards, and the suitcase icon.
 */
import { dark, light, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";
import type { Destination } from "@shared/vacation";

const ink = palette.ink;
const white = 0xffffff;

export const CELL = 16;
export type Cell = [number, number];

export interface Garment {
  id: string;
  /** Footprint in its drawn orientation; (0,0) is the top-left cell. */
  cells: Cell[];
  /** How likely the puzzle generator is to pick it. */
  weight: number;
  draw: (a: PixelArt, color: number) => void;
}

const face = (a: PixelArt, cx: number, cy: number) => {
  a.set(cx - 2, cy, ink).set(cx + 2, cy, ink).set(cx, cy + 1, ink);
  a.set(cx - 3, cy + 1, palette.blush).set(cx + 3, cy + 1, palette.blush);
};

/** A face big enough to read on a garment: 2×2 eyes, a smile and blush. */
const bigFace = (a: PixelArt, cx: number, cy: number) => {
  a.rect(cx - 4, cy, 2, 2, ink).rect(cx + 3, cy, 2, 2, ink);
  a.set(cx - 4, cy, white).set(cx + 3, cy, white);
  a.set(cx - 1, cy + 3, ink).set(cx, cy + 4, ink).set(cx + 1, cy + 3, ink);
  a.rect(cx - 7, cy + 3, 3, 1, palette.blush).rect(cx + 5, cy + 3, 3, 1, palette.blush);
};

export const GARMENTS: Garment[] = [
  {
    id: "shirt",
    cells: [[0, 0], [1, 0], [2, 0], [1, 1]],
    weight: 3,
    draw: (a, c) => {
      a.ellipse(24, 1, 5, 4, ink, onlyOn(c)); // neck hole
      a.ellipse(24, 1, 3.5, 2.5, dark(c, 0.35), onlyOn(ink));
      a.rect(2, 2, 3, 12, dark(c, 0.18), onlyOn(c)).rect(43, 2, 3, 12, dark(c, 0.18), onlyOn(c)); // cuffs
      a.rect(15, 4, 1, 11, dark(c, 0.15), onlyOn(c)).rect(32, 4, 1, 11, dark(c, 0.15), onlyOn(c));
      bigFace(a, 24, 18);
    },
  },
  {
    id: "pants",
    cells: [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1]],
    weight: 2,
    draw: (a, c) => {
      a.rect(1, 2, 46, 4, dark(c, 0.25), onlyOn(c)); // belt
      a.rect(21, 1, 6, 6, palette.lemon, onlyOn(c, dark(c, 0.25))).rect(23, 3, 2, 2, dark(c, 0.25)); // buckle
      a.rect(23, 7, 2, 8, dark(c, 0.2), onlyOn(c));
      a.rect(4, 26, 9, 2, dark(c, 0.2), onlyOn(c)).rect(35, 26, 9, 2, dark(c, 0.2), onlyOn(c)); // hems
      a.rect(6, 9, 5, 4, light(c, 0.35), onlyOn(c)).rect(37, 9, 5, 4, light(c, 0.35), onlyOn(c)); // pockets
    },
  },
  {
    id: "sock",
    cells: [[0, 0], [0, 1], [1, 1]],
    weight: 3,
    draw: (a, c) => {
      a.rect(1, 2, 14, 2, white, onlyOn(c)).rect(1, 6, 14, 2, white, onlyOn(c)); // cuff stripes
      a.rect(24, 18, 7, 12, light(c, 0.45), onlyOn(c)); // toe
      a.rect(1, 25, 6, 5, light(c, 0.45), onlyOn(c)); // heel
      bigFace(a, 14, 20);
    },
  },
  {
    id: "scarf",
    cells: [[0, 0], [1, 0], [2, 0]],
    weight: 2,
    draw: (a, c) => {
      for (let x = 6; x < 44; x += 8) a.rect(x, 1, 3, 14, light(c, 0.5), onlyOn(c));
      for (const x of [1, 46]) for (let y = 3; y < 14; y += 3) a.set(x, y, white);
    },
  },
  {
    id: "towel",
    cells: [[0, 0], [1, 0], [2, 0], [3, 0]],
    weight: 1,
    draw: (a, c) => {
      a.rect(6, 1, 2, 14, white, onlyOn(c)).rect(56, 1, 2, 14, white, onlyOn(c));
      a.rect(10, 1, 1, 14, light(c, 0.4), onlyOn(c)).rect(53, 1, 1, 14, light(c, 0.4), onlyOn(c));
    },
  },
  {
    id: "sweater",
    cells: [[0, 0], [1, 0], [0, 1], [1, 1]],
    weight: 3,
    draw: (a, c) => {
      for (let y = 8; y < 30; y += 6) for (let x = 3; x < 29; x += 4) a.set(x, y, light(c, 0.45), onlyOn(c)).set(x + 1, y + 1, light(c, 0.45), onlyOn(c));
      a.rect(10, 1, 12, 3, dark(c, 0.18), onlyOn(c)); // folded collar
      bigFace(a, 16, 16);
    },
  },
  {
    id: "dress",
    cells: [[1, 0], [0, 1], [1, 1], [2, 1]],
    weight: 2,
    draw: (a, c) => {
      a.rect(17, 14, 14, 3, palette.lemon, onlyOn(c)); // ribbon
      for (const [x, y] of [[8, 22], [20, 25], [28, 21], [40, 24]]) a.rect(x, y, 2, 2, white, onlyOn(c));
      a.ellipse(24, 1, 4, 3, ink, onlyOn(c));
      bigFace(a, 24, 6);
    },
  },
  {
    id: "shoes",
    cells: [[0, 0], [1, 0]],
    weight: 1,
    draw: (a, c) => {
      a.rect(15, 1, 2, 14, ink, onlyOn(c)); // gap between the pair
      a.rect(1, 11, 30, 4, white, onlyOn(c)); // soles
      a.rect(9, 4, 6, 7, white, onlyOn(c)).rect(25, 4, 6, 7, white, onlyOn(c)); // toe caps
      for (const x of [3, 19]) a.rect(x, 4, 5, 1, ink, onlyOn(c)).rect(x, 7, 5, 1, ink, onlyOn(c)); // laces
    },
  },
  {
    id: "cap",
    cells: [[0, 0]],
    weight: 0.3,
    draw: (a, c) => {
      a.rect(1, 10, 14, 4, dark(c, 0.2), onlyOn(c)); // brim
      a.rect(7, 2, 2, 2, white, onlyOn(c));
    },
  },
];

export const garment = (id: string) => GARMENTS.find((g) => g.id === id)!;

/** A garment in its drawn orientation: its cells filled as one soft shape, then the details. */
export function drawGarment(g: Garment, color: number): PixelArt {
  const w = Math.max(...g.cells.map((c) => c[0])) + 1;
  const h = Math.max(...g.cells.map((c) => c[1])) + 1;
  const a = new PixelArt(w * CELL, h * CELL);
  const has = (x: number, y: number) => g.cells.some(([cx, cy]) => cx === x && cy === y);
  for (const [x, y] of g.cells) {
    a.rect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2, color);
    // Join neighbouring cells so the garment reads as one piece.
    if (has(x + 1, y)) a.rect(x * CELL + CELL - 1, y * CELL + 1, 2, CELL - 2, color);
    if (has(x, y + 1)) a.rect(x * CELL + 1, y * CELL + CELL - 1, CELL - 2, 2, color);
    if (has(x + 1, y) && has(x, y + 1) && has(x + 1, y + 1)) a.rect(x * CELL + CELL - 1, y * CELL + CELL - 1, 2, 2, color);
  }
  a.outline();
  g.draw(a, color);
  return a;
}

export const CLOTH_COLORS = [palette.pink, palette.sky, palette.mint, palette.lemon, palette.lavender, palette.peach, 0xff9e80];

// --- Destination pictures for the wish bubble and postcards, 24×24.

export function drawDestination(d: Destination): PixelArt {
  const a = new PixelArt(24, 24);
  if (d === "beach") {
    a.ellipse(12, 21, 11, 3, 0xf2c46a);
    a.line(13, 20, 11, 8, 0x9a6a3a).line(14, 20, 12, 8, 0x9a6a3a);
    for (const [x, y] of [[5, 7], [19, 7], [8, 4], [16, 4]]) a.line(12, 7, x, y, 0x6fcf6a).line(12, 8, x, y + 1, 0x6fcf6a);
    a.circle(19, 3, 2.4, palette.lemon);
    a.outline();
  } else if (d === "snow") {
    a.circle(12, 17, 6, white).circle(12, 8, 4.5, white);
    a.rect(8, 2, 8, 2, palette.pink).rect(10, 0, 4, 2, palette.pink);
    a.outline();
    face(a, 12, 8);
    a.set(12, 15, ink).set(12, 18, ink);
    a.rect(12, 9, 3, 1, 0xff9a3c);
  } else {
    a.poly([[2, 21], [12, 4], [22, 21]], palette.peach);
    a.outline();
    a.poly([[10, 21], [12, 13], [14, 21]], dark(palette.peach, 0.3));
    a.rect(11, 2, 2, 3, 0x8a5a3a).rect(13, 2, 4, 2, palette.pink);
  }
  return a;
}

/** Suitcase icon (the vacation wish, overview card), 34×32. */
export function drawPackIcon(): PixelArt {
  const a = new PixelArt(34, 32);
  a.roundRect(11, 1, 12, 6, 2, palette.ink);
  a.roundRect(13, 3, 8, 4, 1, 0xfff4e6);
  a.roundRect(1, 6, 32, 25, 4, palette.pinkDark);
  a.outline();
  a.rect(4, 9, 26, 19, 0xfff4e6);
  a.roundRect(5, 18, 10, 9, 2, palette.sky).roundRect(16, 12, 13, 15, 2, palette.mint).roundRect(5, 11, 10, 6, 2, palette.lemon);
  a.rect(1, 17, 3, 3, palette.lemon).rect(30, 17, 3, 3, palette.lemon);
  return a;
}

/** A postage stamp with the trip's picture, perforated edges, 34×34. */
export function drawStamp(d: Destination): PixelArt {
  const a = new PixelArt(34, 34);
  a.rect(1, 1, 32, 32, white);
  // Perforation: bite every other pixel out of the edge.
  for (let i = 2; i < 32; i += 3) a.clear(i, 1).clear(1, i).clear(i, 32).clear(32, i);
  const bg = { beach: light(palette.sky, 0.2), snow: light(palette.lavender, 0.2), camping: light(palette.mint, 0.25) }[d];
  a.rect(4, 4, 26, 26, bg);
  a.stamp(drawDestination(d), 5, 5);
  a.outline();
  return a;
}
