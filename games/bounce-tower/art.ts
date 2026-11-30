/** Procedural pixel art for Bounce Tower: clouds, pillows, stars, a rainbow and a meadow. */
import { dark, EMPTY, light, mix, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

const ink = palette.ink;
const white = 0xffffff;
const cloudShade = 0xdde6fb;
export const grass = 0x8fdc9a;

/** Shade the bottom edge and light the top edge of everything painted in `color`. */
function rim(a: PixelArt, color: number, under: number, over = white) {
  for (let y = 0; y < a.h; y++) {
    for (let x = 0; x < a.w; x++) {
      if (a.get(x, y) !== color) continue;
      if (a.get(x, y + 1) === ink || a.get(x, y + 2) === ink) a.set(x, y, under);
      else if (a.get(x, y - 1) === ink && over !== color) a.set(x, y, over);
    }
  }
}

/** Little kawaii face centred on (cx, y): open dot eyes, or sleepy arcs. */
function face(a: PixelArt, cx: number, y: number, sleepy = false) {
  const k = { k: ink };
  if (sleepy) {
    a.grid(cx - 5, y, ["k..k", ".kk."], k);
    a.grid(cx + 2, y, ["k..k", ".kk."], k);
  } else {
    a.grid(cx - 4, y - 1, ["kk", "kk"], k);
    a.grid(cx + 3, y - 1, ["kk", "kk"], k);
  }
  a.grid(cx - 1, y + 2, ["k..k", ".kk."], k);
  a.ellipse(cx - 6.5, y + 2.5, 1.6, 1, palette.blush);
  a.ellipse(cx + 7.5, y + 2.5, 1.6, 1, palette.blush);
}

/** A fluffy cloud, `w`×18 px, flat-ish underneath, with a face. */
export function drawCloud(w = 56, faceOn = true): PixelArt {
  const h = 18;
  const a = new PixelArt(w, h, 1);
  const n = Math.max(3, Math.round(w / 13));
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const cx = 8 + t * (w - 16);
    const r = 6.5 + Math.sin(t * Math.PI) * 2.6;
    a.circle(cx, h - 2 - r * 0.9, r, white);
  }
  a.roundRect(1, 9, w - 2, 9, 4, white);
  a.outline();
  rim(a, white, cloudShade);
  if (faceOn) face(a, Math.floor(w / 2), 11);
  return a;
}

/** A plump pillow, 48×18 px, with corner tufts, a button and a sleepy face. */
export function drawPillow(color: number): PixelArt {
  const a = new PixelArt(48, 18, 1);
  a.roundRect(1, 2, 46, 14, 5, color);
  for (const [x, y] of [[0, 0], [45, 0], [0, 15], [45, 15]]) a.rect(x, y, 3, 3, color);
  a.outline();
  rim(a, color, dark(color, 0.14), light(color, 0.5));
  // Stitched seam along the edge.
  for (let x = 6; x < 42; x += 3) {
    a.set(x, 4, light(color, 0.55), onlyOn(color));
    a.set(x, 13, dark(color, 0.2), onlyOn(color, dark(color, 0.14)));
  }
  face(a, 24, 7, true);
  return a;
}

/** The big rescue pillow that catches a missed jump: 256×22 px (about the play column wide). */
export function drawBigPillow(): PixelArt {
  const c = palette.lavender;
  const a = new PixelArt(254, 22, 1);
  a.roundRect(0, 2, 254, 18, 8, c);
  for (const [x, y] of [[0, 0], [250, 0], [0, 18], [250, 18]]) a.rect(x, y, 4, 4, c);
  a.outline();
  rim(a, c, dark(c, 0.14), light(c, 0.5));
  for (let x = 10; x < 244; x += 3) {
    a.set(x, 5, light(c, 0.55), onlyOn(c));
    a.set(x, 16, dark(c, 0.2), onlyOn(c, dark(c, 0.14)));
  }
  // Tufted buttons, and a big sleepy smile in the middle.
  for (let x = 24; x < 240; x += 34) {
    if (Math.abs(x + 2 - 127) < 20) continue;
    a.grid(x, 9, [".d.", "ddd", ".d."], { d: dark(c, 0.25) });
  }
  face(a, 127, 9, true);
  return a;
}

const starPoints = (cx: number, cy: number, r1: number, r2: number): [number, number][] =>
  Array.from({ length: 10 }, (_, i) => {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? r2 : r1;
    return [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r] as [number, number];
  });

/** A smiling star to collect, 15×15 px. */
export function drawStar(color: number = palette.lemon): PixelArt {
  const a = new PixelArt(15, 15, 1);
  a.poly(starPoints(7.5, 8.2, 8.2, 3.9), color);
  a.outline();
  a.dots([[5, 5], [6, 4], [5, 6]], white, onlyOn(color));
  a.dots([[5, 8], [5, 9], [9, 8], [9, 9]], ink);
  a.dots([[6, 11], [7, 11], [8, 11]], ink);
  a.dots([[3, 10], [11, 10]], palette.blush);
  return a;
}

/** Star slot for the score at the top: empty or filled. */
export function drawStarSlot(filled: boolean): PixelArt {
  const a = new PixelArt(15, 15, 1);
  const c = filled ? palette.lemon : palette.paper;
  a.poly(starPoints(7.5, 8.2, 8.2, 3.9), c);
  a.outline();
  if (filled) a.dots([[5, 5], [6, 4], [5, 6]], white, onlyOn(c));
  return a;
}

/** A rainbow arch, 96×50 px, standing on the goal cloud. */
export function drawRainbow(): PixelArt {
  const a = new PixelArt(96, 50, 1);
  const bands = [palette.pink, palette.peach, palette.lemon, palette.mint, palette.sky, palette.lavender];
  const cx = 48;
  const cy = 50;
  bands.forEach((c, i) => a.ring(cx, cy, 47 - i * 4, 4, c, (_x, y) => y < cy));
  a.outline();
  // Inner hole gets an outline too.
  const hole = new PixelArt(96, 50, 1);
  hole.ring(cx, cy, 24, 1, ink, (_x, y) => y < cy);
  a.stamp(hole, 0, 0, (_x, _y, cur) => cur !== EMPTY);
  return a;
}

/** A soft background cloud, 30×11 px, outlined in a pale tone so it reads as far away. */
export function drawFarCloud(tint: number): PixelArt {
  const a = new PixelArt(30, 11, 1);
  const c = light(tint, 0.55);
  a.circle(8, 7, 4.5, c);
  a.circle(15, 5, 5.5, c);
  a.circle(22, 7, 4.5, c);
  a.roundRect(2, 6, 26, 5, 2, c);
  a.outline(mix(tint, ink, 0.12));
  return a;
}

/** A seamless strip of meadow, 64×28 px: a bumpy grass edge with clover and flowers. */
export function drawGroundTile(): PixelArt {
  const a = new PixelArt(64, 28);
  a.rect(0, 5, 64, 23, grass);
  for (let x = 4; x < 64; x += 8) a.circle(x, 5.5, 3.2, grass);
  a.outline();
  rim(a, grass, grass, light(grass, 0.4));
  const g = dark(grass, 0.12);
  for (const [x, y] of [[6, 14], [20, 20], [33, 12], [47, 22], [58, 15], [12, 25], [40, 26]]) a.grid(x, y, ["g.g", ".g."], { g });
  const f = { w: white, y: palette.lemon, p: palette.pink };
  a.grid(14, 10, [".w.", "wyw", ".w."], f);
  a.grid(50, 9, [".p.", "pyp", ".p."], f);
  a.grid(28, 19, [".w.", "wyw", ".w."], f);
  return a;
}

/** Tilt toggle: a tablet with arrows either side, 20×14 px. */
export function drawTiltIcon(): PixelArt {
  const a = new PixelArt(22, 14, 1);
  a.roundRect(6, 0, 10, 14, 2, palette.sky);
  a.poly([[0, 7], [4, 3], [4, 11]], palette.pink);
  a.poly([[21, 7], [17, 3], [17, 11]], palette.pink);
  a.outline();
  a.rect(8, 2, 6, 10, light(palette.sky, 0.6));
  return a;
}

/** Overview card icon: a cloud, a little pillow and a star going up the sky, 40×40 px. */
export function drawBounceTowerIcon(): PixelArt {
  const a = new PixelArt(40, 40);
  a.rect(0, 0, 40, 40, 0xcfeaff);
  a.rect(0, 0, 40, 14, 0xe2d8ff);
  const cloud = new PixelArt(30, 13, 1);
  cloud.circle(8, 8, 4.5, white).circle(15, 6, 6, white).circle(22, 8, 4.5, white);
  cloud.roundRect(1, 7, 28, 6, 3, white);
  cloud.outline();
  rim(cloud, white, cloudShade);
  cloud.dots([[11, 7], [18, 7]], ink).grid(13, 9, ["k..k", ".kk."], { k: ink });
  a.stamp(cloud, 2, 25);
  const pillow = new PixelArt(16, 7, 1);
  pillow.roundRect(0, 0, 16, 7, 2, palette.pink);
  pillow.outline();
  pillow.rect(1, 5, 14, 1, dark(palette.pink, 0.14), onlyOn(palette.pink));
  a.stamp(pillow, 20, 14);
  a.stamp(drawStar(), 6, 1);
  a.grid(31, 4, [".w.", "www", ".w."], { w: white });
  a.set(26, 9, white);
  return a;
}
