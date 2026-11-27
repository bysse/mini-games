/**
 * Shared kawaii-retro look: a pastel palette with a dark plum "ink" for
 * outlines, and a self-hosted pixel font. Every game should draw from these so
 * the collection looks like one family.
 */
import "@fontsource/vt323/400.css";

export const palette = {
  ink: 0x3b2d4a, // outlines, text
  inkSoft: 0x6e5a80,
  cream: 0xfff4e6, // page background
  paper: 0xffffff,
  pink: 0xff8fb8,
  pinkDark: 0xe0628f,
  blush: 0xffb3c7, // cheeks
  peach: 0xffc49b,
  lemon: 0xffe680,
  mint: 0x9ee8c4,
  sky: 0x9fd8ff,
  lavender: 0xc8b2ff,
} as const;

export type PaletteColor = keyof typeof palette;

/**
 * Pixel font: VT323. Chosen for legibility by kids: unambiguous digits (2 vs
 * S/8/Z) and clear Swedish letters (å ä ö). Press Start 2P drew Å like A, and
 * Pixelify Sans mixed up 2/8/Z, B/8 and C/O.
 */
export const pixelFont = '"VT323", monospace';
export const pixelFontWeight = "400";

/** Resolves once the pixel font is ready, so Pixi text doesn't render with a fallback. */
export async function loadFonts(): Promise<void> {
  try {
    await document.fonts.load(`${pixelFontWeight} 16px ${pixelFont}`, "AÅÄÖaåäö");
  } catch {
    /* render with fallback font */
  }
}

/** CSS hex string for a palette colour, for DOM use. */
export const css = (color: number): string => `#${color.toString(16).padStart(6, "0")}`;
