import { Point, Rectangle, Sprite } from "pixi.js";
import { getCollection, type OwnedCritter } from "@shared/collection";
import { CritterSprite } from "@shared/critter-sprite";
import { draggable } from "@shared/drag";
import { floatHearts, partyColors, sparkleBurst } from "@shared/effects";
import { takeNews, type News } from "@shared/news";
import { rand } from "@shared/random";
import { isBirthday } from "@shared/season";
import { playMusic, stopMusic, musicMood } from "@shared/music";
import { tone } from "@shared/sound";
import { chirp } from "@shared/voice";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { toast } from "@shared/ui";
import { C, F, HOUSE_TUB_W, HOUSE_X, roomDesign, SLIDE_END, SLIDE_TOP } from "./art";
import { GAME_ID, GROUND_Y, HOUSE_R, ROOM_COUNT, SNOWMAN_X, boing, critterLayer, critters, dragging, floatSprite, fx, game, inBox, noteTex, roomAt, rx, state, tappable, text, toRoot, toWorld, ui, winter, zTex } from "./scene";
import type { XY } from "./scene";
import { FLOOR, S, TUB_SCALE, TUB_X, ball, bed, bedStand, cake, carried, gate, itemOf, patch, radio, roomOf, saveLayout, slide, sofa, sofaStand, stove, table, toyBox, tubBack, tubFront, tubTop, vanity } from "./furniture";
import { bakeryPortal, cafePortal, gardenPortal, gatePortal, hidePortal, mirrorPortal, spaPortal, toyPortal, traitPortal } from "./portals";
import { zoomTarget } from "./zoom";
import { biteCake } from "./cake";
import { grantWish, makeWish, showWishPlace, wish } from "./wishes";

// --- Critters

export type Spot = "floor" | "bed" | "sofa" | "tub" | "yard";
export interface Place {
  /** A room, or YARD for the lawn beside the house. */
  room: number;
  /** Position across the room, 0 (left) to 1 (right); survives layout changes. In the yard, the world x. */
  fx: number;
  spot: Spot;
  /** In the yard: the world y of its feet (older saves lack it and stand at YARD_FEET). */
  fy?: number;
}
export interface Critter {
  owned: OwnedCritter;
  sprite: CritterSprite;
  place: Place;
  sleeping: boolean;
  /** A stroll in progress (see wandering). */
  walk?: Walk | null;
  /** Playing a game in the yard (see yard.ts). */
  playing?: boolean;
  /** Busy with something at the furniture (see idle activities). Never saved. */
  idle?: Idle | null;
}
export interface Walk {
  to: Place;
  from: XY;
  dest: XY;
  t: number;
  dur: number;
  /** Someone to say hi to on arrival. */
  buddy: Critter | null;
  /** Something to do at the furniture on arrival. */
  idle?: IdleKind;
}

export const PLACES_KEY = `${GAME_ID}:places2`;
export const CENTER_ABOVE_FEET = 19 * C; // art rows from the critter's centre to its feet


export function loadPlaces(): Record<string, Place> {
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
export const places = loadPlaces();

export function savePlaces() {
  const out: Record<string, Place> = {};
  for (const c of critters) out[c.owned.id] = c.place;
  save(PLACES_KEY, out);
}

/** The lawn around the house. */
export const YARD = -1;
/** Where yard critters from older saves stand. */
export const YARD_FEET = GROUND_Y + 34;
/** Half a critter's width, and how far its head reaches above its feet. */
const HALF_W = C * 22;
const TALL = CENTER_ABOVE_FEET + 24 * C;
/** Nearest feet line in front of the house that hides neither the house nor the picnic basket by its corner. */
const FRONT = GROUND_Y + 12 + TALL;

/** The lawn critters may stand on (feet positions), as far as the zoomed-out view shows it. */
export function lawnBounds() {
  const v = game.view;
  const t = zoomTarget(null);
  return {
    x0: (v.x - t.x) / t.s + HALF_W,
    x1: (v.x + v.width - t.x) / t.s - HALF_W,
    // Feet below the gate, mailbox and garden patch, so critters always stand in front of them.
    y0: GROUND_Y + 22,
    y1: Math.max(GROUND_Y + 22, (v.y + v.height - t.y) / t.s - 12),
  };
}

/**
 * The nearest point on the visible lawn where a critter wouldn't stand over the
 * house. With `spread`, a spot in front of the house that this view has no room
 * for maps onto the side lawn by how far along the house it was, so several
 * such critters don't all end up on the same spot.
 */
export function lawnSpot(x: number, y: number, spread = false): XY {
  const b = lawnBounds();
  x = Math.max(b.x0, Math.min(b.x1, x));
  y = Math.max(b.y0, Math.min(b.y1, y));
  const L = HOUSE_X - HALF_W;
  const R = HOUSE_R + HALF_W;
  if (x <= L || x >= R || y >= FRONT) return { x, y };
  const options: XY[] = [];
  if (L >= b.x0) options.push({ x: L, y });
  if (R <= b.x1) options.push({ x: R, y });
  if (FRONT <= b.y1) options.push({ x, y: FRONT });
  else if (spread) {
    const mid = (HOUSE_X + HOUSE_R) / 2;
    const t = Math.min(1, Math.abs(x - mid) / (mid - L));
    // The middle of the house goes furthest out; its corners stay by the house.
    if (x < mid && L >= b.x0) return { x: b.x0 + (L - b.x0) * t, y };
    if (x >= mid && R <= b.x1) return { x: b.x1 - (b.x1 - R) * t, y };
  }
  if (!options.length) return { x: x - HOUSE_X < HOUSE_R - x ? b.x0 : b.x1, y };
  return options.reduce((a, o) => (Math.hypot(o.x - x, o.y - y) < Math.hypot(a.x - x, a.y - y) ? o : a));
}

/** A yard place at (or as near as allowed to) feet position (x, y). */
export function yardPlace(x: number, y: number): Place {
  const p = lawnSpot(x, y);
  return { room: YARD, fx: p.x, fy: p.y, spot: "yard" };
}

/** Where a yard place is shown in the current view. */
const yardFeet = (p: Place) => lawnSpot(p.fx, p.fy ?? YARD_FEET, true);

/** The nearest yard place to feet position (x, y) that isn't on top of another critter (or the snowman). */
export function freeYardPlace(c: Critter, x: number, y: number): Place {
  const others = critters.filter((o) => o !== c && o.place.room === YARD).map((o) => yardFeet(o.place));
  const clear = (p: XY) =>
    others.every((o) => Math.abs(o.x - p.x) >= C * 30 || Math.abs(o.y - p.y) >= C * 20) &&
    // Keep the snowman in view: nobody right in front of it.
    !(winter && Math.abs(p.x - SNOWMAN_X) < C * 34 && p.y - TALL < GROUND_Y + 14);
  for (let d = 0; d < 400; d += 12) {
    for (let k = 0; k < (d ? 8 : 1); k++) {
      const a = (k / 8) * Math.PI * 2;
      const p = lawnSpot(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6);
      if (clear(p)) return { room: YARD, fx: p.x, fy: p.y, spot: "yard" };
    }
  }
  return yardPlace(x, y);
}

/** A random free spot on the lawn inside the box (clamped to the lawn), picked evenly rather than pushed to its edges. */
function randomLawn(x0: number, x1: number, y0: number, y1: number): XY {
  const b = lawnBounds();
  x0 = Math.max(x0, b.x0);
  x1 = Math.min(x1, b.x1);
  y0 = Math.max(y0, b.y0);
  y1 = Math.min(y1, b.y1);
  let p = { x: rand(x0, x1), y: rand(y0, y1) };
  for (let i = 0; i < 12; i++) {
    const s = lawnSpot(p.x, p.y);
    if (s.x === p.x && s.y === p.y) return p;
    p = { x: rand(x0, x1), y: rand(y0, y1) };
  }
  return lawnSpot(p.x, p.y);
}

/** A random spot on the lawn on one side of the house's middle. */
function lawnOnSide(left: boolean): XY {
  const mid = (HOUSE_X + HOUSE_R) / 2;
  return left ? randomLawn(-Infinity, mid, -Infinity, Infinity) : randomLawn(mid, Infinity, -Infinity, Infinity);
}

/** After a resize the visible lawn changes: move yard critters to where their places now show. */
game.onResize(() => {
  for (const c of critters) {
    if (c.place.room !== YARD || c.walk || c.playing || dragging(c)) continue;
    const [x, y] = targetPos(c.place);
    c.sprite.position.set(x, y);
    c.sprite.zIndex = y;
  }
});

export const margin = (room: number) => (C * 26) / roomDesign(room).w;
/** The tub front hides anyone standing behind it, so the bathroom floor there is off-limits. */
export const tubSpan = () => {
  const r = roomDesign(5);
  const half = (HOUSE_TUB_W * TUB_SCALE) / 2 + C * 14;
  return [(TUB_X - half - r.x) / r.w, (TUB_X + half - r.x) / r.w] as const;
};
export function clampFx(room: number, f: number, spot: Spot = "floor"): number {
  if (room === YARD) return lawnSpot(f, YARD_FEET).x;
  // On the bed or sofa it sits where the furniture is, which may be close to a wall.
  if (spot === "bed" || spot === "sofa") return Math.max(0, Math.min(1, f));
  let x = Math.max(margin(room), Math.min(1 - margin(room), f));
  if (room === 5 && spot === "floor") {
    const [a, b] = tubSpan();
    if (x > a && x < b) x = x - a < b - x ? a : b;
    x = Math.max(margin(room), Math.min(1 - margin(room), x));
  }
  return x;
}
export const fxAt = (room: number, x: number, spot: Spot = "floor") => clampFx(room, (x - roomDesign(room).x) / roomDesign(room).w, spot);

export function feetY(p: Place): number {
  if (p.spot === "bed") return bedStand();
  if (p.spot === "sofa") return sofaStand();
  if (p.spot === "tub") return tubTop + 6 * C; // sits high enough that eyes and mouth clear the foam
  if (p.spot === "yard") return yardFeet(p).y;
  return S[p.room];
}

export const targetPos = (p: Place): [number, number] => [p.room === YARD ? yardFeet(p).x : rx(p.room, p.fx), feetY(p) - CENTER_ABOVE_FEET];

export const validPlace = (p: Place | undefined): p is Place =>
  !!p &&
  typeof p.fx === "number" &&
  (p.room === YARD ? p.spot === "yard" : p.room >= 0 && p.room < ROOM_COUNT && ["floor", "bed", "sofa", "tub"].includes(p.spot));

/**
 * A free floor spot for a critter without a saved place: the emptiest room
 * (the nursery wins ties, since new critters come from eggs), at the first
 * slot not too close to someone else, so critters don't pile up and are easy
 * to grab.
 */
export function freeSpot(): Place {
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

export function addCritterToHouse(owned: OwnedCritter) {
  const saved = places[owned.id];
  // Yard places stay as saved: where they show depends on the view (see lawnSpot).
  let p: Place = !validPlace(saved) ? freeSpot() : saved.room === YARD ? saved : { ...saved, fx: clampFx(saved.room, saved.fx, saved.spot) };
  // A bed or sofa place belongs on that piece of furniture, wherever it is now
  // (it may have moved, or the saved layout may be gone).
  const seat = p.spot === "bed" ? bed : p.spot === "sofa" ? sofa : null;
  if (seat && (p.room !== roomOf(seat) || Math.abs(rx(p.room, p.fx) - seat.x) > seat.width / 2)) p = { room: roomOf(seat), fx: fxAt(roomOf(seat), seat.x, p.spot), spot: p.spot };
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

export function makeDraggable(c: Critter) {
  const s = c.sprite;
  let offset = { x: 0, y: 0 };
  let moved = 0;
  draggable(game, s, {
    onStart(rootP) {
      if (state.picnic) {
        s.react("happy", 600);
        void s.hop(20);
        floatHearts(fx, s.x, s.y - 40, { count: 1, scale: 1.6 });
        return false;
      }
      stopStroll(c);
      endIdle(c);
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


/** A floor x beside a piece of furniture: on its left, or its right if that's too close to the wall. */
export function beside(s: Sprite, k: number): number {
  const r = roomDesign(roomOf(s));
  const x = s.x - s.width * k;
  return x >= r.x + C * 26 ? x : s.x + s.width * k;
}

export function drop(c: Critter, p: XY) {
  let next: Place;
  let after: (() => void) | null = null;
  let viaSlide = false;
  endIdle(c);
  c.sleeping = false;
  const near = (s: Sprite, k: number) => Math.max(s.x - s.width * k, Math.min(s.x + s.width * k, p.x));
  if (inBox(p, bed)) {
    next = { room: roomOf(bed), fx: fxAt(roomOf(bed), near(bed, 0.3), "bed"), spot: "bed" };
    c.sleeping = true;
  } else if (inBox(p, sofa)) {
    next = { room: roomOf(sofa), fx: fxAt(roomOf(sofa), near(sofa, 0.3), "sofa"), spot: "sofa" };
  } else if (inBox(p, tubFront, 16) || inBox(p, tubBack, 16)) {
    next = { room: 5, fx: fxAt(5, Math.max(TUB_X - 30, Math.min(TUB_X + 30, p.x)), "tub"), spot: "tub" };
    after = () => spaPortal(c);
  } else if (inBox(p, vanity, 16)) {
    next = { room: roomOf(vanity), fx: fxAt(roomOf(vanity), beside(vanity, 0.9)), spot: "floor" };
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
    next = { room: roomOf(table), fx: fxAt(roomOf(table), table.x), spot: "floor" };
    after = () => (boing(cake), munch(c), biteCake());
  } else if (inBox(p, toyBox, 8)) {
    next = { room: roomOf(toyBox), fx: fxAt(roomOf(toyBox), beside(toyBox, 0.85)), spot: "floor" };
    after = toyPortal;
  } else if (inBox(p, slide, 8)) {
    next = { room: 4, fx: fxAt(4, slide.x + SLIDE_END[0] * F + 26), spot: "floor" };
    viaSlide = true;
  } else if (p.x < HOUSE_X - 4 || p.x > HOUSE_R + 4 || p.y > GROUND_Y + 20) {
    // Out on the lawn, where it was let go.
    next = freeYardPlace(c, p.x, p.y + CENTER_ABOVE_FEET);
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

export function tapCritter(c: Critter) {
  hidePortal();
  if (c.sleeping) {
    // Hop down beside the bed: dropping it straight below would land in the bed again.
    const r = roomDesign(roomOf(bed));
    const right = bed.x + bed.width / 2 + 30;
    const x = right <= r.x + r.w - C * 26 ? right : bed.x - bed.width / 2 - 30;
    drop(c, c.place.spot === "bed" ? { x, y: S[roomOf(bed)] } : { x: c.sprite.x, y: S[0] });
    return;
  }
  // A dozing or busy critter stops what it's doing and says hi.
  endIdle(c);
  c.sprite.react("happy", 700);
  void c.sprite.hop(22);
  floatHearts(fx, c.sprite.x, c.sprite.y - 40, { count: 2, spread: 16, scale: 1.6 });
  chirp(c.owned.look, c.owned.name);
  // Tapping a critter that already shows a wish is like tapping its bubble
  // (no name tag then, so it doesn't cover the button that pops up).
  if (!state.picnic && wish?.c === c) return showWishPlace(wish.kind);
  const at = toRoot(c.sprite.x, c.sprite.y - 30 * C);
  void toast(ui, text.hi(c.owned.name.toUpperCase()), at.x, at.y - 40, { color: palette.lemon, ms: 500, fontSize: 40 });
  // ...then a critter with a special trait (wings…) offers the game only it
  // can play; any other shows what it wishes for.
  if (!state.picnic) setTimeout(() => !state.picnic && !c.sprite.destroyed && !c.sleeping && (traitPortal(c) || makeWish({ c })), 450);
}

// --- Furniture that critters react to

/** Asleep in bed, or napping on the sofa. */
export const dozing = (c: Critter) => c.sleeping || c.idle?.kind === "nap";

/** Critters in a room (awake) react together. */
export function roomReact(room: number, react: (c: Critter) => void) {
  for (const c of critters) if (c.place.room === room && !dozing(c)) react(c);
}
export const munch = (c: Critter) => {
  c.sprite.react("munch", 900);
  floatHearts(fx, c.sprite.x, c.sprite.y - 30, { scale: 1.5 });
  grantWish(c, "eat");
};

tappable(cake, () => {
  boing(cake);
  let eaters = 0;
  roomReact(roomOf(table), (c) => (eaters++, munch(c)));
  if (eaters) biteCake();
  tone({ freq: 700, slideTo: 1000, duration: 0.12, type: "square", volume: 0.06 });
  bakeryPortal();
});
export let ballBusy = false;
tappable(ball, () => {
  // A critter bouncing the ball lets go of it (back on the floor) so it can roll.
  for (const c of critters) if (c.idle?.kind === "ball") endIdle(c);
  if (ballBusy) return;
  ballBusy = true;
  const y0 = ball.y;
  const x0 = ball.x;
  const it = itemOf(ball);
  const dir = ball.x > rx(it.room, 0.5) ? -1 : 1; // rolls towards the middle of the room
  tone({ freq: 400, slideTo: 700, duration: 0.1, type: "square", volume: 0.06 });
  void tween(
    1100,
    (t) => {
      ball.position.set(x0 + dir * 50 * t, y0 - Math.abs(Math.sin(t * Math.PI * 3)) * 70 * (1 - t * 0.6));
      ball.rotation = dir * t * 6;
    },
    ease.linear,
    ball,
  ).then(() => {
    ballBusy = false;
    // It stays where it rolled to.
    it.fx = (ball.x - roomDesign(it.room).x) / roomDesign(it.room).w;
    saveLayout();
  });
  roomReact(it.room, (c) => {
    c.sprite.react("happy", 600);
    void c.sprite.hop(24);
  });
});

// --- Radio dance party and floating bits

export function danceParty(seconds = 4) {
  if (state.dancing > 0) return;
  state.dancing = seconds;
  for (const c of critters) if (!c.sleeping) grantWish(c, "dance");
  // With the radio off, the party brings its own little tune.
  if (!musicMood()) [659, 784, 880, 784, 659, 523, 587, 659].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.16, type: "square", volume: 0.06 }), i * 250));
}

/** The radio's stations, in tap order. Music plays from the start (after the first touch). */
type Station = "calm" | "march" | "waltz" | "dance" | "off";
const STATIONS: Station[] = ["calm", "march", "waltz", "dance", "off"];
let station: Station = STATIONS.includes(load<Station>(`${GAME_ID}:radio`, "calm")) ? load<Station>(`${GAME_ID}:radio`, "calm") : "calm";
let radioNote = 0;

tappable(radio, () => {
  boing(radio);
  station = STATIONS[(STATIONS.indexOf(station) + 1) % STATIONS.length];
  save(`${GAME_ID}:radio`, station);
  tone({ freq: 1400, duration: 0.03, type: "square", volume: 0.04 }); // click
  if (station === "off") {
    stopMusic();
    state.dancing = 0;
    return;
  }
  tickRadio(0);
  floatSprite(noteTex, radio.x, radio.y - 32 * F, F);
  if (station === "dance") danceParty(8);
});

/** Keeps the music in step with the station and day/night; notes drift up from the radio while it plays. */
export function tickRadio(dt: number) {
  if (station === "off") return;
  playMusic(station === "calm" ? (state.isNight ? "night" : "calm") : station);
  if ((radioNote -= dt) > 0 || state.dancing > 0) return;
  radioNote = station === "dance" ? rand(1, 2) : rand(3, 6);
  floatSprite(noteTex, radio.x + rand(-10, 16), radio.y - 32 * F, F);
}

export let beat = 0;
export function tickDance(dt: number) {
  if (state.dancing <= 0) return;
  state.dancing -= dt;
  beat -= dt;
  if (beat > 0) return;
  beat = 0.5;
  for (const c of critters) {
    if (c.sleeping) continue;
    endIdle(c); // nappers wake up to dance
    c.sprite.react("happy", 450);
    void c.sprite.hop(20);
  }
  floatSprite(noteTex, radio.x + rand(-10, 16), radio.y - 32 * F, F);
}

/** Critters whose birthday it is (the day they hatched or were made) celebrate: sparkles, hearts and a happy chirp. */
export function celebrateBirthdays() {
  const today = new Date();
  critters
    .filter((c) => isBirthday(c.owned.born, today))
    .forEach((c, i) => {
      const s = c.sprite;
      sparkleBurst(fx, s.x, s.y - 10 * C, { count: 8, dist: 60, colors: partyColors, scale: 2.2 });
      floatHearts(fx, s.x, s.y - 24 * C, { count: 3, spread: 18, scale: 1.6 });
      if (dozing(c) || dragging(c)) return;
      setTimeout(() => {
        if (s.destroyed || dozing(c)) return;
        s.react("happy", 900);
        void s.hop(24);
        chirp(c.owned.look, c.owned.name, { happy: true });
      }, i * 700);
    });
}

let birthdayTimer = 2;
let welcomed = false;
/**
 * Back from another game: whoever was made better in Critter Clinic or pampered
 * in Critter Spa hops about happily (and if that was just what they wished
 * for, the wish comes true).
 */
function welcomeBack(news: News[]) {
  const seen = new Set<string>();
  news
    .filter((n) => !seen.has(n.kind + n.critter) && seen.add(n.kind + n.critter))
    .map((n) => ({ kind: n.kind, c: critters.find((k) => k.owned.id === n.critter) }))
    .forEach(({ kind, c }, i) => {
      if (!c) return;
      setTimeout(() => {
        if (c.sprite.destroyed) return;
        const wished = kind === "healed" ? "sick" : "bath";
        if (wish?.c === c && wish.kind === wished) return grantWish(c, wished);
        if (!c.sleeping) c.sprite.react("happy", 1500);
        void c.sprite.hop(30);
        floatHearts(fx, c.sprite.x, c.sprite.y - 40, { count: 5, spread: 24, scale: 2 });
        if (kind === "pampered") sparkleBurst(fx, c.sprite.x, c.sprite.y - 10, { count: 10, dist: 60, colors: [palette.sky, palette.paper, palette.lavender], scale: 2.2 });
        chirp(c.owned.look, c.owned.name, { happy: true });
      }, 800 + i * 600);
    });
}

/**
 * Catch up with the collection when the browser shows this page again from its
 * cache (a back gesture): fresh details (names, pampered, healed) for everyone
 * and newcomers moved in. A critter that left or changed its look needs the
 * house rebuilt, so that reloads the page instead. False if it's reloading.
 */
function catchUp(): boolean {
  const fresh = new Map(getCollection().filter((o) => o && o.look).map((o) => [o.id, o]));
  const look = (o: OwnedCritter) => JSON.stringify(o.look);
  if (critters.some((c) => !fresh.has(c.owned.id) || look(fresh.get(c.owned.id)!) !== look(c.owned))) {
    location.reload();
    return false;
  }
  for (const c of critters) c.owned = fresh.get(c.owned.id)!;
  const known = new Set(critters.map((c) => c.owned.id));
  const newcomers = [...fresh.values()].filter((o) => !known.has(o.id));
  newcomers.forEach(addCritterToHouse);
  if (newcomers.length) savePlaces();
  return true;
}

/** The house comes back into view from the browser's cache: catch up, then welcome the news. */
export function comeBack() {
  if (catchUp()) welcomeBack(takeNews());
}
window.addEventListener("pageshow", (e) => {
  if (e.persisted) comeBack();
});

export let zTimer = 0;
/** Critters breathe and blink; sleepers float z's; freshly pampered ones sparkle for a day; birthdays are celebrated now and then. */
export function tickCritters(dt: number) {
  if (!welcomed) {
    welcomed = true;
    welcomeBack(takeNews());
  }
  if ((birthdayTimer -= dt) <= 0) {
    birthdayTimer = rand(40, 70);
    celebrateBirthdays();
  }
  const now = Date.now();
  for (const c of critters) {
    // A picnic calls everyone out, whatever they were doing.
    if (state.picnic && c.idle) endIdle(c);
    c.sprite.update(dt);
    if (c.owned.pampered && now - c.owned.pampered < 24 * 3600 * 1000 && Math.random() < dt * 0.8) {
      sparkleBurst(fx, c.sprite.x + rand(-30, 30), c.sprite.y + rand(-30, 24), { count: 1, dist: 10, scale: 2 });
    }
  }
  zTimer -= dt;
  if (zTimer <= 0) {
    zTimer = 1.1;
    for (const c of critters) if (dozing(c)) floatSprite(zTex, c.sprite.x + 24, c.sprite.y - 30, F);
  }
}

// --- Friends: critters left side by side snuggle and share hearts.

export const FRIEND_DIST = 52 * C; // about touching

/** The nearest critter sharing the same spot (floor, bed, sofa, tub) in the same room, if close enough. */
export function friendOf(c: Critter): Critter | null {
  let best: Critter | null = null;
  let bestD = FRIEND_DIST;
  for (const o of critters) {
    if (o === c || dragging(o) || o.place.room !== c.place.room || o.place.spot !== c.place.spot) continue;
    const d = Math.hypot(o.sprite.x - c.sprite.x, (o.sprite.y - c.sprite.y) * 1.5);
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return best;
}

export function snuggle(a: Critter, b: Critter) {
  if (dragging(a) || dragging(b)) return;
  const pair = [a, b];
  for (const c of pair) {
    const lean = c.sprite.x < (c === a ? b : a).sprite.x ? 0.14 : -0.14;
    const s = c.sprite;
    void tween(700, (t) => (s.rotation = Math.sin(t * Math.PI) * lean), ease.linear, s).then(() => (s.rotation = 0));
    if (!dozing(c)) c.sprite.react("happy", 900);
  }
  const mx = (a.sprite.x + b.sprite.x) / 2;
  const my = Math.min(a.sprite.y, b.sprite.y) - 30;
  floatHearts(fx, mx, my, { count: 3, spread: 14, scale: 1.6 });
  [784, 988].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.09, type: "sine", volume: 0.07 }), i * 110));
}

/** Now and then, a pair of friends snuggles on its own. */
export let snuggleTimer = rand(20, 35);
export function tickFriends(dt: number) {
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

/** In the bed or on the sofa while a kid carries it around. */
export const riding = (c: Critter) =>
  !!carried && ((carried.sprite === bed && c.place.spot === "bed") || (carried.sprite === sofa && c.place.spot === "sofa"));

/** Not being handled, asleep, wishing or already busy. */
export const isFree = (c: Critter) =>
  !dragging(c) && !riding(c) && !c.sleeping && !c.walk && !c.playing && !c.idle && wish?.c !== c && (c.place.spot === "floor" || c.place.spot === "yard");

export function strollTarget(c: Critter): { to: Place; buddy: Critter | null } {
  const p = c.place;
  const sameArea = critters.filter((o) => o !== c && o.place.room === p.room && (o.place.spot === "floor" || o.place.spot === "yard"));
  const roll = Math.random();
  // Say hi: stand next to someone in the same room or yard.
  if (sameArea.length && roll < 0.35) {
    const buddy = sameArea[Math.floor(Math.random() * sameArea.length)];
    const side = buddy.sprite.x > c.sprite.x ? -1 : 1;
    const x = buddy.sprite.x + side * C * 30;
    if (p.room === YARD) return { to: yardPlace(x, buddy.sprite.y + CENTER_ABOVE_FEET), buddy };
    return { to: { room: p.room, fx: fxAt(p.room, x), spot: "floor" }, buddy };
  }
  if (p.room === YARD) {
    // Back inside, through the nearest ground-floor room, or a little walk on the lawn.
    const left = c.sprite.x < HOUSE_X + (HOUSE_R - HOUSE_X) / 2;
    if (roll < 0.6) {
      const room = left ? 4 : 5;
      return { to: { room, fx: clampFx(room, left ? 0.15 : 0.85), spot: "floor" }, buddy: null };
    }
    const feet = c.sprite.y + CENTER_ABOVE_FEET;
    const to = randomLawn(c.sprite.x - 140, c.sprite.x + 140, feet - 80, feet + 80);
    return { to: freeYardPlace(c, to.x, to.y), buddy: null };
  }
  // Ground floor: sometimes out into the yard on that side.
  if ((p.room === 4 || p.room === 5) && roll < 0.55) {
    const to = lawnOnSide(p.room === 4);
    return { to: freeYardPlace(c, to.x, to.y), buddy: null };
  }
  // Next door on the same floor (rooms come in left/right pairs).
  if (roll < 0.7) {
    const room = p.room ^ 1;
    return { to: { room, fx: clampFx(room, rand(0.2, 0.8)), spot: "floor" }, buddy: null };
  }
  return { to: { room: p.room, fx: clampFx(p.room, p.fx + rand(-0.35, 0.35)), spot: "floor" }, buddy: null };
}

export function startStroll(c: Critter) {
  const { to, buddy } = strollTarget(c);
  const [x, y] = targetPos(to);
  const from = { x: c.sprite.x, y: c.sprite.y };
  const dist = Math.hypot(x - from.x, y - from.y);
  if (dist < 20) return;
  c.walk = { to, from, dest: { x, y }, t: 0, dur: dist / 70, buddy };
  c.sprite.react("happy", 500);
}

/** Picked up mid-stroll: it stays where it is now (snapped onto that room's floor or the lawn). */
export function stopStroll(c: Critter) {
  if (!c.walk) return;
  const x = c.sprite.x;
  c.walk = null;
  const feet = c.sprite.y + CENTER_ABOVE_FEET;
  if (x < HOUSE_X || x > HOUSE_R || feet > GROUND_Y + 10) c.place = yardPlace(x, feet);
  else {
    const room = roomAt({ x, y: c.sprite.y });
    c.place = { room, fx: fxAt(room, x), spot: "floor" };
  }
  savePlaces();
  const [tx, ty] = targetPos(c.place);
  c.sprite.position.set(tx, ty);
  c.sprite.zIndex = ty;
}

export let wanderTimer = rand(8, 14);
export function tickWander(dt: number) {
  for (const c of critters) {
    const w = c.walk;
    // Riders go where the carried furniture takes them.
    if (!w || riding(c)) continue;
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
    if (w.idle) beginIdle(c, w.idle);
    else if (buddy && !buddy.walk && !dragging(buddy) && Math.hypot(buddy.sprite.x - s.x, buddy.sprite.y - s.y) < C * 60) snuggle(c, buddy);
    else s.calm();
  }
  tickIdle(dt);
  wanderTimer -= dt;
  if (wanderTimer > 0) return;
  wanderTimer = rand(12, 25);
  const free = critters.filter(isFree);
  if (free.length) startStroll(free[Math.floor(Math.random() * free.length)]);
}

// --- Idle activities: now and then an awake critter with nothing to do plays
// at the furniture in its room: bounces the playroom ball, naps on the sofa or
// admires itself in the bedroom mirror. Only places it's left in are saved (a
// floor spot or the sofa, where it's restored awake), never the activity.
// At night only naps, and those last until morning.

export type IdleKind = "ball" | "nap" | "mirror";
export interface Idle {
  kind: IdleKind;
  t: number;
  dur: number;
  /** Beats done so far (bounces, sparkles). */
  step: number;
}

/** Awake and not busy, wherever it sits. */
const idleReady = (c: Critter) => !dragging(c) && !riding(c) && !c.sleeping && !c.walk && !c.playing && !c.idle && wish?.c !== c;

/** Feet of the ball at rest (its taps roll it sideways but always land it here). */
const ballY = () => FLOOR(roomOf(ball));
/** Where the mirror's glass is, in the world (the vanity is anchored at its bottom centre). */
const mirrorGlass = (): XY => ({ x: vanity.x, y: vanity.y - 32 * F });

/** A free seat on the sofa, if any (it fits two). */
function sofaSeat(c: Critter): number | null {
  const seats = [sofa.x - sofa.width * 0.22, sofa.x + sofa.width * 0.22];
  const free = seats.filter((x) => critters.every((o) => o === c || o.place.spot !== "sofa" || Math.abs(o.sprite.x - x) > C * 20));
  if (!free.length) return null;
  return free.reduce((a, x) => (Math.abs(x - c.sprite.x) < Math.abs(a - c.sprite.x) ? x : a));
}

/** Where a critter goes to do it, or null if it can't from where it is. */
function idleSpot(c: Critter, kind: IdleKind): Place | null {
  const p = c.place;
  // Not while the furniture for it is being carried around.
  if (carried?.sprite === { ball, nap: sofa, mirror: vanity }[kind]) return null;
  if (kind === "nap") {
    if (p.spot === "sofa") return p;
    const room = roomOf(sofa);
    if (p.room !== room || p.spot !== "floor") return null;
    const x = sofaSeat(c);
    return x === null ? null : { room, fx: fxAt(room, x, "sofa"), spot: "sofa" };
  }
  if (p.spot !== "floor" || state.isNight) return null;
  if (kind === "ball") {
    const room = roomOf(ball);
    if (p.room !== room || ballBusy || critters.some((o) => o.idle?.kind === "ball" || o.walk?.idle === "ball")) return null;
    const r = roomDesign(room);
    let x = ball.x + (c.sprite.x < ball.x ? -1 : 1) * C * 30;
    // Not into the wall: the other side of the ball, then.
    if (x < r.x + C * 26 || x > r.x + r.w - C * 26) x = 2 * ball.x - x;
    return { room, fx: fxAt(room, x), spot: "floor" };
  }
  const room = roomOf(vanity);
  if (p.room !== room || critters.some((o) => o.idle?.kind === "mirror" || o.walk?.idle === "mirror")) return null;
  return { room, fx: fxAt(room, beside(vanity, 0.9)), spot: "floor" };
}

/** Send a critter off to do something at the furniture: a short hop over, then the activity. */
export function startIdle(c: Critter, kind: IdleKind): boolean {
  if (!idleReady(c) || state.picnic) return false;
  const to = idleSpot(c, kind);
  if (!to) return false;
  const [x, y] = targetPos(to);
  const from = { x: c.sprite.x, y: c.sprite.y };
  const dist = Math.hypot(x - from.x, y - from.y);
  if (dist < 6) {
    c.place = to;
    beginIdle(c, kind);
  } else c.walk = { to, from, dest: { x, y }, t: 0, dur: Math.max(0.4, dist / 70), buddy: null, idle: kind };
  return true;
}

/** Arrived: start the activity (unless things changed on the way). */
export function beginIdle(c: Critter, kind: IdleKind) {
  const s = c.sprite;
  if (!idleReady(c) || state.picnic || (kind !== "nap" && state.isNight) || (kind === "ball" && ballBusy)) {
    s.calm();
    return;
  }
  c.idle = { kind, t: 0, step: 0, dur: kind === "ball" ? 3 : kind === "mirror" ? 3.2 : rand(8, 14) };
  if (kind === "nap") {
    s.react("blink", 0);
    tone({ freq: 392, slideTo: 262, duration: 0.5, type: "sine", volume: 0.04 }); // a sleepy sigh
  } else if (kind === "mirror") {
    s.lookToward(Math.sign(vanity.x - s.x) || 1, c.idle.dur);
    s.react("happy", c.idle.dur * 1000);
  } else {
    s.lookToward(Math.sign(ball.x - s.x), c.idle.dur);
    s.react("happy", c.idle.dur * 1000);
  }
}

/** Stop it (done, picked up, tapped, called away): the ball drops back, a napper opens its eyes. */
export function endIdle(c: Critter) {
  const it = c.idle;
  if (!it) return;
  c.idle = null;
  if (it.kind === "ball") ball.y = ballY();
  if (!c.sleeping) c.sprite.calm();
}

const BOUNCE = 0.75; // seconds per bounce

function tickIdleOne(c: Critter, dt: number) {
  const it = c.idle!;
  const s = c.sprite;
  it.t += dt;
  if (it.kind === "ball") {
    // The critter hops and the ball bounces up beside it, again and again.
    const n = Math.floor(it.t / BOUNCE);
    if (n >= it.step && it.t < it.dur) {
      it.step = n + 1;
      void s.hop(16);
      tone({ freq: 330 + n * 50, duration: 0.06, type: "triangle", volume: 0.05 });
    }
    const k = (it.t % BOUNCE) / BOUNCE;
    ball.y = ballY() - Math.sin(k * Math.PI) * 26 * F;
    ball.rotation += dt * 4 * Math.sign(ball.x - s.x || 1);
  } else if (it.kind === "mirror") {
    // Peeks into the mirror: a twinkle on the glass, a happy wiggle and hearts.
    const g = mirrorGlass();
    if (it.step === 0 && it.t > 0.5) {
      it.step = 1;
      sparkleBurst(fx, g.x, g.y, { count: 4, dist: 26, colors: [0xffffff, palette.lemon], scale: 1.6 });
      tone({ freq: 1175, duration: 0.07, type: "sine", volume: 0.05 });
    } else if (it.step === 1 && it.t > 1.4) {
      it.step = 2;
      void s.hop(12);
      floatHearts(fx, s.x + 10, s.y - 30, { count: 2, spread: 14, scale: 1.5 });
      [784, 988].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.08, type: "sine", volume: 0.05 }), i * 110));
    } else if (it.step === 2 && it.t > 2.4) {
      it.step = 3;
      sparkleBurst(fx, g.x, g.y, { count: 4, dist: 26, colors: [palette.pink, 0xffffff], scale: 1.6 });
    }
  }
  // At night a napper dozes on until the sun comes up (or a tap or the radio wakes it).
  if (it.kind === "nap" && state.isNight) it.t = Math.min(it.t, it.dur - 0.5);
  if (it.t < it.dur) return;
  endIdle(c);
  if (it.kind === "nap") {
    // Wakes with a stretch and a little hop.
    void tween(700, (t) => s.scale.set(1 - Math.sin(t * Math.PI) * 0.04, 1 + Math.sin(t * Math.PI) * 0.08), ease.linear, s).then(() => {
      s.scale.set(1);
      if (!c.idle && !c.sleeping && !dragging(c)) void s.hop(14);
    });
    s.react("happy", 800);
  } else if (it.kind === "ball") floatHearts(fx, s.x, s.y - 30, { count: 1, scale: 1.5 });
}

export let idleTimer = rand(15, 25);
/** Runs the activities going on, and now and then starts one. */
export function tickIdle(dt: number) {
  for (const c of critters) {
    if (!c.idle) continue;
    // Ball and mirror stop when night falls; nappers sleep on.
    if (c.idle.kind !== "nap" && state.isNight) endIdle(c);
    else tickIdleOne(c, dt);
  }
  if ((idleTimer -= dt) > 0) return;
  idleTimer = rand(18, 32);
  const options: [Critter, IdleKind][] = [];
  for (const c of critters.filter(idleReady)) for (const k of ["ball", "nap", "mirror"] as const) if (idleSpot(c, k)) options.push([c, k]);
  if (options.length) startIdle(...options[Math.floor(Math.random() * options.length)]);
}

// --- Watching: touch the screen and nearby critters lean to look at your finger.

const WATCH_X = 380; // how far to the side a critter notices a touch (world units)
const WATCH_Y = 200; // ...and above or below (about one floor)

export function watchTouch(p: XY) {
  for (const c of critters) {
    if (dozing(c) || dragging(c)) continue;
    const dx = p.x - c.sprite.x;
    const dy = p.y - c.sprite.y;
    // The touched critter itself gets the tap; far-away ones don't notice.
    if (Math.hypot(dx, dy) < 30 * C || Math.abs(dx) > WATCH_X || Math.abs(dy) > WATCH_Y) continue;
    c.sprite.lookToward(Math.sign(dx) * Math.min(1, 0.4 + Math.abs(dx) / 200));
  }
}

game.app.canvas.addEventListener("pointerdown", (e) => {
  const g = new Point();
  game.app.renderer.events.mapPositionToPoint(g, e.clientX, e.clientY);
  watchTouch(toWorld(game.root.toLocal(g)));
});
