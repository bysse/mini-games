import { Point, Rectangle, Sprite } from "pixi.js";
import type { OwnedCritter } from "@shared/collection";
import { CritterSprite } from "@shared/critter-sprite";
import { draggable } from "@shared/drag";
import { floatHearts, sparkleBurst } from "@shared/effects";
import { rand } from "@shared/random";
import { tone } from "@shared/sound";
import { chirp } from "@shared/voice";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { toast } from "@shared/ui";
import { TUB_W } from "../critter-spa/art";
import { C, F, HOUSE_X, roomDesign, SLIDE_END, SLIDE_TOP } from "./art";
import { GAME_ID, GROUND_Y, HOUSE_R, LAWN, ROOM_COUNT, SNOWMAN_X, boing, critterLayer, critters, dragging, floatSprite, fx, game, inBox, noteTex, roomAt, rx, state, tappable, text, toRoot, toWorld, ui, winter, zTex } from "./scene";
import type { XY } from "./scene";
import { BED_STAND, S, SOFA_STAND, TUB_SCALE, TUB_X, ball, bed, cake, fridge, fridgeClosed, fridgeOpen, gate, patch, radio, slide, sofa, stove, table, toyBox, tubBack, tubFront, tubTop, vanity } from "./furniture";
import { cafePortal, gardenPortal, gatePortal, hidePortal, mirrorPortal, spaPortal, toyPortal } from "./portals";
import { grantWish, makeWish, showWishPlace, wish } from "./wishes";

// --- Critters

export type Spot = "floor" | "bed" | "sofa" | "tub" | "yard";
export interface Place {
  /** A room, or YARD for the lawn beside the house. */
  room: number;
  /** Position across the room, 0 (left) to 1 (right); survives layout changes. In the yard, the world x. */
  fx: number;
  spot: Spot;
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
}
export interface Walk {
  to: Place;
  from: XY;
  dest: XY;
  t: number;
  dur: number;
  /** Someone to say hi to on arrival. */
  buddy: Critter | null;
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

/** The lawn beside the house, left and right of it. */
export const YARD = -1;
export const YARD_FEET = GROUND_Y + 34;
/** Keep yard critters on the visible lawn and out of the house's footprint. */
export function yardX(x: number): number {
  const edge = C * 22;
  x = Math.max(HOUSE_X - LAWN + edge, Math.min(HOUSE_R + LAWN - edge, x));
  if (x > HOUSE_X - edge && x < HOUSE_R + edge) x = x - HOUSE_X < HOUSE_R - x ? HOUSE_X - edge : HOUSE_R + edge;
  return x;
}

/** The nearest yard spot to x that isn't on top of another critter out there. */
export function freeYardX(c: Critter, x: number): number {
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

export const margin = (room: number) => (C * 26) / roomDesign(room).w;
/** The tub front hides anyone standing behind it, so the bathroom floor there is off-limits. */
export const tubSpan = () => {
  const r = roomDesign(5);
  const half = (TUB_W * TUB_SCALE) / 2 + C * 14;
  return [(TUB_X - half - r.x) / r.w, (TUB_X + half - r.x) / r.w] as const;
};
export function clampFx(room: number, f: number, spot: Spot = "floor"): number {
  if (room === YARD) return yardX(f);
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
  if (p.spot === "bed") return BED_STAND;
  if (p.spot === "sofa") return SOFA_STAND;
  if (p.spot === "tub") return tubTop + 6 * C; // sits high enough that eyes and mouth clear the foam
  if (p.spot === "yard") return YARD_FEET;
  return S[p.room];
}

export const targetPos = (p: Place): [number, number] => [p.room === YARD ? p.fx : rx(p.room, p.fx), feetY(p) - CENTER_ABOVE_FEET];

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


export function drop(c: Critter, p: XY) {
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

export function tapCritter(c: Critter) {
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
  if (!state.picnic && wish?.c === c) return showWishPlace(wish.kind);
  const at = toRoot(c.sprite.x, c.sprite.y - 30 * C);
  void toast(ui, text.hi(c.owned.name.toUpperCase()), at.x, at.y - 40, { color: palette.lemon, ms: 500, fontSize: 40 });
  // ...then it shows what it wishes for.
  if (!state.picnic) setTimeout(() => !state.picnic && !c.sprite.destroyed && !c.sleeping && makeWish({ c }), 450);
}

// --- Furniture that critters react to

/** Critters in a room (awake) react together. */
export function roomReact(room: number, react: (c: Critter) => void) {
  for (const c of critters) if (c.place.room === room && !c.sleeping) react(c);
}
export const munch = (c: Critter) => {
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

export let ballBusy = false;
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

// --- Radio dance party and floating bits

export function danceParty() {
  if (state.dancing > 0) return;
  state.dancing = 4;
  for (const c of critters) if (!c.sleeping) grantWish(c, "dance");
  [659, 784, 880, 784, 659, 523, 587, 659].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.16, type: "square", volume: 0.06 }), i * 250));
}
tappable(radio, () => {
  boing(radio);
  danceParty();
});

export let beat = 0;
export function tickDance(dt: number) {
  if (state.dancing <= 0) return;
  state.dancing -= dt;
  beat -= dt;
  if (beat > 0) return;
  beat = 0.5;
  for (const c of critters) {
    if (c.sleeping) continue;
    c.sprite.react("happy", 450);
    void c.sprite.hop(20);
  }
  floatSprite(noteTex, radio.x + rand(-10, 16), radio.y - 32 * F, F);
}

export let zTimer = 0;
/** Critters breathe and blink; sleepers float z's; freshly pampered ones sparkle for a day. */
export function tickCritters(dt: number) {
  const now = Date.now();
  for (const c of critters) {
    c.sprite.update(dt);
    if (c.owned.pampered && now - c.owned.pampered < 24 * 3600 * 1000 && Math.random() < dt * 0.8) {
      sparkleBurst(fx, c.sprite.x + rand(-30, 30), c.sprite.y + rand(-30, 24), { count: 1, dist: 10, scale: 2 });
    }
  }
  zTimer -= dt;
  if (zTimer <= 0) {
    zTimer = 1.1;
    for (const c of critters) if (c.sleeping) floatSprite(zTex, c.sprite.x + 24, c.sprite.y - 30, F * 0.9);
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
    const d = Math.abs(o.sprite.x - c.sprite.x);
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
    if (!c.sleeping) c.sprite.react("happy", 900);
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

/** Not being handled, asleep, wishing or already busy. */
export const isFree = (c: Critter) =>
  !dragging(c) && !c.sleeping && !c.walk && !c.playing && wish?.c !== c && (c.place.spot === "floor" || c.place.spot === "yard");

export function strollTarget(c: Critter): { to: Place; buddy: Critter | null } {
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

export let wanderTimer = rand(8, 14);
export function tickWander(dt: number) {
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

// --- Watching: touch the screen and nearby critters lean to look at your finger.

const WATCH_X = 380; // how far to the side a critter notices a touch (world units)
const WATCH_Y = 200; // ...and above or below (about one floor)

export function watchTouch(p: XY) {
  for (const c of critters) {
    if (c.sleeping || dragging(c)) continue;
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
