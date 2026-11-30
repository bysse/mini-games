/** Procedural pixel art for Way Home: a hedge maze on a lawn, paw prints, the level dots. */
import { dark, light, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";
import { Maze } from "./maze";

/** Art pixels per maze cell, hedge thickness, and the blank border around the maze. */
export const CELL = 16;
export const WALL = 4;
export const PAD = 2;

const hedge = 0x7fd39b;
const lawn = 0xd4f5c4;

/** Centre of a cell, in art pixels. */
export const cellCenter = (i: number) => PAD + i * CELL + (CELL + WALL) / 2;

export const mazeSize = (m: Maze) => ({ w: m.cols * CELL + WALL + PAD * 2, h: m.rows * CELL + WALL + PAD * 2 });

/** Seeded so the flowers don't jump around when the maze is redrawn. */
function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 2 ** 32;
}

export function drawMaze(m: Maze, seed = 1): PixelArt {
  const { w, h } = mazeSize(m);
  const rnd = seeded(seed);

  // Hedges on their own layer so the ink outline only goes around them.
  const walls = new PixelArt(w, h);
  const wall = (x: number, y: number, ww: number, hh: number) => walls.rect(PAD + x, PAD + y, ww, hh, hedge);
  for (let j = 0; j <= m.rows; j++) for (let i = 0; i <= m.cols; i++) wall(i * CELL, j * CELL, WALL, WALL); // posts
  wall(0, 0, m.cols * CELL + WALL, WALL);
  wall(0, 0, WALL, m.rows * CELL + WALL);
  for (let y = 0; y < m.rows; y++) {
    for (let x = 0; x < m.cols; x++) {
      if (!m.isOpen(x, y, 1)) wall((x + 1) * CELL, y * CELL, WALL, CELL + WALL);
      if (!m.isOpen(x, y, 2)) wall(x * CELL, (y + 1) * CELL, CELL + WALL, WALL);
    }
  }
  walls.outline();
  // Light tops and a few flowers in the leaves.
  const leaf = onlyOn(hedge);
  for (let y = 1; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (walls.get(x, y) !== hedge) continue;
      if (walls.get(x, y - 1) === palette.ink) walls.set(x, y, light(hedge, 0.35));
      else if (walls.get(x, y + 1) === palette.ink) walls.set(x, y, dark(hedge, 0.12));
      else if (rnd() < 0.05) walls.set(x, y, [palette.pink, palette.lemon, 0xffffff][Math.floor(rnd() * 3)], leaf);
    }
  }

  const a = new PixelArt(w, h);
  a.rect(0, 0, w, h, lawn);
  for (let i = 0; i < (w * h) / 40; i++) a.set(rnd() * w, rnd() * h, light(hedge, 0.2));
  // Tiny clover and daisies on the paths.
  for (let i = 0; i < (m.cols * m.rows) / 3; i++) {
    const x = Math.floor(rnd() * w);
    const y = Math.floor(rnd() * h);
    a.grid(x, y, [".w.", "wyw", ".w."], { w: 0xffffff, y: palette.lemon });
  }
  a.stamp(walls);
  return a;
}

/** A small paw print for the trail, 5×5. */
export function drawPaw(): PixelArt {
  const a = new PixelArt(5, 5);
  a.grid(0, 0, ["p.p.p", ".....", ".ppp.", ".ppp.", "..p.."], { p: dark(lawn, 0.25) });
  return a;
}

/** Empty or filled heart slot for the score at the top, 11×10. */
export function drawHeartSlot(filled: boolean): PixelArt {
  const a = new PixelArt(11, 10, 1);
  a.circle(3, 3, 2.6, filled ? palette.pink : palette.paper);
  a.circle(7, 3, 2.6, filled ? palette.pink : palette.paper);
  a.poly([[0.5, 4], [10.5, 4], [5.5, 9.5]], filled ? palette.pink : palette.paper);
  a.outline();
  if (filled) a.set(2, 2, 0xffffff).set(3, 2, 0xffffff);
  return a;
}

/** Level marker dot, 7×7. */
export function drawDot(color: number): PixelArt {
  const a = new PixelArt(7, 7, 1);
  a.circle(3.5, 3.5, 3, color);
  a.outline();
  return a;
}

/** Overview card icon: a tiny maze with a critter-pink start and a little house at the end. */
export function drawWayHomeIcon(m: Maze, end: { x: number; y: number }): PixelArt {
  const a = drawMaze(m, 7);
  const hx = cellCenter(end.x) - 5;
  const hy = cellCenter(end.y) - 5;
  a.grid(hx, hy, [
    "....k....",
    "...krk...",
    "..krrrk..",
    ".krrrrrk.",
    "kkkkkkkkk",
    ".kwwwwwk.",
    ".kwwkkwk.",
    ".kwwkdwk.",
    ".kkkkkkk.",
  ], { k: palette.ink, r: palette.pinkDark, w: 0xfff1e0, d: palette.lavender });
  const sx = cellCenter(0) - 3;
  const sy = cellCenter(0) - 3;
  a.grid(sx, sy, [".k...k.", "kpk.kpk", "kpppppk", "kpkpkpk", "kpppppk", ".kkkkk."], { k: palette.ink, p: palette.pink });
  return a;
}

/** The overview card / portal icon: the same little 3×3 maze every time. */
export function drawWayHomeCard(): PixelArt {
  let s = 12345;
  const m = new Maze(3, 3, () => (s = (s * 16807) % 2147483647) / 2147483647);
  return drawWayHomeIcon(m, m.furthest({ x: 0, y: 0 }));
}
