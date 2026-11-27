/**
 * Procedural pixel-art icons for Face Maker: category tabs, dice, heart,
 * sparkle. All drawn with PixelArt so they share the critters' look.
 */
import { dark, light, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

const ink = palette.ink;
const white = 0xffffff;


/** Little cat head silhouette: "pick a critter". */
function speciesIcon(): PixelArt {
  const a = new PixelArt(22, 22);
  const c = palette.lavender;
  a.poly([[3, 12], [4, 2], [10, 7]], c);
  a.poly([[19, 12], [18, 2], [12, 7]], c);
  a.ellipse(11, 13, 8.5, 7, c);
  a.outline();
  a.poly([[5, 9], [5.5, 4.5], [8.5, 7]], light(palette.pink, 0.2));
  a.poly([[17, 9], [16.5, 4.5], [13.5, 7]], light(palette.pink, 0.2));
  a.ellipse(7, 10, 2, 1.2, light(c, 0.6));
  a.rect(7, 12, 2, 3, ink);
  a.rect(13, 12, 2, 3, ink);
  a.set(7, 12, white);
  a.set(13, 12, white);
  a.ellipse(5.5, 16, 1.6, 1, palette.blush);
  a.ellipse(16.5, 16, 1.6, 1, palette.blush);
  a.grid(9, 16, ["k..k", ".kk."], { k: ink });
  return a;
}

/** Paint drop: "colour". */
function colorIcon(): PixelArt {
  const a = new PixelArt(22, 22);
  a.circle(11, 14, 6.5, palette.pink);
  a.poly([[11, 1.5], [4.8, 12], [17.2, 12]], palette.pink);
  a.outline();
  a.ellipse(11, 15, 6, 5.5, dark(palette.pink, 0.12), (x, y, cur) => cur === palette.pink && x + y > 25);
  a.rect(7, 12, 2, 3, light(palette.pink, 0.65));
  a.set(8, 10, light(palette.pink, 0.65));
  return a;
}

/** Big sparkly eye with lashes: "eyes". */
function eyesIcon(): PixelArt {
  const a = new PixelArt(22, 22);
  a.ellipse(11, 12, 9, 5.5, white);
  a.outline();
  a.circle(11, 12, 4.2, palette.sky);
  a.circle(11, 12, 2.4, ink);
  a.rect(9, 10, 2, 2, white);
  // lashes
  a.line(4, 6, 5, 7, ink);
  a.line(11, 3, 11, 5, ink);
  a.line(18, 6, 17, 7, ink);
  a.line(7, 4, 8, 6, ink);
  a.line(15, 4, 14, 6, ink);
  return a;
}

/** Open smiling mouth with tongue: "mouth". */
function mouthIcon(): PixelArt {
  const a = new PixelArt(22, 22);
  a.ellipse(11, 7, 9, 10, palette.pinkDark, (_x, y) => y >= 7);
  a.outline();
  a.rect(5, 7, 12, 2, white, (_x, _y, cur) => cur === palette.pinkDark);
  a.ellipse(11, 15.5, 4.5, 3, palette.pink, (_x, _y, cur) => cur === palette.pinkDark);
  a.line(11, 13, 11, 15, dark(palette.pink, 0.2));
  return a;
}

/** Round face with big blush: "cheeks". */
function cheeksIcon(): PixelArt {
  const a = new PixelArt(22, 22);
  a.circle(11, 11, 9.5, palette.peach);
  a.outline();
  a.ellipse(5.5, 13.5, 3, 2, palette.pinkDark);
  a.ellipse(16.5, 13.5, 3, 2, palette.pinkDark);
  a.set(4, 13, palette.blush);
  a.set(15, 13, palette.blush);
  a.rect(7, 8, 2, 2, ink);
  a.rect(13, 8, 2, 2, ink);
  a.grid(9, 13, ["k..k", ".kk."], { k: ink });
  return a;
}

/** Bow: "accessory". */
function bowIcon(): PixelArt {
  const a = new PixelArt(22, 22);
  a.poly([[11, 11], [1.5, 4], [1.5, 18]], palette.pink);
  a.poly([[11, 11], [20.5, 4], [20.5, 18]], palette.pink);
  a.rect(8, 8, 6, 6, palette.pinkDark);
  a.outline();
  a.rect(3, 7, 2, 2, light(palette.pink, 0.6));
  a.rect(17, 7, 2, 2, light(palette.pink, 0.6));
  a.rect(9, 9, 1, 1, light(palette.pinkDark, 0.4));
  return a;
}

/** Spotty blob: "pattern". */
function patternIcon(): PixelArt {
  const a = new PixelArt(22, 22);
  const c = palette.mint;
  a.ellipse(11, 11.5, 9.5, 8.5, c);
  a.outline();
  const spot = dark(c, 0.3);
  a.circle(7, 8, 2.2, spot);
  a.circle(15, 7, 1.6, spot);
  a.circle(14, 15, 2.4, spot);
  a.circle(6, 15, 1.4, spot);
  a.rect(9, 11, 2, 2, spot);
  return a;
}

export const tabIcons = {
  species: speciesIcon,
  color: colorIcon,
  eyes: eyesIcon,
  mouth: mouthIcon,
  cheeks: cheeksIcon,
  accessory: bowIcon,
  pattern: patternIcon,
};

/** Dice showing five pips. */
export function diceArt(): PixelArt {
  const a = new PixelArt(22, 22);
  a.rect(2, 3, 18, 17, dark(palette.lavender, 0.15));
  a.rect(2, 2, 18, 16, white);
  a.clear(2, 2).clear(19, 2).clear(2, 19).clear(19, 19);
  a.outline();
  const pip = (x: number, y: number) => a.rect(x, y, 3, 3, palette.pinkDark);
  pip(5, 5);
  pip(14, 5);
  pip(9.5, 9);
  pip(5, 13);
  pip(14, 13);
  return a;
}

