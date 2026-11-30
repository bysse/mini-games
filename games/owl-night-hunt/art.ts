/**
 * Procedural pixel art for Owl Night Hunt: the moonlit garden (moon, stars,
 * bushes, flowers, a cosy house, the owl's tree), the things hidden in it
 * (sleepy fireflies, a hedgehog, a lost teddy, …) and the Doll House button.
 *
 * Everything in the world is drawn at one pixel size `W` in the game; the owl
 * itself is a critter at the critter size.
 */
import { dark, light, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

const ink = palette.ink;
const white = 0xffffff;
const moon = 0xfff3c4;
const glow = 0xfff27a;
const bark = 0x9a6a5a;
const leaf = 0x5fa58a;

type Pt = [number, number];

// --- Sky

export function drawMoon(): PixelArt {
  const a = new PixelArt(30, 30, 1);
  a.circle(15, 15, 15, moon);
  a.outline();
  const on = onlyOn(moon);
  a.circle(10, 11, 3.2, dark(moon, 0.1), on).circle(20, 19, 4.2, dark(moon, 0.1), on).circle(19, 8, 2, dark(moon, 0.1), on);
  a.circle(10, 20, 2, dark(moon, 0.08), on);
  // A sleepy smile so the night feels friendly.
  a.dots([[9, 15], [10, 16], [11, 16], [12, 15]], ink, on);
  a.dots([[18, 15], [19, 16], [20, 16], [21, 15]], ink, on);
  a.dots([[14, 20], [15, 21], [16, 20]], ink, on);
  a.rect(6, 18, 2, 1, palette.blush, on).rect(22, 18, 2, 1, palette.blush, on);
  return a;
}

/** A twinkly star: big (plus with a bright heart) or small (one dot and four arms). */
export function drawStar(big: boolean): PixelArt {
  if (!big) return new PixelArt(3, 3).grid(0, 0, [".y.", "yWy", ".y."], { y: light(glow, 0.3), W: white });
  return new PixelArt(5, 5).grid(0, 0, ["..y..", "..y..", "yyWyy", "..y..", "..y.."], { y: light(glow, 0.3), W: white });
}

// --- Garden things (drawn bright; the night overlay darkens them)

export function drawBush(w: number, h: number, seed: number, color = leaf): PixelArt {
  const a = new PixelArt(w, h, 1);
  // A dome with round leafy bumps along its top.
  const n = Math.max(3, Math.round(w / 10));
  const bumps: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const r = h * (0.3 + 0.06 * Math.sin(seed * 1.7 + i * 2.3));
    const top = h * 0.55 - Math.sqrt(1 - (2 * t - 1) ** 2) * h * 0.3;
    bumps.push([t * w, top + r * 0.4, r]);
  }
  a.ellipse(w / 2, h * 0.62, w / 2, h * 0.45, color);
  a.rect(w * 0.07, h * 0.62, w * 0.86, h * 0.38 + 1, color);
  for (const [x, y, r] of bumps) a.circle(x, y, r, color);
  a.outline();
  const on = onlyOn(color);
  a.rect(0, h - 3, w, 3, dark(color, 0.18), on);
  for (const [x, y, r] of bumps) a.circle(x - r * 0.3, y - r * 0.35, r * 0.38, light(color, 0.22), on);
  for (const [x, y] of [[w * 0.3, h * 0.72], [w * 0.68, h * 0.66]] as Pt[]) a.grid(x - 1, y, ["k.k", ".k."], { k: dark(color, 0.3) });
  return a;
}

export function drawFlower(color: number): PixelArt {
  const a = new PixelArt(9, 14, 1);
  a.rect(4, 5, 1, 9, 0x6fbf7a);
  a.poly([[4, 10], [0, 8], [1, 11]], 0x6fbf7a);
  for (const [x, y] of [[4, 1], [2, 3], [6, 3], [3, 5.5], [5.5, 5.5]] as Pt[]) a.circle(x + 0.5, y, 1.6, color);
  a.outline();
  a.circle(4.5, 3.6, 1.1, palette.lemon);
  return a;
}

export function drawGrass(): PixelArt {
  const a = new PixelArt(11, 7, 1);
  const g = 0x7cc98a;
  a.poly([[0, 7], [2, 0], [4, 7]], g).poly([[3, 7], [6, 1], [8, 7]], g).poly([[6, 7], [10, 2], [11, 7]], g);
  a.outline();
  return a;
}

export function drawRock(w: number): PixelArt {
  const h = Math.round(w * 0.6);
  const a = new PixelArt(w, h, 1);
  const c = 0xb9b3cf;
  a.ellipse(w / 2, h * 0.6, w / 2, h * 0.6, c);
  a.rect(0, h - 2, w, 2, c);
  a.outline();
  a.ellipse(w * 0.38, h * 0.38, w * 0.18, h * 0.16, light(c, 0.4), onlyOn(c));
  return a;
}

export function drawFence(posts: number): PixelArt {
  const w = posts * 8 - 2;
  const a = new PixelArt(w, 20, 1);
  const wood = 0xe9d3b5;
  for (let i = 0; i < posts; i++) a.poly([[i * 8, 4], [i * 8 + 3, 0], [i * 8 + 6, 4], [i * 8 + 6, 20], [i * 8, 20]], wood);
  a.rect(0, 7, w, 3, wood).rect(0, 14, w, 3, wood);
  a.outline();
  for (let i = 0; i < posts; i++) a.rect(i * 8 + 4, 4, 1, 16, dark(wood, 0.12), onlyOn(wood));
  return a;
}

export function drawPond(w: number): PixelArt {
  const h = Math.round(w * 0.32);
  const a = new PixelArt(w, h, 1);
  const water = 0x7ab8e6;
  a.ellipse(w / 2, h / 2, w / 2, h / 2, water);
  a.outline();
  const on = onlyOn(water);
  a.rect(w * 0.25, h * 0.3, w * 0.2, 1, light(water, 0.5), on).rect(w * 0.55, h * 0.62, w * 0.25, 1, light(water, 0.5), on);
  // The moon's reflection.
  a.ellipse(w * 0.62, h * 0.38, 2.5, 1.6, moon, on);
  return a;
}

/** A little cottage; its window is in `HOUSE_WINDOW` so a warm glow can sit over it. */
export const HOUSE_W = 40;
export const HOUSE_H = 38;
export const HOUSE_WINDOW = { x: 9, y: 22, w: 9, h: 8 } as const;
export function drawHouse(): PixelArt {
  const a = new PixelArt(HOUSE_W, HOUSE_H, 1);
  const wall = 0xffd9b8;
  const roof = 0xe0809a;
  a.rect(30, 2, 5, 12, 0xc98f7a); // chimney
  a.rect(4, 16, 32, 22, wall);
  a.poly([[0, 18], [20, 2], [40, 18]], roof);
  a.outline();
  const W = HOUSE_WINDOW;
  a.rect(W.x, W.y, W.w, W.h, 0xffd56a).rect(W.x + 4, W.y, 1, W.h, ink).rect(W.x, W.y + 4, W.w, 1, ink);
  a.rect(W.x - 1, W.y - 1, W.w + 2, 1, ink).rect(W.x - 1, W.y + W.h, W.w + 2, 1, ink);
  a.rect(W.x - 1, W.y, 1, W.h, ink).rect(W.x + W.w, W.y, 1, W.h, ink);
  a.rect(23, 25, 8, 13, 0xb5706a).rect(22, 24, 10, 1, ink).rect(22, 25, 1, 13, ink).rect(31, 25, 1, 13, ink);
  a.set(29, 31, palette.lemon);
  a.line(6, 16, 20, 4, light(roof, 0.35), onlyOn(roof));
  return a;
}

/** A round tree far away in the garden. */
export function drawTree(seed: number): PixelArt {
  const a = new PixelArt(34, 46, 1);
  a.rect(14, 26, 6, 20, bark);
  a.circle(17, 15, 13, leaf).circle(9, 21, 8, leaf).circle(25, 21, 8, leaf);
  a.outline();
  const on = onlyOn(leaf);
  a.circle(12 + (seed % 3), 10, 4, light(leaf, 0.25), on);
  a.circle(22, 24, 5, dark(leaf, 0.15), on);
  a.rect(15, 30, 1, 12, dark(bark, 0.2), onlyOn(bark));
  return a;
}

/**
 * The owl's own tree at the left edge: a tall trunk with one branch reaching
 * right where the owl sits. Drawn dusky (it stands in front of the dark) with
 * moonlight on the branch's top. `OWL_SEAT` is where the owl's feet go.
 */
export const OWL_TREE_W = 64;
export const OWL_TREE_H = 360;
export const OWL_SEAT = { x: 46, y: 62 } as const;
export function drawOwlTree(): PixelArt {
  const a = new PixelArt(OWL_TREE_W, OWL_TREE_H, 1);
  const b = 0x5a3f5c;
  const lv = 0x2f5f63;
  a.rect(0, 20, 14, OWL_TREE_H - 20, b);
  a.poly([[8, 72], [30, 62], [64, 60], [64, 66], [32, 70], [10, 82]], b);
  a.poly([[40, 62], [48, 54], [50, 56], [44, 63]], b); // twig
  a.circle(10, 16, 18, lv).circle(30, 6, 14, lv).circle(-2, 40, 12, lv);
  a.outline();
  const hi = light(b, 0.35);
  a.line(12, 72, 30, 63, hi, onlyOn(b)).line(30, 63, 63, 61, hi, onlyOn(b));
  a.rect(11, 30, 2, OWL_TREE_H - 30, light(b, 0.2), onlyOn(b));
  for (let y = 100; y < OWL_TREE_H; y += 23) a.rect(4, y, 3, 1, dark(b, 0.25), onlyOn(b));
  const lon = onlyOn(lv);
  a.circle(22, 4, 5, light(lv, 0.2), lon).circle(6, 10, 4, light(lv, 0.2), lon);
  a.dots([[52, 55], [53, 54], [54, 54]], 0x7fbf8f); // a little leaf on the twig
  return a;
}

// --- Things to find

export const KINDS = ["fireflies", "hedgehog", "teddy", "ball", "acorns", "mushroom", "snail", "frog"] as const;
export type Kind = (typeof KINDS)[number];
/** hidden: how it waits in the dark; found: lit and happy; yawn: hedgehog waking up. */
export type Look = "hidden" | "found" | "yawn";

/** One firefly, with its tail light off (asleep) or glowing. */
export function drawFirefly(lit: boolean): PixelArt {
  const a = new PixelArt(9, 7, 1);
  a.ellipse(3, 3.5, 3, 2.6, 0x6a5a8a);
  a.ellipse(7, 4, 2.2, 2.2, lit ? glow : 0xcfc7a0);
  a.ellipse(4, 1, 2.2, 1.4, light(palette.sky, 0.6));
  a.outline();
  a.set(1, 3, white).set(2, 3, ink);
  if (lit) a.set(7, 3, white);
  return a;
}

/** The three fireflies together, for the tray. */
function drawFireflies(lit: boolean): PixelArt {
  const a = new PixelArt(22, 18, 1);
  const f = drawFirefly(lit);
  a.stamp(f, 0, 2).stamp(f, 12, 0).stamp(f, 7, 10);
  return a;
}

function drawHedgehog(look: Look): PixelArt {
  const a = new PixelArt(26, 17, 1);
  const spike = 0x9c7b6a;
  const face = 0xffd2b0;
  // Spiky back.
  const pts: Pt[] = [[24, 16], [3, 16]];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const ang = Math.PI * (1 - t);
    const r = i % 2 ? 10 : 8;
    pts.push([14 + Math.cos(ang) * r * 1.15, 15 - Math.sin(ang) * r]);
  }
  a.poly(pts, spike);
  a.ellipse(5.5, 12, 5.5, 4.5, face);
  a.rect(9, 15, 3, 2, face).rect(17, 15, 3, 2, face);
  a.outline();
  a.set(0, 12, ink);
  const on = onlyOn(spike);
  for (const [x, y] of [[10, 7], [14, 5], [18, 7], [13, 10], [18, 11], [21, 12]] as Pt[]) a.line(x, y, x + 2, y - 2, dark(spike, 0.25), on);
  a.set(1, 11, ink);
  if (look === "hidden") {
    a.dots([[4, 11], [5, 12], [6, 11]], ink);
  } else if (look === "yawn") {
    a.dots([[4, 11], [5, 11], [6, 11]], ink);
    a.ellipse(4, 14, 1.4, 1.6, palette.pinkDark).set(4, 13, ink);
  } else {
    a.rect(5, 10, 2, 2, ink).set(5, 10, white);
    a.dots([[3, 14], [4, 15], [5, 14]], ink);
  }
  a.rect(7, 13, 2, 1, palette.blush, onlyOn(face));
  return a;
}

function drawTeddy(): PixelArt {
  const a = new PixelArt(20, 22, 1);
  const fur = 0xd99a6c;
  a.circle(4, 3, 3, fur).circle(16, 3, 3, fur);
  a.circle(10, 8, 7, fur);
  a.ellipse(10, 17, 7, 5.5, fur);
  a.circle(3, 20, 3, fur).circle(17, 20, 3, fur);
  a.outline();
  const on = onlyOn(fur);
  a.circle(4, 3, 1.3, palette.blush, on).circle(16, 3, 1.3, palette.blush, on);
  a.ellipse(10, 10.5, 3, 2.2, light(fur, 0.5), on);
  a.ellipse(10, 18, 4, 3, light(fur, 0.35), on);
  a.rect(7, 7, 1, 2, ink).rect(13, 7, 1, 2, ink);
  a.rect(9, 9, 3, 1, ink).set(10, 10, ink);
  a.rect(4, 9, 2, 1, palette.blush).rect(15, 9, 2, 1, palette.blush);
  // A little bow tie.
  a.grid(7, 13, ["PP.PP", "PPPPP", "PP.PP"], { P: palette.sky });
  return a;
}

function drawBall(): PixelArt {
  const a = new PixelArt(15, 15, 1);
  a.circle(7.5, 7.5, 7.5, palette.pink);
  a.outline();
  const on = onlyOn(palette.pink);
  a.rect(0, 6, 15, 3, white, on);
  a.circle(7.5, 7.5, 2.2, palette.lemon, on);
  a.rect(3, 2, 2, 2, light(palette.pink, 0.6), on);
  return a;
}

function drawAcorns(): PixelArt {
  const a = new PixelArt(22, 13, 1);
  const nut = 0xe0a05a;
  const cap = 0x9a6a4a;
  for (const [x, y] of [[4, 4], [17, 4], [10.5, 6]] as Pt[]) {
    a.ellipse(x, y + 3, 3.4, 3.8, nut);
    a.ellipse(x, y, 4, 2.2, cap);
    a.rect(x, y - 3.5, 1, 2, cap);
  }
  a.outline();
  for (const [x, y] of [[4, 4], [17, 4], [10.5, 6]] as Pt[]) {
    a.set(x - 2, y + 3, light(nut, 0.5), onlyOn(nut));
    a.set(x - 1, y - 1, light(cap, 0.3), onlyOn(cap));
  }
  return a;
}

function drawMushroom(look: Look): PixelArt {
  const a = new PixelArt(16, 16, 1);
  const cap = look === "hidden" ? 0xb59ce0 : palette.lavender;
  const stem = 0xfff0dc;
  a.rect(5, 8, 6, 8, stem);
  a.ellipse(8, 7, 8, 6, cap);
  a.rect(0, 7, 16, 2, cap);
  a.outline();
  const on = onlyOn(cap);
  a.circle(4, 5, 1.4, white, on).circle(10, 3, 1.6, white, on).circle(12, 7, 1.1, white, on);
  if (look !== "hidden") {
    a.rect(6, 11, 1, 1, ink).rect(9, 11, 1, 1, ink).dots([[7, 13], [8, 13]], ink);
    a.set(5, 12, palette.blush).set(10, 12, palette.blush);
  } else {
    a.dots([[6, 12], [9, 12]], ink);
  }
  return a;
}

function drawSnail(look: Look): PixelArt {
  const a = new PixelArt(22, 15, 1);
  const shell = 0xf2a2b8;
  const body = 0xbfe3a8;
  if (look === "found") {
    a.rect(1, 11, 20, 4, body);
    a.rect(1, 4, 4, 9, body);
    a.rect(1, 1, 1, 4, body).rect(4, 1, 1, 4, body);
  } else {
    a.rect(7, 12, 13, 3, body);
  }
  a.circle(13, 7.5, 7, shell);
  a.outline();
  a.ring(13, 7.5, 4.5, 1, dark(shell, 0.25), onlyOn(shell));
  a.rect(13, 7, 2, 2, dark(shell, 0.25), onlyOn(shell));
  a.rect(10, 3, 2, 1, light(shell, 0.5), onlyOn(shell));
  if (look === "found") {
    a.set(1, 0, ink).set(4, 0, ink);
    a.set(2, 6, ink).set(4, 6, ink);
    a.set(3, 8, ink);
  }
  return a;
}

function drawFrog(look: Look): PixelArt {
  const a = new PixelArt(20, 15, 1);
  const g = 0x8fdc8a;
  a.circle(5, 4, 3.5, g).circle(15, 4, 3.5, g);
  a.ellipse(10, 10, 9.5, 5.5, g);
  a.outline();
  const on = onlyOn(g);
  a.ellipse(10, 12, 6, 2.5, light(g, 0.45), on);
  if (look === "hidden") {
    a.dots([[4, 4], [5, 5], [6, 4]], ink).dots([[14, 4], [15, 5], [16, 4]], ink);
    a.dots([[8, 9], [9, 9], [10, 9], [11, 9]], ink);
  } else {
    a.circle(5, 4, 2, white).circle(15, 4, 2, white);
    a.rect(5, 4, 1, 2, ink).rect(15, 4, 1, 2, ink);
    a.dots([[7, 8], [8, 9], [9, 9], [10, 9], [11, 9], [12, 8]], ink);
  }
  a.rect(3, 9, 2, 1, palette.blush, on).rect(15, 9, 2, 1, palette.blush, on);
  return a;
}

/** A thing to find, as it looks in the dark (hidden) or once found. */
export function drawItem(kind: Kind, look: Look): PixelArt {
  switch (kind) {
    case "fireflies":
      return drawFireflies(look !== "hidden");
    case "hedgehog":
      return drawHedgehog(look);
    case "teddy":
      return drawTeddy();
    case "ball":
      return drawBall();
    case "acorns":
      return drawAcorns();
    case "mushroom":
      return drawMushroom(look);
    case "snail":
      return drawSnail(look);
    case "frog":
      return drawFrog(look);
  }
}

/** The tray picture of something still to find: a soft shadow shape. */
export function drawSilhouette(kind: Kind): PixelArt {
  const shade = light(palette.inkSoft, 0.35);
  return drawItem(kind, "found").map((c) => (c === ink ? palette.inkSoft : shade));
}

/** A little "z" floating over sleepers. */
export function drawZ(): PixelArt {
  return new PixelArt(5, 5).grid(0, 0, ["wwwww", "...w.", "..w..", ".w...", "wwwww"], { w: white });
}

// --- Doll House button

/** Two big glowing owl eyes in the night, with a crescent moon: the Doll House button. */
export function drawOwlNightHuntIcon(): PixelArt {
  const a = new PixelArt(20, 18, 1);
  const night = 0x3a3a78;
  a.roundRect(0, 0, 20, 18, 4, night);
  a.outline();
  const on = onlyOn(night);
  a.circle(15, 5, 3.6, moon, on).circle(17, 3.6, 2.6, night, onlyOn(moon));
  a.set(4, 3, white).set(9, 2, light(glow, 0.3));
  for (const x of [6, 14]) {
    a.circle(x, 11, 3.6, ink, on);
    a.circle(x, 11, 2.8, glow, onlyOn(ink));
    a.rect(x - 1, 10, 2, 3, ink).set(x - 1, 10, white);
  }
  a.grid(9, 13, ["kk", "bb"], { k: ink, b: palette.peach });
  return a;
}
