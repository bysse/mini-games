/** Procedural pixel art for Splash Hoops: hoops on balloons, floaties, drops, bubbles, clouds. */
import { dark, light, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

export const water = 0x5fb8ec;
export const foam = 0xdcf5ff;
export const duckYellow = 0xffd94a;

/**
 * A hoop seen a little from the side, 20×41: a striped ring a critter can fly
 * through. `side` keeps only the back (left) or front (right) half, so the
 * critter can be drawn between the two halves.
 */
export function drawHoop(color: number, side?: "back" | "front"): PixelArt {
  const w = 20;
  const h = 41;
  const cx = w / 2;
  const cy = h / 2;
  const a = new PixelArt(w, h, 1);
  stripedRing(a, cx, cy, 10, 20.5, 5.6, 16.4, color, 10);
  a.outline();
  // Shine on the upper left and shade on the lower right.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = a.get(x, y);
      if (c === palette.ink || c < 0) continue;
      if (a.get(x - 1, y) === palette.ink && y < cy - 4) a.set(x, y, light(c, 0.55));
      else if (a.get(x + 1, y) === palette.ink && y > cy + 4) a.set(x, y, dark(c, 0.14));
    }
  }
  if (!side) return a;
  return a.filter((x) => (side === "back" ? x < cx : x >= cx));
}

/** An upright ring of candy stripes: outer and inner ellipse radii, `bands` stripes round it. */
function stripedRing(a: PixelArt, cx: number, cy: number, orx: number, ory: number, irx: number, iry: number, color: number, bands: number) {
  for (let y = Math.floor(cy - ory); y < cy + ory; y++) {
    for (let x = Math.floor(cx - orx); x < cx + orx; x++) {
      const ox = (x + 0.5 - cx) / orx;
      const oy = (y + 0.5 - cy) / ory;
      const ix = (x + 0.5 - cx) / irx;
      const iy = (y + 0.5 - cy) / iry;
      if (ox * ox + oy * oy > 1 || ix * ix + iy * iy <= 1) continue;
      const ang = Math.atan2(y + 0.5 - cy, (x + 0.5 - cx) * 2);
      const band = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * bands) % 2;
      a.set(x, y, band ? color : 0xffffff);
    }
  }
}

/** A party balloon with its string hanging down, 12×19. The string's end is the bottom middle. */
export function drawBalloon(color: number): PixelArt {
  const a = new PixelArt(12, 19, 1);
  a.ellipse(6, 6.5, 5.6, 6.6, color);
  a.poly([[4.5, 13.5], [7.5, 13.5], [6, 12]], color);
  a.outline();
  a.rect(5, 14, 2, 1, dark(color, 0.2));
  a.rect(3, 3, 2, 2, light(color, 0.6)).set(2, 5, light(color, 0.6));
  for (let y = 15; y < 19; y++) a.set(y % 4 < 2 ? 6 : 5, y, palette.ink);
  return a;
}

/** Rubber duck floating, 19×15. */
export function drawDuck(): PixelArt {
  const a = new PixelArt(19, 15, 1);
  a.ellipse(8.5, 10, 8.4, 4.6, duckYellow);
  a.poly([[0, 7], [3, 9], [1, 10.5]], duckYellow);
  a.circle(12.5, 5, 3.8, duckYellow);
  a.rect(15, 5, 4, 2, 0xff9a3c);
  a.outline();
  a.set(13, 4, palette.ink).set(13, 3, palette.ink);
  a.set(12, 6, palette.blush);
  a.ellipse(7, 10, 3.4, 1.8, dark(duckYellow, 0.12));
  a.rect(10, 2, 2, 1, light(duckYellow, 0.6)).set(4, 7, light(duckYellow, 0.6)).set(5, 7, light(duckYellow, 0.6));
  a.rect(15, 6, 3, 1, dark(0xff9a3c, 0.15));
  return a;
}

/** A striped swim ring lying on the water, seen a little from above, 26×12. */
export function drawSwimRing(color: number = palette.pink): PixelArt {
  const a = new PixelArt(26, 12, 1);
  for (let y = 0; y < 12; y++) {
    for (let x = 0; x < 26; x++) {
      const dx = (x + 0.5 - 13) / 13;
      const dy = (y + 0.5 - 6) / 6;
      const hx = (x + 0.5 - 13) / 6.5;
      const hy = (y + 0.5 - 5) / 2.4;
      if (dx * dx + dy * dy > 1 || hx * hx + hy * hy <= 1) continue;
      // Stripes go round the ring.
      const ang = Math.atan2((y + 0.5 - 6) * 2.2, x + 0.5 - 13);
      const band = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 8) % 2;
      a.set(x, y, band ? 0xffffff : color);
    }
  }
  a.outline();
  // Shine along the top, shade along the bottom.
  for (let x = 0; x < 26; x++) {
    for (let y = 0; y < 12; y++) {
      const c = a.get(x, y);
      if (c < 0 || c === palette.ink) continue;
      if (a.get(x, y - 1) === palette.ink && y < 4) a.set(x, y, light(c, 0.5));
      if (a.get(x, y + 1) === palette.ink && y > 7) a.set(x, y, dark(c, 0.15));
    }
  }
  return a;
}

/** A water drop, 3×4. */
export function drawDrop(): PixelArt {
  const a = new PixelArt(3, 4, 1);
  a.grid(0, 0, [".l.", "lll", "lwl", ".l."], { l: light(water, 0.25), w: 0xffffff });
  a.outline(dark(water, 0.3));
  return a;
}

/** A bubble with a shine: radius 1 (3×3) to 3 (7×7). */
export function drawBubble(r: number): PixelArt {
  const d = r * 2 + 1;
  const a = new PixelArt(d, d);
  a.ring(r + 0.5, r + 0.5, r + 0.5, 1, 0xffffff);
  if (r >= 2) a.set(r - 1, r - 1, 0xffffff);
  return a;
}

/** A soft cloud, 30×12. */
export function drawCloud(): PixelArt {
  const a = new PixelArt(30, 12, 1);
  a.circle(9, 7, 4.6, 0xffffff);
  a.circle(16, 5.5, 5.6, 0xffffff);
  a.circle(23, 7.5, 4.2, 0xffffff);
  a.rect(5, 8, 21, 4, 0xffffff);
  a.outline(0xa9cbe8);
  for (let x = 6; x < 25; x++) a.set(x, 11, 0xe4f1fb);
  return a;
}

/** A round smiley sun, 21×21. */
export function drawSun(): PixelArt {
  const a = new PixelArt(21, 21, 1);
  a.circle(10.5, 10.5, 10.4, palette.lemon);
  a.outline();
  a.ellipse(10.5, 10.5, 7.5, 7.5, light(palette.lemon, 0.4));
  a.rect(7, 9, 1, 2, palette.ink).rect(13, 9, 1, 2, palette.ink);
  a.grid(8, 12, ["k...k", ".kkk."], { k: palette.ink });
  a.rect(5, 11, 2, 1, palette.blush).rect(14, 11, 2, 1, palette.blush);
  return a;
}

/** Score slot at the top: a little hoop, empty (pale) or caught (coloured), 13×13. */
export function drawSlot(filled: boolean): PixelArt {
  const a = new PixelArt(13, 13, 1);
  const c = filled ? palette.pink : 0xe8e2f0;
  for (let y = 0; y < 13; y++) {
    for (let x = 0; x < 13; x++) {
      const d = Math.hypot(x + 0.5 - 6.5, y + 0.5 - 6.5);
      if (d <= 6.5 && d > 3.4) {
        const band = Math.floor(((Math.atan2(y + 0.5 - 6.5, x + 0.5 - 6.5) + Math.PI) / (Math.PI * 2)) * 8) % 2;
        a.set(x, y, filled && band ? 0xffffff : c);
      }
    }
  }
  a.outline();
  if (filled) a.set(3, 3, light(c, 0.7)).set(4, 2, light(c, 0.7));
  return a;
}

/** Arrow for the next-round button, 20×20. */
export function drawArrow(): PixelArt {
  const a = new PixelArt(20, 20);
  a.poly([[4, 2], [17, 10], [4, 18]], palette.pink);
  a.outline();
  return a;
}

/** Overview card icon, 40×40: a dotted arc leaping out of the water through a hoop, and a rubber duck. */
export function drawSplashHoopsIcon(): PixelArt {
  const a = new PixelArt(40, 40, 1);
  const ring = new PixelArt(40, 40);
  stripedRing(ring, 15, 15, 6.5, 12.5, 3.4, 9.2, palette.pink, 8);
  ring.outline();
  a.stamp(ring);
  // Water with a little wave.
  a.rect(0, 32, 40, 8, water);
  a.outline();
  for (let x = 0; x < 40; x++) {
    const y = 32 + (Math.floor((x + 2) / 6) % 2);
    for (let j = 31; j < y; j++) a.clear(x, j);
    a.set(x, y - 1, palette.ink);
    a.set(x, y, foam);
  }
  // The arc: dots rising from a splash through the hoop.
  a.dots([[2, 27], [4, 22], [6, 18], [9, 15], [21, 13], [25, 14]], palette.inkSoft);
  a.grid(0, 28, ["w.w.w", ".w.w."], { w: foam });
  a.grid(29, 3, ["..l..", ".lll.", "lllll", ".lll.", "..l.."], { l: palette.lemon });
  a.stamp(drawDuck(), 20, 19);
  return a;
}
