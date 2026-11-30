/**
 * Procedural pixel art for the Garden: beds, five plants in five growth
 * stages, the harvest (with little faces), seed packets and the watering can.
 * Plants are bottom-centred on the soil line.
 */
import { dark, light, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

const ink = palette.ink;
const white = 0xffffff;
const leaf = 0x6fcf6a;
const leafDark = dark(leaf, 0.2);
export const soil = 0xb07a54;
export const soilWet = 0x7d5238;
const plank = 0xd9a873;

export const PLANTS = ["carrot", "strawberry", "sunflower", "tulip", "pumpkin"] as const;
export type PlantKind = (typeof PLANTS)[number];
/** 0 seed, 1 sprout, 2 young, 3 bud, 4 ripe. */
export const RIPE = 4;

const face = (a: PixelArt, cx: number, cy: number) => {
  a.set(cx - 2, cy, ink).set(cx + 2, cy, ink).set(cx, cy + 1, ink);
  a.set(cx - 3, cy + 1, palette.blush).set(cx + 3, cy + 1, palette.blush);
};

// --- Harvest, 16×16, used in plants, packets, basket and flying.

export function drawProduce(kind: PlantKind): PixelArt {
  const a = new PixelArt(16, 16);
  switch (kind) {
    case "carrot": {
      a.poly([[3, 5], [13, 5], [8, 15.5]], 0xff9a3c);
      a.rect(6, 0, 1, 5, leaf).rect(8, 0, 1, 5, leaf).rect(10, 1, 1, 4, leaf);
      a.outline();
      a.rect(5, 8, 2, 1, dark(0xff9a3c, 0.2)).rect(9, 11, 2, 1, dark(0xff9a3c, 0.2));
      face(a, 8, 7);
      break;
    }
    case "strawberry": {
      a.poly([[2, 5], [14, 5], [12, 11], [8, 15], [4, 11]], 0xff5a6e);
      a.ellipse(8, 5, 6, 2, 0xff5a6e);
      a.poly([[4, 3], [12, 3], [8, 6]], leaf);
      a.rect(7, 0, 2, 3, leaf);
      a.outline();
      for (const [x, y] of [[4, 8], [11, 8], [6, 12], [10, 12]]) a.set(x, y, 0xfff0a0);
      face(a, 8, 8);
      break;
    }
    case "sunflower": {
      for (let i = 0; i < 10; i++) {
        const t = (i / 10) * Math.PI * 2;
        a.circle(8 + Math.cos(t) * 5, 8 + Math.sin(t) * 5, 2.4, palette.lemon);
      }
      a.circle(8, 8, 4, 0x9a6a3a);
      a.outline();
      face(a, 8, 7);
      a.set(5, 8, palette.blush).set(11, 8, palette.blush);
      break;
    }
    case "tulip": {
      a.rect(7, 9, 2, 7, leaf);
      a.poly([[3, 2], [5, 4], [8, 1], [11, 4], [13, 2], [13, 7], [11, 10], [5, 10], [3, 7]], palette.pink);
      a.outline();
      a.rect(8, 3, 1, 6, dark(palette.pink, 0.15));
      a.set(5, 5, light(palette.pink, 0.5));
      break;
    }
    case "pumpkin": {
      a.ellipse(8, 9.5, 7.5, 6, 0xff9a3c);
      a.rect(7, 1, 3, 4, dark(leaf, 0.2));
      a.outline();
      a.rect(5, 5, 1, 9, dark(0xff9a3c, 0.15), onlyOn(0xff9a3c)).rect(11, 5, 1, 9, dark(0xff9a3c, 0.15), onlyOn(0xff9a3c));
      face(a, 8, 9);
      break;
    }
  }
  return a;
}

// --- Plants by stage, 30×40, bottom-centred (soil line = bottom row).

const W = 30;
const H = 40;

function sprout(a: PixelArt, h: number) {
  const x = 15;
  a.rect(x, H - h, 1, h, leaf);
  a.ellipse(x - 3, H - h + 1, 3, 1.6, leaf).ellipse(x + 4, H - h, 3, 1.6, leaf);
}

export function drawPlant(kind: PlantKind, stage: number): PixelArt {
  const a = new PixelArt(W, H);
  if (stage === 0) {
    a.ellipse(15, H - 2, 7, 2.5, dark(soil, 0.1));
    a.outline();
    for (const x of [12, 15, 18]) a.set(x, H - 3, 0xf3e1b0);
    return a;
  }
  if (stage === 1) {
    sprout(a, 7);
    a.outline();
    return a;
  }
  const grown = stage >= 3;
  switch (kind) {
    case "carrot": {
      const h = grown ? 18 : 12;
      for (const [dx, lean] of [[-4, -3], [0, 0], [4, 3], [-2, -1], [2, 1]]) a.line(15 + dx * 0.4, H - 1, 15 + dx + lean, H - h, leaf);
      for (const [dx] of [[-4], [0], [4]]) a.ellipse(15 + dx * 1.5, H - h + 1, 2.2, 1.6, leaf);
      if (stage === RIPE) a.ellipse(15, H - 2, 5, 3, 0xff9a3c);
      a.outline();
      if (stage === RIPE) face(a, 15, H - 3);
      break;
    }
    case "strawberry": {
      const r = grown ? 7 : 5;
      a.ellipse(10, H - r, r * 0.8, r * 0.7, leaf).ellipse(20, H - r, r * 0.8, r * 0.7, leaf).ellipse(15, H - r * 1.6, r * 0.8, r * 0.7, leaf);
      a.outline();
      a.rect(15, H - r * 1.6, 1, r * 1.4, leafDark, onlyOn(leaf));
      if (stage === 3) for (const [x, y] of [[9, H - 9], [21, H - 8]]) a.grid(x - 1, y - 1, [".w.", "wyw", ".w."], { w: white, y: palette.lemon });
      if (stage === RIPE) {
        a.stamp(drawProduce("strawberry"), 2, H - 16);
        a.stamp(drawProduce("strawberry"), 13, H - 15);
      }
      break;
    }
    case "sunflower": {
      const h = stage === 2 ? 16 : stage === 3 ? 26 : 30;
      a.rect(14, H - h, 2, h, leaf);
      a.ellipse(10, H - h * 0.45, 4, 2, leaf).ellipse(20, H - h * 0.6, 4, 2, leaf);
      if (stage === 3) a.circle(15, H - h - 2, 3.5, leafDark);
      a.outline();
      if (stage === RIPE) a.stamp(drawProduce("sunflower"), 7, H - h - 10);
      break;
    }
    case "tulip": {
      const h = grown ? 16 : 11;
      a.poly([[13, H], [16, H], [10, H - h + 2], [9, H - h + 4]], leaf);
      a.poly([[15, H], [18, H], [22, H - h + 3], [20, H - h + 1]], leaf);
      a.rect(15, H - h - 2, 1, h + 2, leaf);
      if (stage === 3) a.ellipse(15.5, H - h - 4, 2.5, 3.5, leafDark);
      a.outline();
      if (stage === RIPE) a.stamp(drawProduce("tulip"), 8, H - h - 13);
      break;
    }
    case "pumpkin": {
      a.line(4, H - 2, 26, H - 3, leaf).line(4, H - 3, 26, H - 4, leaf);
      a.ellipse(8, H - 7, 4.5, 3.5, leaf).ellipse(22, H - 8, 4.5, 3.5, leaf);
      if (stage === 3) a.circle(15, H - 6, 2.5, palette.lemon);
      a.outline();
      if (stage === RIPE) a.stamp(drawProduce("pumpkin"), 7, H - 16);
      break;
    }
  }
  return a;
}

// --- Bed: a plank box of soil, 44×18. Wet soil is darker with droplets.

export function drawBed(wet: boolean): PixelArt {
  const a = new PixelArt(44, 18, 1);
  a.rect(0, 4, 44, 14, plank);
  a.rect(3, 4, 38, 8, wet ? soilWet : soil);
  a.outline();
  a.rect(0, 13, 44, 1, dark(plank, 0.2), onlyOn(plank));
  for (let x = 4; x < 42; x += 7) a.set(x, 6, light(wet ? soilWet : soil, 0.15)).set(x + 3, 9, dark(wet ? soilWet : soil, 0.15));
  if (wet) for (const [x, y] of [[8, 7], [20, 9], [33, 6]]) a.set(x, y, light(palette.sky, 0.3));
  a.rect(1, 15, 42, 1, light(plank, 0.3));
  return a;
}

// --- Tools

export function drawPacket(kind: PlantKind): PixelArt {
  const a = new PixelArt(22, 26, 1);
  const c = { carrot: palette.peach, strawberry: palette.blush, sunflower: palette.lemon, tulip: palette.lavender, pumpkin: palette.mint }[kind];
  a.rect(1, 3, 20, 23, c);
  a.poly([[1, 3], [11, 0], [21, 3]], dark(c, 0.1));
  a.outline();
  a.rect(3, 6, 16, 16, white);
  a.stamp(drawProduce(kind), 3, 6);
  a.rect(2, 23, 18, 1, dark(c, 0.15));
  return a;
}

export function drawCan(): PixelArt {
  const a = new PixelArt(28, 22);
  const c = palette.sky;
  a.roundRect(6, 6, 14, 15, 2, c);
  a.poly([[19, 12], [27, 4], [27, 7], [20, 16]], c);
  a.ring(7, 9, 5, 2, c);
  a.outline();
  a.rect(25, 3, 3, 3, dark(c, 0.15));
  a.rect(8, 8, 1, 10, light(c, 0.5));
  face(a, 13, 13);
  return a;
}

export function drawDrop(): PixelArt {
  const a = new PixelArt(5, 7);
  a.poly([[2.5, 0], [4.8, 4], [2.5, 6.8], [0.2, 4]], palette.sky);
  a.set(1, 4, white);
  return a;
}

export function drawBasket(): PixelArt {
  const a = new PixelArt(36, 24, 1);
  a.ring(18, 12, 12, 2, plank);
  const b = a.filter((_x, y) => y < 12);
  b.poly([[2, 11], [34, 11], [30, 23], [6, 23]], plank);
  b.outline();
  for (let y = 14; y < 23; y += 3) b.rect(4, y, 28, 1, dark(plank, 0.18), onlyOn(plank));
  for (let x = 9; x < 30; x += 5) b.rect(x, 12, 1, 11, dark(plank, 0.12), onlyOn(plank));
  return b;
}

/** Small garden patch for the Doll House lawn, 34×30: a bed with a sunflower, a tulip and a carrot. */
export function drawPatch(): PixelArt {
  const a = new PixelArt(34, 30, 1);
  a.rect(9, 14, 2, 8, leaf).ellipse(6, 18, 3, 1.5, leaf);
  a.rect(23, 14, 1, 8, leaf).ellipse(26, 18, 3, 1.5, leaf);
  a.outline();
  a.stamp(drawProduce("sunflower"), 2, 0);
  a.stamp(drawProduce("tulip").filter((_x, y) => y < 11), 16, 4);
  const bed = new PixelArt(34, 30, 1);
  bed.rect(0, 20, 34, 10, plank);
  bed.rect(2, 20, 30, 4, soil);
  bed.outline();
  bed.rect(1, 27, 32, 1, dark(plank, 0.2), onlyOn(plank));
  a.stamp(bed);
  return a;
}
