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

// --- Wishes: about once a minute a critter dreams of something (a bath, a nap,
// cake, the slide, music). Tapping the bubble shows where; doing it makes the
// critter extra happy. Wishes fade quietly if nobody notices: never sad, never a chore.

export type WishKind = "bath" | "sleep" | "eat" | "slide" | "dance" | "vacation" | "sick";
export interface Wish {
  c: Critter;
  kind: WishKind;
  bubble: Container;
  /** The icon in the bubble: its texture is made for this wish and freed with it. */
  icon: Sprite;
  age: number;
}
/** Seconds between one wish ending (granted or faded) and the next. */
export const WISH_GAP = 25;
/** How long a wish waits before drifting away. */
export const WISH_LIFE = 40;
export const thoughtTex = tex(drawThought());
/** Where each wish comes true: the room is wherever that piece of furniture is now. */
export const wishTargets: Record<WishKind, { room: () => number; thing: () => Sprite; icon: () => Texture }> = {
  bath: { room: () => 5, thing: () => tubFront, icon: () => tex(drawWishIcon("bath")) },
  sleep: { room: () => roomOf(bed), thing: () => bed, icon: () => tex(drawWishIcon("sleep")) },
  // A cake from the Bakery on the table shows, shrunk, in the bubble.
  eat: { room: () => roomOf(table), thing: () => cake, icon: () => tex(tableCakeIcon(16, 14) ?? drawCake()) },
  slide: { room: () => 4, thing: () => slide, icon: () => tex(drawWishIcon("slide")) },
  dance: { room: () => roomOf(radio), thing: () => radio, icon: () => tex(drawWishIcon("dance")) },
  // Only when the house is crowded: granted by packing the suitcase in Pack & Go.
  vacation: { room: () => -1, thing: () => bed, icon: () => tex(drawWishIcon("vacation")) },
  // Feeling poorly: made better in Critter Clinic.
  sick: { room: () => -1, thing: () => bed, icon: () => tex(drawWishIcon("sick")) },
};
/** Chance that an ordinary wish is feeling poorly instead. */
const SICK_CHANCE = 0.2;
/** A critter made better in the clinic stays well this long. */
const WELL_FOR = 60 * 60 * 1000;
export let wish: Wish | null = null;
export let wishTimer = 10; // seconds into a visit before the first wish: soon, kids are impatient

export function makeWish(forced?: { c?: Critter; kind?: WishKind }): boolean {
  endWish(false);
  const awake = critters.filter((c) => !c.sleeping && !dragging(c) && !c.walk && !c.idle);
  // A crowded house makes the oldest critters dream of a trip, so there's room
  // for new friends; common ones more often than rare ones.
  const going = new Set(wantsVacations() ? vacationCandidates().map((o) => o.id) : []);
  const travellers = awake.filter((k) => going.has(k.owned.id));
  const c = forced?.c ?? (travellers.length ? weightedPick(travellers, (k) => vacationWeight(k.owned.look)) : awake[Math.floor(Math.random() * awake.length)]);
  if (!c) return false;
  const kinds = (Object.keys(wishTargets) as WishKind[]).filter((k) => k !== "vacation" && k !== "sick" && !(k === "bath" && c.place.spot === "tub"));
  const canBeSick = !c.owned.healed || Date.now() - c.owned.healed > WELL_FOR;
  const kind =
    forced?.kind ??
    (going.has(c.owned.id) ? "vacation" : canBeSick && Math.random() < SICK_CHANCE ? "sick" : kinds[Math.floor(Math.random() * kinds.length)]);

  const bubble = new Container();
  const cloud = new Sprite(thoughtTex);
  cloud.anchor.set(0, 1);
  const icon = new Sprite(wishTargets[kind].icon());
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
 * is elsewhere, show the whole house so it can be carried there.
 */
export function showWishPlace(kind: WishKind) {
  if (kind === "vacation") {
    // Pick who else comes along, then off to Pack & Go. With nobody else
    // allowed to go, a suitcase button over the critter goes straight there.
    const c = wish!.c;
    if (showTripPicker(c)) return;
    showPortal(c.sprite.x, c.sprite.y - 30 * C, {
      icon: tex(drawPackIcon()),
      iconScale: 2.4,
      href: gameHref("pack-and-go", { ...from, critter: c.owned.id }),
    });
    return;
  }
  if (kind === "sick") {
    // A doctor's bag over the critter opens Critter Clinic.
    const c = wish!.c;
    showPortal(c.sprite.x, c.sprite.y - 30 * C, {
      icon: tex(drawClinicIcon()),
      iconScale: 2.4,
      href: gameHref("critter-clinic", { ...from, critter: c.owned.id }),
    });
    return;
  }
  const t = wishTargets[kind];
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
