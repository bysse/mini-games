/** Procedural pixel art for Bubble Pop: 40×40 kawaii bubbles. */
import { light, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

export const BUBBLE = 40;
const ink = palette.ink;
const white = 0xffffff;

/**
 * A soap bubble with a face. The face is mirror-symmetric around x = 20
 * (pixel column c mirrors to 39 - c). `happy` is the popped face.
 */
export function drawBubble(color: number, happy = false): PixelArt {
  const a = new PixelArt(BUBBLE, BUBBLE);
  const rim = light(color, 0.15);
  const mid = light(color, 0.45);
  const core = light(color, 0.7);
  a.circle(20, 20, 18.5, rim);
  a.outline();
  // Soft radial glow, brighter towards the upper left.
  a.circle(19, 19, 15.5, mid, onlyOn(rim));
  a.circle(17.5, 17.5, 10.5, core, onlyOn(mid));
  // Glossy shine.
  a.ellipse(12, 10, 5, 2.4, white, onlyOn(core, mid, rim));
  a.rect(7, 14, 2, 3, white, onlyOn(core, mid, rim));
  a.rect(28, 31, 4, 1, white, onlyOn(core, mid, rim));
  a.rect(31, 29, 1, 2, white, onlyOn(core, mid, rim));

  // Cheeks
  a.ellipse(9.5, 27.5, 3, 1.7, palette.blush);
  a.ellipse(30.5, 27.5, 3, 1.7, palette.blush);

  const k = { k: ink, P: palette.pinkDark, w: white };
  if (happy) {
    for (const x of [11, 23]) a.grid(x, 20, ["..kk..", ".k..k.", "k....k"], k);
    a.grid(17, 26, ["kkkkkk", "kPPPPk", ".kPPk.", "..kk.."], k);
  } else {
    // Big sparkly eyes (left box cols 12–15, right box mirrored to 24–27).
    const eye = [".kk.", "kwkk", "kkkk", "kkkk", "kkwk", ".kk."];
    a.grid(12, 19, eye, k);
    a.grid(24, 19, eye, k);
    a.grid(17, 26, ["k....k", ".kkkk."], k);
  }
  return a;
}

/** Bubble for the overview card. */
export const bubbleIcon = (): HTMLCanvasElement => drawBubble(palette.sky).toCanvas();
