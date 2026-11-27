/**
 * Procedural pixel art for Critter Spa: tools, tub, mud, bubbles, droplets
 * and little effects. Pixi-free (returns PixelArt) so the overview page can
 * use `drawSpaIcon` for its card.
 */
import { drawCritter, type CritterLook } from "@shared/critter";
import { dark, light, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

const white = 0xffffff;
const ink = palette.ink;
export const strawberryRed = 0xff5a72;
const mud = 0xa0704f;
const leaf = 0x6cc48f;
const chrome = 0xdfe5f2;
const wood = 0xd9a873;

// --- Tools. Each returns art plus the grip (where the finger holds it) and
// the active point (what touches the critter), both in art pixels.

export interface ToolArt {
  art: PixelArt;
  grip: [number, number];
  active: [number, number];
}

export function drawSoap(): ToolArt {
  const a = new PixelArt(30, 26);
  const c = palette.pink;
  a.roundRect(2, 9, 26, 15, 4, c);
  a.circle(9, 6.5, 4, white);
  a.circle(16.5, 4, 3, white);
  a.circle(22, 7, 2.2, white);
  a.outline();
  // Bubble shading
  a.ring(9, 6.5, 4, 1, palette.sky, onlyOn(white));
  a.ring(16.5, 4, 3, 1, palette.sky, onlyOn(white));
  a.set(7, 4, white);
  a.set(15, 2, white);
  // Bar: lighter top face, darker bottom.
  a.rect(2, 19, 26, 5, dark(c, 0.15), onlyOn(c));
  a.rect(4, 10, 22, 3, light(c, 0.35), onlyOn(c));
  // Embossed heart
  const h = light(c, 0.3);
  a.circle(13, 15, 1.6, h, onlyOn(c, dark(c, 0.15)));
  a.circle(17, 15, 1.6, h, onlyOn(c, dark(c, 0.15)));
  a.poly([[11.2, 15.5], [18.8, 15.5], [15, 19.5]], h, onlyOn(c, dark(c, 0.15)));
  return { art: a, grip: [15, 16], active: [15, 16] };
}

export function drawShower(): ToolArt {
  const a = new PixelArt(36, 30);
  const handle = palette.mint;
  // Handle goes down-right from the head so the drops fall clear of it.
  a.poly([[14, 8], [19, 5], [34, 23], [29, 28]], handle);
  a.ellipse(11, 9, 10, 7, chrome);
  a.rect(3, 12, 16, 4, chrome);
  a.outline();
  a.poly([[14, 8], [19, 5], [34, 23], [29, 28]], handle);
  a.poly([[17, 6], [19, 5], [34, 23], [33, 24]], light(handle, 0.4), onlyOn(handle));
  a.poly([[14, 8], [15, 7.5], [30, 27], [29, 28]], dark(handle, 0.2), onlyOn(handle));
  a.ellipse(11, 9, 10, 7, chrome);
  a.rect(3, 12, 16, 4, chrome);
  a.ellipse(8, 6, 4, 2, white, onlyOn(chrome));
  // Nozzle plate along the bottom with holes.
  a.rect(3, 14, 16, 2, dark(chrome, 0.3));
  a.rect(2, 16, 18, 1, ink);
  for (let x = 4; x < 19; x += 3) a.set(x, 15, palette.sky);
  return { art: a, grip: [31, 25], active: [11, 17] };
}

export function drawTowel(): ToolArt {
  const a = new PixelArt(32, 24);
  const c = palette.sky;
  a.roundRect(1, 2, 30, 20, 3, c);
  a.outline();
  // Fold: front flap a little lighter.
  a.rect(2, 12, 28, 9, light(c, 0.25), onlyOn(c));
  a.rect(2, 11, 28, 1, dark(c, 0.25), onlyOn(c));
  a.rect(2, 20, 28, 2, dark(c, 0.15), onlyOn(c, light(c, 0.25)));
  // Stripes
  for (const x of [6, 24]) {
    a.rect(x, 3, 2, 19, palette.pink, onlyOn(c, light(c, 0.25), dark(c, 0.15), dark(c, 0.25)));
  }
  // Fringe
  for (let x = 3; x < 30; x += 2) a.set(x, 23, ink);
  a.rect(3, 4, 2, 6, light(c, 0.55), onlyOn(c));
  return { art: a, grip: [16, 14], active: [16, 12] };
}

export function drawBrush(): ToolArt {
  const a = new PixelArt(34, 30);
  const back = palette.lavender;
  // Handle down-right, oval paddle up-left.
  a.poly([[13, 15], [18, 11], [33, 24], [29, 29]], wood);
  a.ellipse(11, 11, 10, 8, back);
  a.outline();
  a.poly([[16, 12], [18, 11], [33, 24], [32, 25]], light(wood, 0.35), onlyOn(wood));
  a.ellipse(11, 11, 10, 8, dark(back, 0.2), onlyOn(back));
  a.ellipse(10, 10, 9, 7, back, onlyOn(dark(back, 0.2)));
  // Bristle pad with dotted bristles.
  a.ellipse(11, 11, 7, 5, palette.paper, onlyOn(back));
  for (let y = 8; y <= 14; y += 2) for (let x = 6; x <= 16; x += 2) a.set(x + ((y / 2) % 2), y, palette.pinkDark, onlyOn(palette.paper));
  return { art: a, grip: [30, 25], active: [11, 11] };
}

export function drawStrawberry(): ToolArt {
  const a = new PixelArt(24, 26);
  const c = strawberryRed;
  a.ellipse(12, 12, 9.5, 7.5, c);
  a.poly([[2.6, 13], [21.4, 13], [12, 25]], c);
  a.poly([[6, 5], [12, 7], [18, 5], [15, 8], [12, 9], [9, 8]], leaf);
  a.rect(11, 1, 2, 5, dark(leaf, 0.2));
  a.outline();
  a.ellipse(13, 15, 9, 8, dark(c, 0.15), onlyOn(c));
  a.ellipse(11.5, 13, 8, 7, c, onlyOn(dark(c, 0.15)));
  a.ellipse(7, 11, 2, 1.5, light(c, 0.5), onlyOn(c));
  const seed = palette.lemon;
  for (const [x, y] of [[9, 13], [14, 12], [17, 15], [11, 17], [15, 19], [7, 16], [12, 21], [18, 11]] as const) {
    a.set(x, y, seed, onlyOn(c, dark(c, 0.15)));
  }
  a.rect(10, 7, 4, 1, light(leaf, 0.3), onlyOn(leaf));
  return { art: a, grip: [12, 14], active: [12, 14] };
}

// --- Things that sit on the critter (drawn at the critter's pixel size).

/** Mud splotch, a few variants. */
export function drawMud(variant: number): PixelArt {
  const a = new PixelArt(11, 9);
  const blobs: [number, number, number][][] = [
    [[5.5, 4.5, 2.8], [3, 5.5, 1.9], [8, 3.8, 2], [6.5, 6.8, 1.6]],
    [[5, 4.5, 2.6], [7.5, 5.5, 2.3], [3.2, 6, 1.6], [6.5, 2.8, 1.6]],
    [[5.5, 5, 2.7], [3, 3.8, 1.6], [8.5, 6, 1.7], [5, 7.2, 1.4]],
  ];
  for (const [x, y, r] of blobs[variant % blobs.length]) a.circle(x, y, r, mud);
  a.outline(dark(mud, 0.45));
  a.circle(7, 5.5, 1, dark(mud, 0.25), onlyOn(mud));
  a.set(4, 3, light(mud, 0.35), onlyOn(mud));
  a.set(5, 3, light(mud, 0.35), onlyOn(mud));
  return a;
}

/** Soap bubble of radius r (art px). */
export function drawBubble(r: number): PixelArt {
  const size = Math.ceil(r * 2) + 2;
  const a = new PixelArt(size, size);
  const c = size / 2;
  a.circle(c, c, r, 0xf3fbff);
  a.outline(0x8cc6ee);
  a.ring(c, c, r, 1, 0xcbe9ff);
  a.set(Math.floor(c - r / 2), Math.floor(c - r / 2), white);
  if (r > 3) a.set(Math.floor(c - r / 2) + 1, Math.floor(c - r / 2), white);
  a.set(Math.floor(c + r / 2), Math.floor(c + r / 3), 0xffd6ec);
  return a;
}

/** Water droplet sitting on the fur. */
export function drawDroplet(): PixelArt {
  const a = new PixelArt(5, 7);
  const c = 0x7cc8f8;
  a.circle(2.5, 4.5, 1.8, c);
  a.poly([[2.5, 1], [1, 3.8], [4, 3.8]], c);
  a.outline(dark(c, 0.35));
  a.set(2, 3, white);
  return a;
}

/** Fluffy tuft in the critter's colour, shown around the head after brushing. */
export function drawTuft(color: number): PixelArt {
  const a = new PixelArt(7, 8);
  a.ellipse(3.5, 5.5, 2.6, 2.4, color);
  a.poly([[1.5, 4.5], [3.5, 0.5], [5.5, 4.5]], color);
  a.outline();
  a.set(2, 4, light(color, 0.6));
  a.set(3, 3, light(color, 0.6));
  return a;
}

/** Paw resting on the tub rim. */
export function drawPaw(color: number): PixelArt {
  const a = new PixelArt(14, 9);
  a.ellipse(7, 4.5, 5.5, 3.5, color);
  a.outline();
  const d = dark(color, 0.35);
  a.set(5, 6, d).set(5, 7, d).set(9, 6, d).set(9, 7, d);
  a.set(5, 2, light(color, 0.5)).set(6, 2, light(color, 0.5));
  return a;
}

// --- Effects


/** Tiny twinkle that sits on freshly brushed fur. */
export function drawTwinkle(): PixelArt {
  const a = new PixelArt(5, 5);
  a.line(2, 0, 2, 4, white);
  a.line(0, 2, 4, 2, white);
  a.set(2, 2, palette.lemon);
  return a;
}


export function drawFallingDrop(): PixelArt {
  const a = new PixelArt(2, 4);
  a.rect(0, 0, 2, 4, 0x7cc8f8);
  a.set(0, 0, 0xd8f0ff);
  return a;
}

export function drawStar(on: boolean): PixelArt {
  const a = new PixelArt(15, 15);
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 7 : 3.2;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push([7.5 + Math.cos(ang) * r, 8 + Math.sin(ang) * r]);
  }
  const c = on ? palette.lemon : 0xe8e0f0;
  a.poly(pts, c);
  a.outline(on ? ink : 0xb8acc8);
  if (on) a.set(6, 6, white).set(6, 7, white);
  return a;
}

export function drawArrow(): PixelArt {
  const a = new PixelArt(16, 18);
  a.poly([[3, 2], [14, 9], [3, 16]], palette.pink);
  a.outline();
  a.line(4, 4, 4, 9, light(palette.pink, 0.5));
  return a;
}

// --- Bathroom furniture

export const TUB_W = 112;

/** Back of the tub opening (behind the critter): inner wall and water. */
export function drawTubBack(): PixelArt {
  const a = new PixelArt(TUB_W, 20);
  a.ellipse(TUB_W / 2, 11, TUB_W / 2 - 2, 9, 0xd6cdee);
  a.outline();
  a.ellipse(TUB_W / 2, 14, TUB_W / 2 - 7, 5.5, 0xa8dcff, onlyOn(0xd6cdee));
  a.ellipse(TUB_W / 2 - 14, 13, 8, 1.2, 0xd8f0ff, onlyOn(0xa8dcff));
  return a;
}

/** Tub front, drawn over the critter's chin. Rim top sits at y = FOAM. */
export const TUB_FOAM = 8;
export function drawTubFront(): PixelArt {
  const top = TUB_FOAM;
  const a = new PixelArt(TUB_W, top + 40);
  const body = palette.paper;
  const shade = 0xe4dcf4;
  const feet = palette.lemon;
  // Feet
  a.ellipse(18, top + 34, 6, 4.5, feet);
  a.ellipse(TUB_W - 18, top + 34, 6, 4.5, feet);
  // Body with a round bottom, rim on top.
  a.rect(5, top + 3, TUB_W - 10, 16, body);
  a.ellipse(TUB_W / 2, top + 17, TUB_W / 2 - 5, 14, body);
  a.roundRect(1, top, TUB_W - 2, 7, 3, body);
  a.outline();
  // Shading
  a.ellipse(TUB_W / 2 + 4, top + 19, TUB_W / 2 - 8, 13, shade, onlyOn(body));
  a.ellipse(TUB_W / 2 - 2, top + 16, TUB_W / 2 - 10, 12, body, onlyOn(shade));
  a.rect(3, top + 7, TUB_W - 6, 1, ink, onlyOn(body, shade));
  a.rect(3, top + 8, TUB_W - 6, 1, shade, onlyOn(body, shade));
  a.rect(5, top + 2, TUB_W - 14, 1, white, onlyOn(body));
  // Pink band with hearts
  a.rect(5, top + 13, TUB_W - 10, 3, palette.pink, onlyOn(body, shade));
  a.rect(5, top + 16, TUB_W - 10, 1, palette.pinkDark, onlyOn(body, shade));
  // Feet details
  a.ellipse(17, top + 33, 3, 2, light(feet, 0.5), onlyOn(feet));
  a.ellipse(TUB_W - 19, top + 33, 3, 2, light(feet, 0.5), onlyOn(feet));
  // Foam on the sides of the rim (the middle stays clear for the chin).
  const foam = new PixelArt(a.w, a.h);
  const blobs: [number, number, number][] = [
    [6, 5, 3.5], [11, 3.5, 4], [17, 5, 3.4], [22, 3, 3], [27, 5.5, 2.6], [32, 5, 2.4],
    [TUB_W - 6, 5, 3.5], [TUB_W - 11, 3.5, 4], [TUB_W - 17, 5, 3.4], [TUB_W - 22, 3, 3], [TUB_W - 27, 5.5, 2.6], [TUB_W - 32, 5, 2.4],
  ];
  for (const [x, y, r] of blobs) foam.circle(x, y + 2, r, 0xf6fbff);
  foam.outline(0x9fcdee);
  for (const [x, y, r] of blobs) foam.set(Math.round(x - r / 2), Math.round(y + 2 - r / 2), white);
  a.stamp(foam);
  return a;
}

export function drawDuck(): PixelArt {
  const a = new PixelArt(20, 16);
  const c = palette.lemon;
  a.ellipse(10, 11, 8.5, 4.5, c);
  a.poly([[16, 8], [19, 5], [18.5, 10]], c);
  a.circle(6, 5.5, 4, c);
  a.poly([[0.5, 5], [3, 4], [3, 8]], 0xffa64d);
  a.outline();
  a.set(5, 4, ink);
  a.set(4, 6, palette.blush);
  a.ellipse(11, 10.5, 4, 2, dark(c, 0.15), onlyOn(c));
  a.ellipse(10, 9.5, 4, 1.5, c, onlyOn(dark(c, 0.15)));
  a.set(7, 3, light(c, 0.6));
  return a;
}

/** Overview card icon: a critter in a bubbly tub. */
export function drawSpaIcon(look: CritterLook): HTMLCanvasElement {
  const a = new PixelArt(64, 64);
  const crit = drawCritter(look, "happy");
  a.stamp(crit, 8, 2);
  const tub = new PixelArt(64, 22);
  tub.roundRect(2, 4, 60, 6, 2, palette.paper);
  tub.rect(5, 8, 54, 8, palette.paper);
  tub.ellipse(32, 14, 27, 7, palette.paper);
  for (const [x, r] of [[6, 3.5], [11, 4], [52, 4], [58, 3.5], [16, 2.5], [47, 2.5]] as const) tub.circle(x, 4, r, 0xf6fbff);
  tub.outline();
  tub.rect(5, 13, 54, 2, palette.pink, onlyOn(palette.paper));
  a.stamp(tub, 0, 40);
  a.stamp(drawBubble(3), 50, 12);
  a.stamp(drawBubble(2), 56, 4);
  a.stamp(drawBubble(2.5), 3, 20);
  return a.toCanvas();
}

