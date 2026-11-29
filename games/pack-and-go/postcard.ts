/**
 * The postcard a critter sends from its vacation: the trip's picture with
 * the critter in it on the left, a stamp and a short greeting on the right.
 * Shown when it's sent (Pack & Go) and when it's tapped on the fridge (Doll House).
 */
import { Container, Graphics, Sprite, Texture } from "pixi.js";
import { CritterSprite } from "@shared/critter-sprite";
import { strings } from "@shared/i18n";
import { artTexture } from "@shared/pixel";
import type { PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";
import { label, panel } from "@shared/ui";
import type { Destination, Postcard } from "@shared/vacation";
import { drawDestination, drawStamp } from "./art";

const text = () =>
  strings({
    en: {
      greet: {
        beach: ["THE SEA IS SO WARM!", "I BUILT A SANDCASTLE!", "SUN ALL DAY!"],
        snow: ["I MADE A SNOWMAN!", "SO MUCH SNOW!", "I WENT SLEDDING!"],
        camping: ["I SLEEP IN A TENT!", "WE SAW THE STARS!", "MARSHMALLOWS!"],
        any: ["HAVING A GREAT TIME!", "WISH YOU WERE HERE!"],
      } as Record<Destination | "any", string[]>,
      hugs: (n: string) => `HUGS, ${n}`,
    },
    sv: {
      greet: {
        beach: ["HAVET ÄR SÅ VARMT!", "JAG BYGGDE ETT SANDSLOTT!", "SOL HELA DAGEN!"],
        snow: ["JAG BYGGDE EN SNÖGUBBE!", "SÅ MYCKET SNÖ!", "JAG ÅKTE PULKA!"],
        camping: ["JAG SOVER I TÄLT!", "VI SÅG STJÄRNORNA!", "MARSHMALLOWS!"],
        any: ["JAG HAR DET SÅ BRA!", "ÖNSKAR ATT DU VAR HÄR!"],
      } as Record<Destination | "any", string[]>,
      hugs: (n: string) => `KRAM, ${n}`,
    },
  });

/** The same card always says the same thing: the greeting is picked from when it was sent. */
export function greeting(pc: Postcard): string {
  const g = text().greet;
  const all = [...g[pc.dest], ...g.any];
  return all[Math.floor(pc.sent / 1000) % all.length];
}

const texCache = new Map<string, Texture>();
const cachedArt = (key: string, make: () => PixelArt) => {
  let t = texCache.get(key);
  if (!t) texCache.set(key, (t = artTexture(make())));
  return t;
};

export const POSTCARD_W = 640;
export const POSTCARD_H = 400;

/** A postcard centred on (0, 0). Call `pic.update(dt)` each frame to keep the critter alive. */
export function postcardCard(pc: Postcard): { card: Container; pic: CritterSprite } {
  const W = POSTCARD_W;
  const H = POSTCARD_H;
  const card = new Container();
  card.addChild(panel(W, H, palette.paper));

  // Left: a photo of the trip, with the critter standing in it.
  const [sky, ground] = { beach: [0xbfe6ff, 0xf6dc9a], snow: [0xd8e4ff, 0xffffff], camping: [0xcdeedc, 0x9fdc9f] }[pc.dest];
  const photo = new Graphics();
  const px = -W / 2 + 34;
  const pw = W / 2 - 64;
  photo.rect(px, -H / 2 + 34, pw, H - 68).fill(sky);
  photo.rect(px, 60, pw, H / 2 - 94).fill(ground);
  photo.rect(px, -H / 2 + 34, pw, H - 68).stroke({ color: palette.ink, width: 4 });
  const scene = new Sprite(cachedArt(`dest:${pc.dest}`, () => drawDestination(pc.dest)));
  scene.anchor.set(0.5);
  scene.scale.set(9);
  scene.position.set(-W / 4 - 20, -20);
  const pic = new CritterSprite(pc.look, 2.6);
  pic.position.set(-W / 4 + 60, 70);
  pic.react("happy", 0);

  // A divider down the middle, like the back of a real postcard.
  const lines = new Graphics();
  lines.rect(18, -H / 2 + 40, 4, H - 80).fill(palette.inkSoft);

  // Right: stamp, postmark and the greeting.
  const right = W / 4 + 20;
  const stamp = new Sprite(cachedArt(`stamp:${pc.dest}`, () => drawStamp(pc.dest)));
  stamp.anchor.set(0.5);
  stamp.scale.set(3.2);
  stamp.rotation = 0.06;
  stamp.position.set(W / 2 - 80, -H / 2 + 82);
  // A postmark stamped half over the stamp's corner, wavy lines trailing left.
  const mark = new Graphics();
  const mx = W / 2 - 135;
  const my = -H / 2 + 110;
  mark.circle(mx, my, 30).stroke({ color: palette.inkSoft, width: 4, alpha: 0.75 });
  for (const dy of [-12, 0, 12]) mark.moveTo(mx - 34, my + dy).bezierCurveTo(mx - 52, my + dy - 8, mx - 66, my + dy + 8, mx - 90, my + dy);
  mark.stroke({ color: palette.inkSoft, width: 4, alpha: 0.75 });

  const words = label(greeting(pc), { fontSize: 40, fill: palette.ink, wordWrap: true, wordWrapWidth: 250, lineHeight: 40 });
  words.position.set(right, 40);
  const hugs = label(text().hugs(pc.name.toUpperCase()), { fontSize: 38, fill: palette.pinkDark });
  if (hugs.width > 260) hugs.scale.set(260 / hugs.width);
  hugs.position.set(right, H / 2 - 56);

  card.addChild(photo, scene, pic, lines, stamp, mark, words, hugs);
  return { card, pic };
}
