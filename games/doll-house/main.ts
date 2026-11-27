import "@shared/base.css";
import { Container, FederatedPointerEvent, Graphics, Rectangle, Sprite, Texture, Ticker } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection, type OwnedCritter } from "@shared/collection";
import type { CritterLook } from "@shared/critter";
import { CritterSprite, critterTexture } from "@shared/critter-sprite";
import { draggable } from "@shared/drag";
import { floatHearts, sparkleBurst } from "@shared/effects";
import { strings } from "@shared/i18n";
import { gameHref } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import { rand } from "@shared/random";
import { tone } from "@shared/sound";
import { sayName } from "@shared/voice";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton, toast } from "@shared/ui";
import { drawSpaIcon, drawTubBack, drawTubFront, TUB_FOAM, TUB_W } from "../critter-spa/art";
import { drawEgg, drawNestBack, drawNestFront, eggFor } from "../egg-hatchery/art";
import {
  A,
  BED_TOP,
  C,
  drawArrowIcon,
  drawBall,
  drawBed,
  drawBlocks,
  drawCake,
  drawCeilingLamp,
  drawFloorLamp,
  drawFridge,
  drawGoArrow,
  drawHouse,
  drawHouseIcon,
  drawMoon,
  drawNightLight,
  drawNote,
  drawPlant,
  drawPuff,
  drawRadio,
  drawSlide,
  drawSofa,
  drawStove,
  drawSun,
  drawTable,
  drawVanity,
  drawZ,
  F,
  HOUSE_H,
  HOUSE_X,
  HOUSE_Y,
  ROOMS,
  roomDesign,
  SLIDE_END,
  SLIDE_TOP,
  SOFA_SEAT,
  standY,
} from "./art";

const GAME_ID = "doll-house";
const ROOM_COUNT = ROOMS.length;

const text = strings({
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

const game = await createGame({ width: 1024, height: 768 });
addBackButton();
const { root, app } = game;

// --- Layers. Everything in `world` zooms together; `ui` stays at screen scale.
const sky = new Graphics();
const world = new Container();
const ground = new Graphics();
const houseLayer = new Container();
const furnBack = new Container();
const critterLayer = new Container();
const furnFront = new Container();
const night = new Graphics();
const glows = new Graphics();
const glowMask = new Graphics();
const fx = new Container();
const ui = new Container();
world.addChild(ground, houseLayer, furnBack, critterLayer, furnFront, night, glows, glowMask, fx);
root.addChild(sky, world, ui);
critterLayer.sortableChildren = true;
glows.mask = glowMask;

const tex = (art: Parameters<typeof artTexture>[0]) => artTexture(art);

const house = new Sprite(tex(drawHouse()));
house.position.set(HOUSE_X, HOUSE_Y);
house.scale.set(A);
houseLayer.addChild(house);

interface XY {
  x: number;
  y: number;
}

/** World (house) coordinates → root (design) coordinates, for UI placed over the house. */
const toRoot = (x: number, y: number) => root.toLocal(world.toGlobal({ x, y }));
/** Root coordinates → world coordinates. */
const toWorld = (p: XY) => world.toLocal(p, root);

// --- Day / night, sky and grass
let isNight = load<boolean>(`${GAME_ID}:night`, false) === true;
const GROUND_Y = HOUSE_Y + HOUSE_H * A - 8;
const skyStars = Array.from({ length: 40 }, () => [Math.random(), Math.random() * 0.8, Math.random()] as const);

function drawSky() {
  const v = game.view;
  sky.clear();
  sky.rect(v.x, v.y, v.width, v.height).fill(isNight ? 0x2b2a5a : 0xbfe6ff);
  if (isNight) {
    for (const [fx0, fy0, s] of skyStars) {
      sky.rect(Math.round(v.x + fx0 * v.width), Math.round(v.y + fy0 * v.height * 0.8), s > 0.7 ? 8 : 4, s > 0.7 ? 8 : 4);
    }
    sky.fill(palette.lemon);
    sky.circle(v.x + v.width - 90, v.y + 200, 30).fill(0xfff6c8);
    sky.circle(v.x + v.width - 78, v.y + 190, 27).fill(0x2b2a5a);
  } else {
    sky.circle(v.x + 80, v.y + 190, 36).fill(palette.lemon);
    const cloud = (x: number, y: number) => sky.rect(x, y, 96, 24).rect(x + 16, y - 16, 48, 16).rect(x + 48, y - 28, 32, 12);
    cloud(v.x + v.width - 150, v.y + 300);
    cloud(v.x + 20, v.y + 380);
    cloud(v.x + v.width - 130, v.y + 560);
    sky.fill(0xffffff);
  }
}
game.onResize(drawSky);

function drawGround() {
  ground.clear();
  ground.rect(-2000, GROUND_Y, 5000, 2000).fill(isNight ? 0x4f7a6a : 0x9edfa5);
  ground.rect(-2000, GROUND_Y, 5000, 8).fill(isNight ? 0x3f6458 : 0x7cc98a);
  for (let x = -640; x < 1700; x += 64) {
    if (x > HOUSE_X - 40 && x < HOUSE_X + 700) continue;
    ground.rect(x + 20, GROUND_Y + 16, 8, 8).fill(x % 128 ? palette.pink : palette.lemon);
    ground.rect(x + 22, GROUND_Y + 24, 4, 10).fill(0x5fbf8f);
  }
}

// --- Furniture helpers

/** x at a fraction of a room's width. */
const rx = (room: number, f: number) => roomDesign(room).x + roomDesign(room).w * f;
/** y at a fraction of a room's height (from the top). */
const ry = (room: number, f: number) => roomDesign(room).y + roomDesign(room).h * f;

function place(t: Texture, x: number, y: number, scale: number, layer: Container = furnBack, anchorY = 1): Sprite {
  const s = new Sprite(t);
  s.anchor.set(0.5, anchorY);
  s.position.set(x, y);
  s.scale.set(scale);
  layer.addChild(s);
  return s;
}

function tappable(s: Container, onTap: () => void) {
  s.eventMode = "static";
  s.cursor = "pointer";
  s.on("pointertap", onTap);
}

/**
 * Is a world point over a sprite? Uses the sprite's box in world coordinates
 * (getBounds() is in screen pixels, which only matched at a 1:1 screen).
 */
function inBox(p: XY, s: Sprite, pad = 10): boolean {
  const w = Math.abs(s.width);
  const h = Math.abs(s.height);
  const x = s.x - w * s.anchor.x - pad;
  const y = s.y - h * s.anchor.y - pad;
  return p.x >= x && p.x <= x + w + pad * 2 && p.y >= y && p.y <= y + h + pad * 2;
}

function boing(s: Sprite) {
  const sx = s.scale.x;
  const sy = s.scale.y;
  void tween(280, (t) => s.scale.set(sx * (1 + Math.sin(t * Math.PI * 2) * 0.06), sy * (1 - Math.sin(t * Math.PI * 2) * 0.06)), ease.linear, s).then(
    () => s.scale.set(sx, sy),
  );
}

interface Lamp {
  room: number;
  on: boolean;
  x: number;
  y: number;
}
const lamps: Lamp[] = [];
function lamp(room: number, sprite: Sprite, lightX: number, lightY: number) {
  lamps.push({ room, on: false, x: lightX, y: lightY });
  tappable(sprite, () => toggleLamp(room, sprite));
}

const S = ROOMS.map((_, i) => standY(i));
const FLOOR = (room: number) => S[room] + 4;

// 0 Bedroom: bed, floor lamp, vanity mirror.
const bed = place(tex(drawBed()), rx(0, 0.28), FLOOR(0), F);
const BED_STAND = FLOOR(0) - (22 - BED_TOP) * F + 4;
const bedLamp = place(tex(drawFloorLamp(palette.lemon)), rx(0, 0.6), FLOOR(0), F);
lamp(0, bedLamp, bedLamp.x, bedLamp.y - 34 * F);
const vanity = place(tex(drawVanity()), rx(0, 0.84), FLOOR(0), F);

// 1 Nursery: nest with an egg, toy blocks, star night light.
const nestLook = { ...eggFor(palette.lavender), pattern: "hearts" as const };
const nestEgg = new Container();
const nb = new Sprite(tex(drawNestBack()));
nb.anchor.set(0.5);
nb.y = -2;
const egg = new Sprite(tex(drawEgg(nestLook)));
egg.anchor.set(0.5, 1);
const nf = new Sprite(tex(drawNestFront()));
nf.anchor.set(0.5);
nf.y = -1;
nestEgg.addChild(nb, egg, nf);
nestEgg.scale.set(F * 0.75);
nestEgg.position.set(rx(1, 0.3), FLOOR(1) - 8);
furnBack.addChild(nestEgg);
const blocks = place(tex(drawBlocks()), rx(1, 0.82), FLOOR(1), F);
const nightLight = place(tex(drawNightLight()), rx(1, 0.6), ry(1, 0.28), F, furnBack, 0.5);
lamp(1, nightLight, nightLight.x, nightLight.y);

// 2 Living room: floor lamp, sofa, radio.
const livingLamp = place(tex(drawFloorLamp(palette.peach)), rx(2, 0.08), FLOOR(2), F);
lamp(2, livingLamp, livingLamp.x, livingLamp.y - 34 * F);
const sofa = place(tex(drawSofa()), rx(2, 0.45), FLOOR(2), F);
const SOFA_STAND = FLOOR(2) - (26 - SOFA_SEAT) * F + 6;
const radio = place(tex(drawRadio()), rx(2, 0.85), FLOOR(2), F);

// 3 Kitchen: fridge, stove with a pot, table with a cake, pendant lamp.
const fridgeClosed = tex(drawFridge(false));
const fridgeOpen = tex(drawFridge(true));
const fridge = place(fridgeClosed, rx(3, 0.12), FLOOR(3), F);
const stove = place(tex(drawStove()), rx(3, 0.36), FLOOR(3), F);
const table = place(tex(drawTable()), rx(3, 0.72), FLOOR(3), F);
const cake = place(tex(drawCake()), table.x, table.y - 18 * F + 4, F * 0.9);
const kitchenLamp = place(tex(drawCeilingLamp(palette.lemon)), rx(3, 0.72), roomDesign(3).y, F, furnBack, 0);
lamp(3, kitchenLamp, kitchenLamp.x, kitchenLamp.y + 17 * F);

// 4 Playroom: slide, ball, plant, lamp.
const slide = place(tex(drawSlide()), rx(4, 0.3), FLOOR(4), F);
const ball = place(tex(drawBall()), rx(4, 0.62), FLOOR(4), F);
const plant = place(tex(drawPlant()), rx(4, 0.92), FLOOR(4), F * 0.8);
const playLamp = place(tex(drawCeilingLamp(palette.lavender)), rx(4, 0.62), roomDesign(4).y, F, furnBack, 0);
lamp(4, playLamp, playLamp.x, playLamp.y + 17 * F);

// 5 Bathroom: tub (shared art with the Spa), ceiling lamp.
const TUB_SCALE = F * 0.5;
const TUB_X = rx(5, 0.52);
const tubFront = place(tex(drawTubFront()), TUB_X, FLOOR(5), TUB_SCALE, furnFront);
const tubTop = FLOOR(5) - (TUB_FOAM + 40) * TUB_SCALE;
const tubBack = place(tex(drawTubBack()), TUB_X, tubTop + 14 * TUB_SCALE, TUB_SCALE);
const bathLamp = place(tex(drawCeilingLamp()), rx(5, 0.14), roomDesign(5).y, F, furnBack, 0);
lamp(5, bathLamp, bathLamp.x, bathLamp.y + 17 * F);
// The tub front is drawn in front of critters but must not steal their touches;
// the tub back (behind critters) takes taps for the whole tub instead.
tubFront.eventMode = "none";
tubBack.hitArea = new Rectangle(-TUB_W / 2, -14, TUB_W, 62);

// --- Lighting

function drawLighting() {
  night.clear();
  glows.clear();
  glowMask.clear();
  for (let i = 0; i < ROOM_COUNT; i++) {
    const r = roomDesign(i);
    glowMask.rect(r.x, r.y, r.w, r.h);
    const l = lamps.find((x) => x.room === i);
    if (isNight) night.rect(r.x, r.y, r.w, r.h).fill({ color: 0x1b1640, alpha: l?.on ? 0.12 : 0.5 });
    if (l?.on) {
      glows.circle(l.x, l.y, isNight ? 95 : 50).fill({ color: palette.lemon, alpha: isNight ? 0.22 : 0.18 });
      glows.circle(l.x, l.y, isNight ? 42 : 24).fill({ color: 0xffffff, alpha: 0.25 });
    }
  }
  glowMask.fill(0xffffff);
}

function toggleLamp(room: number, s: Sprite) {
  const l = lamps.find((x) => x.room === room)!;
  l.on = !l.on;
  boing(s);
  tone({ freq: l.on ? 880 : 440, duration: 0.06, type: "square", volume: 0.06 });
  drawLighting();
}

// --- Portals to the other games (buttons live in the world but keep their screen size)

const goArrow = tex(drawGoArrow());
let portal: Container | null = null;
let portalTime = 0;
const defaultLook: CritterLook = {
  species: "bunny",
  color: palette.pink,
  eyes: "sparkle",
  mouth: "smile",
  cheeks: true,
  accessory: "none",
  pattern: "none",
};

function showPortal(icon: Texture, iconScale: number, x: number, y: number, href: string) {
  hidePortal();
  const c = new Container();
  const go = () => {
    tone({ freq: 660, slideTo: 1320, duration: 0.18, type: "square", volume: 0.07 });
    location.href = href;
  };
  const btn = new IconButton(icon, go, { size: 120, iconScale, color: palette.lemon });
  const arrow = new IconButton(goArrow, go, { size: 56, iconScale: 2, color: palette.pink });
  arrow.position.set(58, 40);
  c.addChild(btn, arrow);
  c.position.set(x, y);
  c.scale.set(0);
  fx.addChild(c);
  tone({ freq: 520, slideTo: 780, duration: 0.1, type: "square", volume: 0.06 });
  portal = c;
  portalTime = 0;
}

function hidePortal() {
  if (!portal) return;
  const p = portal;
  portal = null;
  const s0 = p.scale.x;
  void tween(150, (t) => p.scale.set(s0 * (1 - t)), ease.inQuad, p).then(() => p.destroy({ children: true }));
}

const from = { from: GAME_ID };
const lookOf = (c?: Critter) => c?.owned.look ?? critters[0]?.owned.look ?? defaultLook;
const spaPortal = (c?: Critter) =>
  showPortal(Texture.from(drawSpaIcon(lookOf(c))), 2.4, TUB_X, roomDesign(5).y + 40, gameHref("critter-spa", { ...from, critter: c?.owned.id }));
const mirrorPortal = (c?: Critter) =>
  showPortal(
    critterTexture({ ...lookOf(c), accessory: c ? c.owned.look.accessory : "crown" }),
    1.9,
    vanity.x - 20,
    roomDesign(0).y + 40,
    gameHref("face-maker", { ...from, critter: c?.owned.id }),
  );
const nestPortal = () => showPortal(tex(drawEgg(nestLook, 1)), 2.2, nestEgg.x, roomDesign(1).y + 40, gameHref("egg-hatchery", from));

let eggWobble = 0;
let eggT = 0;
const wobbleEgg = (a: number) => (eggWobble = Math.max(eggWobble, a));

tappable(tubBack, () => (boing(tubFront), spaPortal()));
tappable(vanity, () => (boing(vanity), mirrorPortal()));
tappable(nestEgg, () => (wobbleEgg(0.3), nestPortal()));
tappable(blocks, () => {
  boing(blocks);
  [523, 659, 784].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.07, type: "square", volume: 0.05 }), i * 70));
});
tappable(plant, () => {
  boing(plant);
  tone({ freq: 300, slideTo: 500, duration: 0.12, type: "triangle", volume: 0.06 });
});
tappable(sofa, () => {
  boing(sofa);
  tone({ freq: 200, slideTo: 380, duration: 0.15, type: "sine", volume: 0.12 });
});
tappable(bed, () => boing(bed));
tappable(table, () => boing(table));
tappable(radio, () => {
  boing(radio);
  danceParty();
});

/** Critters in a room (awake) react together. */
function roomReact(room: number, react: (c: Critter) => void) {
  for (const c of critters) if (c.place.room === room && !c.sleeping) react(c);
}
const munch = (c: Critter) => {
  c.sprite.react("munch", 900);
  floatHearts(fx, c.sprite.x, c.sprite.y - 30, { scale: 1.5 });
};

tappable(cake, () => {
  boing(cake);
  roomReact(3, munch);
  tone({ freq: 700, slideTo: 1000, duration: 0.12, type: "square", volume: 0.06 });
});
tappable(fridge, () => {
  if (fridge.texture === fridgeOpen) return;
  fridge.texture = fridgeOpen;
  tone({ freq: 330, slideTo: 660, duration: 0.15, type: "triangle", volume: 0.08 });
  roomReact(3, (c) => c.sprite.react("surprised", 500));
  setTimeout(() => roomReact(3, munch), 500);
  setTimeout(() => {
    if (!fridge.destroyed) fridge.texture = fridgeClosed;
  }, 1600);
});
const puffTex = tex(drawPuff());
tappable(stove, () => {
  boing(stove);
  for (let i = 0; i < 5; i++) setTimeout(() => floatSprite(puffTex, stove.x + rand(-12, 12), stove.y - 34 * F, F * 0.8), i * 120);
  [262, 330, 262].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.05, type: "sine", volume: 0.1 }), i * 90));
});

let ballBusy = false;
tappable(ball, () => {
  if (ballBusy) return;
  ballBusy = true;
  const y0 = ball.y;
  const x0 = ball.x;
  const dir = ball.x > rx(4, 0.6) ? -1 : 1;
  tone({ freq: 400, slideTo: 700, duration: 0.1, type: "square", volume: 0.06 });
  void tween(
    1100,
    (t) => {
      ball.position.set(x0 + dir * 50 * t, y0 - Math.abs(Math.sin(t * Math.PI * 3)) * 70 * (1 - t * 0.6));
      ball.rotation = dir * t * 6;
    },
    ease.linear,
    ball,
  ).then(() => (ballBusy = false));
  roomReact(4, (c) => {
    c.sprite.react("happy", 600);
    void c.sprite.hop(24);
  });
});

// --- Critters

type Spot = "floor" | "bed" | "sofa" | "tub";
interface Place {
  room: number;
  /** Position across the room, 0 (left) to 1 (right); survives layout changes. */
  fx: number;
  spot: Spot;
}
interface Critter {
  owned: OwnedCritter;
  sprite: CritterSprite;
  place: Place;
  sleeping: boolean;
}

const PLACES_KEY = `${GAME_ID}:places2`;
const CENTER_ABOVE_FEET = 19 * C; // art rows from the critter's centre to its feet

const critters: Critter[] = [];

function loadPlaces(): Record<string, Place> {
  const current = load<Record<string, Place> | null>(PLACES_KEY, null);
  if (current) return current;
  // Migrate the first layout (2×2 rooms, x in design units).
  const old = load<Record<string, { room: number; x: number; spot: Spot }>>(`${GAME_ID}:places`, {});
  const roomMap = [0, 1, 2, 5];
  const out: Record<string, Place> = {};
  for (const [id, p] of Object.entries(old)) {
    if (!p || typeof p.x !== "number" || !(p.room >= 0 && p.room < 4)) continue;
    const oldX = p.room % 2 === 0 ? 160 : 524;
    out[id] = { room: roomMap[p.room], fx: Math.max(0, Math.min(1, (p.x - oldX) / 344)), spot: p.spot };
  }
  return out;
}
const places = loadPlaces();

function savePlaces() {
  const out: Record<string, Place> = {};
  for (const c of critters) out[c.owned.id] = c.place;
  save(PLACES_KEY, out);
}

const margin = (room: number) => (C * 26) / roomDesign(room).w;
/** The tub front hides anyone standing behind it, so the bathroom floor there is off-limits. */
const tubSpan = () => {
  const r = roomDesign(5);
  const half = (TUB_W * TUB_SCALE) / 2 + C * 14;
  return [(TUB_X - half - r.x) / r.w, (TUB_X + half - r.x) / r.w] as const;
};
function clampFx(room: number, f: number, spot: Spot = "floor"): number {
  let x = Math.max(margin(room), Math.min(1 - margin(room), f));
  if (room === 5 && spot === "floor") {
    const [a, b] = tubSpan();
    if (x > a && x < b) x = x - a < b - x ? a : b;
    x = Math.max(margin(room), Math.min(1 - margin(room), x));
  }
  return x;
}
const fxAt = (room: number, x: number, spot: Spot = "floor") => clampFx(room, (x - roomDesign(room).x) / roomDesign(room).w, spot);

function feetY(p: Place): number {
  if (p.spot === "bed") return BED_STAND;
  if (p.spot === "sofa") return SOFA_STAND;
  if (p.spot === "tub") return tubTop + 6 * C; // sits high enough that eyes and mouth clear the foam
  return S[p.room];
}

const targetPos = (p: Place): [number, number] => [rx(p.room, p.fx), feetY(p) - CENTER_ABOVE_FEET];

const validPlace = (p: Place | undefined): p is Place =>
  !!p && p.room >= 0 && p.room < ROOM_COUNT && typeof p.fx === "number" && ["floor", "bed", "sofa", "tub"].includes(p.spot);

/**
 * A free floor spot for a critter without a saved place: the emptiest room
 * (the nursery wins ties, since new critters come from eggs), at the first
 * slot not too close to someone else, so critters don't pile up and are easy
 * to grab.
 */
function freeSpot(): Place {
  const onFloor = (room: number) => critters.filter((c) => c.place.room === room && c.place.spot === "floor");
  const rooms = [1, 0, 2, 3, 4, 5].sort((a, b) => onFloor(a).length - onFloor(b).length);
  for (const room of rooms) {
    const taken = onFloor(room).map((c) => c.place.fx);
    for (const f of [0.5, 0.25, 0.75, 0.12, 0.38, 0.62, 0.88]) {
      const fx = clampFx(room, f);
      if (taken.every((t) => Math.abs(t - fx) > 0.16)) return { room, fx, spot: "floor" };
    }
  }
  return { room: rooms[0], fx: clampFx(rooms[0], Math.random()), spot: "floor" };
}

function addCritterToHouse(owned: OwnedCritter) {
  const saved = places[owned.id];
  const p: Place = validPlace(saved) ? { ...saved, fx: clampFx(saved.room, saved.fx, saved.spot) } : freeSpot();
  const sprite = new CritterSprite(owned.look, C);
  const c: Critter = { owned, sprite, place: p, sleeping: p.spot === "bed" };
  const [x, y] = targetPos(p);
  sprite.position.set(x, y);
  sprite.zIndex = y;
  const hit = 28 * C; // a bit bigger than the art, for small fingers
  sprite.hitArea = new Rectangle(-hit, -hit, hit * 2, hit * 2);
  if (c.sleeping) sprite.react("blink", 0);
  critterLayer.addChild(sprite);
  critters.push(c);
  makeDraggable(c);
}

function makeDraggable(c: Critter) {
  const s = c.sprite;
  let offset = { x: 0, y: 0 };
  let moved = 0;
  draggable(game, s, {
    onStart(rootP) {
      const p = toWorld(rootP);
      offset = { x: s.x - p.x, y: s.y - p.y };
      moved = 0;
      s.zIndex = 10_000;
      hidePortal();
    },
    onMove(rootP, d) {
      moved += Math.hypot(d.x, d.y);
      if (moved > 12) {
        if (s.scale.x === 1) {
          s.scale.set(1.12);
          s.react("surprised", 0);
          tone({ freq: 500, slideTo: 800, duration: 0.08, type: "square", volume: 0.05 });
        }
        const p = toWorld(rootP);
        s.position.set(p.x + offset.x, p.y + offset.y);
      }
    },
    onEnd(rootP) {
      s.scale.set(1);
      if (moved <= 12) {
        tapCritter(c);
        s.zIndex = s.y;
        return;
      }
      const p = toWorld(rootP);
      drop(c, { x: p.x + offset.x, y: p.y + offset.y + CENTER_ABOVE_FEET * 0.6 });
    },
  });
}

function roomAt(p: XY): number {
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

function drop(c: Critter, p: XY) {
  let next: Place;
  let after: (() => void) | null = null;
  let viaSlide = false;
  c.sleeping = false;
  const near = (s: Sprite, k: number) => Math.max(s.x - s.width * k, Math.min(s.x + s.width * k, p.x));
  if (inBox(p, bed)) {
    next = { room: 0, fx: fxAt(0, near(bed, 0.3)), spot: "bed" };
    c.sleeping = true;
  } else if (inBox(p, sofa)) {
    next = { room: 2, fx: fxAt(2, near(sofa, 0.3)), spot: "sofa" };
  } else if (inBox(p, tubFront, 16) || inBox(p, tubBack, 16)) {
    next = { room: 5, fx: fxAt(5, Math.max(TUB_X - 30, Math.min(TUB_X + 30, p.x)), "tub"), spot: "tub" };
    after = () => spaPortal(c);
  } else if (inBox(p, vanity, 16)) {
    next = { room: 0, fx: fxAt(0, vanity.x - vanity.width * 0.9), spot: "floor" };
    after = () => mirrorPortal(c);
  } else if (inBox(p, slide, 8)) {
    next = { room: 4, fx: fxAt(4, slide.x + SLIDE_END[0] * F + 26), spot: "floor" };
    viaSlide = true;
  } else {
    const room = roomAt(p);
    next = { room, fx: fxAt(room, p.x), spot: "floor" };
  }
  c.place = next;
  savePlaces();
  const [tx, ty] = targetPos(next);
  const s = c.sprite;
  s.zIndex = ty;
  const land = () => {
    tone({ freq: 180, slideTo: 120, duration: 0.08, type: "sine", volume: 0.12 });
    if (c.sleeping) s.react("blink", 0);
    else {
      s.calm();
      void s.hop(12);
    }
    if (next.spot === "tub") sparkleBurst(fx, tx, ty - 6, { count: 6, dist: 50, colors: [palette.sky, palette.paper], scale: 2.4 });
    after?.();
  };
  const sx = s.x;
  const sy = s.y;
  if (viaSlide) {
    // Climb to the top of the slide, then whee down it.
    const top = { x: slide.x + SLIDE_TOP[0] * F, y: slide.y + SLIDE_TOP[1] * F - CENTER_ABOVE_FEET };
    void tween(220, (t) => s.position.set(sx + (top.x - sx) * t, sy + (top.y - sy) * t), ease.outQuad, s)
      .then(() => {
        s.react("happy", 900);
        tone({ freq: 900, slideTo: 300, duration: 0.5, type: "triangle", volume: 0.08 });
        return tween(520, (t) => s.position.set(top.x + (tx - top.x) * t, top.y + (ty - top.y) * t), ease.inQuad, s);
      })
      .then(land);
    return;
  }
  void tween(Math.min(420, 160 + Math.abs(ty - sy) * 0.8), (t) => s.position.set(sx + (tx - sx) * t, sy + (ty - sy) * t), ease.inQuad, s).then(land);
}

function tapCritter(c: Critter) {
  hidePortal();
  if (c.sleeping) {
    c.sleeping = false;
    drop(c, { x: c.sprite.x, y: S[0] });
    return;
  }
  c.sprite.react("happy", 700);
  void c.sprite.hop(22);
  floatHearts(fx, c.sprite.x, c.sprite.y - 40, { count: 2, spread: 16, scale: 1.6 });
  sayName(c.owned.look, c.owned.name);
  const at = toRoot(c.sprite.x, c.sprite.y - 30 * C);
  void toast(ui, text.hi(c.owned.name.toUpperCase()), at.x, at.y - 40, { color: palette.lemon, ms: 500, fontSize: 40 });
}

// --- Radio dance party and floating bits

let dancing = 0;
let beat = 0;
function danceParty() {
  if (dancing > 0) return;
  dancing = 4;
  [659, 784, 880, 784, 659, 523, 587, 659].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.16, type: "square", volume: 0.06 }), i * 250));
}

const noteTex = tex(drawNote());
const zTex = tex(drawZ());
function floatSprite(t: Texture, x: number, y: number, scale: number) {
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

// --- Zoom: tap a room to see it up close; arrows walk to neighbouring rooms.

let zoomRoom: number | null = null;
let zoomTweenId = 0;

function zoomTarget(room: number | null): { s: number; x: number; y: number } {
  const v = game.view;
  if (room === null) {
    // Whole house, as big as the screen allows (matters most on a portrait tablet).
    const w = 200 * A;
    const h = HOUSE_H * A;
    const s = Math.min((v.width - 40) / w, (v.height - 30) / h);
    const cx = v.x + v.width / 2;
    const cy = v.y + 20 + (v.height - 30) / 2;
    return { s, x: cx - (HOUSE_X + w / 2) * s, y: cy - (HOUSE_Y + h / 2) * s };
  }
  const r = roomDesign(room);
  const s = Math.min((v.width - 150) / r.w, (v.height - 170) / r.h);
  const cx = v.x + v.width / 2;
  const cy = v.y + v.height / 2 + 26;
  return { s, x: cx - (r.x + r.w / 2) * s, y: cy - (r.y + r.h / 2) * s };
}

function zoomTo(room: number | null, animate = true) {
  zoomRoom = room;
  hidePortal();
  const t = zoomTarget(room);
  const f = { s: world.scale.x, x: world.x, y: world.y };
  const id = ++zoomTweenId;
  if (animate) {
    tone({ freq: room === null ? 660 : 440, slideTo: room === null ? 440 : 660, duration: 0.15, type: "triangle", volume: 0.06 });
    void tween(
      420,
      (k) => {
        if (id !== zoomTweenId) return;
        world.scale.set(f.s + (t.s - f.s) * k);
        world.position.set(f.x + (t.x - f.x) * k, f.y + (t.y - f.y) * k);
      },
      ease.outQuad,
    );
  } else {
    world.scale.set(t.s);
    world.position.set(t.x, t.y);
  }
  updateZoomUi();
}

// Tapping a room's wallpaper or floor zooms into it.
house.eventMode = "static";
house.on("pointertap", (e: FederatedPointerEvent) => {
  const p = toWorld(root.toLocal(e.global));
  const room = roomAt(p);
  const r = roomDesign(room);
  const inside = p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  if (inside && room !== zoomRoom) zoomTo(room);
});

type Dir = "left" | "right" | "up" | "down";
function neighbour(room: number, d: Dir): number | null {
  const col = room % 2;
  const floor = Math.floor(room / 2);
  if (d === "left") return col === 1 ? room - 1 : null;
  if (d === "right") return col === 0 ? room + 1 : null;
  if (d === "up") return floor > 0 ? room - 2 : null;
  return floor < ROOM_COUNT / 2 - 1 ? room + 2 : null;
}
const arrowTex = tex(drawArrowIcon());
const arrows = (["left", "right", "up", "down"] as Dir[]).map((d) => {
  const b = new IconButton(
    arrowTex,
    () => {
      if (zoomRoom === null) return;
      const n = neighbour(zoomRoom, d);
      if (n !== null) zoomTo(n);
    },
    { size: 96, iconScale: 3, color: palette.paper },
  );
  b.icon.rotation = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[d];
  ui.addChild(b);
  return { d, b };
});
const zoomOut = new IconButton(tex(drawHouseIcon()), () => zoomTo(null), { size: 104, iconScale: 2.4, color: palette.lemon });
ui.addChild(zoomOut);

function updateZoomUi() {
  const v = game.view;
  zoomOut.visible = zoomRoom !== null;
  zoomOut.position.set(v.x + v.width - 74 - 124, v.y + 74);
  const midY = v.y + v.height / 2 + 26;
  for (const { d, b } of arrows) {
    b.visible = zoomRoom !== null && neighbour(zoomRoom, d) !== null;
    if (d === "left") b.position.set(v.x + 60, midY);
    if (d === "right") b.position.set(v.x + v.width - 60, midY);
    if (d === "up") b.position.set(v.x + v.width / 2, v.y + 64);
    if (d === "down") b.position.set(v.x + v.width / 2, v.y + v.height - 60);
  }
}
game.onResize(() => zoomTo(zoomRoom, false));

// --- Day/night button

const sunTex = tex(drawSun());
const moonTex = tex(drawMoon());
const dayNight = new IconButton(
  isNight ? sunTex : moonTex,
  () => {
    isNight = !isNight;
    save(`${GAME_ID}:night`, isNight);
    dayNight.setTexture(isNight ? sunTex : moonTex);
    // Lamps come on at night so it's never pitch black.
    if (isNight) for (const l of lamps) l.on = true;
    drawSky();
    drawGround();
    drawLighting();
    tone({ freq: isNight ? 392 : 784, slideTo: isNight ? 262 : 1047, duration: 0.25, type: "triangle", volume: 0.1 });
    if (isNight) for (const c of critters) if (!c.sleeping) c.sprite.react("blink", 600);
  },
  { size: 104, iconScale: 3, color: palette.sky },
);
ui.addChild(dayNight);
game.onResize((v) => dayNight.position.set(v.x + v.width - 74, v.y + 74));
if (isNight) for (const l of lamps) l.on = true;

// --- Start

const owned = getCollection().filter((c) => c && c.look);
// Critters with a saved place first, so new ones find the free spots around them.
const placed = (o: OwnedCritter) => validPlace(places[o.id]);
[...owned.filter(placed), ...owned.filter((o) => !placed(o))].forEach(addCritterToHouse);
savePlaces();
drawGround();
drawLighting();
updateZoomUi();

if (owned.length === 0) {
  setTimeout(() => {
    void toast(ui, text.empty, 512, 660, { color: palette.lemon, ms: 3200, fontSize: 44 });
    nestPortal();
  }, 600);
}

let zTimer = 0;
app.ticker.add((ticker: Ticker) => {
  const dt = ticker.deltaMS / 1000;
  const now = Date.now();
  for (const c of critters) {
    c.sprite.update(dt);
    // Freshly pampered critters sparkle for a day.
    if (c.owned.pampered && now - c.owned.pampered < 24 * 3600 * 1000 && Math.random() < dt * 0.8) {
      sparkleBurst(fx, c.sprite.x + rand(-30, 30), c.sprite.y + rand(-30, 24), { count: 1, dist: 10, scale: 2 });
    }
  }
  zTimer -= dt;
  if (zTimer <= 0) {
    zTimer = 1.1;
    for (const c of critters) if (c.sleeping) floatSprite(zTex, c.sprite.x + 24, c.sprite.y - 30, F * 0.9);
  }
  eggT += dt * 16;
  eggWobble *= Math.pow(0.05, dt);
  if (Math.random() < dt * 0.25) wobbleEgg(0.12);
  egg.rotation = Math.sin(eggT) * eggWobble;
  if (portal) {
    // Keep the portal button the same size on screen at any zoom, pulsing gently.
    portalTime += dt;
    const grow = Math.min(1, portalTime / 0.25);
    const pulse = portalTime > 0.3 ? 1 + Math.max(0, Math.sin(portalTime * 6)) * 0.06 : 1;
    portal.scale.set((ease.outBack(grow) * pulse) / world.scale.x);
    if (portalTime > 7) hidePortal();
  }
  if (dancing > 0) {
    dancing -= dt;
    beat -= dt;
    if (beat <= 0) {
      beat = 0.5;
      for (const c of critters) {
        if (c.sleeping) continue;
        c.sprite.react("happy", 450);
        void c.sprite.hop(20);
      }
      floatSprite(noteTex, radio.x + rand(-10, 16), radio.y - 32 * F, F);
    }
  }
});

// Positions on screen for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  const screen = (x: number, y: number) => {
    const g = world.toGlobal({ x, y });
    return { x: Math.round(g.x), y: Math.round(g.y) };
  };
  const things: Record<string, Sprite | Container> = { bed, sofa, vanity, slide, ball, fridge, stove, tub: tubBack, radio, nest: nestEgg };
  (window as unknown as { dollHouse: unknown }).dollHouse = {
    critter: (id: string) => {
      const c = critters.find((k) => k.owned.id === id)!;
      return screen(c.sprite.x, c.sprite.y);
    },
    thing: (name: string) => {
      const s = things[name];
      const b = s.getLocalBounds();
      return screen(s.x + (b.x + b.width / 2) * s.scale.x, s.y + (b.y + b.height / 2) * s.scale.y);
    },
    room: (i: number) => {
      const r = roomDesign(i);
      return screen(r.x + r.w * 0.5, r.y + r.h * 0.35);
    },
    get zoom() {
      return zoomRoom;
    },
  };
}
