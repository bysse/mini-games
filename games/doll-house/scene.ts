import { Container, Graphics, Sprite, Texture } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { strings } from "@shared/i18n";
import { artTexture } from "@shared/pixel";
import { rand } from "@shared/random";
import { forcedTime, isNightTime, season } from "@shared/season";
import { load } from "@shared/storage";
import { ease, tween } from "@shared/tween";
import { A, drawHouse, drawNote, drawZ, HOUSE_H, HOUSE_X, HOUSE_Y, roomDesign, ROOMS } from "./art";
import { Weather } from "./weather";
import type { Critter } from "./critters";

/**
 * The Doll House's stage: the Pixi game, its layers, the house itself, shared
 * helpers and the little bit of state every part reads (night, picnic, zoom,
 * state.dancing) plus the critters living here.
 */
export const GAME_ID = "doll-house";
export const ROOM_COUNT = ROOMS.length;

export const text = strings({
  en: {
    title: "Doll House",
    empty: "NO CRITTERS YET!\nHATCH AN EGG OR MAKE ONE",
    hi: (name: string) => `${name}!`,
  },
  sv: {
    title: "Dockskåpet",
    empty: "INGA DJUR ÄN!\nKLÄCK ETT ÄGG ELLER GÖR ETT",
    hi: (name: string) => `${name}!`,
  },
});
document.title = text.title;

export const game = await createGame({ width: 1024, height: 768 });
addBackButton();
export const root = game.root;
export const app = game.app;

// --- Layers. Everything in `world` zooms together; `ui` stays at screen scale.
export const sky = new Graphics();
export const world = new Container();
export const ground = new Graphics();
export const houseLayer = new Container();
export const furnBack = new Container();
export const critterLayer = new Container();
export const furnFront = new Container();
export const night = new Graphics();
export const glows = new Graphics();
export const glowMask = new Graphics();
export const fx = new Container();
export const ui = new Container();
world.addChild(ground, houseLayer, furnBack, critterLayer, furnFront, night, glows, glowMask, fx);
// Weather falls behind the house: around it and past its windows.
export const weather = new Weather(() => game.view);
root.addChild(sky, weather.layer, world, ui);
critterLayer.sortableChildren = true;
glows.mask = glowMask;
// Lighting is only paint on top: it must never take touches meant for the rooms below
// (the night shade covers every room and blocked tapping to zoom in).
for (const g of [night, glows, glowMask]) g.eventMode = "none";

export const tex = (art: Parameters<typeof artTexture>[0]) => artTexture(art);

export const house = new Sprite(tex(drawHouse()));
house.position.set(HOUSE_X, HOUSE_Y);
house.scale.set(A);
houseLayer.addChild(house);

export interface XY {
  x: number;
  y: number;
}

/** World (house) coordinates → root (design) coordinates, for UI placed over the house. */
export const toRoot = (x: number, y: number) => root.toLocal(world.toGlobal({ x, y }));
/** Root coordinates → world coordinates. */
export const toWorld = (p: XY) => world.toLocal(p, root);

export const GROUND_Y = HOUSE_Y + HOUSE_H * A - 8;
export const SEASON = season();
export const winter = SEASON === "winter";
export const SNOWMAN_X = HOUSE_X + 200 * A + 128;

/** Lawn kept in view beside the house when zoomed out (gate on the left, garden on the right). */
export const LAWN = 170;
/** The house's right edge. */
export const HOUSE_R = HOUSE_X + 200 * A;

/**
 * Day and night follow the clock (see seasons.ts). Tapping the moon/sun button
 * holds its choice until the next sunset or sunrise; that's saved here as
 * { night, until } so it survives a reload. (Older saves hold a plain boolean,
 * which the clock overrides.)
 */
export const NIGHT_KEY = `${GAME_ID}:night`;
export interface NightHold {
  night: boolean;
  /** ms since epoch: when the clock takes over again. */
  until: number;
}
const savedHold = load<NightHold | boolean | null>(NIGHT_KEY, null);
/** A button choice still holding at start, if any (`?time=` always wins). */
export const startHold: NightHold | null =
  !forcedTime() && savedHold && typeof savedHold === "object" && typeof savedHold.until === "number" && Date.now() < savedHold.until ? savedHold : null;

/** Flags several parts change and read. */
export const state = {
  isNight: startHold ? startHold.night === true : isNightTime(),
  /** A picnic on the lawn is going on (see picnic.ts). */
  picnic: false,
  /** The room zoomed into, or null for the whole house. */
  zoomRoom: null as number | null,
  /** Seconds of radio dance party left. */
  dancing: 0,
};

/** Calls from earlier modules into later ones (set by the later module). */
export const hooks = {
  endParty: () => {},
  /** The sun came up by the clock (visitors.ts: birdsong and a bird). */
  sunrise: () => {},
};

/** Everyone living in the house (filled at start). */
export const critters: Critter[] = [];
export const dragging = (c: Critter) => c.sprite.zIndex >= 10_000;

/** The room a world point is in, or the nearest one. */
export function roomAt(p: XY): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < ROOM_COUNT; i++) {
    const r = roomDesign(i);
    if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return i;
    const d = Math.hypot(p.x - (r.x + r.w / 2), p.y - (r.y + r.h / 2));
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

// --- Furniture helpers

/** x at a fraction of a room's width. */
export const rx = (room: number, f: number) => roomDesign(room).x + roomDesign(room).w * f;
/** y at a fraction of a room's height (from the top). */
export const ry = (room: number, f: number) => roomDesign(room).y + roomDesign(room).h * f;

export function place(t: Texture, x: number, y: number, scale: number, layer: Container = furnBack, anchorY = 1): Sprite {
  const s = new Sprite(t);
  s.anchor.set(0.5, anchorY);
  s.position.set(x, y);
  s.scale.set(scale);
  layer.addChild(s);
  return s;
}

/** Things held down long enough to be picked up (see arrange.ts): letting go isn't a tap. */
export const longPressed = new WeakSet<Container>();

export function tappable(s: Container, onTap: () => void) {
  s.eventMode = "static";
  s.cursor = "pointer";
  s.on("pointertap", () => {
    if (!longPressed.has(s)) onTap();
  });
}

/**
 * Is a world point over a sprite? Uses the sprite's box in world coordinates
 * (getBounds() is in screen pixels, which only matched at a 1:1 screen).
 */
export function inBox(p: XY, s: Sprite, pad = 10): boolean {
  const w = Math.abs(s.width);
  const h = Math.abs(s.height);
  const x = s.x - w * s.anchor.x - pad;
  const y = s.y - h * s.anchor.y - pad;
  return p.x >= x && p.x <= x + w + pad * 2 && p.y >= y && p.y <= y + h + pad * 2;
}

export function boing(s: Sprite) {
  const sx = s.scale.x;
  const sy = s.scale.y;
  void tween(280, (t) => s.scale.set(sx * (1 + Math.sin(t * Math.PI * 2) * 0.06), sy * (1 - Math.sin(t * Math.PI * 2) * 0.06)), ease.linear, s).then(
    () => s.scale.set(sx, sy),
  );
}

// --- Floating bits (notes, z's, puffs)

export const noteTex = tex(drawNote());
export const zTex = tex(drawZ());
export function floatSprite(t: Texture, x: number, y: number, scale: number) {
  const s = new Sprite(t);
  s.anchor.set(0.5);
  s.scale.set(scale);
  s.position.set(x, y);
  fx.addChild(s);
  const drift = rand(-16, 24);
  void tween(
    1100,
    (k) => {
      s.position.set(x + drift * k + Math.sin(k * 8) * 5, y - 60 * k);
      s.alpha = 1 - k * k;
    },
    ease.outQuad,
    s,
  ).then(() => s.destroy());
}
