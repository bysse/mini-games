/** Pixel flags for the language switch. Flag colours sit outside the pastel palette on purpose. */
import type { Lang } from "../shared/i18n";
import type { PixelColors } from "../shared/pixel-canvas";

const ink = 0x3b2d4a;

export const flags: Record<Lang, { art: string[]; colors: PixelColors }> = {
  sv: {
    art: [
      "kkkkkkkkkkkk",
      "kbbbyybbbbbk",
      "kbbbyybbbbbk",
      "kyyyyyyyyyyk",
      "kbbbyybbbbbk",
      "kbbbyybbbbbk",
      "kkkkkkkkkkkk",
    ],
    colors: { k: ink, b: 0x3d7fd6, y: 0xffd23f },
  },
  // Simplified Union Jack: blue field, white-edged red cross, a hint of diagonals.
  en: {
    art: [
      "kkkkkkkkkkkk",
      "kwbbbwrwbbwk",
      "kwwwwwrwwwwk",
      "krrrrrrrrrrk",
      "kwwwwwrwwwwk",
      "kwbbwwrwbbbk",
      "kkkkkkkkkkkk",
    ],
    colors: { k: ink, b: 0x3a4f9c, w: 0xffffff, r: 0xe0464e },
  },
};
