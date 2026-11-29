import "@shared/base.css";
import { Container, FederatedPointerEvent, Graphics, Rectangle, Sprite, Texture, Ticker } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection, type OwnedCritter } from "@shared/collection";
import type { CritterLook } from "@shared/critter";
import { CritterSprite, critterTexture } from "@shared/critter-sprite";
import { draggable } from "@shared/drag";
import { confettiRain, floatHearts, sparkleBurst } from "@shared/effects";
import { strings } from "@shared/i18n";
import { gameHref, param } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import { rand } from "@shared/random";
import { isChristmasTime, season } from "@shared/season";
import { tone } from "@shared/sound";
import { chirp } from "@shared/voice";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton, toast } from "@shared/ui";
import { drawSpaIcon, drawTubBack, drawTubFront, TUB_FOAM, TUB_W } from "../critter-spa/art";
import { drawEgg, drawNestBack, drawNestFront, eggFor } from "../egg-hatchery/art";
import { drawBubble } from "../bubble-pop/art";
import { drawCafeIcon } from "../critter-cafe/art";
import { drawWayHomeCard } from "../way-home/art";
import { drawBasket, drawPatch, drawProduce, type PlantKind } from "../garden/art";
import { drawPackIcon } from "../pack-and-go/art";
import { POSTCARD_W, postcardCard } from "../pack-and-go/postcard";
import { fridgeCards, mailWaiting, openMail, type Postcard, wantsVacations } from "@shared/vacation";
import {
  A,
  BED_TOP,
  C,
  drawArrowIcon,
  drawBall,
  drawBed,
  drawBlanket,
  drawBlocks,
  drawCake,
  drawCards,
  drawCeilingLamp,
  drawFloorLamp,
  drawFridge,
  drawGate,
  drawGoArrow,
  drawHouse,
  drawHouseIcon,
  drawMoon,
  drawNightLight,
  drawNote,
  drawPlant,
  drawEnvelope,
  drawMailbox,
  drawPostcardMini,
  drawSnowman,
  drawXmasTree,
  drawPuff,
  drawRadio,
  drawSlide,
  drawSofa,
  drawStove,
  drawSun,
  drawTable,
  drawVase,
  drawThought,
  drawToyBox,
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
  THOUGHT_CENTER,
} from "./art";
import { pickWeather, Weather, type WeatherKind } from "./weather";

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
// Weather falls behind the house: around it and past its windows.
const weather = new Weather(() => game.view);
root.addChild(sky, weather.layer, world, ui);
critterLayer.sortableChildren = true;
glows.mask = glowMask;
// Lighting is only paint on top: it must never take touches meant for the rooms below
// (the night shade covers every room and blocked tapping to zoom in).
for (const g of [night, glows, glowMask]) g.eventMode = "none";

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

const SEASON = season();
const winter = SEASON === "winter";
const SNOWMAN_X = HOUSE_X + 200 * A + 128;
const WEATHERS: WeatherKind[] = ["clear", "rain", "snow", "leaves"];
const forcedWeather = WEATHERS.find((w) => w === param("weather"));
weather.set(forcedWeather ?? pickWeather(SEASON), true);
let skyWeather = weather.kind;

function drawSky() {
  const v = game.view;
  sky.clear();
  const grey = skyWeather === "rain";
  const daySky = grey ? 0xa9c3d6 : skyWeather === "snow" ? 0xd3e2f0 : 0xbfe6ff;
  sky.rect(v.x, v.y, v.width, v.height).fill(isNight ? (grey ? 0x24233f : 0x2b2a5a) : daySky);
  if (isNight) {
    for (const [fx0, fy0, s] of skyStars) {
      sky.rect(Math.round(v.x + fx0 * v.width), Math.round(v.y + fy0 * v.height * 0.8), s > 0.7 ? 8 : 4, s > 0.7 ? 8 : 4);
    }
    sky.fill(palette.lemon);
    sky.circle(v.x + v.width - 90, v.y + 200, 30).fill(0xfff6c8);
    sky.circle(v.x + v.width - 78, v.y + 190, 27).fill(0x2b2a5a);
  } else {
    if (!grey) sky.circle(v.x + 80, v.y + 190, 36).fill(skyWeather === "snow" ? 0xfff3c0 : palette.lemon);
    const cloud = (x: number, y: number) => sky.rect(x, y, 96, 24).rect(x + 16, y - 16, 48, 16).rect(x + 48, y - 28, 32, 12);
    cloud(v.x + v.width - 150, v.y + 300);
    cloud(v.x + 20, v.y + 380);
    cloud(v.x + v.width - 130, v.y + 560);
    if (grey) cloud(v.x + v.width / 2 - 60, v.y + 120);
    sky.fill(grey ? 0xe2e8ef : 0xffffff);
  }
}
game.onResize(drawSky);

function drawGround() {
  ground.clear();
  // Snow lies on the lawn all winter; autumn grass is a little golden.
  const [grass, edge] = winter
    ? isNight ? [0x8f9cc0, 0x7a88ad] : [0xf3f7ff, 0xd5e1f2]
    : SEASON === "autumn"
      ? isNight ? [0x5a7a5e, 0x48664c] : [0xb8dc94, 0x9cc87a]
      : isNight ? [0x4f7a6a, 0x3f6458] : [0x9edfa5, 0x7cc98a];
  ground.rect(-2000, GROUND_Y, 5000, 2000).fill(grass);
  ground.rect(-2000, GROUND_Y, 5000, 8).fill(edge);
  for (let x = -640; x < 1700; x += 64) {
    if (x > HOUSE_X - 40 && x < HOUSE_X + 700) continue;
    if (winter) {
      ground.rect(x + 18, GROUND_Y + 22, 12, 4).fill(isNight ? 0x7a88ad : 0xdfe8f6); // little drifts
      continue;
    }
    if (SEASON === "autumn") {
      ground.rect(x + 20, GROUND_Y + 20, 8, 4).fill(x % 128 ? 0xe07a5f : 0xf2a65a); // fallen leaves
      continue;
    }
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

// 4 Playroom: slide, ball, toy box (opens Bubble Pop and Critter Match), plant, lamp.
const slide = place(tex(drawSlide()), rx(4, 0.3), FLOOR(4), F);
const toyClosed = tex(drawToyBox(false));
const toyOpen = tex(drawToyBox(true));
const toyBox = place(toyClosed, rx(4, 0.765), FLOOR(4), F);
const ball = place(tex(drawBall()), rx(4, 0.58), FLOOR(4), F);
const plant = place(tex(drawPlant()), rx(4, 0.935), FLOOR(4), F * 0.8);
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
// Garden: a gate on the lawn left of the house leads to Way Home.
/** Lawn kept in view beside the house when zoomed out (gate on the left, garden on the right). */
const LAWN = 170;
const gateClosed = tex(drawGate(false));
const gateOpen = tex(drawGate(true));
const gate = place(gateClosed, HOUSE_X - 34, GROUND_Y + 10, F);
// ...and a garden patch on the right leads to the Garden.
const patch = place(tex(drawPatch()), HOUSE_X + 200 * A + 34, GROUND_Y + 10, F);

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

interface PortalTarget {
  icon: Texture;
  iconScale: number;
  href: string;
}

/** Big round button(s) over a piece of furniture; several targets sit side by side. */
function showPortal(x: number, y: number, ...targets: PortalTarget[]) {
  hidePortal();
  const c = new Container();
  const gap = 160;
  targets.forEach(({ icon, iconScale, href }, i) => {
    const go = () => {
      tone({ freq: 660, slideTo: 1320, duration: 0.18, type: "square", volume: 0.07 });
      location.href = href;
    };
    const btn = new IconButton(icon, go, { size: 120, iconScale, color: palette.lemon });
    const arrow = new IconButton(goArrow, go, { size: 56, iconScale: 2, color: palette.pink });
    const bx = (i - (targets.length - 1) / 2) * gap;
    btn.x = bx;
    arrow.position.set(bx + 58, 40);
    c.addChild(btn, arrow);
  });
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
  showPortal(TUB_X, roomDesign(5).y + 40, {
    icon: Texture.from(drawSpaIcon(lookOf(c))),
    iconScale: 2.4,
    href: gameHref("critter-spa", { ...from, critter: c?.owned.id }),
  });
const mirrorPortal = (c?: Critter) =>
  showPortal(vanity.x - 20, roomDesign(0).y + 40, {
    icon: critterTexture({ ...lookOf(c), accessory: c ? c.owned.look.accessory : "crown" }),
    iconScale: 1.9,
    href: gameHref("face-maker", { ...from, critter: c?.owned.id }),
  });
const nestPortal = () => showPortal(nestEgg.x, roomDesign(1).y + 40, { icon: tex(drawEgg(nestLook, 1)), iconScale: 2.2, href: gameHref("egg-hatchery", from) });
const cafePortal = (c?: Critter) =>
  showPortal(stove.x, roomDesign(3).y + 40, { icon: tex(drawCafeIcon()), iconScale: 2.2, href: gameHref("critter-cafe", { ...from, critter: c?.owned.id }) });
let gateTimer = 0;
const gatePortal = (c?: Critter) => {
  gate.texture = gateOpen;
  boing(gate);
  tone({ freq: 300, slideTo: 520, duration: 0.2, type: "triangle", volume: 0.08 });
  clearTimeout(gateTimer);
  gateTimer = window.setTimeout(() => {
    if (!gate.destroyed) gate.texture = gateClosed;
  }, 2500);
  showPortal(gate.x + 30, gate.y - gate.height - 50, {
    icon: tex(drawWayHomeCard()),
    iconScale: 1.8,
    href: gameHref("way-home", { ...from, critter: c?.owned.id }),
  });
};
const gardenPortal = (c?: Critter) => {
  boing(patch);
  tone({ freq: 392, slideTo: 660, duration: 0.15, type: "triangle", volume: 0.08 });
  showPortal(patch.x - 30, patch.y - patch.height - 50, {
    icon: tex(drawPatch()),
    iconScale: 2.2,
    href: gameHref("garden", { ...from, critter: c?.owned.id }),
  });
};
let toyTimer = 0;
const toyPortal = () => {
  toyBox.texture = toyOpen;
  boing(toyBox);
  tone({ freq: 392, slideTo: 784, duration: 0.15, type: "triangle", volume: 0.08 });
  clearTimeout(toyTimer);
  toyTimer = window.setTimeout(() => {
    if (!toyBox.destroyed) toyBox.texture = toyClosed;
  }, 2500);
  showPortal(
    rx(4, 0.62),
    roomDesign(4).y + 40,
    { icon: tex(drawBubble(palette.sky)), iconScale: 2, href: gameHref("bubble-pop", from) },
    { icon: tex(drawCards()), iconScale: 3, href: gameHref("critter-match", from) },
  );
};

let eggWobble = 0;
let eggT = 0;
const wobbleEgg = (a: number) => (eggWobble = Math.max(eggWobble, a));

tappable(tubBack, () => (boing(tubFront), spaPortal()));
tappable(vanity, () => (boing(vanity), mirrorPortal()));
tappable(nestEgg, () => (wobbleEgg(0.3), nestPortal()));
tappable(toyBox, toyPortal);
tappable(gate, () => gatePortal());
tappable(patch, () => gardenPortal());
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
  grantWish(c, "eat");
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
  cafePortal();
});

let ballBusy = false;
tappable(ball, () => {
  if (ballBusy) return;
  ballBusy = true;
  const y0 = ball.y;
  const x0 = ball.x;
  const dir = ball.x > rx(4, 0.5) ? -1 : 1; // rolls between the slide and the toy box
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

type Spot = "floor" | "bed" | "sofa" | "tub" | "yard";
interface Place {
  /** A room, or YARD for the lawn beside the house. */
  room: number;
  /** Position across the room, 0 (left) to 1 (right); survives layout changes. In the yard, the world x. */
  fx: number;
  spot: Spot;
}
interface Critter {
  owned: OwnedCritter;
  sprite: CritterSprite;
  place: Place;
  sleeping: boolean;
  /** A stroll in progress (see wandering). */
  walk?: Walk | null;
}
interface Walk {
  to: Place;
  from: XY;
  dest: XY;
  t: number;
  dur: number;
  /** Someone to say hi to on arrival. */
  buddy: Critter | null;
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

/** The lawn beside the house, left and right of it. */
const YARD = -1;
const YARD_FEET = GROUND_Y + 34;
const HOUSE_R = HOUSE_X + 200 * A;
/** Keep yard critters on the visible lawn and out of the house's footprint. */
function yardX(x: number): number {
  const edge = C * 22;
  x = Math.max(HOUSE_X - LAWN + edge, Math.min(HOUSE_R + LAWN - edge, x));
  if (x > HOUSE_X - edge && x < HOUSE_R + edge) x = x - HOUSE_X < HOUSE_R - x ? HOUSE_X - edge : HOUSE_R + edge;
  return x;
}

/** The nearest yard spot to x that isn't on top of another critter out there. */
function freeYardX(c: Critter, x: number): number {
  const others = critters.filter((o) => o !== c && o.place.room === YARD).map((o) => o.place.fx);
  if (winter) others.push(SNOWMAN_X); // keep the snowman in view
  const gap = C * 30;
  for (let d = 0; d < 400; d += 12)
    for (const cand of [x + d, x - d]) {
      const fx = yardX(cand);
      if (others.every((o) => Math.abs(o - fx) >= gap)) return fx;
    }
  return yardX(x);
}

const margin = (room: number) => (C * 26) / roomDesign(room).w;
/** The tub front hides anyone standing behind it, so the bathroom floor there is off-limits. */
const tubSpan = () => {
  const r = roomDesign(5);
  const half = (TUB_W * TUB_SCALE) / 2 + C * 14;
  return [(TUB_X - half - r.x) / r.w, (TUB_X + half - r.x) / r.w] as const;
};
function clampFx(room: number, f: number, spot: Spot = "floor"): number {
  if (room === YARD) return yardX(f);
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
  if (p.spot === "yard") return YARD_FEET;
  return S[p.room];
}

const targetPos = (p: Place): [number, number] => [p.room === YARD ? p.fx : rx(p.room, p.fx), feetY(p) - CENTER_ABOVE_FEET];

const validPlace = (p: Place | undefined): p is Place =>
  !!p &&
  typeof p.fx === "number" &&
  (p.room === YARD ? p.spot === "yard" : p.room >= 0 && p.room < ROOM_COUNT && ["floor", "bed", "sofa", "tub"].includes(p.spot));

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
      if (partyOn) {
        s.react("happy", 600);
        void s.hop(20);
        floatHearts(fx, s.x, s.y - 40, { count: 1, scale: 1.6 });
        return false;
      }
      stopStroll(c);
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
  } else if (inBox(p, gate, 10)) {
    // The critter waits by the playroom wall nearest the gate.
    next = { room: 4, fx: fxAt(4, gate.x), spot: "floor" };
    after = () => gatePortal(c);
  } else if (inBox(p, patch, 10)) {
    next = { room: 5, fx: fxAt(5, patch.x), spot: "floor" };
    after = () => gardenPortal(c);
  } else if (inBox(p, stove, 8)) {
    next = { room: 3, fx: fxAt(3, stove.x + stove.width * 0.9), spot: "floor" };
    after = () => cafePortal(c);
  } else if (inBox(p, table, 8) || inBox(p, cake, 8)) {
    next = { room: 3, fx: fxAt(3, table.x), spot: "floor" };
    after = () => (boing(cake), munch(c));
  } else if (inBox(p, toyBox, 8)) {
    next = { room: 4, fx: fxAt(4, toyBox.x - toyBox.width * 0.85), spot: "floor" };
    after = toyPortal;
  } else if (inBox(p, slide, 8)) {
    next = { room: 4, fx: fxAt(4, slide.x + SLIDE_END[0] * F + 26), spot: "floor" };
    viaSlide = true;
  } else if (p.x < HOUSE_X - 4 || p.x > HOUSE_R + 4 || p.y > GROUND_Y + 20) {
    // Out on the lawn.
    next = { room: YARD, fx: freeYardX(c, p.x), spot: "yard" };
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
    if (next.spot === "tub") grantWish(c, "bath");
    if (next.spot === "bed") grantWish(c, "sleep");
    if (viaSlide) grantWish(c, "slide");
    const friend = friendOf(c);
    if (friend) setTimeout(() => snuggle(c, friend), 350);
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
  chirp(c.owned.look, c.owned.name);
  // Tapping a critter that already shows a wish is like tapping its bubble
  // (no name tag then, so it doesn't cover the button that pops up).
  if (!partyOn && wish?.c === c) return showWishPlace(wish.kind);
  const at = toRoot(c.sprite.x, c.sprite.y - 30 * C);
  void toast(ui, text.hi(c.owned.name.toUpperCase()), at.x, at.y - 40, { color: palette.lemon, ms: 500, fontSize: 40 });
  // ...then it shows what it wishes for.
  if (!partyOn) setTimeout(() => !partyOn && !c.sprite.destroyed && !c.sleeping && makeWish({ c }), 450);
}

// --- Radio dance party and floating bits

let dancing = 0;
let beat = 0;
function danceParty() {
  if (dancing > 0) return;
  dancing = 4;
  for (const c of critters) if (!c.sleeping) grantWish(c, "dance");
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

// --- Friends: critters left side by side snuggle and share hearts.

const FRIEND_DIST = 52 * C; // about touching
const dragging = (c: Critter) => c.sprite.zIndex >= 10_000;

/** The nearest critter sharing the same spot (floor, bed, sofa, tub) in the same room, if close enough. */
function friendOf(c: Critter): Critter | null {
  let best: Critter | null = null;
  let bestD = FRIEND_DIST;
  for (const o of critters) {
    if (o === c || dragging(o) || o.place.room !== c.place.room || o.place.spot !== c.place.spot) continue;
    const d = Math.abs(o.sprite.x - c.sprite.x);
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return best;
}

function snuggle(a: Critter, b: Critter) {
  if (dragging(a) || dragging(b)) return;
  const pair = [a, b];
  for (const c of pair) {
    const lean = c.sprite.x < (c === a ? b : a).sprite.x ? 0.14 : -0.14;
    const s = c.sprite;
    void tween(700, (t) => (s.rotation = Math.sin(t * Math.PI) * lean), ease.linear, s).then(() => (s.rotation = 0));
    if (!c.sleeping) c.sprite.react("happy", 900);
  }
  const mx = (a.sprite.x + b.sprite.x) / 2;
  const my = Math.min(a.sprite.y, b.sprite.y) - 30;
  floatHearts(fx, mx, my, { count: 3, spread: 14, scale: 1.6 });
  [784, 988].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.09, type: "sine", volume: 0.07 }), i * 110));
}

/** Now and then, a pair of friends snuggles on its own. */
let snuggleTimer = rand(20, 35);
function tickFriends(dt: number) {
  snuggleTimer -= dt;
  if (snuggleTimer > 0) return;
  snuggleTimer = rand(25, 45);
  const pairs = critters.map((c) => [c, friendOf(c)] as const).filter((p): p is [Critter, Critter] => !!p[1]);
  if (pairs.length) snuggle(...pairs[Math.floor(Math.random() * pairs.length)]);
}

// --- Wandering: now and then a free critter strolls somewhere on its own:
// across its room, next door on the same floor, out into the yard from the
// ground floor (or back in), or over to say hi to someone. Rare, so kids still
// find critters where they left them.

/** Not being handled, asleep, wishing or already busy. */
const isFree = (c: Critter) =>
  !dragging(c) && !c.sleeping && !c.walk && wish?.c !== c && (c.place.spot === "floor" || c.place.spot === "yard");

function strollTarget(c: Critter): { to: Place; buddy: Critter | null } {
  const p = c.place;
  const sameArea = critters.filter((o) => o !== c && o.place.room === p.room && (o.place.spot === "floor" || o.place.spot === "yard"));
  const roll = Math.random();
  // Say hi: stand next to someone in the same room or yard.
  if (sameArea.length && roll < 0.35) {
    const buddy = sameArea[Math.floor(Math.random() * sameArea.length)];
    const side = buddy.sprite.x > c.sprite.x ? -1 : 1;
    const x = buddy.sprite.x + side * C * 30;
    if (p.room === YARD) return { to: { room: YARD, fx: yardX(x), spot: "yard" }, buddy };
    return { to: { room: p.room, fx: fxAt(p.room, x), spot: "floor" }, buddy };
  }
  if (p.room === YARD) {
    // Back inside, through the nearest ground-floor room, or a little walk on the lawn.
    if (roll < 0.6) {
      const room = p.fx < HOUSE_X ? 4 : 5;
      return { to: { room, fx: clampFx(room, p.fx < HOUSE_X ? 0.15 : 0.85), spot: "floor" }, buddy: null };
    }
    return { to: { room: YARD, fx: yardX(p.fx + rand(-120, 120)), spot: "yard" }, buddy: null };
  }
  // Ground floor: sometimes out into the yard on that side.
  if ((p.room === 4 || p.room === 5) && roll < 0.55) {
    const x = p.room === 4 ? HOUSE_X - rand(40, LAWN - 30) : HOUSE_R + rand(40, LAWN - 30);
    return { to: { room: YARD, fx: freeYardX(c, x), spot: "yard" }, buddy: null };
  }
  // Next door on the same floor (rooms come in left/right pairs).
  if (roll < 0.7) {
    const room = p.room ^ 1;
    return { to: { room, fx: clampFx(room, rand(0.2, 0.8)), spot: "floor" }, buddy: null };
  }
  return { to: { room: p.room, fx: clampFx(p.room, p.fx + rand(-0.35, 0.35)), spot: "floor" }, buddy: null };
}

function startStroll(c: Critter) {
  const { to, buddy } = strollTarget(c);
  const [x, y] = targetPos(to);
  const from = { x: c.sprite.x, y: c.sprite.y };
  const dist = Math.hypot(x - from.x, y - from.y);
  if (dist < 20) return;
  c.walk = { to, from, dest: { x, y }, t: 0, dur: dist / 70, buddy };
  c.sprite.react("happy", 500);
}

/** Picked up mid-stroll: it stays where it is now (snapped onto that room's floor or the lawn). */
function stopStroll(c: Critter) {
  if (!c.walk) return;
  const x = c.sprite.x;
  c.walk = null;
  if (x < HOUSE_X || x > HOUSE_R) c.place = { room: YARD, fx: yardX(x), spot: "yard" };
  else {
    const room = roomAt({ x, y: c.sprite.y });
    c.place = { room, fx: fxAt(room, x), spot: "floor" };
  }
  savePlaces();
  const [tx, ty] = targetPos(c.place);
  c.sprite.position.set(tx, ty);
  c.sprite.zIndex = ty;
}

let wanderTimer = rand(8, 14);
function tickWander(dt: number) {
  for (const c of critters) {
    const w = c.walk;
    if (!w) continue;
    w.t = Math.min(1, w.t + dt / w.dur);
    const s = c.sprite;
    // Little hops along the way.
    const hop = Math.abs(Math.sin(w.t * w.dur * Math.PI * 2.2)) * 10;
    s.position.set(w.from.x + (w.dest.x - w.from.x) * w.t, w.from.y + (w.dest.y - w.from.y) * w.t - hop);
    s.zIndex = s.y;
    if (w.t < 1) continue;
    c.walk = null;
    c.place = w.to;
    savePlaces();
    s.zIndex = w.dest.y;
    const buddy = w.buddy;
    if (buddy && !buddy.walk && !dragging(buddy) && Math.abs(buddy.sprite.x - s.x) < C * 60) snuggle(c, buddy);
    else s.calm();
  }
  wanderTimer -= dt;
  if (wanderTimer > 0) return;
  wanderTimer = rand(12, 25);
  const free = critters.filter(isFree);
  if (free.length) startStroll(free[Math.floor(Math.random() * free.length)]);
}

// --- Wishes: about once a minute a critter dreams of something (a bath, a nap,
// cake, the slide, music). Tapping the bubble shows where; doing it makes the
// critter extra happy. Wishes fade quietly if nobody notices: never sad, never a chore.

type WishKind = "bath" | "sleep" | "eat" | "slide" | "dance" | "vacation";
interface Wish {
  c: Critter;
  kind: WishKind;
  bubble: Container;
  age: number;
}
/** Seconds between one wish ending (granted or faded) and the next. */
const WISH_GAP = 60;
/** How long a wish waits before drifting away. */
const WISH_LIFE = 40;
const thoughtTex = tex(drawThought());
const wishTargets: Record<WishKind, { room: number; thing: () => Sprite; icon: () => Texture }> = {
  bath: { room: 5, thing: () => tubFront, icon: () => tex(drawTubFront()) },
  sleep: { room: 0, thing: () => bed, icon: () => tex(drawBed()) },
  eat: { room: 3, thing: () => cake, icon: () => tex(drawCake()) },
  slide: { room: 4, thing: () => slide, icon: () => tex(drawSlide()) },
  dance: { room: 2, thing: () => radio, icon: () => tex(drawRadio()) },
  // Only when the house is full: granted by packing the suitcase in Pack & Go.
  vacation: { room: -1, thing: () => bed, icon: () => tex(drawPackIcon()) },
};
let wish: Wish | null = null;
let wishTimer = 10; // seconds into a visit before the first wish: soon, kids are impatient

function makeWish(forced?: { c?: Critter; kind?: WishKind }): boolean {
  endWish(false);
  const awake = critters.filter((c) => !c.sleeping && !dragging(c) && !c.walk);
  const c = forced?.c ?? awake[Math.floor(Math.random() * awake.length)];
  if (!c) return false;
  const kinds = (Object.keys(wishTargets) as WishKind[]).filter((k) => k !== "vacation" && !(k === "bath" && c.place.spot === "tub"));
  // A crowded house makes every critter dream of a trip, so there's room for new friends.
  const vacation = wantsVacations();
  const kind = forced?.kind ?? (vacation ? "vacation" : kinds[Math.floor(Math.random() * kinds.length)]);

  const bubble = new Container();
  const cloud = new Sprite(thoughtTex);
  cloud.anchor.set(0, 1);
  const icon = new Sprite(wishTargets[kind].icon());
  icon.anchor.set(0.5);
  icon.scale.set(16 / Math.max(icon.texture.width, icon.texture.height));
  icon.position.set(THOUGHT_CENTER[0], THOUGHT_CENTER[1] - 28);
  bubble.addChild(cloud, icon);
  bubble.eventMode = "static";
  bubble.cursor = "pointer";
  bubble.on("pointertap", () => showWishPlace(kind));
  bubble.scale.set(0);
  fx.addChild(bubble);
  wish = { c, kind, bubble, age: 0 };
  c.sprite.react("surprised", 500);
  tone({ freq: 660, slideTo: 990, duration: 0.12, type: "sine", volume: 0.07 });
  setTimeout(() => tone({ freq: 990, duration: 0.08, type: "sine", volume: 0.06 }), 150);
  return true;
}

/**
 * Show where the wish comes true and wiggle the thing to use. If the critter
 * is elsewhere, show the whole house so it can be carried there.
 */
function showWishPlace(kind: WishKind) {
  if (kind === "vacation") {
    // A suitcase button over the critter opens Pack & Go for it.
    const c = wish!.c;
    showPortal(c.sprite.x, c.sprite.y - 30 * C, {
      icon: tex(drawPackIcon()),
      iconScale: 2.4,
      href: gameHref("pack-and-go", { ...from, critter: c.owned.id }),
    });
    return;
  }
  const t = wishTargets[kind];
  const here = wish?.c.place.room === t.room;
  if (zoomRoom !== null && !(here && zoomRoom === t.room)) zoomTo(here ? t.room : null);
  const s = t.thing();
  setTimeout(() => {
    boing(s);
    sparkleBurst(fx, s.x, s.y - s.height * 0.6, { count: 6, dist: 40, scale: 2 });
  }, 450);
  tone({ freq: 523, slideTo: 784, duration: 0.12, type: "triangle", volume: 0.07 });
}

function endWish(happy: boolean) {
  if (!wish) return;
  const { bubble } = wish;
  wish = null;
  wishTimer = WISH_GAP;
  if (happy) sparkleAt(bubble);
  const s0 = bubble.scale.x;
  void tween(happy ? 120 : 600, (t) => {
    bubble.scale.set(s0 * (1 - t));
    if (!happy) bubble.alpha = 1 - t;
  }, ease.inQuad, bubble).then(() => bubble.destroy({ children: true }));
}

function sparkleAt(bubble: Container) {
  const b = bubble.getLocalBounds();
  sparkleBurst(fx, bubble.x + (b.x + b.width / 2) * bubble.scale.x, bubble.y + (b.y + b.height / 2) * bubble.scale.y, {
    count: 10,
    dist: 60,
    scale: 2.4,
  });
}

function grantWish(c: Critter, kind: WishKind) {
  if (!wish || wish.c !== c || wish.kind !== kind) return;
  endWish(true);
  setTimeout(() => {
    if (!c.sleeping) c.sprite.react("happy", 1500);
    void c.sprite.hop(30);
    floatHearts(fx, c.sprite.x, c.sprite.y - 40, { count: 6, spread: 30, scale: 2 });
    sparkleBurst(fx, c.sprite.x, c.sprite.y, { count: 10, dist: 70, scale: 2.4 });
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.12, type: "square", volume: 0.06 }), i * 100));
    setTimeout(() => chirp(c.owned.look, c.owned.name, { happy: true }), 500);
  }, 300);
}

function tickWish(dt: number) {
  if (wish) {
    const w = wish;
    w.age += dt;
    // Follows the critter, bobbing gently; grows in at first.
    const grow = ease.outBack(Math.min(1, w.age / 0.35));
    w.bubble.scale.set(C * 1.1 * grow);
    w.bubble.position.set(w.c.sprite.x + 7 * C, w.c.sprite.y - 21 * C + Math.sin(w.age * 2.5) * 4);
    if (w.age > WISH_LIFE || w.c.sprite.destroyed) endWish(false);
    return;
  }
  wishTimer -= dt;
  if (wishTimer > 0) return;
  // Nobody awake to wish: try again in a little while.
  if (!makeWish()) wishTimer = 10;
}

// --- Zoom: tap a room to see it up close; arrows walk to neighbouring rooms.

let zoomRoom: number | null = null;
/** A picnic on the lawn is going on (see the picnic section). */
let partyOn = false;
let zoomTweenId = 0;

function zoomTarget(room: number | null): { s: number; x: number; y: number } {
  const v = game.view;
  if (room === null) {
    // Whole house plus a strip of lawn on each side, as big as the screen allows.
    const w = 200 * A + LAWN * 2;
    // ...and a little lawn below for critters playing in the yard.
    const h = HOUSE_H * A + 64;
    const s = Math.min((v.width - 40) / w, (v.height - 30) / h);
    const cx = v.x + v.width / 2;
    const cy = v.y + 20 + (v.height - 30) / 2;
    return { s, x: cx - (HOUSE_X + 100 * A) * s, y: cy - (HOUSE_Y + h / 2) * s };
  }
  const r = roomDesign(room);
  const s = Math.min((v.width - 150) / r.w, (v.height - 170) / r.h);
  const cx = v.x + v.width / 2;
  const cy = v.y + v.height / 2 + 26;
  return { s, x: cx - (r.x + r.w / 2) * s, y: cy - (r.y + r.h / 2) * s };
}

function zoomTo(room: number | null, animate = true) {
  zoomRoom = partyOn ? null : room;
  hidePortal();
  const t = partyOn ? partyTarget() : zoomTarget(zoomRoom);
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
  if (inside && room !== zoomRoom && !partyOn) zoomTo(room);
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
// Back to the whole house; during a picnic it ends the party.
const zoomOut = new IconButton(tex(drawHouseIcon()), () => (partyOn ? endParty() : zoomTo(null)), { size: 104, iconScale: 2.4, color: palette.lemon });
ui.addChild(zoomOut);

function updateZoomUi() {
  const v = game.view;
  zoomOut.visible = zoomRoom !== null || partyOn;
  zoomOut.position.set(v.x + v.width - 74 - 124, v.y + 74);
  const midY = v.y + v.height / 2 + 26;
  for (const { d, b } of arrows) {
    b.visible = !partyOn && zoomRoom !== null && neighbour(zoomRoom, d) !== null;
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

// --- Picnic party: the garden harvest becomes a picnic on the lawn.

const FOODS = ["carrot", "strawberry", "pumpkin"] as const satisfies readonly PlantKind[];
const FLOWERS = ["tulip", "sunflower"] as const satisfies readonly PlantKind[];
/** The Garden's basket (shared storage key). */
const BASKET_KEY = "garden:basket";
const PARTY_MIN_FOOD = 3;
type Basket = Partial<Record<PlantKind, number>>;
const readBasket = (): Basket => {
  const b = load<Basket>(BASKET_KEY, {});
  return b && typeof b === "object" ? b : {};
};
const count = (b: Basket, kinds: readonly PlantKind[]) => kinds.reduce((n, k) => n + Math.max(0, b[k] ?? 0), 0);

const partyBack = new Container(); // blanket and food, under the critters
world.addChildAt(partyBack, world.getChildIndex(ground) + 1);

// The picnic basket waits on the lawn when there's enough harvest.
const picnic = new Container();
const picnicBasket = new Sprite(tex(drawBasket()));
picnicBasket.anchor.set(0.5, 1);
const peek = new Container();
picnic.addChild(peek, picnicBasket);
picnic.scale.set(F * 0.8);
picnic.position.set(HOUSE_X + 200 * A - 22, GROUND_Y + 12);
furnFront.addChild(picnic);
tappable(picnic, () => startParty());

function refreshPicnic() {
  const b = readBasket();
  picnic.visible = !partyOn && count(b, FOODS) >= PARTY_MIN_FOOD;
  peek.removeChildren().forEach((c) => c.destroy());
  const kinds = [...FOODS, ...FLOWERS].filter((k) => (b[k] ?? 0) > 0).slice(0, 3);
  kinds.forEach((k, i) => {
    const s = new Sprite(produceTex(k));
    s.anchor.set(0.5, 1);
    s.position.set((i - (kinds.length - 1) / 2) * 10, -13);
    peek.addChild(s);
  });
}
const produceTexs = new Map<PlantKind, Texture>();
function produceTex(k: PlantKind): Texture {
  let t = produceTexs.get(k);
  if (!t) produceTexs.set(k, (t = tex(drawProduce(k))));
  return t;
}

// Flowers from past picnics stand in a vase on the kitchen table.
const VASE_KEY = `${GAME_ID}:vase`;
let vaseFlowers = load<string[]>(VASE_KEY, []);
if (!Array.isArray(vaseFlowers)) vaseFlowers = [];
const vase = place(tex(drawVase(vaseFlowers)), table.x + 34, table.y - 18 * F + 4, F * 0.9);
function refreshVase() {
  vase.visible = vaseFlowers.length > 0;
  if (vase.visible) vase.texture = tex(drawVase(vaseFlowers));
}
refreshVase();

/** Where the party happens: the lawn in front of the house. */
const PARTY_CX = HOUSE_X + 100 * A;
const BLANKET_Y = GROUND_Y + 150;
function partyTarget(): { s: number; x: number; y: number } {
  const v = game.view;
  // A tall screen zooms in closer and centres on the blanket; a wide one also shows the house's ground floor.
  const portrait = v.height > v.width;
  const w = portrait ? 680 : 820;
  const h = 470;
  const s = Math.min(v.width / w, v.height / h);
  const focusY = portrait ? BLANKET_Y : GROUND_Y + 110;
  return { s, x: v.x + v.width / 2 - PARTY_CX * s, y: v.y + v.height / 2 + 30 - focusY * s };
}

interface PartyFood {
  kind: PlantKind;
  sprite: Sprite;
  home: XY;
}
let partyFoods: PartyFood[] = [];
let partyBits: Container[] = [];
const BLANKET_SCALE = F * 1.1;
const FOOD_SCALE = F;

function partySpot(i: number, n: number): XY {
  // Half behind the blanket, half in front.
  const back = Math.ceil(n / 2);
  const row = i < back ? 0 : 1;
  const j = row ? i - back : i;
  const inRow = row ? n - back : back;
  const spread = Math.min(110, 680 / Math.max(1, inRow));
  const half = (36 * BLANKET_SCALE) / 2;
  // The front row stands clear of the blanket's edge so their heads don't hide the food.
  const feet = row === 0 ? BLANKET_Y - half + 6 : BLANKET_Y + half + 100;
  return { x: PARTY_CX + (j - (inRow - 1) / 2) * spread, y: feet - CENTER_ABOVE_FEET };
}

function startParty() {
  const basket = readBasket();
  if (partyOn || count(basket, FOODS) < PARTY_MIN_FOOD) return;
  partyOn = true;
  for (const c of critters) c.walk = null;
  endWish(false);
  refreshPicnic();
  zoomTo(null);

  // Lay out the blanket with the food in the middle and flowers at the corners.
  const blanket = new Sprite(tex(drawBlanket()));
  blanket.anchor.set(0.5);
  blanket.scale.set(BLANKET_SCALE);
  blanket.position.set(PARTY_CX, BLANKET_Y);
  partyBack.addChild(blanket);
  partyBits = [blanket];
  const foods = FOODS.flatMap((k) => Array<PlantKind>(Math.max(0, basket[k] ?? 0)).fill(k)).slice(0, 10);
  const perRow = Math.ceil(foods.length / 2);
  partyFoods = foods.map((kind, i) => {
    const row = i < perRow ? 0 : 1;
    const j = row ? i - perRow : i;
    const inRow = row ? foods.length - perRow : perRow;
    // Two rows far enough apart that the front food doesn't cover the back food.
    const home = { x: PARTY_CX + (j - (inRow - 1) / 2) * 52, y: BLANKET_Y - 22 + row * 48 };
    const s = new Sprite(produceTex(kind));
    s.anchor.set(0.5);
    s.scale.set(0);
    s.position.set(home.x, home.y);
    partyBack.addChild(s);
    setTimeout(() => void tween(250, (k) => s.scale.set(FOOD_SCALE * ease.outBack(k)), ease.linear, s), 300 + i * 70);
    const food = { kind, sprite: s, home };
    makeFoodDraggable(food);
    return food;
  });
  const flowers = FLOWERS.flatMap((k) => Array<PlantKind>(Math.min(2, Math.max(0, basket[k] ?? 0))).fill(k)).slice(0, 4);
  const corners: XY[] = [
    { x: PARTY_CX - 150, y: BLANKET_Y - 34 },
    { x: PARTY_CX + 150, y: BLANKET_Y - 34 },
    { x: PARTY_CX - 160, y: BLANKET_Y + 30 },
    { x: PARTY_CX + 160, y: BLANKET_Y + 30 },
  ];
  flowers.forEach((k, i) => {
    const s = new Sprite(produceTex(k));
    s.anchor.set(0.5);
    s.scale.set(F);
    s.position.set(corners[i].x, corners[i].y);
    partyBack.addChild(s);
    partyBits.push(s);
  });

  // Everyone hops out of the house and gathers round.
  critters.forEach((c, i) => {
    c.sleeping = false;
    c.sprite.calm();
    const to = partySpot(i, critters.length);
    const s = c.sprite;
    const x0 = s.x;
    const y0 = s.y;
    setTimeout(() => {
      s.zIndex = to.y;
      void tween(650, (k) => s.position.set(x0 + (to.x - x0) * k, y0 + (to.y - y0) * k - Math.sin(k * Math.PI) * 60), ease.linear, s).then(() => {
        s.react("happy", 600);
        void s.hop(16);
      });
    }, 200 + i * 90);
  });
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.12, type: "square", volume: 0.06 }), i * 110));
  setTimeout(danceParty, 700);
}

function makeFoodDraggable(food: PartyFood) {
  const s = food.sprite;
  draggable(game, s, {
    onStart() {
      if (!partyOn) return false;
      fx.addChild(s); // over the critters while carried
      s.scale.set(F * 1.4);
      tone({ freq: 500, slideTo: 800, duration: 0.06, type: "square", volume: 0.05 });
    },
    onMove(p) {
      const w = toWorld(p);
      s.position.set(w.x, w.y);
    },
    onEnd() {
      const c = critters
        .map((k) => ({ k, d: Math.hypot(k.sprite.x - s.x, k.sprite.y - s.y) }))
        .filter((x) => x.d < 26 * C)
        .sort((a, b) => a.d - b.d)[0]?.k;
      if (c && partyOn) return feed(c, food);
      // Nobody there: back onto the blanket.
      partyBack.addChild(s);
      const x0 = s.x;
      const y0 = s.y;
      void tween(250, (k) => s.position.set(x0 + (food.home.x - x0) * k, y0 + (food.home.y - y0) * k), ease.outQuad, s);
      s.scale.set(FOOD_SCALE);
    },
  });
}

function feed(c: Critter, food: PartyFood) {
  partyFoods = partyFoods.filter((f) => f !== food);
  food.sprite.destroy();
  const basket = readBasket();
  basket[food.kind] = Math.max(0, (basket[food.kind] ?? 0) - 1);
  save(BASKET_KEY, basket);
  c.sprite.react("munch", 900);
  void c.sprite.hop(24);
  floatHearts(fx, c.sprite.x, c.sprite.y - 40, { count: 4, spread: 20, scale: 1.8 });
  sparkleBurst(fx, c.sprite.x, c.sprite.y - 10, { count: 5, dist: 40, colors: [palette.peach, palette.lemon], scale: 2 });
  [300, 360, 420].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.06, type: "square", volume: 0.06 }), i * 120));
  setTimeout(() => chirp(c.owned.look, c.owned.name, { happy: true }), 450);
  if (!partyFoods.length) setTimeout(finale, 900);
}

function finale() {
  if (!partyOn) return;
  confettiRain(ui, game.view, 70);
  [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.13, type: "square", volume: 0.06 }), i * 120));
  dancing = 0;
  danceParty();
  // The flowers go home in the vase.
  const basket = readBasket();
  const picked = FLOWERS.flatMap((k) => Array<string>(Math.max(0, basket[k] ?? 0)).fill(k));
  if (picked.length) {
    vaseFlowers = [...vaseFlowers, ...picked].slice(-5);
    save(VASE_KEY, vaseFlowers);
    for (const k of FLOWERS) basket[k] = 0;
    save(BASKET_KEY, basket);
    refreshVase();
  }
  setTimeout(endParty, 3200);
}

function endParty() {
  if (!partyOn) return;
  partyOn = false;
  for (const f of partyFoods) f.sprite.destroy();
  partyFoods = [];
  for (const b of partyBits) b.destroy();
  partyBits = [];
  // Everyone hops back to where they live.
  critters.forEach((c, i) => {
    const [tx, ty] = targetPos(c.place);
    const s = c.sprite;
    const x0 = s.x;
    const y0 = s.y;
    setTimeout(() => {
      void tween(600, (k) => s.position.set(x0 + (tx - x0) * k, y0 + (ty - y0) * k - Math.sin(k * Math.PI) * 60), ease.linear, s).then(() => {
        s.zIndex = ty;
        c.sleeping = c.place.spot === "bed";
        if (c.sleeping) s.react("blink", 0);
      });
    }, i * 60);
  });
  zoomTo(null);
  refreshPicnic();
}

refreshPicnic();

// Arriving from the Garden's basket: start the picnic straight away (once; a reload doesn't repeat it).
if (param("picnic")) {
  history.replaceState(null, "", location.pathname);
  setTimeout(() => startParty(), 700);
}

// --- Postcards from critters on vacation, stuck to the fridge door.

const postcardLayer = new Container();
furnBack.addChild(postcardLayer);
function drawPostcards() {
  postcardLayer.removeChildren().forEach((c) => c.destroy());
  fridgeCards()
    .slice(-3)
    .forEach((pc, i) => {
      const s = new Sprite(tex(drawPostcardMini(pc.dest)));
      s.anchor.set(0.5);
      s.scale.set(F * 0.9);
      s.position.set(fridge.x + (i - 1) * 9, fridge.y - 32 * F + i * 4 * F);
      s.rotation = (i - 1) * 0.15;
      tappable(s, () => showPostcard(pc));
      postcardLayer.addChild(s);
    });
}
drawPostcards();

let postcardView: Container | null = null;
function showPostcard(pc: Postcard) {
  postcardView?.destroy({ children: true });
  const v = game.view;
  const view = new Container();
  // Tap anywhere to put it back.
  const blocker = new Graphics().rect(v.x, v.y, v.width, v.height).fill({ color: 0x000000, alpha: 0.25 });
  blocker.eventMode = "static";
  const close = () => {
    if (postcardView === view) postcardView = null;
    view.destroy({ children: true });
  };
  blocker.on("pointertap", close);
  const { card, pic } = postcardCard(pc);
  const k = Math.min(1, (v.width - 40) / POSTCARD_W);
  card.position.set(v.x + v.width / 2, v.y + v.height / 2);
  card.eventMode = "static";
  card.on("pointertap", close);
  view.addChild(blocker, card);
  ui.addChild(view);
  postcardView = view;
  card.scale.set(0.6 * k);
  void tween(260, (t) => card.scale.set(k * (0.6 + 0.4 * ease.outBack(t))), ease.linear, card);
  const tick = (tk: Ticker) => (pic.destroyed ? app.ticker.remove(tick) : pic.update(tk.deltaMS / 1000));
  app.ticker.add(tick);
  chirp(pc.look, pc.name, { happy: true });
}

// --- Mailbox: a vacation postcard arrives a little while after the critter
// leaves. The flag pops up; tapping the mailbox takes the card out, shows it,
// and it goes up on the fridge.

const MAILBOX_X = HOUSE_X - 122;
const mailboxDown = tex(drawMailbox(false));
const mailboxUp = tex(drawMailbox(true));
const mailbox = place(mailboxDown, MAILBOX_X, GROUND_Y + 12, F * 1.3);
let mailUp = false;
let mailTime = 0;

function setMailFlag(up: boolean, announce: boolean) {
  if (up === mailUp) return;
  mailUp = up;
  mailbox.texture = up ? mailboxUp : mailboxDown;
  if (up && announce) {
    boing(mailbox);
    [880, 1175].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.14, type: "sine", volume: 0.09 }), i * 160));
    sparkleBurst(fx, mailbox.x, mailbox.y - mailbox.height * 0.7, { count: 8, dist: 50, scale: 2.4 });
  }
}

function checkMail(announce: boolean) {
  setMailFlag(mailWaiting().length > 0, announce);
}

tappable(mailbox, () => {
  const card = mailWaiting()[0];
  boing(mailbox);
  if (!card) return tone({ freq: 300, slideTo: 260, duration: 0.08, type: "triangle", volume: 0.06 });
  openMail(card);
  checkMail(false);
  hidePortal();
  // An envelope hops out of the box, then the card opens big.
  const env = new Sprite(tex(drawEnvelope()));
  env.anchor.set(0.5);
  env.scale.set(F);
  const x0 = mailbox.x - 10;
  const y0 = mailbox.y - mailbox.height * 0.6;
  env.position.set(x0, y0);
  fx.addChild(env);
  tone({ freq: 523, slideTo: 1047, duration: 0.2, type: "triangle", volume: 0.08 });
  void tween(
    450,
    (k) => {
      env.position.set(x0 + 30 * k, y0 - Math.sin(k * Math.PI) * 70 - 20 * k);
      env.scale.set(F * (1 + k * 0.8));
      env.rotation = k * 0.4;
    },
    ease.linear,
    env,
  ).then(() => {
    env.destroy();
    drawPostcards();
    showPostcard(card);
  });
});
checkMail(false);

// --- Seasons: a snowman on the lawn in winter; in December a tree in the
// nursery and twinkling lights along the roof.

if (winter) {
  const snowman = place(tex(drawSnowman()), SNOWMAN_X, GROUND_Y + 14, F * 1.3);
  tappable(snowman, () => {
    boing(snowman);
    sparkleBurst(fx, snowman.x, snowman.y - snowman.height * 0.6, { count: 6, dist: 40, colors: [0xffffff, palette.sky], scale: 2.2 });
    tone({ freq: 1047, slideTo: 1568, duration: 0.12, type: "sine", volume: 0.07 });
  });
}

const roofLights = new Graphics();
roofLights.eventMode = "none";
const lightSpots: XY[] = [];
if (isChristmasTime()) {
  const tree = place(tex(drawXmasTree()), rx(1, 0.62), FLOOR(1), F);
  tappable(tree, () => {
    boing(tree);
    sparkleBurst(fx, tree.x, tree.y - tree.height * 0.6, { count: 8, dist: 45, scale: 2.2 });
    [1319, 1568, 2093].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.1, type: "sine", volume: 0.06 }), i * 90));
  });
  // Bulbs just inside the roof's two slopes (house pixels: (2,39) → (100,2) → (198,39)).
  for (const [a, b] of [[[4, 39], [100, 4]], [[100, 4], [196, 39]]] as const) {
    for (let i = 1; i < 12; i++) {
      const k = i / 12;
      lightSpots.push({ x: HOUSE_X + (a[0] + (b[0] - a[0]) * k) * A, y: HOUSE_Y + (a[1] + (b[1] - a[1]) * k + 2) * A });
    }
  }
  furnBack.addChild(roofLights);
}
const BULBS = [palette.pink, palette.lemon, palette.sky, palette.mint];
function drawRoofLights(step: number) {
  roofLights.clear();
  lightSpots.forEach((p, i) => {
    const c = BULBS[(i + step) % BULBS.length];
    if (isNight) roofLights.circle(p.x, p.y, 9).fill({ color: c, alpha: 0.35 });
    roofLights.circle(p.x, p.y, 4.5).fill(c);
  });
}
drawRoofLights(0);

// The weather changes every few minutes (unless picked with ?weather=).
let weatherTimer = rand(180, 360);
let lightStep = 0;
let lightTime = 0;
function tickSeason(dt: number) {
  weather.update(dt);
  if (weather.kind !== skyWeather) {
    skyWeather = weather.kind;
    drawSky();
  }
  if (!forcedWeather && (weatherTimer -= dt) <= 0) {
    weatherTimer = rand(180, 360);
    weather.set(pickWeather(SEASON, weather.kind));
  }
  if (lightSpots.length && (lightTime += dt) > 0.6) {
    lightTime = 0;
    drawRoofLights(++lightStep);
  }
}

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
  if (!partyOn) {
    tickFriends(dt);
    tickWish(dt);
    tickWander(dt);
  }
  tickSeason(dt);
  // Check for new mail now and then; a raised flag wiggles to be noticed.
  mailTime += dt;
  if (mailTime > 1) {
    mailTime = 0;
    checkMail(true);
  }
  mailbox.rotation = mailUp ? Math.sin(now / 160) * 0.04 * Math.max(0, Math.sin(now / 900)) : 0;
  if (picnic.visible && Math.random() < dt * 0.8) sparkleBurst(fx, picnic.x + rand(-30, 30), picnic.y - rand(30, 70), { count: 1, dist: 10, scale: 2 });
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
  const things: Record<string, Sprite | Container> = { bed, sofa, vanity, slide, ball, fridge, stove, tub: tubBack, radio, nest: nestEgg, toyBox, cake, table, gate, patch };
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
    wish: (id?: string, kind?: WishKind) => makeWish({ c: critters.find((k) => k.owned.id === id), kind }),
    party: () => startParty(),
    get partyOn() {
      return partyOn;
    },
    foods: () => partyFoods.map((f) => ({ kind: f.kind, ...screen(f.sprite.x, f.sprite.y) })),
    picnic: () => (picnic.visible ? screen(picnic.x, picnic.y - 30) : null),
    postcards: () => postcardLayer.children.map((c) => screen(c.x, c.y)),
    stroll: (id: string) => {
      const c = critters.find((k) => k.owned.id === id)!;
      startStroll(c);
      return c.walk ? { to: c.walk.to, buddy: c.walk.buddy?.owned.id ?? null } : null;
    },
    place: (id: string) => critters.find((k) => k.owned.id === id)!.place,
    mailbox: () => ({ ...screen(mailbox.x, mailbox.y - mailbox.height / 2), up: mailUp }),
    get vase() {
      return [...vaseFlowers];
    },
    get wishing() {
      if (!wish) return null;
      const b = wish.bubble;
      return { id: wish.c.owned.id, kind: wish.kind, ...screen(b.x + THOUGHT_CENTER[0] * b.scale.x, b.y + (THOUGHT_CENTER[1] - 28) * b.scale.y) };
    },
  };
}
