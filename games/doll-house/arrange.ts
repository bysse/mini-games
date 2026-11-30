import type { Container, Point } from "pixi.js";
import { draggable } from "@shared/drag";
import { sparkleBurst } from "@shared/effects";
import { tone } from "@shared/sound";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { F, roomDesign } from "./art";
import { ROOM_COUNT, boing, critters, dragging, furnBack, fx, game, longPressed, state, toWorld } from "./scene";
import type { XY } from "./scene";
import { drawLighting, items, lamps, moveItemTo, mountY, obstacles, saveLayout, setItem, type Item } from "./furniture";
import { ballBusy, endIdle, fxAt, savePlaces, stopStroll, targetPos, type Critter, type IdleKind, type Spot } from "./critters";
import { hidePortal } from "./portals";

/**
 * Rearranging: hold a movable piece of furniture until it wiggles, then drag
 * it anywhere in the house. Let go and it settles on the floor (or ceiling, or
 * wall) of the room under it, nudged a little if it almost fits; with no space
 * there it springs back. Critters in the bed or on the sofa ride along. A short
 * tap still does the furniture's usual thing.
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

const halfW = (it: Item) => (it.sprite.texture.width * F) / 2;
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

/**
 * Where in a room an item can go near x: inside the walls and not on top of
 * other furniture at its height (a little overlap is fine). Null if there's no
 * space close by.
 */
export function spotFor(it: Item, room: number, x: number): number | null {
  const r = roomDesign(room);
  const hw = halfW(it);
  const lo = r.x + hw + 2;
  const hi = r.x + r.w - hw - 2;
  if (lo > hi) return null;
  const low = it.mount === "floor";
  const others = items
    .filter((o) => o !== it && o.room === room && (o.mount === "floor") === low)
    .map((o) => ({ l: o.sprite.x - halfW(o), r: o.sprite.x + halfW(o) }));
  if (low) others.push(...obstacles.filter((o) => o.room === room));
  const fits = (cx: number) =>
    others.every((o) => {
      const inset = (o.r - o.l) * 0.12;
      return cx + hw * 0.88 <= o.l + inset || cx - hw * 0.88 >= o.r - inset;
    });
  for (let d = 0; d <= hw; d += 4) {
    for (const cx of [x - d, x + d]) {
      const c = Math.max(lo, Math.min(hi, cx));
      if (fits(c)) return c;
    }
  }
  return null;
}

function lift(it: Item, s: Container) {
  if (carry || state.picnic || (it.id === "ball" && ballBusy)) return;
  longPressed.add(s);
  hidePortal();
  // Whatever critters were about to do at it stops; nappers on the sofa doze on.
  const kind = ACTIVITY[it.id];
  for (const c of critters) {
    if (kind && c.walk?.idle === kind) stopStroll(c);
    if (kind && kind !== "nap" && c.idle?.kind === kind) endIdle(c);
  }
  const seat = SEATS[it.id];
  const riders = seat
    ? critters.filter((c) => c.place.spot === seat && !dragging(c)).map((c) => ({ c, dx: c.sprite.x - it.sprite.x, dy: c.sprite.y - it.sprite.y }))
    : [];
  carry = { it, grab: null, from: { room: it.room, fx: it.fx }, riders, rotation: it.sprite.rotation, t: 0, settling: false };
  // On top of the other furniture while carried (what stands on it stays on top of it).
  furnBack.addChild(it.sprite);
  for (const e of it.extras) if (e.s.parent === furnBack) furnBack.addChild(e.s);
  moveTo(it.sprite.x, it.sprite.y - LIFT);
  tone({ freq: 330, slideTo: 660, duration: 0.12, type: "triangle", volume: 0.07 });
}

/** Move the carried item (and its riders) so its anchor is at (x, y). */
function moveTo(x: number, y: number) {
  if (!carry) return;
  moveItemTo(carry.it, x, y);
  for (const r of carry.riders) if (!dragging(r.c)) r.c.sprite.position.set(x + r.dx, y + r.dy);
  if (lamps.some((l) => l.item === carry!.it)) drawLighting();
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
  const x = room === null ? null : spotFor(it, room, x0);
  const ok = room !== null && x !== null;
  const to = ok ? { room, fx: (x - roomDesign(room).x) / roomDesign(room).w } : k.from;
  const tx = roomDesign(to.room).x + roomDesign(to.room).w * to.fx;
  const ty = mountY(it.mount, to.room);
  if (!ok) tone({ freq: 440, slideTo: 220, duration: 0.18, type: "triangle", volume: 0.06 });
  void tween(ok ? 160 : 320, (t) => moveTo(x0 + (tx - x0) * t, y0 + (ty - y0) * t - (ok ? 0 : Math.sin(t * Math.PI) * 30)), ok ? ease.inQuad : ease.outQuad, s).then(() => {
    setItem(it, to.room, to.fx);
    for (const { c, dx } of k.riders) {
      if (dragging(c) || c.place.spot !== SEATS[it.id]) continue;
      c.place = { room: to.room, fx: fxAt(to.room, tx + dx, c.place.spot), spot: c.place.spot };
      const [cx, cy] = targetPos(c.place);
      c.sprite.position.set(cx, cy);
      c.sprite.zIndex = cy;
    }
    carry = null;
    if (ok) {
      saveLayout();
      savePlaces();
      boing(s);
      tone({ freq: 180, slideTo: 120, duration: 0.08, type: "sine", volume: 0.12 });
      if (it.mount === "floor") sparkleBurst(fx, tx, ty - 4, { count: 5, dist: 30, colors: [palette.paper, palette.lemon], scale: 1.8 });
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
