import { Container, Sprite, Texture } from "pixi.js";
import { floatHearts, sparkleBurst } from "@shared/effects";
import { gameHref } from "@shared/nav";
import { tone } from "@shared/sound";
import { chirp } from "@shared/voice";
import { ease, tween } from "@shared/tween";
import { drawPackIcon } from "../pack-and-go/art";
import { drawClinicIcon } from "../critter-clinic/art";
import { tableCakeIcon } from "@shared/table-cake";
import { vacationCandidates, vacationWeight, wantsVacations } from "@shared/vacation";
import { C, drawCake, drawThought, drawWishIcon, THOUGHT_CENTER } from "./art";
import { boing, critters, dragging, fx, state, tex } from "./scene";
import { bed, cake, radio, roomOf, slide, table, tubFront } from "./furniture";
import { from, showPortal } from "./portals";
import { showTripPicker } from "./trip";
import { zoomTo } from "./zoom";
import type { Critter } from "./critters";

// --- Wishes: every little while a critter dreams of something (a bath, a nap,
// cake, the slide, music, a trip, feeling poorly). Tapping the bubble shows
// where; doing it makes the critter extra happy. Wishes fade quietly if nobody
// notices: never sad, never a chore.
//
// Each kind of wish is one entry in `wishKinds`: its bubble icon, how likely a
// critter is to dream of it, and how it comes true (a thing in the house to
// use, or a button to another game). A new wish is one more entry there, plus
// a grantWish(c, kind) call wherever it gets done.

/** How a wish comes true. */
type WishGrant =
  /** Use a piece of furniture: the room is wherever that thing is now. */
  | { room: () => number; thing: () => Sprite }
  /**
   * Play another game: a button over the critter opens it. `first` may show
   * something else instead, returning true when it did.
   */
  | { game: string; icon: () => Texture; first?: (c: Critter) => boolean };

/**
 * How likely a critter dreams of a wish. `chance` wishes are rolled first, in
 * registry order, each taking over that often; otherwise one of the `weight`
 * wishes is picked in proportion to its weight. 0 means never.
 */
type WishOdds = { chance: (c: Critter) => number } | { weight: (c: Critter) => number };

interface WishDef {
  /** The bubble's icon: a new texture each time, freed with the wish. */
  icon: () => Texture;
  odds: WishOdds;
  grant: WishGrant;
}

/** Chance that a wish is feeling poorly instead. */
const SICK_CHANCE = 0.2;
/** A critter made better in the clinic stays well this long. */
const WELL_FOR = 60 * 60 * 1000;
const everyday: WishOdds = { weight: () => 1 };

/** Ids of the critters a crowded house would like to send on a trip. */
function travelling(): Set<string> {
  return new Set(wantsVacations() ? vacationCandidates().map((o) => o.id) : []);
}

export const wishKinds = {
  // Nobody already in the tub dreams of a bath.
  bath: {
    icon: () => tex(drawWishIcon("bath")),
    odds: { weight: (c) => (c.place.spot === "tub" ? 0 : 1) },
    grant: { room: () => 5, thing: () => tubFront },
  },
  sleep: { icon: () => tex(drawWishIcon("sleep")), odds: everyday, grant: { room: () => roomOf(bed), thing: () => bed } },
  // A cake from the Bakery on the table shows, shrunk, in the bubble.
  eat: { icon: () => tex(tableCakeIcon(16, 14) ?? drawCake()), odds: everyday, grant: { room: () => roomOf(table), thing: () => cake } },
  slide: { icon: () => tex(drawWishIcon("slide")), odds: everyday, grant: { room: () => 4, thing: () => slide } },
  dance: { icon: () => tex(drawWishIcon("dance")), odds: everyday, grant: { room: () => roomOf(radio), thing: () => radio } },
  // Only when the house is crowded, and then always: pick who else comes
  // along, then pack the suitcase in Pack & Go. With nobody else allowed to
  // go, the suitcase button goes straight there.
  vacation: {
    icon: () => tex(drawWishIcon("vacation")),
    odds: { chance: (c) => (travelling().has(c.owned.id) ? 1 : 0) },
    grant: { game: "pack-and-go", icon: () => tex(drawPackIcon()), first: showTripPicker },
  },
  // Feeling poorly: a doctor's bag opens Critter Clinic. Not again for a
  // while after being made better there.
  sick: {
    icon: () => tex(drawWishIcon("sick")),
    odds: { chance: (c) => (!c.owned.healed || Date.now() - c.owned.healed > WELL_FOR ? SICK_CHANCE : 0) },
    grant: { game: "critter-clinic", icon: () => tex(drawClinicIcon()) },
  },
} satisfies Record<string, WishDef>;

export type WishKind = keyof typeof wishKinds;
const kinds = Object.keys(wishKinds) as WishKind[];
const def = (kind: WishKind): WishDef => wishKinds[kind];

export interface Wish {
  c: Critter;
  kind: WishKind;
  bubble: Container;
  /** The icon in the bubble: its texture is made for this wish and freed with it. */
  icon: Sprite;
  age: number;
}
/** Seconds between one wish ending (granted or faded) and the next. */
export const WISH_GAP = 10;
/** How long a wish waits before drifting away. */
export const WISH_LIFE = 40;
export const thoughtTex = tex(drawThought());
export let wish: Wish | null = null;
export let wishTimer = 10; // seconds into a visit before the first wish: soon, kids are impatient

/** What this critter dreams of: a chance wish if one comes up, else an everyday one. */
function pickKind(c: Critter): WishKind | undefined {
  for (const k of kinds) {
    const odds = def(k).odds;
    if (!("chance" in odds)) continue;
    const p = odds.chance(c);
    if (p >= 1 || (p > 0 && Math.random() < p)) return k;
  }
  const weighted = kinds.flatMap((k) => {
    const odds = def(k).odds;
    const w = "weight" in odds ? odds.weight(c) : 0;
    return w > 0 ? [{ k, w }] : [];
  });
  return weighted.length ? weightedPick(weighted, (e) => e.w).k : undefined;
}

export function makeWish(forced?: { c?: Critter; kind?: WishKind }): boolean {
  endWish(false);
  const awake = critters.filter((c) => !c.sleeping && !dragging(c) && !c.walk && !c.idle);
  // A crowded house makes the oldest critters dream of a trip, so there's room
  // for new friends; common ones more often than rare ones.
  const going = travelling();
  const travellers = awake.filter((k) => going.has(k.owned.id));
  const c = forced?.c ?? (travellers.length ? weightedPick(travellers, (k) => vacationWeight(k.owned.look)) : awake[Math.floor(Math.random() * awake.length)]);
  if (!c) return false;
  const kind = forced?.kind ?? pickKind(c);
  if (!kind) return false;

  const bubble = new Container();
  const cloud = new Sprite(thoughtTex);
  cloud.anchor.set(0, 1);
  const icon = new Sprite(def(kind).icon());
  icon.anchor.set(0.5);
  // Icons are drawn at the bubble's own pixel size.
  icon.position.set(THOUGHT_CENTER[0], THOUGHT_CENTER[1] - thoughtTex.height);
  bubble.addChild(cloud, icon);
  bubble.eventMode = "static";
  bubble.cursor = "pointer";
  bubble.on("pointertap", () => showWishPlace(kind));
  bubble.scale.set(0);
  fx.addChild(bubble);
  wish = { c, kind, bubble, icon, age: 0 };
  c.sprite.react("surprised", 500);
  tone({ freq: 660, slideTo: 990, duration: 0.12, type: "sine", volume: 0.07 });
  setTimeout(() => tone({ freq: 990, duration: 0.08, type: "sine", volume: 0.06 }), 150);
  return true;
}

/**
 * Show where the wish comes true and wiggle the thing to use. If the critter
 * is elsewhere, show the whole house so it can be carried there. A wish that
 * comes true in another game shows a button to it over the critter instead.
 */
export function showWishPlace(kind: WishKind) {
  const t = def(kind).grant;
  if ("game" in t) {
    const c = wish!.c;
    if (t.first?.(c)) return;
    showPortal(c.sprite.x, c.sprite.y - 30 * C, {
      icon: t.icon(),
      iconScale: 2.4,
      href: gameHref(t.game, { ...from, critter: c.owned.id }),
    });
    return;
  }
  const room = t.room();
  const here = wish?.c.place.room === room;
  if (state.zoomRoom !== null && !(here && state.zoomRoom === room)) zoomTo(here ? room : null);
  const s = t.thing();
  setTimeout(() => {
    boing(s);
    sparkleBurst(fx, s.x, s.y - s.height * 0.6, { count: 6, dist: 40, scale: 2 });
  }, 450);
  tone({ freq: 523, slideTo: 784, duration: 0.12, type: "triangle", volume: 0.07 });
}

/** One item, each with a chance in proportion to its weight. */
function weightedPick<T>(items: T[], weight: (t: T) => number): T {
  let r = Math.random() * items.reduce((sum, t) => sum + weight(t), 0);
  for (const t of items) if ((r -= weight(t)) < 0) return t;
  return items[items.length - 1];
}

export function endWish(happy: boolean) {
  if (!wish) return;
  const { bubble, icon } = wish;
  wish = null;
  wishTimer = WISH_GAP;
  if (happy) sparkleAt(bubble);
  const s0 = bubble.scale.x;
  void tween(happy ? 120 : 600, (t) => {
    bubble.scale.set(s0 * (1 - t));
    if (!happy) bubble.alpha = 1 - t;
  }, ease.inQuad, bubble).then(() => {
    // Only the icon's texture: the thought cloud's is shared by every wish.
    const t = icon.texture;
    bubble.destroy({ children: true });
    t.destroy(true);
  });
}

export function sparkleAt(bubble: Container) {
  const b = bubble.getLocalBounds();
  sparkleBurst(fx, bubble.x + (b.x + b.width / 2) * bubble.scale.x, bubble.y + (b.y + b.height / 2) * bubble.scale.y, {
    count: 10,
    dist: 60,
    scale: 2.4,
  });
}

export function grantWish(c: Critter, kind: WishKind) {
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

export function tickWish(dt: number) {
  if (wish) {
    const w = wish;
    w.age += dt;
    // Follows the critter, bobbing gently; grows in at first.
    const grow = ease.outBack(Math.min(1, w.age / 0.35));
    w.bubble.scale.set(C * grow);
    w.bubble.position.set(w.c.sprite.x + 7 * C, w.c.sprite.y - 21 * C + Math.sin(w.age * 2.5) * 4);
    if (w.age > WISH_LIFE || w.c.sprite.destroyed) endWish(false);
    return;
  }
  wishTimer -= dt;
  if (wishTimer > 0) return;
  // Nobody awake to wish: try again in a little while.
  if (!makeWish()) wishTimer = 10;
}
