/**
 * Critters for Critter Match: eighteen hi-res critters (shared critter system)
 * with different species, colours and accessories, so pairs are easy to tell
 * apart. Smaller boards use the first ones. Also the size picker's grid icons.
 */
import type { CritterLook } from "@shared/critter";
import { PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

export interface Critter {
  name: string;
  look: CritterLook;
  /** Card face background colour key from the palette. */
  bg: "lemon" | "mint" | "sky" | "lavender" | "blush" | "peach" | "cream";
}

const base = { eyes: "sparkle", mouth: "smile", cheeks: true, accessory: "none", pattern: "none" } as const;

export const critters: Critter[] = [
  { name: "cat", bg: "lavender", look: { ...base, species: "cat", color: palette.peach, mouth: "cat" } },
  { name: "bunny", bg: "sky", look: { ...base, species: "bunny", color: 0xfaf6f0 } },
  { name: "frog", bg: "lemon", look: { ...base, species: "frog", color: palette.mint, eyes: "dot", mouth: "open" } },
  { name: "chick", bg: "sky", look: { ...base, species: "chick", color: palette.lemon } },
  { name: "bear", bg: "mint", look: { ...base, species: "bear", color: 0xd9b08c, pattern: "belly" } },
  { name: "pig", bg: "mint", look: { ...base, species: "pig", color: palette.pink } },
  { name: "slime", bg: "blush", look: { ...base, species: "slime", color: palette.sky, mouth: "tongue" } },
  { name: "mouse", bg: "lemon", look: { ...base, species: "mouse", color: palette.lavender } },
  // 12 pairs
  { name: "puppy", bg: "peach", look: { ...base, species: "puppy", color: 0xfaf6f0, pattern: "patch" } },
  { name: "fox", bg: "cream", look: { ...base, species: "fox", color: 0xff9e80 } },
  { name: "penguin", bg: "lavender", look: { ...base, species: "penguin", color: 0x7b83d6 } },
  { name: "owl", bg: "peach", look: { ...base, species: "owl", color: 0xd9b08c, eyes: "round" } },
  // 18 pairs
  { name: "dragon", bg: "lemon", look: { ...base, species: "dragon", color: palette.mint } },
  { name: "unicorn", bg: "blush", look: { ...base, species: "unicorn", color: 0xfaf6f0 } },
  { name: "party cat", bg: "mint", look: { ...base, species: "cat", color: palette.pink, accessory: "party" } },
  { name: "flower bunny", bg: "lemon", look: { ...base, species: "bunny", color: palette.lavender, accessory: "flower" } },
  { name: "crown frog", bg: "blush", look: { ...base, species: "frog", color: palette.sky, accessory: "crown", mouth: "smile" } },
  { name: "glasses bear", bg: "sky", look: { ...base, species: "bear", color: 0xbdb6cc, accessory: "glasses" } },
];

/** A tiny board for the size picker: `cols` × `rows` cards. */
export function drawBoardIcon(cols: number, rows: number): PixelArt {
  const cell = 5;
  const a = new PixelArt(cols * cell - 1, rows * cell - 1, 1);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) a.rect(c * cell, r * cell, cell - 1, cell - 1, (r + c) % 3 === 0 ? palette.sky : palette.pink);
  }
  a.outline();
  return a;
}
