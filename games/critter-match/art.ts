/**
 * Critters for Critter Match: eight hi-res critters (shared critter system)
 * with different species and colours, so pairs are easy to tell apart.
 */
import type { CritterLook } from "@shared/critter";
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
];
