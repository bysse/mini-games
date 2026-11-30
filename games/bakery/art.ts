/**
 * Procedural pixel art for the Bakery: the four bakes in four batters (raw in
 * their tins, baked plain for decorating), the oven, plate, piping bags,
 * sprinkle jars and toppings. Bakes share one canvas size so the decorating
 * grid is the same for all of them; they stand bottom-centred on it.
 */
import { dark, EMPTY, light, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";
import type { PlantKind } from "../garden/art";

const ink = palette.ink;
const white = 0xffffff;
const cream = 0xfff4e6;
const leaf = 0x6fcf6a;
const tin = 0xc9cfe0;

export const SHAPES = ["round", "heart", "cupcake", "cookie"] as const;
export type Shape = (typeof SHAPES)[number];
export const BATTERS = ["vanilla", "chocolate", "strawberry", "mint"] as const;
export type Batter = (typeof BATTERS)[number];
export const BATTER_COLOR: Record<Batter, number> = {
  vanilla: 0xffdb8f,
  chocolate: 0xa86b4c,
  strawberry: 0xffa8c0,
  mint: 0x9fe3bf,
};

/** Drawing area of every bake (room above for candles), without the outline margin. */
export const CAKE_W = 48;
export const CAKE_H = 46;

/**
 * A baked, undecorated bake: fill only, no outline (the decorator adds it, so
 * icing can't cover it). Pixels that aren't EMPTY are where icing may go.
 */
export function drawBase(shape: Shape, batter: Batter): PixelArt {
  const a = new PixelArt(CAKE_W, CAKE_H, 1);
  const c = BATTER_COLOR[batter];
  const top = light(c, 0.32);
  const low = dark(c, 0.16);
  switch (shape) {
    case "round": {
      a.roundRect(4, 20, 40, 26, 3, c);
      a.rect(4, 42, 40, 4, low, onlyOn(c));
      a.rect(4, 32, 40, 2, batter === "vanilla" ? 0xfff0f4 : cream, onlyOn(c));
      a.ellipse(24, 20, 20, 6.5, top);
      a.rect(11, 17, 6, 1, light(top, 0.5)).rect(9, 18, 2, 1, light(top, 0.5));
      break;
    }
    case "heart": {
      const heart = (dy: number, color: number) => {
        a.circle(14, 15 + dy, 10, color);
        a.circle(34, 15 + dy, 10, color);
        a.poly([[4.3, 18 + dy], [43.7, 18 + dy], [24, 38 + dy]], color);
      };
      heart(6, low);
      heart(0, top);
      a.rect(9, 10, 4, 1, light(top, 0.5)).rect(8, 11, 1, 2, light(top, 0.5));
      break;
    }
    case "cupcake": {
      const paper = palette.sky;
      a.poly([[10, 30], [38, 30], [34.5, 46], [13.5, 46]], paper);
      for (let x = 12; x < 38; x += 3) a.rect(x, 30, 1, 16, light(paper, 0.55), onlyOn(paper));
      a.ellipse(24, 30, 17, 13, c, (_x, y) => y <= 32);
      a.rect(7, 31, 34, 1, low, onlyOn(c));
      a.ellipse(22, 24, 10, 5, top, onlyOn(c));
      a.rect(15, 21, 4, 1, light(top, 0.5));
      break;
    }
    case "cookie": {
      a.ellipse(24, 33, 22, 12.5, low);
      a.ellipse(24, 31, 22, 12.5, c);
      a.ellipse(21, 28, 13, 6, top, onlyOn(c));
      const chip = batter === "chocolate" ? cream : 0x6b4434;
      for (const [x, y] of [[12, 28], [20, 23], [31, 25], [36, 32], [26, 34], [15, 36], [30, 39], [9, 33], [24, 29]]) a.rect(x, y, 2, 2, chip).set(x + 2, y, chip);
      break;
    }
  }
  return a;
}

/** A baked bake with its outline (buttons, the oven pop-out). */
export const drawBaked = (shape: Shape, batter: Batter): PixelArt => drawBase(shape, batter).outline();

/** Unbaked: pale wet batter in its tin, paper or on a tray. Same canvas as the baked one. */
export function drawRaw(shape: Shape, batter: Batter): PixelArt {
  const a = new PixelArt(CAKE_W, CAKE_H, 1);
  const c = light(BATTER_COLOR[batter], 0.35);
  const shine = light(c, 0.6);
  switch (shape) {
    case "round":
      a.roundRect(3, 34, 42, 12, 2, tin);
      a.ellipse(24, 34, 21, 5, c);
      a.rect(3, 36, 42, 1, light(tin, 0.4), onlyOn(tin));
      a.rect(12, 32, 5, 1, shine);
      break;
    case "heart":
      a.circle(14, 26, 9, tin).circle(34, 26, 9, tin).poly([[5, 29], [43, 29], [24, 46]], tin);
      a.circle(14, 25, 7, c).circle(34, 25, 7, c).poly([[7.5, 27], [40.5, 27], [24, 42]], c);
      a.rect(10, 22, 3, 1, shine);
      break;
    case "cupcake":
      a.poly([[10, 32], [38, 32], [34.5, 46], [13.5, 46]], palette.sky);
      for (let x = 12; x < 38; x += 3) a.rect(x, 32, 1, 14, light(palette.sky, 0.55), onlyOn(palette.sky));
      a.ellipse(24, 32, 14, 3.5, c);
      a.rect(17, 30, 4, 1, shine);
      break;
    case "cookie":
      a.roundRect(1, 41, 46, 5, 1, tin);
      a.circle(24, 33, 9, c);
      a.rect(19, 28, 3, 1, shine);
      break;
  }
  a.outline();
  return a;
}

/** The ink-coloured box of the bake's own pixels: where it really sits on the canvas. */
export function bounds(a: PixelArt): { x: number; y: number; w: number; h: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < a.h; y++)
    for (let x = 0; x < a.w; x++)
      if (a.px[y * a.w + x] !== EMPTY) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  return x1 < 0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// --- Oven, 60×58: the door has a window that glows while baking.

export type OvenState = "open" | "closed" | "hot" | "hotter";
const ovenBody = palette.lavender;

export function drawOven(state: OvenState): PixelArt {
  const a = new PixelArt(60, 58, 1);
  a.roundRect(0, 4, 60, 52, 3, ovenBody);
  a.rect(5, 55, 5, 3, ovenBody).rect(50, 55, 5, 3, ovenBody);
  a.outline();
  // Control panel: knobs and a little clock.
  a.rect(1, 13, 58, 1, ink);
  a.rect(2, 5, 56, 2, light(ovenBody, 0.45));
  for (const x of [9, 18]) {
    a.circle(x, 9, 2.6, white).set(x - 1, 7, ink).set(x - 1, 8, ink);
  }
  a.roundRect(38, 6, 15, 6, 1, state === "open" ? 0x6e5a80 : palette.lemon);
  if (state !== "open") a.rect(41, 8, 2, 2, ink).rect(47, 8, 2, 2, ink);
  // Door and window.
  a.roundRect(4, 17, 52, 36, 2, light(ovenBody, 0.3));
  a.rect(4, 17, 52, 1, ink).rect(4, 52, 52, 1, ink).rect(4, 17, 1, 36, ink).rect(55, 17, 1, 36, ink);
  a.roundRect(12, 19, 36, 3, 1, white);
  const win = { x: 10, y: 25, w: 40, h: 24 };
  a.rect(win.x - 1, win.y - 1, win.w + 2, win.h + 2, ink);
  if (state === "open") {
    a.rect(win.x, win.y, win.w, win.h, 0x4b3a5c);
    a.rect(win.x, win.y + 14, win.w, 1, 0x8f7aa6);
    for (let x = win.x + 3; x < win.x + win.w; x += 5) a.rect(x, win.y + 13, 1, 3, 0x8f7aa6);
  } else if (state === "closed") {
    a.rect(win.x, win.y, win.w, win.h, 0x6e5a80);
    a.rect(win.x + 3, win.y + 2, 4, 1, 0x9d8ab0).rect(win.x + 2, win.y + 3, 1, 3, 0x9d8ab0);
  } else {
    const hot = state === "hotter";
    a.rect(win.x, win.y, win.w, win.h, hot ? 0xff9a3c : 0xff8a4c);
    a.ellipse(win.x + win.w / 2, win.y + win.h / 2 + 2, 16, 9, hot ? 0xffd166 : 0xffb35c);
    a.ellipse(win.x + win.w / 2, win.y + win.h / 2 + 3, 9, 5, hot ? 0xfff2b3 : 0xffd98a);
    a.rect(win.x + 3, win.y + 2, 4, 1, 0xffe3c0).rect(win.x + 2, win.y + 3, 1, 3, 0xffe3c0);
  }
  return a;
}
/** The open oven's window (where bakes go in), in art pixels. */
export const OVEN_MOUTH = { x: 30, y: 37 };

export function drawPlate(): PixelArt {
  const a = new PixelArt(52, 11, 1);
  a.ellipse(26, 5.5, 26, 5.5, white);
  a.outline();
  a.ellipse(26, 5, 20, 3.2, 0xedf3ff);
  a.ellipse(26, 6.5, 26, 5, palette.sky, (_x, y, cur) => cur === white && y >= 8);
  return a;
}

// --- Decorating tools

/** Piping bag full of icing. */
export function drawBag(color: number): PixelArt {
  const a = new PixelArt(18, 24, 1);
  a.poly([[1, 5], [17, 5], [10.5, 21], [7.5, 21]], color);
  a.rect(3, 0, 12, 5, white);
  a.poly([[7, 20], [11, 20], [9, 24]], tin);
  a.outline();
  a.rect(3, 4, 12, 1, ink);
  a.rect(5, 1, 1, 3, 0xe6e0f0).rect(9, 1, 1, 3, 0xe6e0f0).rect(13, 1, 1, 3, 0xe6e0f0);
  a.rect(4, 7, 2, 4, light(color, 0.5)).rect(6, 7, 1, 2, light(color, 0.5));
  return a;
}

export interface JarLook {
  id: string;
  lid: number;
  colors: number[];
  /** Long sprinkles (2 px) or round pearls. */
  bits: "jimmies" | "pearls";
}
export const JARS: JarLook[] = [
  { id: "rainbow", lid: palette.pink, colors: [palette.pink, palette.lemon, palette.sky, palette.mint, palette.lavender, white], bits: "jimmies" },
  { id: "pearls", lid: palette.lemon, colors: [white, 0xffd6e4, palette.lemon, 0xe8b4ff], bits: "pearls" },
];

export function drawJar(j: JarLook): PixelArt {
  const a = new PixelArt(18, 24, 1);
  a.roundRect(1, 6, 16, 18, 3, 0xe8f6ff);
  a.roundRect(2, 0, 14, 6, 1, j.lid);
  a.outline();
  a.rect(2, 5, 14, 1, ink);
  for (const x of [5, 9, 13]) a.set(x, 2, ink);
  // A heap of sprinkles inside.
  let i = 0;
  for (let y = 11; y < 23; y += 2) {
    for (let x = 3 + (y % 4 === 1 ? 1 : 0); x < 16; x += 3) {
      const col = j.colors[i++ % j.colors.length];
      if (j.bits === "jimmies") a.rect(x, y, (i % 2) + 1, 2 - (i % 2), col, onlyOn(0xe8f6ff));
      else a.rect(x, y, 2, 2, col, onlyOn(0xe8f6ff));
    }
  }
  a.rect(3, 8, 1, 4, white, onlyOn(0xe8f6ff)).rect(4, 7, 2, 1, white, onlyOn(0xe8f6ff));
  return a;
}

// --- Toppings, drawn at the cake's pixel size.

function candle(): PixelArt {
  const a = new PixelArt(5, 16, 1);
  a.rect(1, 6, 3, 10, palette.sky);
  a.ellipse(2.5, 2.6, 1.9, 2.8, 0xffa04c);
  a.outline();
  for (let y = 7; y < 16; y += 3) a.set(1, y, white).set(2, y + 1, white).set(3, y + 2, white);
  a.rect(2, 2, 1, 3, palette.lemon);
  a.set(2, 5, ink);
  return a;
}

function sweetHeart(): PixelArt {
  const a = new PixelArt(9, 8, 1);
  a.circle(2.4, 2.4, 2.4, palette.pink).circle(6.6, 2.4, 2.4, palette.pink);
  a.poly([[0.1, 3], [8.9, 3], [4.5, 8]], palette.pink);
  a.outline();
  a.set(2, 1, white).set(1, 2, white);
  return a;
}

function star(): PixelArt {
  const a = new PixelArt(11, 11, 1);
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const t = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 2.4 : 5.6;
    pts.push([5.5 + Math.cos(t) * r, 6 + Math.sin(t) * r]);
  }
  a.poly(pts, palette.lemon);
  a.outline();
  a.set(4, 4, white).set(5, 3, white);
  return a;
}

function cherry(): PixelArt {
  const a = new PixelArt(8, 11, 1);
  a.line(4, 4, 6, 0, leaf).line(5, 4, 7, 0, leaf);
  a.circle(3.5, 7.3, 3.5, 0xff4f6a);
  a.outline();
  a.set(2, 6, white).set(2, 5, light(0xff4f6a, 0.5));
  return a;
}

const dotFace = (a: PixelArt, cx: number, cy: number) => a.set(cx - 1, cy, ink).set(cx + 1, cy, ink);

/** Garden harvest, small enough to sit on a cake. */
export function drawMiniProduce(kind: PlantKind): PixelArt {
  const a = new PixelArt(9, 10, 1);
  switch (kind) {
    case "strawberry":
      a.poly([[0.5, 3], [8.5, 3], [6.5, 7.5], [4.5, 10], [2.5, 7.5]], 0xff5a6e);
      a.rect(2, 1, 5, 2, leaf).rect(4, 0, 1, 1, leaf);
      a.outline();
      a.set(2, 4, 0xfff0a0).set(6, 4, 0xfff0a0).set(4, 7, 0xfff0a0);
      dotFace(a, 4, 5);
      break;
    case "carrot":
      a.poly([[1, 3], [8, 3], [4.5, 10]], 0xff9a3c);
      a.rect(3, 0, 1, 3, leaf).rect(5, 0, 1, 3, leaf);
      a.outline();
      dotFace(a, 4, 4);
      break;
    case "sunflower":
      for (let i = 0; i < 8; i++) {
        const t = (i / 8) * Math.PI * 2;
        a.circle(4.5 + Math.cos(t) * 3, 5 + Math.sin(t) * 3, 1.6, palette.lemon);
      }
      a.circle(4.5, 5, 2.2, 0x9a6a3a);
      a.outline();
      dotFace(a, 4, 5);
      break;
    case "tulip":
      a.poly([[1, 1], [2.5, 2.5], [4.5, 0.5], [6.5, 2.5], [8, 1], [8, 5], [6.5, 7], [2.5, 7], [1, 5]], palette.pink);
      a.rect(4, 7, 1, 3, leaf);
      a.outline();
      a.set(2, 3, light(palette.pink, 0.5));
      break;
    case "pumpkin":
      a.ellipse(4.5, 6, 4.5, 3.8, 0xff9a3c);
      a.rect(4, 0, 2, 3, dark(leaf, 0.2));
      a.outline();
      a.rect(2, 3, 1, 6, dark(0xff9a3c, 0.15), onlyOn(0xff9a3c)).rect(6, 3, 1, 6, dark(0xff9a3c, 0.15), onlyOn(0xff9a3c));
      dotFace(a, 4, 6);
      break;
  }
  return a;
}

export const TOPPINGS: { id: string; draw: () => PixelArt }[] = [
  { id: "candle", draw: candle },
  { id: "heart", draw: sweetHeart },
  { id: "star", draw: star },
  { id: "cherry", draw: cherry },
];

/** The icing colours in the piping bags. */
export const ICINGS = [0xfffaf2, palette.pink, palette.lemon, palette.sky, 0x8a5a44];

// --- Buttons

export function drawBowl(batter: Batter): PixelArt {
  const a = new PixelArt(22, 14, 1);
  a.ellipse(11, 4, 10, 3, BATTER_COLOR[batter]);
  a.poly([[0, 4], [22, 4], [17, 13.5], [5, 13.5]], palette.paper);
  a.outline();
  a.rect(1, 4, 20, 1, ink);
  a.ellipse(11, 3.5, 9, 2, light(BATTER_COLOR[batter], 0.25));
  a.set(7, 3, white).set(8, 3, white);
  a.rect(4, 7, 14, 2, palette.pink, onlyOn(palette.paper));
  return a;
}

/** Curly arrow back: undo. */
export function drawUndo(): PixelArt {
  const a = new PixelArt(20, 18, 1);
  a.ring(11, 10, 8, 3.2, palette.paper, (x, y) => !(x < 11 && y < 9));
  a.poly([[0, 6.5], [8.5, 0], [8.5, 13]], palette.paper);
  a.outline();
  return a;
}

export function drawTick(): PixelArt {
  const a = new PixelArt(20, 16, 1);
  a.poly([[0, 8], [3.5, 4.5], [7.5, 8.5], [16.5, 0], [20, 3.5], [7.5, 16]], palette.paper);
  a.outline();
  return a;
}

/** Overview card and Doll House button: a frosted cupcake with a cherry. */
export function drawBakeryIcon(): PixelArt {
  const a = drawBase("cupcake", "strawberry");
  const icing = 0xfffaf2;
  a.ellipse(24, 27, 16, 5, icing, (_x, y) => y <= 30);
  a.ellipse(24, 21, 11, 5, icing);
  a.ellipse(24, 16, 7, 4, icing);
  a.outline();
  a.rect(14, 26, 20, 1, 0xe8dcd0).rect(17, 21, 14, 1, 0xe8dcd0);
  for (const [x, y, c] of [[13, 24, palette.pink], [19, 22, palette.sky], [27, 24, palette.lemon], [31, 21, palette.mint], [22, 18, palette.lavender], [33, 26, palette.pink], [17, 27, palette.mint]] as const) {
    a.rect(x, y, 2, 1, c);
  }
  a.stamp(cherry(), 21, 3);
  return a;
}
