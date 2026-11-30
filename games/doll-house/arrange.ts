import type { Container, Point } from "pixi.js";
import { draggable } from "@shared/drag";
import { sparkleBurst } from "@shared/effects";
import { tone } from "@shared/sound";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { F, roomDesign } from "./art";
import { ROOM_COUNT, boing, critters, dragging, furnBack, fx, game, longPressed, rx, state, toWorld } from "./scene";
import type { XY } from "./scene";
import { drawLighting, halfW, items, lamps, layerSmall, moveItemTo, mountY, saveLayout, setCarried, setItem, spotFor, type Item } from "./furniture";
import { ballBusy, endIdle, fxAt, savePlaces, stopStroll, targetPos, type Critter, type IdleKind, type Spot } from "./critters";
import { hidePortal } from "./portals";

/**
 * Rearranging: hold a movable piece of furniture until it wiggles, then drag
 * it anywhere in the house. Let go and it settles on the floor (or ceiling, or
 * wall) of the room under it, nudged a little if it almost fits; with no space
 * there it springs back. A big piece dropped onto another big one swaps places
 * with it; small pieces just stand in front of big ones. Critters in the bed or
 * on the sofa ride along. A short tap still does the furniture's usual thing.
 */

const HOLD_MS = 450;
/** How far (screen-sized units) a finger may wander while holding before it no longer counts. */
const SLOP = 14;
/** Carried things float a little above where they'd stand. */
const LIFT = 10;

/** Who rides along on what, and what they might be doing there. */
const SEATS: Record<string, Spot> = { bed: "bed", sofa: "sofa" };
const ACTIVITY: Record<string, IdleKind> = { ball: "ball", vanity: "mirror", sofa: "nap" };

interface Carry {
  it: Item;
  /** Finger offset from the item's anchor (set on the first move). */
  grab: XY | null;
  from: { room: number; fx: number };
  riders: { c: Critter; dx: number; dy: number }[];
  rotation: number;
  t: number;
  settling: boolean;
}
let carry: Carry | null = null;

/** The middle of an item's art if its anchor were at (x, y). */
function middle(it: Item, x: number, y: number): XY {
  const s = it.sprite;
  return { x, y: y - s.texture.height * F * (s.anchor.y - 0.5) };
}
function roomUnder(p: XY): number | null {
  for (let i = 0; i < ROOM_COUNT; i++) {
    const r = roomDesign(i);
    if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return i;
  }
  return null;
}

type Riders = { c: Critter; dx: number; dy: number }[];

/** Whatever critters were about to do at an item stops (nappers on the sofa doze on); who's in the bed or on the sofa rides along. */
function disturb(it: Item): Riders {
  const kind = ACTIVITY[it.id];
  for (const c of critters) {
    if (kind && c.walk?.idle === kind) stopStroll(c);
    if (kind && kind !== "nap" && c.idle?.kind === kind) endIdle(c);
  }
  const seat = SEATS[it.id];
  return seat
    ? critters.filter((c) => c.place.spot === seat && !dragging(c)).map((c) => ({ c, dx: c.sprite.x - it.sprite.x, dy: c.sprite.y - it.sprite.y }))
    : [];
}

/** On top of the other furniture (what stands on it stays on top of it). */
function raise(it: Item) {
  furnBack.addChild(it.sprite);
  for (const e of it.extras) if (e.s.parent === furnBack) furnBack.addChild(e.s);
}

function lift(it: Item, s: Container) {
  if (carry || state.picnic || (it.id === "ball" && ballBusy)) return;
  longPressed.add(s);
  hidePortal();
  const riders = disturb(it);
  carry = { it, grab: null, from: { room: it.room, fx: it.fx }, riders, rotation: it.sprite.rotation, t: 0, settling: false };
  setCarried(it);
  raise(it);
  moveTo(it.sprite.x, it.sprite.y - LIFT);
  tone({ freq: 330, slideTo: 660, duration: 0.12, type: "triangle", volume: 0.07 });
}

/** Move an item (and its riders) so its anchor is at (x, y). */
function moveWith(it: Item, riders: Riders, x: number, y: number) {
  moveItemTo(it, x, y);
  for (const r of riders) if (!dragging(r.c)) r.c.sprite.position.set(x + r.dx, y + r.dy);
  if (lamps.some((l) => l.item === it)) drawLighting();
}
/** Move the carried item (and its riders) so its anchor is at (x, y). */
function moveTo(x: number, y: number) {
  if (carry) moveWith(carry.it, carry.riders, x, y);
}

/** Put an item down for good; its riders sit where they rode. */
function settle(it: Item, riders: Riders, room: number, fx: number) {
  setItem(it, room, fx);
  for (const { c, dx } of riders) {
    if (dragging(c) || c.place.spot !== SEATS[it.id]) continue;
    c.place = { room, fx: fxAt(room, it.sprite.x + dx, c.place.spot), spot: c.place.spot };
    const [cx, cy] = targetPos(c.place);
    c.sprite.position.set(cx, cy);
    c.sprite.zIndex = cy;
  }
}

const fxIn = (room: number, x: number) => (x - roomDesign(room).x) / roomDesign(room).w;

/**
 * A big piece dropped onto another big piece swaps places with it, if each
 * fits where the other stood (nudged a little is fine). Where each goes, or null.
 */
function swapFor(it: Item, from: { room: number; fx: number }, room: number, x: number, finger: number) {
  if (!it.big) return null;
  // Onto: let go over it, or with the carried piece's middle over it.
  const over = (o: Item, at: number) => Math.abs(o.sprite.x - at) < halfW(o) * 0.8;
  const hit = items
    .filter((o) => o !== it && o.big && o.room === room && (over(o, finger) || over(o, x)))
    .sort((a, b) => Math.abs(a.sprite.x - finger) - Math.abs(b.sprite.x - finger))[0];
  if (!hit) return null;
  const a = spotFor(it, room, hit.sprite.x, [hit]);
  if (a === null) return null;
  const mine = from.room === room ? [{ l: a - halfW(it), r: a + halfW(it) }] : [];
  const b = spotFor(hit, from.room, rx(from.room, from.fx), [it], mine);
  if (b === null) return null;
  return { a: { room, fx: fxIn(room, a) }, other: hit, b: { room: from.room, fx: fxIn(from.room, b) } };
}

function letGo() {
  const k = carry;
  if (!k || k.settling) return;
  k.settling = true;
  const { it } = k;
  const s = it.sprite;
  s.rotation = k.rotation;
  const x0 = s.x;
  const y0 = s.y;
  const room = roomUnder(middle(it, x0, y0 + LIFT));
  const swap = room === null ? null : swapFor(it, k.from, room, x0, x0 - (k.grab?.x ?? 0));
  const x = swap || room === null ? null : spotFor(it, room, x0);
  const to = swap ? swap.a : room !== null && x !== null ? { room, fx: fxIn(room, x) } : null;
  const ok = to !== null;
  const dest = to ?? k.from;
  const tx = rx(dest.room, dest.fx);
  const ty = mountY(it.mount, dest.room);
  if (!ok) tone({ freq: 440, slideTo: 220, duration: 0.18, type: "triangle", volume: 0.06 });
  const moves = [
    tween(swap ? 260 : ok ? 160 : 320, (t) => moveTo(x0 + (tx - x0) * t, y0 + (ty - y0) * t - (ok ? 0 : Math.sin(t * Math.PI) * 30)), ok ? ease.inQuad : ease.outQuad, s),
  ];
  let other: { it: Item; riders: Riders } | null = null;
  if (swap) {
    // The other piece hops over to where this one stood, just behind it.
    const o = swap.other;
    const riders = disturb(o);
    other = { it: o, riders };
    raise(o);
    raise(it);
    const ox = o.sprite.x;
    const oy = o.sprite.y;
    const bx = rx(swap.b.room, swap.b.fx);
    const by = mountY(o.mount, swap.b.room);
    moves.push(tween(420, (t) => moveWith(o, riders, ox + (bx - ox) * t, oy + (by - oy) * t - Math.sin(t * Math.PI) * 36), ease.outQuad, o.sprite));
    tone({ freq: 520, slideTo: 780, duration: 0.14, type: "triangle", volume: 0.06 });
  }
  void Promise.all(moves).then(() => {
    settle(it, k.riders, dest.room, dest.fx);
    if (swap && other) settle(other.it, other.riders, swap.b.room, swap.b.fx);
    carry = null;
    setCarried(null);
    layerSmall();
    if (ok) {
      saveLayout();
      savePlaces();
      for (const m of other ? [it, other.it] : [it]) {
        boing(m.sprite);
        if (m.mount === "floor") sparkleBurst(fx, m.sprite.x, m.sprite.y - 4, { count: 5, dist: 30, colors: [palette.paper, palette.lemon], scale: 1.8 });
      }
      tone({ freq: 180, slideTo: 120, duration: 0.08, type: "sine", volume: 0.12 });
    }
    drawLighting();
  });
}

/** Long-press on these to pick the item up (the cake picks up the table it's on). */
function holdToMove(it: Item, s: Container) {
  let timer = 0;
  let moved = 0;
  draggable(game, s, {
    onStart() {
      // A new touch: whatever the last long press did is over.
      longPressed.delete(s);
      if (carry || state.picnic) return false;
      moved = 0;
      timer = window.setTimeout(() => lift(it, s), HOLD_MS);
    },
    onMove(p: Point, d: Point) {
      if (carry?.it === it && !carry.settling) {
        const w = toWorld(p);
        carry.grab ??= { x: it.sprite.x - w.x, y: it.sprite.y - w.y };
        moveTo(w.x + carry.grab.x, w.y + carry.grab.y);
        return;
      }
      moved += Math.hypot(d.x, d.y);
      if (moved > SLOP) clearTimeout(timer);
    },
    onEnd() {
      clearTimeout(timer);
      if (carry?.it === it) letGo();
    },
  });
  s.cursor = "pointer";
}

for (const it of items) {
  holdToMove(it, it.sprite);
  for (const e of it.extras) if (e.s.eventMode === "static") holdToMove(it, e.s);
}

/** The carried item wiggles in the hand. */
export function tickArrange(dt: number) {
  if (!carry || carry.settling) return;
  carry.t += dt;
  carry.it.sprite.rotation = carry.rotation + Math.sin(carry.t * 26) * 0.06;
}
