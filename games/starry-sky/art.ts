/**
 * Procedural pixel art for Starry Sky: the constellation animals (each with
 * the stars that make it and the lines between them), the twinkling stars,
 * the moon, the hint ring, and the icon for the Doll House button.
 *
 * The animals are drawn on one 44×32 grid and shown at one pixel size `A`
 * in the game; stars, moon and hill at the world size `W`.
 */
import { dark, light, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

type Pt = [number, number];
const white = 0xffffff;
const ink = palette.ink;

/** Size of an animal's drawing area in art pixels (plus a 1 px outline margin). */
export const ANIMAL_W = 44;
export const ANIMAL_H = 32;

export type Motion = "hop" | "swim" | "fly";

export interface Animal {
  id: string;
  /** Stars, in animal art pixels (drawing coordinates, margin not counted). */
  stars: Pt[];
  /** Lines between stars, as indices into `stars`. */
  edges: [number, number][];
  motion: Motion;
  draw: () => PixelArt;
}

/** Tiny white glints in the fur, so the animal looks made of starlight. */
function glints(a: PixelArt, body: number, pts: Pt[]) {
  for (const [x, y] of pts) a.set(x, y, white, onlyOn(body));
}

function face(a: PixelArt, ex: number, ey: number, cheek: Pt) {
  a.rect(ex, ey, 2, 2, ink);
  a.set(ex, ey, white);
  a.rect(cheek[0], cheek[1], 2, 1, palette.blush);
}

/** Draw a part on its own layer with its own outline and stamp it on top, so it reads in front. */
function layer(a: PixelArt, draw: (l: PixelArt) => void) {
  const l = new PixelArt(ANIMAL_W, ANIMAL_H, 1);
  draw(l);
  l.outline();
  a.stamp(l);
}

function drawBunny(): PixelArt {
  const a = new PixelArt(ANIMAL_W, ANIMAL_H, 1);
  const c = light(palette.pink, 0.5);
  a.circle(4, 19, 3.5, white);
  a.ellipse(11, 29, 5, 2.5, c);
  a.ellipse(18, 21, 11, 8, c);
  a.outline();
  layer(a, (l) => l.ellipse(25.5, 29, 4, 2.5, c));
  layer(a, (l) => l.ellipse(28.5, 7, 2.5, 7, c).ellipse(34, 6.5, 2.5, 7, c).circle(32, 15.5, 7.5, c));
  a.rect(28, 3, 1, 7, palette.pink, onlyOn(c)).rect(34, 2, 1, 7, palette.pink, onlyOn(c));
  face(a, 33, 13, [35, 17]);
  a.rect(38, 15, 2, 1, palette.pinkDark, onlyOn(c));
  a.rect(11, 15, 6, 1, white, onlyOn(c));
  glints(a, c, [[14, 22], [20, 25], [24, 19], [9, 24]]);
  return a;
}

function drawFish(): PixelArt {
  const a = new PixelArt(ANIMAL_W, ANIMAL_H, 1);
  const c = palette.sky;
  const fin = light(palette.mint, 0.2);
  a.poly([[14, 16], [1, 5], [5, 16], [1, 27]], fin);
  a.poly([[17, 9], [25, 1], [31, 9]], fin);
  a.poly([[21, 23], [26, 29], [29, 23]], fin);
  a.ellipse(24, 16, 14, 9.5, c);
  a.outline();
  for (const x of [16, 21]) a.rect(x, 7, 2, 18, light(c, 0.45), onlyOn(c));
  face(a, 31, 13, [32, 17]);
  a.rect(36, 18, 2, 1, ink, onlyOn(c));
  a.rect(20, 9, 1, 1, white);
  glints(a, c, [[26, 20], [12, 13], [29, 9]]);
  return a;
}

function drawCat(): PixelArt {
  const a = new PixelArt(ANIMAL_W, ANIMAL_H, 1);
  const c = palette.lavender;
  const stripe = dark(c, 0.12);
  // Tail curling up from the back.
  for (let t = 0; t <= 1; t += 0.04) a.circle(9 - t * 6 + Math.sin(t * 3) * 1.5, 18 - t * 14, 2, c);
  for (const x of [11, 26]) a.roundRect(x - 2, 23, 4, 8, 2, c);
  a.ellipse(20, 19, 13, 7.5, c);
  a.outline();
  for (const x of [16, 31]) layer(a, (l) => l.roundRect(x - 2, 23, 4, 8, 2, c));
  a.rect(15, 12, 2, 4, stripe, onlyOn(c)).rect(20, 12, 2, 4, stripe, onlyOn(c)).rect(4, 8, 3, 1, stripe, onlyOn(c));
  layer(a, (l) => l.poly([[27, 11], [29, 1], [34, 8]], c).poly([[34, 8], [38, 1], [41, 11]], c).circle(34, 14, 7.5, c));
  a.set(29, 4, palette.pink).set(29, 5, palette.pink).set(30, 5, palette.pink).set(38, 4, palette.pink).set(38, 5, palette.pink).set(37, 5, palette.pink);
  face(a, 31, 12, [30, 16]);
  a.rect(36, 12, 2, 2, ink).set(36, 12, white);
  a.rect(37, 16, 2, 1, palette.blush);
  a.grid(32, 16, ["kpk", ".k."], { k: ink, p: palette.pinkDark });
  glints(a, c, [[24, 20], [12, 18], [18, 22]]);
  return a;
}

function drawBird(): PixelArt {
  const a = new PixelArt(ANIMAL_W, ANIMAL_H, 1);
  const c = palette.lemon;
  const wing = light(palette.peach, 0.3);
  a.poly([[13, 15], [1, 9], [4, 17], [1, 25], [13, 20]], wing);
  a.ellipse(22, 18, 12, 7.5, c);
  a.circle(32, 13, 6.5, c);
  a.poly([[37, 10], [43, 13.5], [37, 16]], palette.peach);
  a.outline();
  a.rect(18, 21, 8, 2, light(c, 0.5), onlyOn(c));
  layer(a, (l) => l.poly([[14, 15], [15, 9], [19, 3], [22, 1], [25, 3], [28, 9], [29, 15]], wing).ellipse(21.5, 15, 7.5, 2.5, wing));
  a.line(19, 6, 18, 13, dark(wing, 0.12), onlyOn(wing)).line(23, 4, 23, 14, dark(wing, 0.12), onlyOn(wing));
  face(a, 32, 11, [33, 15]);
  glints(a, c, [[12, 19], [31, 21], [9, 17]]);
  return a;
}

function drawCritter(): PixelArt {
  const a = new PixelArt(ANIMAL_W, ANIMAL_H, 1);
  const c = palette.mint;
  a.poly([[11, 11], [13, 0], [20, 7]], c).poly([[24, 7], [31, 0], [33, 11]], c);
  a.ellipse(22, 18, 13, 12, c);
  a.ellipse(15, 30, 4, 2, c).ellipse(29, 30, 4, 2, c);
  a.outline();
  a.set(13, 4, palette.pink).set(14, 5, palette.pink).set(31, 4, palette.pink).set(30, 5, palette.pink);
  a.ellipse(22, 22, 7, 6, light(c, 0.5), onlyOn(c));
  a.rect(16, 14, 3, 3, ink).set(16, 14, white);
  a.rect(25, 14, 3, 3, ink).set(25, 14, white);
  a.rect(13, 18, 3, 1, palette.blush).rect(28, 18, 3, 1, palette.blush);
  a.grid(20, 18, ["k...k", ".kkk."], { k: ink });
  glints(a, c, [[11, 22], [33, 23], [22, 9]]);
  return a;
}

function drawTurtle(): PixelArt {
  const a = new PixelArt(ANIMAL_W, ANIMAL_H, 1);
  const skin = light(palette.mint, 0.25);
  const shell = palette.peach;
  a.poly([[9, 19], [1, 19], [8, 23]], skin);
  a.ellipse(10, 26, 5, 3, skin).ellipse(31, 26, 6, 3, skin);
  a.circle(37, 15, 6, skin);
  // A dome shell: the top half of an ellipse, with a flat rim.
  a.ellipse(21, 19, 15, 15, shell, (_x, y) => y <= 19);
  a.rect(5, 19, 32, 4, light(shell, 0.4));
  a.outline();
  for (const [x, y] of [[21, 11], [14, 16], [28, 16]] as Pt[]) a.circle(x, y, 2.5, dark(shell, 0.15), onlyOn(shell));
  face(a, 38, 13, [39, 17]);
  a.set(42, 17, ink);
  glints(a, shell, [[17, 9], [25, 14], [10, 15]]);
  return a;
}

export const ANIMALS: Animal[] = [
  {
    id: "bunny",
    stars: [[34, 0], [39, 16], [27, 30], [10, 30], [2, 19], [16, 13]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]],
    motion: "hop",
    draw: drawBunny,
  },
  {
    id: "fish",
    stars: [[38, 16], [25, 1], [1, 5], [1, 27], [26, 28]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]],
    motion: "swim",
    draw: drawFish,
  },
  {
    id: "cat",
    stars: [[3, 3], [17, 12], [38, 1], [36, 21], [31, 30], [11, 30]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 1]],
    motion: "hop",
    draw: drawCat,
  },
  {
    id: "bird",
    stars: [[43, 14], [21, 1], [1, 9], [1, 25], [23, 25]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]],
    motion: "fly",
    draw: drawBird,
  },
  {
    id: "critter",
    stars: [[13, 0], [31, 0], [35, 18], [29, 31], [15, 31], [9, 18]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]],
    motion: "hop",
    draw: drawCritter,
  },
  {
    id: "turtle",
    stars: [[42, 14], [21, 4], [1, 19], [10, 29], [31, 29]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]],
    motion: "swim",
    draw: drawTurtle,
  },
];

/** A four-point twinkle star; `lit` ones (already joined) are white and bigger. */
export function drawSkyStar(lit: boolean): PixelArt {
  const a = new PixelArt(13, 13, 1);
  const c = lit ? white : palette.lemon;
  const r = lit ? 6.5 : 5;
  a.poly([[6.5, 6.5 - r], [7.7, 5.3], [6.5 + r, 6.5], [7.7, 7.7], [6.5, 6.5 + r], [5.3, 7.7], [6.5 - r, 6.5], [5.3, 5.3]], c);
  a.rect(5, 5, 3, 3, c);
  a.outline(dark(palette.lavender, 0.45));
  a.rect(6, 6, 1, 1, lit ? palette.lemon : white);
  return a;
}

/** A soft round glow behind a star. */
export function drawGlow(): PixelArt {
  const a = new PixelArt(15, 15);
  a.circle(7.5, 7.5, 7.5, light(palette.lavender, 0.5));
  return a;
}

/** Ring that pulses around the star to go to next. */
export function drawHintRing(): PixelArt {
  const a = new PixelArt(21, 21);
  a.ring(10.5, 10.5, 10.5, 1.5, white);
  return a;
}

/** A crescent moon with a sleepy face. */
export function drawMoon(): PixelArt {
  const a = new PixelArt(24, 24, 1);
  a.circle(12, 12, 12, palette.lemon);
  const bite = new PixelArt(24, 24, 1).circle(18, 8, 10, white);
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (bite.get(x, y) !== -1) a.clear(x, y);
  a.outline();
  a.grid(5, 13, ["k.k", ".k."], { k: ink });
  a.rect(4, 16, 2, 1, palette.blush);
  a.rect(4, 6, 1, 3, white, onlyOn(palette.lemon));
  return a;
}

/** Finger for the "draw from star to star" hint. */
export function drawHand(): PixelArt {
  const a = new PixelArt(16, 20, 1);
  a.roundRect(5, 0, 4, 11, 2, white);
  a.roundRect(2, 8, 12, 11, 3, white);
  a.rect(9, 6, 3, 5, white);
  a.rect(12, 7, 2, 4, white);
  a.outline();
  a.line(9, 9, 9, 11, light(ink, 0.6)).line(12, 9, 12, 11, light(ink, 0.6));
  return a;
}

/** A round bit of night sky with a little constellation: the Doll House button that opens Starry Sky. */
export function drawStarrySkyIcon(): PixelArt {
  const a = new PixelArt(18, 18, 1);
  const night = 0x3b3f8f;
  a.circle(9, 9, 9, night);
  const pts: Pt[] = [[4, 11], [8, 5], [13, 7], [14, 13]];
  for (let i = 0; i < pts.length - 1; i++) a.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], light(palette.lavender, 0.2), onlyOn(night));
  a.outline();
  for (const [x, y] of pts) a.grid(x - 1, y - 1, [".y.", "yWy", ".y."], { y: palette.lemon, W: white });
  a.set(5, 15, white).set(11, 15, light(palette.sky, 0.3)).set(3, 6, light(palette.sky, 0.3));
  return a;
}
