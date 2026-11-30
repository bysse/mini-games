import { Container, Rectangle, Sprite } from "pixi.js";
import { tone } from "@shared/sound";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { drawEgg, drawNestBack, drawNestFront, eggFor } from "../egg-hatchery/art";
import { drawPatch } from "../garden/art";
import { A, BED_TOP, C, drawHouseTubBack, drawHouseTubFront, HOUSE_TUB_FOAM, HOUSE_TUB_H, HOUSE_TUB_W, drawBall, drawBed, drawBlocks, drawCake, drawCeilingLamp, drawFloorLamp, drawFridge, drawGate, drawNightLight, drawPlant, drawRadio, drawSlide, drawSofa, drawStove, drawTable, drawToyBox, drawVanity, F, HOUSE_X, roomDesign, ROOMS, SOFA_SEAT, standY } from "./art";
import { GAME_ID, GROUND_Y, ROOM_COUNT, boing, furnBack, furnFront, glowMask, glows, night, place, rx, ry, state, tappable, tex } from "./scene";

/** Furniture in the six rooms, the lamps and the lighting. */

export const S = ROOMS.map((_, i) => standY(i));
export const FLOOR = (room: number) => S[room] + 4;

// --- Where movable furniture is now. Kids can carry these to another spot or
// room (see arrange.ts); everything else stays put. An item is a room and a
// position across it (0 left, 1 right); its height follows from how it's
// mounted: standing on the floor, hanging from the ceiling or on the wall.

export type Mount = "floor" | "ceiling" | "wall";
export interface Item {
  id: string;
  sprite: Sprite;
  mount: Mount;
  room: number;
  fx: number;
  /** Where it stood in the first place. */
  home: { room: number; fx: number };
  /** Things standing on it that move along (the cake and the vase on the table). */
  extras: { s: Container; dx: number; dy: number }[];
  /** Big floor furniture; small floor pieces (lamps, the plant...) may stand in front of it. */
  big: boolean;
}
const BIG = new Set(["bed", "sofa", "table", "vanity", "toyBox"]);
export const items: Item[] = [];

/** Saved positions; another version (or none) means the default layout. */
export const LAYOUT_KEY = `${GAME_ID}:furniture`;
const LAYOUT_VERSION = 1;
interface Layout {
  v: number;
  at: Record<string, { room: number; fx: number }>;
}
const savedLayout = load<Layout | null>(LAYOUT_KEY, null);
const savedAt = savedLayout && savedLayout.v === LAYOUT_VERSION && savedLayout.at && typeof savedLayout.at === "object" ? savedLayout.at : {};
const validAt = (p: { room: number; fx: number } | undefined) =>
  !!p && Number.isInteger(p.room) && p.room >= 0 && p.room < ROOM_COUNT && typeof p.fx === "number" && p.fx >= 0 && p.fx <= 1;

export function saveLayout() {
  const at: Layout["at"] = {};
  for (const it of items) at[it.id] = { room: it.room, fx: it.fx };
  save<Layout>(LAYOUT_KEY, { v: LAYOUT_VERSION, at });
}

/** The y an item's anchor sits at in a room. */
export function mountY(mount: Mount, room: number): number {
  if (mount === "ceiling") return roomDesign(room).y;
  if (mount === "wall") return ry(room, 0.28);
  return FLOOR(room);
}

/** Put an item (and what stands on it) at a spot. */
export function setItem(it: Item, room: number, fx: number) {
  it.room = room;
  it.fx = fx;
  moveItemTo(it, rx(room, fx), mountY(it.mount, room));
}
/** Move an item's sprite (and its extras) without changing where it belongs. */
export function moveItemTo(it: Item, x: number, y: number) {
  it.sprite.position.set(x, y);
  for (const e of it.extras) e.s.position.set(x + e.dx, y + e.dy);
}

/** Make a placed sprite movable; it goes to its saved spot, if any. */
export function movable(id: string, sprite: Sprite, room: number, mount: Mount = "floor"): Item {
  const r = roomDesign(room);
  const fx = (sprite.x - r.x) / r.w;
  const it: Item = { id, sprite, mount, room, fx, home: { room, fx }, extras: [], big: mount === "floor" && BIG.has(id) };
  const at = savedAt[id];
  if (validAt(at)) setItem(it, at.room, at.fx);
  items.push(it);
  return it;
}
/** Something standing on an item, moving along with it. */
export function attach(it: Item, s: Container) {
  it.extras.push({ s, dx: s.x - it.sprite.x, dy: s.y - it.sprite.y });
}
export const itemOf = (s: Container) => items.find((it) => it.sprite === s)!;
/** The room a movable piece of furniture is in now. */
export const roomOf = (s: Container) => itemOf(s).room;

/** Fixed things on the floor that furniture can't be put on: room, left and right edge (measured once). */
export const obstacles: { room: number; l: number; r: number }[] = [];
export function addObstacle(s: Container, room: number) {
  const b = s.getLocalBounds();
  const l = s.x + b.x * s.scale.x;
  obstacles.push({ room, l, r: l + b.width * s.scale.x });
}

/** The piece of furniture being carried around right now, if any (see arrange.ts). */
export let carried: Item | null = null;
export const setCarried = (it: Item | null) => (carried = it);

export const halfW = (it: Item) => (it.sprite.texture.width * F) / 2;
/** Whether something hw wide on each side of cx stands on o (a little overlap is fine). */
const onTopOf = (cx: number, hw: number, o: { l: number; r: number }) => {
  const inset = (o.r - o.l) * 0.12;
  return cx + hw * 0.88 > o.l + inset && cx - hw * 0.88 < o.r - inset;
};

/** Whether two items get in each other's way: same height, and on the floor the same size (small pieces stand in front of big ones). */
const clash = (a: Item, b: Item) => (a.mount === "floor") === (b.mount === "floor") && (a.mount !== "floor" || a.big === b.big);

/** Small floor pieces are drawn in front of the big ones. */
export function layerSmall() {
  for (const it of items) {
    if (it.mount !== "floor" || it.big) continue;
    furnBack.addChild(it.sprite);
    for (const e of it.extras) if (e.s.parent === furnBack) furnBack.addChild(e.s);
  }
}

/**
 * Where in a room an item can go near x: inside the walls and not on top of
 * other furniture it clashes with (a little overlap is fine), leaving out
 * `ignore` and counting `also` (spans in that room) too. Its home spot
 * counts as inside the walls even if it stands closer to one (the plant does).
 * Null if there's no space close by.
 */
export function spotFor(it: Item, room: number, x: number, ignore: Item[] = [], also: { l: number; r: number }[] = []): number | null {
  const r = roomDesign(room);
  const hw = halfW(it);
  let lo = r.x + hw + 2;
  let hi = r.x + r.w - hw - 2;
  if (lo > hi) return null;
  if (it.home.room === room) {
    const home = rx(room, it.home.fx);
    lo = Math.min(lo, home);
    hi = Math.max(hi, home);
  }
  const low = it.mount === "floor";
  const others = items
    .filter((o) => o !== it && !ignore.includes(o) && o.room === room && clash(o, it))
    .map((o) => ({ l: o.sprite.x - halfW(o), r: o.sprite.x + halfW(o) }));
  others.push(...also);
  if (low) others.push(...obstacles.filter((o) => o.room === room));
  const fits = (cx: number) => !others.some((o) => onTopOf(cx, hw, o));
  for (let d = 0; d <= hw; d += 4) {
    for (const cx of [x - d, x + d]) {
      const c = Math.max(lo, Math.min(hi, cx));
      if (fits(c)) return c;
    }
  }
  return null;
}

/**
 * A fixed thing that only shows some of the time (the December tree): it
 * becomes an obstacle, and floor furniture standing on it shuffles aside: to
 * the nearest free spot, else anywhere else in that room, else back where it
 * first stood, else wherever there's space.
 */
export function addLateObstacle(s: Container, room: number) {
  addObstacle(s, room);
  const o = obstacles[obstacles.length - 1];
  for (const it of items) {
    if (it.room !== room || it.mount !== "floor" || !onTopOf(it.sprite.x, halfW(it), o)) continue;
    const rooms = [...new Set([room, it.home.room, ...Array.from({ length: ROOM_COUNT }, (_, i) => i)])];
    for (const r of rooms) {
      const d = roomDesign(r);
      const fxs = [r === room ? it.fx : r === it.home.room ? it.home.fx : 0.5, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9];
      const at = fxs.map((f) => spotFor(it, r, rx(r, f))).find((cx) => cx !== null);
      if (at == null) continue;
      setItem(it, r, (at - d.x) / d.w);
      break;
    }
  }
}

export interface Lamp {
  item: Item;
  on: boolean;
  /** Where the light shines from, relative to the lamp's anchor. */
  dx: number;
  dy: number;
}
export const lamps: Lamp[] = [];
export function lamp(item: Item, lightX: number, lightY: number) {
  const l: Lamp = { item, on: false, dx: lightX - item.sprite.x, dy: lightY - item.sprite.y };
  lamps.push(l);
  tappable(item.sprite, () => toggleLamp(l));
}

// 0 Bedroom: bed, floor lamp, vanity mirror.
export const bed = place(tex(drawBed()), rx(0, 0.28), FLOOR(0), F);
movable("bed", bed, 0);
/** Where sleepers' feet are, in the bed's room. */
export const bedStand = () => FLOOR(roomOf(bed)) - (22 - BED_TOP + 1) * F + 4;
export const bedLamp = place(tex(drawFloorLamp(palette.lemon)), rx(0, 0.6), FLOOR(0), F);
lamp(movable("bedLamp", bedLamp, 0), bedLamp.x, bedLamp.y - 34 * F);
export const vanity = place(tex(drawVanity()), rx(0, 0.84), FLOOR(0), F);
movable("vanity", vanity, 0);

// 1 Nursery: nest with an egg, toy blocks, star night light.
export const nestLook = { ...eggFor(palette.lavender), pattern: "hearts" as const };
export const nestEgg = new Container();
export const nb = new Sprite(tex(drawNestBack()));
nb.anchor.set(0.5);
nb.y = -2;
export const egg = new Sprite(tex(drawEgg(nestLook)));
egg.anchor.set(0.5, 1);
export const nf = new Sprite(tex(drawNestFront()));
nf.anchor.set(0.5);
nf.y = -1;
nestEgg.addChild(nb, egg, nf);
// The egg is Egg Hatchery art at critter resolution, so it shows at the critters' pixel size.
nestEgg.scale.set(C);
nestEgg.position.set(rx(1, 0.3), FLOOR(1) - 8);
furnBack.addChild(nestEgg);
export const blocks = place(tex(drawBlocks()), rx(1, 0.82), FLOOR(1), F);
export const nightLight = place(tex(drawNightLight()), rx(1, 0.6), ry(1, 0.28), F, furnBack, 0.5);
lamp(movable("nightLight", nightLight, 1, "wall"), nightLight.x, nightLight.y);

// 2 Living room: floor lamp, sofa, radio.
export const livingLamp = place(tex(drawFloorLamp(palette.peach)), rx(2, 0.08), FLOOR(2), F);
lamp(movable("livingLamp", livingLamp, 2), livingLamp.x, livingLamp.y - 34 * F);
export const sofa = place(tex(drawSofa()), rx(2, 0.45), FLOOR(2), F);
movable("sofa", sofa, 2);
/** Where sofa sitters' feet are, in the sofa's room. */
export const sofaStand = () => FLOOR(roomOf(sofa)) - (26 - SOFA_SEAT + 1) * F + 6;
export const radio = place(tex(drawRadio()), rx(2, 0.85), FLOOR(2), F);
movable("radio", radio, 2);

// 3 Kitchen: fridge, stove with a pot, table with a cake, pendant lamp.
export const fridgeClosed = tex(drawFridge(false));
export const fridgeOpen = tex(drawFridge(true));
export const fridge = place(fridgeClosed, rx(3, 0.12), FLOOR(3), F);
export const stove = place(tex(drawStove()), rx(3, 0.36), FLOOR(3), F);
export const table = place(tex(drawTable()), rx(3, 0.74), FLOOR(3), F);
export const tableItem = movable("table", table, 3);
export const cake = place(tex(drawCake()), table.x, table.y - 18 * F + 4, F);
attach(tableItem, cake);
export const kitchenLamp = place(tex(drawCeilingLamp(palette.lemon)), rx(3, 0.72), roomDesign(3).y, F, furnBack, 0);
lamp(movable("kitchenLamp", kitchenLamp, 3, "ceiling"), kitchenLamp.x, kitchenLamp.y + 17 * F);

// 4 Playroom: slide, ball, toy box (opens Bubble Pop and Critter Match), plant, lamp.
export const slide = place(tex(drawSlide()), rx(4, 0.3), FLOOR(4), F);
export const toyClosed = tex(drawToyBox(false));
export const toyOpen = tex(drawToyBox(true));
export const toyBox = place(toyClosed, rx(4, 0.765), FLOOR(4), F);
movable("toyBox", toyBox, 4);
export const ball = place(tex(drawBall()), rx(4, 0.58), FLOOR(4), F);
movable("ball", ball, 4);
export const plant = place(tex(drawPlant()), rx(4, 0.935), FLOOR(4), F);
movable("plant", plant, 4);
export const playLamp = place(tex(drawCeilingLamp(palette.lavender)), rx(4, 0.62), roomDesign(4).y, F, furnBack, 0);
lamp(movable("playLamp", playLamp, 4, "ceiling"), playLamp.x, playLamp.y + 17 * F);

// 5 Bathroom: tub (the Spa's tub, drawn at doll-house size), ceiling lamp.
export const TUB_SCALE = F;
export const TUB_X = rx(5, 0.52);
export const tubFront = place(tex(drawHouseTubFront()), TUB_X, FLOOR(5), F, furnFront);
/** Top of the tub front art (its foam), below the 1 px outline margin. */
export const tubTop = FLOOR(5) - (HOUSE_TUB_FOAM + HOUSE_TUB_H + 1) * F;
export const tubBack = place(tex(drawHouseTubBack()), TUB_X, tubTop + 8 * F, F);
export const bathLamp = place(tex(drawCeilingLamp()), rx(5, 0.14), roomDesign(5).y, F, furnBack, 0);
lamp(movable("bathLamp", bathLamp, 5, "ceiling"), bathLamp.x, bathLamp.y + 17 * F);
// Garden: a gate on the lawn left of the house leads to Way Home.
/** Lawn kept in view beside the house when zoomed out (gate on the left, garden on the right). */
export const gateClosed = tex(drawGate(false));
export const gateOpen = tex(drawGate(true));
export const gate = place(gateClosed, HOUSE_X - 34, GROUND_Y + 10, F);
// ...and a garden patch on the right leads to the Garden.
export const patch = place(tex(drawPatch()), HOUSE_X + 200 * A + 34, GROUND_Y + 10, F);

// The tub front is drawn in front of critters but must not steal their touches;
// the tub back (behind critters) takes taps for the whole tub instead.
tubFront.eventMode = "none";
tubBack.hitArea = new Rectangle(-HOUSE_TUB_W / 2, -7, HOUSE_TUB_W, 31);

layerSmall();

// What stays put on the floor.
addObstacle(nestEgg, 1);
addObstacle(blocks, 1);
addObstacle(fridge, 3);
addObstacle(stove, 3);
addObstacle(slide, 4);
addObstacle(tubFront, 5);

// --- Lighting

export function drawLighting() {
  night.clear();
  glows.clear();
  glowMask.clear();
  for (let i = 0; i < ROOM_COUNT; i++) {
    const r = roomDesign(i);
    glowMask.rect(r.x, r.y, r.w, r.h);
    const lit = lamps.some((l) => l.on && l.item.room === i);
    if (state.isNight) night.rect(r.x, r.y, r.w, r.h).fill({ color: 0x1b1640, alpha: lit ? 0.12 : 0.5 });
  }
  for (const l of lamps) {
    if (!l.on) continue;
    const x = l.item.sprite.x + l.dx;
    const y = l.item.sprite.y + l.dy;
    glows.circle(x, y, state.isNight ? 95 : 50).fill({ color: palette.lemon, alpha: state.isNight ? 0.22 : 0.18 });
    glows.circle(x, y, state.isNight ? 42 : 24).fill({ color: 0xffffff, alpha: 0.25 });
  }
  glowMask.fill(0xffffff);
}

export function toggleLamp(l: Lamp) {
  l.on = !l.on;
  boing(l.item.sprite);
  tone({ freq: l.on ? 880 : 440, duration: 0.06, type: "square", volume: 0.06 });
  drawLighting();
}

// The egg in the nest wobbles now and then.
export let eggWobble = 0;
export let eggT = 0;
export const wobbleEgg = (a: number) => (eggWobble = Math.max(eggWobble, a));
export function tickEgg(dt: number) {
  eggT += dt * 16;
  eggWobble *= Math.pow(0.05, dt);
  if (Math.random() < dt * 0.25) wobbleEgg(0.12);
  egg.rotation = Math.sin(eggT) * eggWobble;
}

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
