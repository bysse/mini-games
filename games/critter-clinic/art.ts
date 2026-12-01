/**
 * Procedural pixel art for Critter Clinic: the four tools, the symptoms that
 * sit on a critter's fur, the exam bed and the clinic bag icon. Pixi-free
 * (returns PixelArt) so the Doll House can draw the bag for its portal.
 */
import { dark, light, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

const white = 0xffffff;
const ink = palette.ink;
const red = 0xff5a72;
const plasterTan = 0xf6c99a;
const syrupPink = 0xff7fae;
const coldBlue = 0x8fd3ff;

export type Symptom = "sniffles" | "booboo" | "fever" | "tummy";
export const SYMPTOMS: Symptom[] = ["sniffles", "booboo", "fever", "tummy"];

/** A tool, with where the finger holds it and the point that touches the critter (art pixels). */
export interface ToolArt {
  art: PixelArt;
  grip: [number, number];
  active: [number, number];
}

/** A tissue poking out of its little box. */
export function drawTissue(): ToolArt {
  const a = new PixelArt(26, 26, 1);
  a.poly([[8, 2], [13, 0], [18, 3], [17, 12], [9, 12]], white); // the tissue
  a.roundRect(2, 11, 22, 13, 2, palette.sky); // box
  a.outline();
  a.line(13, 1, 13, 10, light(palette.sky, 0.6), onlyOn(white));
  a.rect(8, 11, 10, 2, dark(palette.sky, 0.35)); // the slot
  a.rect(2, 20, 22, 4, dark(palette.sky, 0.15), onlyOn(palette.sky));
  a.circle(8, 17, 1.4, palette.paper, onlyOn(palette.sky));
  a.circle(18, 17, 1.4, palette.paper, onlyOn(palette.sky));
  return { art: a, grip: [13, 18], active: [13, 2] };
}

/** A plaster with a little heart pad. */
export function drawPlaster(): ToolArt {
  const a = new PixelArt(30, 14, 1);
  a.roundRect(0, 2, 30, 10, 4, plasterTan);
  a.outline();
  a.roundRect(10, 3, 10, 8, 1, white); // the pad
  a.circle(13.5, 6, 1.6, palette.pink).circle(16.5, 6, 1.6, palette.pink).poly([[12, 6.5], [18, 6.5], [15, 9.5]], palette.pink);
  for (const x of [3, 6, 23, 26]) a.set(x, 5, dark(plasterTan, 0.2)).set(x, 8, dark(plasterTan, 0.2));
  return { art: a, grip: [15, 7], active: [15, 7] };
}

/** A folded cold cloth, sky blue with a snowflake. */
export function drawCloth(): ToolArt {
  const a = new PixelArt(28, 20, 1);
  a.roundRect(1, 3, 26, 15, 3, coldBlue);
  a.outline();
  a.rect(2, 8, 24, 1, dark(coldBlue, 0.25)); // the fold
  a.rect(2, 4, 24, 2, light(coldBlue, 0.45), onlyOn(coldBlue));
  // Snowflake
  const f = white;
  a.line(14, 10, 14, 16, f).line(11, 13, 17, 13, f).set(12, 11, f).set(16, 11, f).set(12, 15, f).set(16, 15, f);
  a.dots([[4, 1], [24, 0], [26, 2]], light(coldBlue, 0.6));
  return { art: a, grip: [14, 13], active: [14, 10] };
}

/** A spoon of pink syrup. */
export function drawSpoon(): ToolArt {
  const a = new PixelArt(34, 16, 1);
  a.poly([[13, 6], [32, 8], [32, 11], [13, 10]], 0xdfe5f2); // handle
  a.ellipse(7, 8, 6.5, 5, 0xdfe5f2); // bowl
  a.outline();
  a.ellipse(7, 8, 4.5, 3, syrupPink);
  a.set(5, 7, light(syrupPink, 0.6)).set(6, 6, light(syrupPink, 0.6));
  a.line(15, 8, 30, 9, white, onlyOn(0xdfe5f2));
  return { art: a, grip: [26, 9], active: [7, 8] };
}

// --- Symptoms on the fur. Drawn at the critter's own pixel size, centred where they sit.

/** A drippy drop under the nose. */
export function drawDrip(): PixelArt {
  const a = new PixelArt(5, 7, 1);
  a.poly([[2.5, 0], [4.5, 4], [2.5, 6.5], [0.5, 4]], 0xa8e6ff);
  a.outline(dark(0x8fd3ff, 0.35));
  a.set(2, 3, white);
  return a;
}

/** A little red scrape. */
export function drawScrape(): PixelArt {
  const a = new PixelArt(9, 6, 1);
  a.ellipse(4.5, 3, 4.5, 3, 0xffd2c2);
  a.outline(dark(0xff8a9a, 0.3));
  a.line(1, 3, 7, 1, red).line(2, 4, 8, 2, red);
  return a;
}

/** Wavy heat lines rising beside a hot head (two squiggles). */
export function drawHeat(): PixelArt {
  const a = new PixelArt(9, 7, 1);
  const c = 0xff7b5a;
  for (const x of [1, 6]) {
    a.set(x + 1, 0, c).set(x, 1, c).set(x, 2, c).set(x + 1, 3, c).set(x + 2, 4, c).set(x + 2, 5, c).set(x + 1, 6, c);
  }
  return a;
}

/** A flushed band across the cheeks (fever). */
export function drawFlush(): PixelArt {
  const a = new PixelArt(30, 6, 1);
  a.ellipse(4, 3, 4.5, 2.6, 0xff5f7a).ellipse(26, 3, 4.5, 2.6, 0xff5f7a);
  a.set(3, 2, 0xff9aab).set(25, 2, 0xff9aab);
  return a;
}

/** A grumbly swirl on the tummy. */
export function drawSwirl(): PixelArt {
  const a = new PixelArt(9, 9, 1);
  const c = 0x9a7bd8;
  a.ring(4.5, 4.5, 4, 1, c);
  a.clear(8, 4).clear(8, 5).clear(7, 3);
  a.ring(4.5, 4.5, 2, 1, c);
  a.clear(6, 4).clear(6, 5);
  a.set(4, 4, c);
  return a;
}

/** A plaster stuck on the fur after a boo-boo is fixed. */
export function drawStuckPlaster(): PixelArt {
  const a = new PixelArt(11, 5, 1);
  a.roundRect(0, 0, 11, 5, 2, plasterTan);
  a.rect(4, 1, 3, 3, white);
  a.set(5, 2, palette.pink);
  return a;
}

// --- Chart badges: what's wrong this visit (shown at the top, a star when fixed).

export function drawSymptomIcon(s: Symptom): PixelArt {
  const a = new PixelArt(20, 20, 1);
  if (s === "sniffles") {
    // A nose with a big drip.
    a.ellipse(10, 6, 6, 4.5, 0xffc2a8);
    a.poly([[10, 10], [13.5, 16], [10, 19], [6.5, 16]], 0xa8e6ff);
    a.outline();
    a.set(8, 5, white).set(9, 15, white);
    a.circle(8, 7, 0.8, dark(0xffc2a8, 0.4)).circle(12, 7, 0.8, dark(0xffc2a8, 0.4));
  } else if (s === "booboo") {
    a.ellipse(10, 10, 8, 6, 0xffc2a8);
    a.outline();
    a.ellipse(10, 10, 5, 3, 0xff8a9a);
    a.line(6, 10, 14, 8, red).line(7, 12, 14, 10, red);
  } else if (s === "fever") {
    // Thermometer with a hot red bulb.
    a.roundRect(8, 1, 5, 14, 2, white);
    a.circle(10.5, 15.5, 4, red);
    a.outline();
    a.rect(10, 6, 1, 9, red);
    for (const y of [3, 6, 9]) a.set(12, y, ink);
    a.set(9, 14, light(red, 0.5));
  } else {
    // A round tummy with a swirl.
    a.ellipse(10, 11, 8.5, 7.5, palette.peach);
    a.outline();
    a.ring(10, 11, 4.5, 1, 0x9a7bd8);
    a.ring(10, 11, 2, 1, 0x9a7bd8);
    a.rect(14, 10, 2, 2, palette.peach).rect(12, 10, 1, 2, palette.peach);
  }
  return a;
}

/** A gold star sticker, the prize for getting better. */
export function drawSticker(): PixelArt {
  const a = new PixelArt(20, 20, 1);
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 4 : 9.5;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push([10 + Math.cos(ang) * r, 10.5 + Math.sin(ang) * r]);
  }
  a.poly(pts, palette.lemon);
  a.outline();
  a.poly(pts.map(([x, y]) => [10 + (x - 10) * 0.55, 10.5 + (y - 10.5) * 0.55] as [number, number]), light(palette.lemon, 0.5), onlyOn(palette.lemon));
  a.set(8, 9, ink).set(12, 9, ink).set(9, 12, ink).set(10, 12, ink).set(11, 12, ink);
  return a;
}

/** The exam bed: a mint mattress with a pillow, on white legs. 70×28. */
export function drawExamBed(): PixelArt {
  const a = new PixelArt(70, 28, 1);
  a.rect(5, 14, 3, 14, white).rect(62, 14, 3, 14, white); // legs
  a.roundRect(0, 7, 70, 9, 3, palette.mint); // mattress
  a.roundRect(2, 2, 16, 8, 3, white); // pillow
  a.outline();
  a.rect(1, 13, 68, 2, dark(palette.mint, 0.2), onlyOn(palette.mint));
  a.rect(3, 8, 64, 1, light(palette.mint, 0.45), onlyOn(palette.mint));
  a.rect(18, 9, 34, 4, white, onlyOn(palette.mint, light(palette.mint, 0.45))); // paper sheet
  return a;
}

/** The clinic's sign: a pink heart with a white plus. 24×22. */
export function drawClinicSign(): PixelArt {
  const a = new PixelArt(24, 22, 1);
  a.circle(7, 7, 6, palette.pink).circle(17, 7, 6, palette.pink).poly([[1.5, 9], [22.5, 9], [12, 21]], palette.pink);
  a.outline();
  a.rect(10.5, 4, 3, 10, white).rect(7, 7.5, 10, 3, white);
  a.set(5, 4, light(palette.pink, 0.5)).set(4, 5, light(palette.pink, 0.5));
  return a;
}

/** A doctor's bag: the Doll House's door to the clinic. 30×26. */
export function drawClinicIcon(): PixelArt {
  const a = new PixelArt(30, 26, 1);
  a.roundRect(9, 0, 12, 7, 3, ink); // handle
  a.roundRect(1, 5, 28, 20, 4, palette.pink);
  a.outline();
  a.roundRect(11, 2, 8, 4, 1, palette.paper);
  a.rect(1, 9, 28, 1, dark(palette.pink, 0.25), onlyOn(palette.pink));
  a.circle(15, 16, 5.5, white);
  a.circle(13, 14.5, 1.8, red).circle(17, 14.5, 1.8, red).poly([[11.2, 15.2], [18.8, 15.2], [15, 19.5]], red); // a heart, not a cross
  a.rect(3, 6, 24, 2, light(palette.pink, 0.4), onlyOn(palette.pink));
  return a;
}
