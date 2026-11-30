/**
 * Procedural pixel art for Rainbow Slide: the rainbow's bands (drawn live
 * under the finger, see rainbow.ts), an empty star slot for the HUD, the
 * drag hint, and the rainbow icon for the Doll House button.
 *
 * World art (rainbow, stars, clouds) is drawn at one pixel size `W` in the
 * game; the unicorn at the critter size. Stars, clouds and the tap hand come
 * from Sky Hop.
 */
import { light, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

const white = 0xffffff;

/** Rainbow bands from the outer (top) edge to the inner one. */
export const BANDS = [0xff8a9e, 0xffb26b, palette.lemon, palette.mint, palette.sky, palette.lavender] as const;

/** A star's outline, waiting to be filled in the HUD. */
export function drawStarSlot(): PixelArt {
  const a = new PixelArt(15, 15, 1);
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 3.4 : 7.6;
    pts.push([7.5 + Math.cos(ang) * r, 8 + Math.sin(ang) * r]);
  }
  a.poly(pts, light(palette.sky, 0.55));
  a.outline(light(palette.inkSoft, 0.35));
  return a;
}

/** A small rainbow arc resting on two clouds: the Doll House button that opens Rainbow Slide. */
export function drawRainbowSlideIcon(): PixelArt {
  const a = new PixelArt(20, 14, 1);
  const cx = 10;
  const cy = 12;
  for (let y = 0; y < 12; y++)
    for (let x = 0; x < 20; x++) {
      const r = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const band = Math.floor(9.6 - r);
      if (band >= 0 && band < BANDS.length) a.set(x, y, BANDS[band]);
    }
  for (const x of [3.5, 16.5]) {
    a.circle(x - 1.8, 11.2, 1.8, white).circle(x + 1.8, 11.2, 1.8, white).circle(x, 10, 2.2, white);
  }
  a.outline();
  for (const x of [3, 17]) a.rect(x - 1, 8, 2, 1, light(palette.sky, 0.7), onlyOn(white));
  return a;
}
