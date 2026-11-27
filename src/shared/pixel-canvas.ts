/**
 * Pixi-free pixel-art rasteriser, so DOM pages (the overview) can draw the
 * same art without loading Pixi. Each character is one pixel; `.` and space
 * are transparent.
 */
import { palette } from "./theme";

export type PixelColors = Record<string, number>;

/** Default character mapping, mostly the first letter of the palette name. */
export const defaultColors: PixelColors = {
  k: palette.ink,
  i: palette.inkSoft,
  w: palette.paper,
  c: palette.cream,
  p: palette.pink,
  P: palette.pinkDark,
  b: palette.blush,
  o: palette.peach,
  y: palette.lemon,
  m: palette.mint,
  s: palette.sky,
  l: palette.lavender,
};

export function pixelCanvas(rows: readonly string[], colors: PixelColors = defaultColors): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(...rows.map((r) => r.length));
  canvas.height = rows.length;
  const g = canvas.getContext("2d")!;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === "." || ch === " ") continue;
      const color = colors[ch];
      if (color === undefined) throw new Error(`pixelCanvas: no colour for '${ch}'`);
      g.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
      g.fillRect(x, y, 1, 1);
    }
  });
  return canvas;
}
