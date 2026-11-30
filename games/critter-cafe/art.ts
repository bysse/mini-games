/**
 * Procedural pixel art for the Critter Café: stackable food layers for
 * sandwiches, cakes and ice creams, plus the plate, counter bits and jar.
 * Layers are bottom-centred; `rise` is how much each one lifts the stack (less
 * than its height, so layers tuck into each other).
 */
import { dark, light, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

const white = 0xffffff;
const bun = 0xf2b45c;
const sponge = 0xffe3a3;
const choco = 0xa86b4c;
const green = 0x7ed36b;
const red = 0xff5a6e;

export type Food = "sandwich" | "cake" | "icecream";
export type Role = "base" | "middle" | "top";

export interface Ingredient {
  id: string;
  food: Food;
  role: Role;
  /** Art pixels this layer adds to the stack height. */
  rise: number;
  /** Art pixels that hang down over the layer below (drips, wavy edges). */
  sink?: number;
  draw: () => PixelArt;
}

// --- Sandwich

function bunBottom(): PixelArt {
  const a = new PixelArt(40, 9, 1);
  a.roundRect(1, 0, 38, 8, 3, bun);
  a.outline();
  a.rect(2, 1, 36, 1, light(bun, 0.4));
  a.rect(3, 6, 34, 1, dark(bun, 0.15));
  return a;
}

function bunTop(): PixelArt {
  const a = new PixelArt(40, 15, 1);
  a.ellipse(20, 13, 19, 13, bun);
  const top = a.filter((_x, y) => y <= 13);
  top.outline();
  top.rect(1, 13, 38, 1, dark(bun, 0.2), onlyOn(bun));
  for (const [x, y] of [[10, 5], [16, 3], [23, 4], [29, 6], [14, 8], [26, 9], [20, 7]]) top.rect(x, y, 2, 1, 0xfff6dc);
  top.rect(8, 3, 3, 1, light(bun, 0.45)).rect(6, 4, 2, 2, light(bun, 0.45));
  return top;
}

function lettuce(): PixelArt {
  const a = new PixelArt(44, 7, 1);
  a.rect(1, 2, 42, 3, green);
  for (let x = 2; x < 43; x += 5) a.circle(x, 4.5, 2.2, green);
  a.outline();
  for (let x = 4; x < 42; x += 5) a.set(x, 3, light(green, 0.4));
  return a;
}

function cheese(): PixelArt {
  const a = new PixelArt(42, 8, 1);
  const c = 0xffd54a;
  a.rect(1, 0, 40, 3, c);
  a.poly([[8, 2], [14, 2], [11, 7]], c).poly([[26, 2], [33, 2], [29.5, 7]], c);
  a.outline();
  a.set(5, 1, white).set(20, 1, dark(c, 0.12)).set(35, 1, dark(c, 0.12));
  return a;
}

function tomato(): PixelArt {
  const a = new PixelArt(40, 6, 1);
  for (const x of [7, 20, 33]) a.ellipse(x, 3, 6.5, 2.6, red);
  a.outline();
  for (const x of [7, 20, 33]) a.set(x - 2, 2, light(red, 0.5)).set(x + 2, 3, 0xffd0d6);
  return a;
}

function ham(): PixelArt {
  const a = new PixelArt(42, 6, 1);
  const c = 0xffa6b8;
  a.roundRect(1, 1, 40, 4, 2, c);
  a.outline();
  a.rect(3, 2, 36, 1, light(c, 0.35));
  return a;
}

function cucumber(): PixelArt {
  const a = new PixelArt(40, 6, 1);
  const c = 0x5fbf6f;
  for (const x of [6, 15, 24, 33]) a.ellipse(x, 3, 4.5, 2.4, c);
  a.outline();
  for (const x of [6, 15, 24, 33]) a.rect(x - 2, 3, 4, 1, 0xd8f5c8);
  return a;
}

// --- Cake

function cakeLayer(color: number): () => PixelArt {
  return () => {
    const a = new PixelArt(40, 10, 1);
    a.rect(1, 0, 38, 10, color);
    a.outline();
    a.rect(2, 1, 36, 1, light(color, 0.35));
    for (const [x, y] of [[6, 4], [13, 6], [21, 3], [28, 7], [34, 4], [17, 8]]) a.set(x, y, dark(color, 0.18));
    return a;
  };
}

function cream(): PixelArt {
  const a = new PixelArt(42, 6, 1);
  a.rect(1, 1, 40, 3, white);
  for (let x = 3; x < 41; x += 6) a.circle(x, 4, 2, white);
  a.outline();
  return a;
}

function jam(): PixelArt {
  const a = new PixelArt(40, 5, 1);
  const c = 0xe0405e;
  a.rect(1, 0, 38, 3, c);
  a.circle(10, 3, 1.6, c).circle(27, 3.2, 1.8, c);
  a.outline();
  a.rect(3, 1, 8, 1, light(c, 0.45));
  return a;
}

function strawberries(): PixelArt {
  const a = new PixelArt(40, 8, 1);
  for (const x of [6, 15, 24, 33]) a.poly([[x - 4, 1], [x + 4, 1], [x, 7.5]], red);
  a.outline();
  for (const x of [6, 15, 24, 33]) {
    a.rect(x - 2, 0, 5, 1, green);
    a.set(x - 1, 3, 0xfff0a0).set(x + 1, 4, 0xfff0a0);
  }
  return a;
}

function frosting(color: number, deco: "cherry" | "sprinkles"): () => PixelArt {
  return () => {
    const a = new PixelArt(42, 16, 1);
    a.roundRect(1, 7, 40, 5, 2, color);
    for (const x of [5, 13, 22, 31, 37]) a.rect(x, 11, 3, 2 + (x % 3), color);
    if (deco === "cherry") {
      a.circle(21, 4, 3.6, red);
      a.line(21, 1, 24, 0, dark(green, 0.2));
    }
    a.outline();
    a.rect(3, 8, 34, 1, light(color, 0.45));
    if (deco === "cherry") a.set(20, 3, white);
    else for (const [x, y, c] of [[6, 9, palette.sky], [12, 10, palette.lemon], [19, 9, palette.mint], [26, 10, palette.pink], [33, 9, palette.lemon], [37, 10, palette.sky]] as const) a.rect(x, y, 2, 1, c);
    return a;
  };
}

// --- Ice cream

function cone(): PixelArt {
  const a = new PixelArt(24, 26, 1);
  const c = 0xe8a95b;
  a.poly([[1, 1], [23, 1], [12, 25.5]], c);
  a.outline();
  for (let i = -20; i < 24; i += 5) a.line(i, 1, i + 20, 21, dark(c, 0.15), onlyOn(c));
  for (let i = 4; i < 44; i += 5) a.line(i, 1, i - 20, 21, dark(c, 0.15), onlyOn(c));
  a.rect(1, 1, 22, 2, light(c, 0.3), onlyOn(c));
  return a;
}

function scoop(color: number): () => PixelArt {
  return () => {
    const a = new PixelArt(28, 18, 1);
    a.ellipse(14, 9, 12.5, 8.5, color);
    for (const x of [4, 10, 17, 23]) a.circle(x, 15, 2.5, color);
    a.outline();
    a.ellipse(9, 5, 3, 1.6, light(color, 0.5));
    return a;
  };
}

function cherry(): PixelArt {
  const a = new PixelArt(12, 13, 1);
  a.circle(5.5, 8.5, 4, red);
  a.line(6, 4, 9, 0, dark(green, 0.2));
  a.outline();
  a.set(4, 7, white);
  return a;
}

function whipped(): PixelArt {
  const a = new PixelArt(20, 14, 1);
  a.ellipse(10, 11, 9, 3, white).ellipse(10, 7, 6.5, 3, white).ellipse(10, 3.5, 3.5, 2.5, white);
  a.outline();
  a.set(12, 1, palette.pink).set(6, 9, palette.sky).set(14, 6, palette.lemon);
  return a;
}

export const INGREDIENTS: Ingredient[] = [
  { id: "bun-bottom", food: "sandwich", role: "base", rise: 7, draw: bunBottom },
  { id: "lettuce", food: "sandwich", role: "middle", rise: 4, sink: 2, draw: lettuce },
  { id: "cheese", food: "sandwich", role: "middle", rise: 3, sink: 5, draw: cheese },
  { id: "tomato", food: "sandwich", role: "middle", rise: 4, draw: tomato },
  { id: "ham", food: "sandwich", role: "middle", rise: 4, draw: ham },
  { id: "cucumber", food: "sandwich", role: "middle", rise: 4, draw: cucumber },
  { id: "bun-top", food: "sandwich", role: "top", rise: 13, draw: bunTop },

  { id: "sponge", food: "cake", role: "base", rise: 9, draw: cakeLayer(sponge) },
  { id: "choco", food: "cake", role: "base", rise: 9, draw: cakeLayer(choco) },
  { id: "cream", food: "cake", role: "middle", rise: 4, sink: 2, draw: cream },
  { id: "jam", food: "cake", role: "middle", rise: 3, sink: 2, draw: jam },
  { id: "strawberries", food: "cake", role: "middle", rise: 6, draw: strawberries },
  { id: "frosting-pink", food: "cake", role: "top", rise: 12, sink: 4, draw: frosting(palette.pink, "cherry") },
  { id: "frosting-choco", food: "cake", role: "top", rise: 12, sink: 4, draw: frosting(0x7a4a3a, "sprinkles") },

  { id: "cone", food: "icecream", role: "base", rise: 22, draw: cone },
  { id: "vanilla", food: "icecream", role: "middle", rise: 11, sink: 3, draw: scoop(0xfff3c4) },
  { id: "strawberry", food: "icecream", role: "middle", rise: 11, sink: 3, draw: scoop(palette.pink) },
  { id: "chocolate", food: "icecream", role: "middle", rise: 11, sink: 3, draw: scoop(choco) },
  { id: "mint", food: "icecream", role: "middle", rise: 11, sink: 3, draw: scoop(palette.mint) },
  { id: "cherry", food: "icecream", role: "top", rise: 9, sink: 2, draw: cherry },
  { id: "whipped", food: "icecream", role: "top", rise: 10, draw: whipped },
];

export const byId = (id: string) => INGREDIENTS.find((i) => i.id === id)!;

// --- Scene bits

export function drawPlate(): PixelArt {
  const a = new PixelArt(56, 8, 1);
  a.ellipse(28, 4, 27, 3.6, white);
  a.outline();
  a.ellipse(28, 3.5, 20, 1.8, light(palette.sky, 0.6));
  return a;
}

/** Tip jar, 26×30, with `fill` of 0..1 coins. */
export function drawJar(fill: number): PixelArt {
  const a = new PixelArt(26, 30, 1);
  a.roundRect(2, 5, 22, 25, 4, light(palette.sky, 0.7));
  a.rect(5, 1, 16, 5, palette.peach);
  a.outline();
  const coins = 0xffcf3f;
  const top = Math.round(28 - fill * 21);
  for (let y = 28; y >= top; y -= 3) {
    for (let x = 4 + ((y / 3) % 2) * 2; x < 22; x += 4) a.ellipse(x + 1, y, 2, 1.2, coins, onlyOn(light(palette.sky, 0.7), coins));
  }
  a.rect(5, 8, 1, 14, white, onlyOn(light(palette.sky, 0.7)));
  a.rect(5, 2, 16, 1, light(palette.peach, 0.4));
  return a;
}

/** Overview card icon: a cheerful layered sandwich-cake, 40×36. */
export function drawCafeIcon(): PixelArt {
  const a = new PixelArt(44, 40, 1);
  let y = 38;
  for (const id of ["bun-bottom", "cheese", "tomato", "lettuce", "bun-top"]) {
    const ing = byId(id);
    const l = ing.draw();
    const w = l.w - 2 * l.margin;
    const h = l.h - 2 * l.margin;
    a.stamp(l, Math.round((44 - w) / 2), y + (ing.sink ?? 0) - h);
    y -= ing.rise;
  }
  return a;
}
