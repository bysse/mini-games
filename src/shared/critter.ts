/**
 * Parametric kawaii critters, drawn procedurally at 48×48 pixels. A
 * `CritterLook` is plain data (safe to store), so hatched or designed critters
 * can be shared between games through the collection (collection.ts).
 *
 * Pixi-free: returns PixelArt. Games turn it into textures with
 * `critterTexture` in critter-sprite.ts.
 */
import { dark, EMPTY, light, mix, onlyOn, PixelArt } from "./pixel-draw";
import { pick } from "./random";
import { palette } from "./theme";

export const SIZE = 48;

export const SPECIES = ["cat", "bunny", "bear", "mouse", "puppy", "chick", "frog", "pig", "fox", "slime"] as const;
export const COLORS = [
  palette.pink,
  palette.peach,
  palette.lemon,
  palette.mint,
  palette.sky,
  palette.lavender,
  0xfaf6f0, // snow
  0xd9b08c, // latte
  0xbdb6cc, // cloud grey
  0xff9e80, // coral
] as const;
export const EYES = ["sparkle", "dot", "happy", "closed", "wink", "star", "heart", "round"] as const;
export const MOUTHS = ["smile", "cat", "open", "tongue", "o", "flat"] as const;
export const ACCESSORIES = ["none", "bow", "flower", "crown", "leaf", "party", "glasses"] as const;
export const PATTERNS = ["none", "spots", "belly", "stripes", "patch"] as const;

export type Species = (typeof SPECIES)[number];
export type Eyes = (typeof EYES)[number];
export type Mouth = (typeof MOUTHS)[number];
export type Accessory = (typeof ACCESSORIES)[number];
export type Pattern = (typeof PATTERNS)[number];

export interface CritterLook {
  species: Species;
  color: number;
  eyes: Eyes;
  mouth: Mouth;
  cheeks: boolean;
  accessory: Accessory;
  pattern: Pattern;
  /** Rare sparkly variant. */
  shiny?: boolean;
}

/** Temporary face for reactions; overrides the look's eyes/mouth. */
export type Expression = "normal" | "happy" | "blink" | "surprised" | "munch";

const ink = palette.ink;
const white = 0xffffff;
const beak = 0xffa64d;

// Head geometry. The face is mirror-symmetric around x = 24 (between pixel
// columns 23 and 24), so a left-side pixel column c mirrors to 47 - c.
const CX = 24;
const CY = 29;
const RX = 15;
const RY = 13.5;
const EYE_Y = 26;
const LEFT_EYE = 16; // left edge of the 4-px eye box; right eye box starts at 28

const mirror = (x: number) => 47 - x;

// --- Species: silhouette parts (body colour, before outline) and details (after).

interface SpeciesDraw {
  /** Parts behind/around the head, in body colour. */
  back?(a: PixelArt, c: number): void;
  /** Parts drawn over the head before the outline (still silhouette). */
  front?(a: PixelArt, c: number): void;
  /** Inner details after outline and shading. */
  details?(a: PixelArt, c: number): void;
  /** Parts on top of the head with their own outline (e.g. floppy ears). */
  over?(a: PixelArt, c: number): void;
  /** Eye centre override (frog eyes sit in bumps). */
  eyeY?: number;
  /** Replaces the mouth. */
  mouth?(a: PixelArt, c: number): void;
}

const inner = (c: number) => mix(c, palette.blush, 0.6);

const species: Record<Species, SpeciesDraw> = {
  cat: {
    back(a, c) {
      a.poly([[10, 25], [12, 8], [22, 17]], c);
      a.poly([[38, 25], [36, 8], [26, 17]], c);
    },
    details(a, c) {
      a.poly([[13.5, 20], [14, 12.5], [19.5, 17]], inner(c));
      a.poly([[34.5, 20], [34, 12.5], [28.5, 17]], inner(c));
    },
  },
  bunny: {
    back(a, c) {
      a.ellipse(17, 12, 4, 11, c);
      a.ellipse(31, 12, 4, 11, c);
    },
    details(a, c) {
      a.ellipse(17, 11, 1.8, 7.5, inner(c));
      a.ellipse(31, 11, 1.8, 7.5, inner(c));
    },
  },
  bear: {
    back(a, c) {
      a.circle(12, 18, 5.5, c);
      a.circle(36, 18, 5.5, c);
    },
    details(a, c) {
      a.circle(12, 18, 2.8, inner(c));
      a.circle(36, 18, 2.8, inner(c));
    },
  },
  mouse: {
    back(a, c) {
      a.circle(11, 16, 7.5, c);
      a.circle(37, 16, 7.5, c);
    },
    details(a, c) {
      a.circle(11, 16, 4.5, inner(c));
      a.circle(37, 16, 4.5, inner(c));
    },
  },
  puppy: {
    over(a, c) {
      // Floppy ears hanging off the sides, clear of the eyes.
      a.poly([[15, 15], [19, 17], [13, 24], [11, 35], [5, 33], [4, 23]], dark(c, 0.2));
      a.poly([[33, 15], [29, 17], [35, 24], [37, 35], [43, 33], [44, 23]], dark(c, 0.2));
    },
  },
  chick: {
    front(a, c) {
      a.ellipse(21, 14, 2, 4, c);
      a.ellipse(24, 12, 2, 5.5, c);
      a.ellipse(27, 14, 2, 4, c);
    },
    mouth(a) {
      a.grid(21, 32, ["kkkkkk", "kbbbbk", ".kbbk.", "..kk.."], { k: ink, b: beak });
    },
  },
  frog: {
    back(a, c) {
      a.circle(16, 19, 6.5, c);
      a.circle(32, 19, 6.5, c);
    },
    details(a) {
      a.circle(16, 19, 4.5, white);
      a.circle(32, 19, 4.5, white);
    },
    eyeY: 16,
  },
  pig: {
    back(a, c) {
      a.poly([[11, 23], [11, 11], [21, 17]], c);
      a.poly([[37, 23], [37, 11], [27, 17]], c);
    },
    details(a, c) {
      a.poly([[13, 19], [13, 14], [18, 17]], dark(c, 0.15));
      a.poly([[35, 19], [35, 14], [30, 17]], dark(c, 0.15));
    },
    mouth(a, c) {
      a.grid(20, 32, [".kkkkkk.", "kssssssk", "kskssksk", "kssssssk", ".kkkkkk."], { k: ink, s: dark(c, 0.12) });
    },
  },
  fox: {
    back(a, c) {
      a.poly([[9, 27], [10, 5], [22, 16]], c);
      a.poly([[39, 27], [38, 5], [26, 16]], c);
    },
    details(a, c) {
      a.poly([[12.5, 20], [12.5, 10.5], [19, 16.5]], dark(c, 0.3));
      a.poly([[35.5, 20], [35.5, 10.5], [29, 16.5]], dark(c, 0.3));
      // white cheek fluff
      a.ellipse(16, 37, 7, 5, white, onlyOn(c, dark(c)));
      a.ellipse(32, 37, 7, 5, white, onlyOn(c, dark(c)));
    },
  },
  slime: {
    front(a, c) {
      a.poly([[24, 5], [14, 21], [34, 21]], c);
    },
    details(a, c) {
      a.ellipse(19, 13, 1.5, 3, light(c, 0.7));
    },
  },
};

// --- Face parts

type EyeDraw = (a: PixelArt, x0: number, y: number) => void;

const eyeDraw: Record<Exclude<Eyes, "wink"> | "surprised", EyeDraw> = {
  sparkle(a, x0, y) {
    a.ellipse(x0 + 2, y + 2.5, 2.6, 3.3, ink);
    a.rect(x0 + 1, y + 0, 2, 2, white);
    a.set(x0 + 3, y + 4, white);
  },
  dot(a, x0, y) {
    a.ellipse(x0 + 2, y + 2.5, 1.6, 2.4, ink);
    a.set(x0 + 1, y + 1, white);
  },
  happy(a, x0, y) {
    a.dots([[x0 - 1, y + 4], [x0, y + 3], [x0 + 1, y + 2], [x0 + 2, y + 2], [x0 + 3, y + 3], [x0 + 4, y + 4]], ink);
    a.dots([[x0, y + 4], [x0 + 1, y + 3], [x0 + 2, y + 3], [x0 + 3, y + 4]], ink);
  },
  closed(a, x0, y) {
    a.dots([[x0 - 1, y + 2], [x0, y + 3], [x0 + 1, y + 4], [x0 + 2, y + 4], [x0 + 3, y + 3], [x0 + 4, y + 2]], ink);
  },
  star(a, x0, y) {
    a.grid(x0 - 1, y, ["..kk..", ".kyyk.", "kyyyyk", ".kyyk.", "kk..kk"], { k: ink, y: palette.lemon });
  },
  heart(a, x0, y) {
    a.grid(x0 - 1, y, ["PP..PP", "PwPPPP", "PPPPPP", ".PPPP.", "..PP.."], { P: palette.pinkDark, w: white });
  },
  round(a, x0, y) {
    a.circle(x0 + 2, y + 2.5, 2.8, ink);
    a.circle(x0 + 2, y + 2.5, 1.3, white);
  },
  surprised(a, x0, y) {
    a.circle(x0 + 2, y + 2.5, 2.8, ink);
    a.set(x0 + 1, y + 1, white);
  },
};

function drawEyes(a: PixelArt, eyes: Eyes | "surprised", y: number) {
  const left = eyes === "wink" ? "sparkle" : eyes;
  const right = eyes === "wink" ? "happy" : eyes;
  eyeDraw[left](a, LEFT_EYE, y);
  // Draw the right eye in the left box on a scratch layer, then mirror it
  // across the face axis so both eyes are exact mirror images.
  const tmp = new PixelArt(SIZE, SIZE);
  eyeDraw[right](tmp, LEFT_EYE, y);
  for (let yy = 0; yy < SIZE; yy++) {
    for (let xx = 0; xx < SIZE; xx++) {
      const c = tmp.get(xx, yy);
      if (c !== EMPTY) a.set(mirror(xx), yy, c);
    }
  }
}

function drawMouth(a: PixelArt, mouth: Mouth) {
  const k = { k: ink, P: palette.pinkDark, p: palette.pink };
  switch (mouth) {
    case "smile":
      a.grid(21, 34, ["k....k", ".kkkk."], k);
      break;
    case "cat":
      a.grid(20, 34, ["k..kk..k", ".kk..kk."], k);
      break;
    case "open":
      a.grid(21, 34, ["kkkkkk", "kPPPPk", ".kPPk.", "..kk.."], k);
      break;
    case "tongue":
      a.grid(21, 34, ["k....k", ".kkkk.", "..pp..", "..kk.."], k);
      break;
    case "o":
      a.grid(22, 34, [".kk.", "k..k", "k..k", ".kk."], k);
      break;
    case "flat":
      a.grid(22, 35, ["kkkk"], k);
      break;
  }
}

// --- Patterns (on the head, after shading)

function drawPattern(a: PixelArt, pattern: Pattern, c: number) {
  const on = onlyOn(c, dark(c));
  const spot = dark(c, 0.16);
  switch (pattern) {
    case "spots":
      a.circle(13.5, 24, 2.2, spot, on);
      a.circle(34, 21, 1.8, spot, on);
      a.circle(31, 38.5, 2, spot, on);
      a.circle(15, 39, 1.5, spot, on);
      break;
    case "belly":
      a.ellipse(24, 39, 9, 5.5, light(c, 0.55), on);
      break;
    case "stripes":
      a.rect(23, 16, 2, 5, dark(c, 0.25), on);
      a.rect(18, 17, 2, 3, dark(c, 0.25), on);
      a.rect(28, 17, 2, 3, dark(c, 0.25), on);
      break;
    case "patch":
      a.ellipse(30.5, 28.5, 5, 4.5, dark(c, 0.2), on);
      break;
  }
}

// --- Accessories: drawn on their own layer with their own outline.

function drawAccessory(acc: Accessory): PixelArt | null {
  if (acc === "none") return null;
  const a = new PixelArt(SIZE, SIZE);
  switch (acc) {
    case "bow":
      a.poly([[34, 15], [27.5, 10.5], [27.5, 19.5]], palette.pink);
      a.poly([[34, 15], [40.5, 10.5], [40.5, 19.5]], palette.pink);
      a.rect(32, 13, 4, 4, palette.pinkDark);
      a.outline();
      a.set(29, 13, light(palette.pink, 0.6));
      a.set(38, 13, light(palette.pink, 0.6));
      return a;
    case "flower":
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 - Math.PI / 2;
        a.circle(35 + Math.cos(ang) * 3.4, 14 + Math.sin(ang) * 3.4, 2.4, white);
      }
      a.outline();
      a.circle(35, 14, 2, palette.lemon);
      return a;
    case "crown":
      a.poly([[15.5, 16], [15.5, 7], [20, 11], [24, 4], [28, 11], [32.5, 7], [32.5, 16]], palette.lemon);
      a.outline();
      a.rect(16, 13, 16, 1, dark(palette.lemon, 0.2));
      a.rect(23, 9, 2, 2, palette.pinkDark);
      a.rect(18, 12, 1, 1, palette.sky);
      a.rect(29, 12, 1, 1, palette.sky);
      return a;
    case "leaf":
      a.line(24, 16, 24, 9, dark(palette.mint, 0.35));
      a.line(23, 16, 23, 10, dark(palette.mint, 0.35));
      a.ellipse(19.5, 8.5, 4, 2, palette.mint);
      a.ellipse(28, 7.5, 4, 2, palette.mint);
      a.outline();
      a.line(17, 8, 22, 9, dark(palette.mint, 0.2));
      a.line(26, 8, 30, 7, dark(palette.mint, 0.2));
      return a;
    case "party":
      a.poly([[17, 17], [24, 1], [31, 17]], palette.lavender);
      a.circle(24, 2, 2.2, palette.pink);
      a.outline();
      for (let y = 6; y < 17; y += 4) a.rect(14, y, 20, 2, palette.lemon, onlyOn(palette.lavender));
      return a;
    case "glasses":
      a.ring(18, 28.5, 4.6, 1.2, ink);
      a.ring(30, 28.5, 4.6, 1.2, ink);
      a.rect(22, 27, 4, 1, ink);
      a.set(15, 26, light(palette.sky, 0.3));
      a.set(27, 26, light(palette.sky, 0.3));
      return a;
  }
}

function drawShine(a: PixelArt) {
  const star = ["..w..", "..y..", "wyyyw", "..y..", "..w.."];
  const colors = { w: white, y: palette.lemon };
  a.grid(1, 4, star, colors);
  a.grid(41, 9, star, colors);
  a.grid(2, 38, star, colors);
  a.grid(41, 40, star, colors);
}

/** Draw a critter as 48×48 pixel art. */
export function drawCritter(look: CritterLook, expression: Expression = "normal"): PixelArt {
  const a = new PixelArt(SIZE, SIZE);
  const c = look.color;
  const sp = species[look.species];

  // Silhouette
  sp.back?.(a, c);
  a.ellipse(CX, CY, RX, RY, c);
  sp.front?.(a, c);
  a.outline();

  // Soft shading: darker rim bottom-right, highlight top-left.
  const shade = dark(c);
  a.ellipse(CX, CY, RX, RY, shade, onlyOn(c));
  a.ellipse(CX - 1, CY - 1.5, RX - 1, RY - 1, c, onlyOn(shade));
  a.ellipse(CX - 7, CY - 6.5, 3.5, 2.2, light(c, 0.6), onlyOn(c));

  drawPattern(a, look.pattern, c);
  sp.details?.(a, c);
  if (sp.over) {
    const layer = new PixelArt(SIZE, SIZE);
    sp.over(layer, c);
    layer.outline();
    a.stamp(layer);
  }

  // Face
  if (look.cheeks) {
    a.ellipse(13.5, 33.5, 2.6, 1.5, palette.blush);
    a.ellipse(34.5, 33.5, 2.6, 1.5, palette.blush);
  }
  const eyeY = sp.eyeY ?? EYE_Y;
  let eyes: Eyes | "surprised" = look.eyes;
  let mouth: Mouth = look.mouth;
  if (expression === "happy") {
    eyes = "happy";
    mouth = "open";
  } else if (expression === "blink") {
    eyes = "closed";
  } else if (expression === "surprised") {
    eyes = "surprised";
    mouth = "o";
  } else if (expression === "munch") {
    eyes = "happy";
    mouth = "o";
  }
  drawEyes(a, eyes, eyeY);
  if (sp.mouth) sp.mouth(a, c);
  else drawMouth(a, mouth);

  const acc = drawAccessory(look.accessory);
  if (acc) a.stamp(acc);
  if (look.shiny) drawShine(a);
  return a;
}

/** Stable key for caching textures. */
export const lookKey = (look: CritterLook, expression: Expression = "normal"): string =>
  [look.species, look.color, look.eyes, look.mouth, look.cheeks ? 1 : 0, look.accessory, look.pattern, look.shiny ? 1 : 0, expression].join("|");

export function randomLook(): CritterLook {
  return {
    species: pick(SPECIES),
    color: pick(COLORS),
    eyes: pick(["sparkle", "sparkle", "sparkle", "dot", "dot", "happy", "round", "wink", "star", "heart"] as const),
    mouth: pick(["smile", "smile", "cat", "cat", "open", "tongue", "o"] as const),
    cheeks: Math.random() < 0.85,
    accessory: Math.random() < 0.3 ? pick(ACCESSORIES.slice(1)) : "none",
    pattern: Math.random() < 0.4 ? pick(PATTERNS.slice(1)) : "none",
    shiny: Math.random() < 0.08,
  };
}

const syllables1 = ["Mo", "Pi", "Lu", "Bi", "Ku", "Ni", "To", "Mi", "Fi", "Po", "Su", "Ki", "Lo", "Bu", "Ti", "Ma"];
const syllables2 = ["mo", "pi", "lle", "ppa", "nni", "ko", "sa", "bo", "ffe", "lli", "mmi", "tto", "ja", "na"];

/** Cute name that works in Swedish and English, e.g. "Pinni", "Lulle". */
/** Combinations that sound wrong and are never picked. */
const blockedNames = new Set(["pille"]);

export function randomName(): string {
  let name: string;
  do name = pick(syllables1) + pick(syllables2);
  while (blockedNames.has(name.toLowerCase()));
  return name;
}
