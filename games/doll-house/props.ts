import { Circle, Container, Rectangle, Sprite, Texture } from "pixi.js";
import { draggable } from "@shared/drag";
import { sparkleBurst } from "@shared/effects";
import { rand } from "@shared/random";
import { tone } from "@shared/sound";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { chirp } from "@shared/voice";
import { A, C, curtainClosed, drawBathBubble, drawCurtains, drawSnack, F, FRIDGE_SHELVES, HOUSE_X, HOUSE_Y, roomDesign, SNACKS, WINDOWS, type SnackKind } from "./art";
import { boing, critters, furnBack, furnFront, fx, game, houseLayer, state, tappable, tex, toWorld } from "./scene";
import { fridge, fridgeClosed, fridgeOpen, TUB_X, tubBack, tubTop } from "./furniture";
import { zoomTo } from "./zoom";
import { munch } from "./critters";
import { postcardLayer } from "./mail";

/**
 * Little things to tap: curtains on the windows, snacks in the fridge to feed
 * the critters, and bubbles rising from the bath.
 */

// --- Curtains: tap a window to draw its curtains shut or open them again.

export interface Curtain {
  sprite: Sprite;
  room: number;
  frames: Texture[];
  closed: boolean;
}
export const curtains: Curtain[] = WINDOWS.map(({ x, y, w, h, color, room }) => {
  // Frames from bunched open (3 px) to closed, so they slide across.
  const shut = curtainClosed(w);
  const steps = 4;
  const frames = Array.from({ length: steps + 1 }, (_, i) => tex(drawCurtains(w, h, color, Math.round(3 + ((shut - 3) * i) / steps))));
  const sprite = new Sprite(frames[0]);
  // The art starts 4 px left of and above the pane, plus its 1 px outline margin.
  sprite.position.set(HOUSE_X + (x - 5) * A, HOUSE_Y + (y - 5) * A);
  sprite.scale.set(A);
  sprite.hitArea = new Rectangle(0, 0, w + 10, h + 9);
  houseLayer.addChild(sprite);
  const c: Curtain = { sprite, room, frames, closed: false };
  tappable(sprite, () => {
    toggleCurtain(c);
    // A tap on a window of a room you're not in also zooms into it, like the wall around it would.
    if (state.zoomRoom !== room && !state.picnic) zoomTo(room);
  });
  return c;
});

export function toggleCurtain(c: Curtain) {
  c.closed = !c.closed;
  const from = c.closed ? 0 : c.frames.length - 1;
  const to = c.closed ? c.frames.length - 1 : 0;
  tone({ freq: c.closed ? 700 : 500, slideTo: c.closed ? 400 : 900, duration: 0.18, type: "triangle", volume: 0.05 });
  void tween(
    260,
    (t) => {
      c.sprite.texture = c.frames[Math.round(from + (to - from) * t)];
    },
    ease.outQuad,
    c.sprite,
  );
}

// --- The fridge opens to show snacks; drag one onto a critter and it eats it.
// (Replaces the fridge's plain open-and-munch tap from critters.ts.)

export interface Snack {
  kind: SnackKind;
  sprite: Sprite;
  /** Where it sits in the fridge (world). */
  home: { x: number; y: number };
  eaten: boolean;
  held: boolean;
}
/** Snacks sit just above the fridge (and the postcards, hidden while it's open). */
export const snackLayer = new Container();
furnBack.addChild(snackLayer);
snackLayer.visible = false;

/** Seconds the fridge stays open after the last touch. */
const FRIDGE_OPEN_FOR = 9;
export let fridgeTimer = 0;
export const fridgeIsOpen = () => fridge.texture === fridgeOpen;

const fridgeW = fridgeClosed.width;
const fridgeH = fridgeClosed.height;
export const snacks: Snack[] = SNACKS.map((kind, i) => {
  const [sx, sy] = FRIDGE_SHELVES[i];
  // Fridge art pixel → world (the fridge's anchor is its bottom centre; +1 for its outline margin).
  const home = { x: fridge.x + (sx + 1 - fridgeW / 2) * F, y: fridge.y + (sy + 1 - fridgeH) * F };
  const sprite = new Sprite(tex(drawSnack(kind)));
  // Anchored at the bottom of the drawing (above its outline margin), so it stands on the shelf.
  sprite.anchor.set(0.5, 8 / 9);
  sprite.scale.set(F);
  sprite.position.set(home.x, home.y);
  sprite.hitArea = new Circle(0, -3.5, 6);
  snackLayer.addChild(sprite);
  const s: Snack = { kind, sprite, home, eaten: false, held: false };
  dragSnack(s);
  return s;
});

export function openFridge() {
  fridgeTimer = FRIDGE_OPEN_FOR;
  if (fridgeIsOpen()) return;
  fridge.texture = fridgeOpen;
  postcardLayer.visible = false; // they're on the door, which swung open
  snackLayer.visible = true;
  for (const s of snacks) {
    s.eaten = false;
    s.held = false;
    s.sprite.visible = true;
    s.sprite.alpha = 1;
    s.sprite.scale.set(F);
    s.sprite.position.set(s.home.x, s.home.y);
    if (s.sprite.parent !== snackLayer) snackLayer.addChild(s.sprite);
  }
  tone({ freq: 330, slideTo: 660, duration: 0.15, type: "triangle", volume: 0.08 });
  sparkleBurst(fx, fridge.x, fridge.y - fridge.height * 0.45, { count: 5, dist: 30, colors: [palette.sky, 0xffffff], scale: 1.6 });
  for (const c of critters) if (c.place.room === 3 && !c.sleeping) c.sprite.react("surprised", 500);
}

export function closeFridge() {
  if (!fridgeIsOpen()) return;
  // A snack still in a hand goes back when it's let go.
  if (snacks.some((s) => s.held)) return;
  fridge.texture = fridgeClosed;
  snackLayer.visible = false;
  postcardLayer.visible = true;
  tone({ freq: 500, slideTo: 280, duration: 0.1, type: "triangle", volume: 0.06 });
}

fridge.removeAllListeners("pointertap");
fridge.on("pointertap", () => {
  boing(fridge);
  if (fridgeIsOpen()) closeFridge();
  else openFridge();
});

/** The awake critter whose body is under a world point, if any. */
function critterAt(p: { x: number; y: number }) {
  let best = null;
  let bestD = 22 * C;
  for (const c of critters) {
    if (c.sleeping || c.sprite.destroyed) continue;
    const d = Math.hypot(c.sprite.x - p.x, c.sprite.y - p.y);
    if (d < bestD) {
      best = c;
      bestD = d;
    }
  }
  return best;
}

function dragSnack(s: Snack) {
  const sp = s.sprite;
  let moved = 0;
  let offset = { x: 0, y: 0 };
  draggable(game, sp, {
    onStart(rootP) {
      if (s.eaten || !snackLayer.visible) return false;
      const p = toWorld(rootP);
      offset = { x: sp.x - p.x, y: sp.y - p.y };
      moved = 0;
      s.held = true;
      fridgeTimer = FRIDGE_OPEN_FOR;
    },
    onMove(rootP, d) {
      moved += Math.hypot(d.x, d.y);
      if (moved <= 8) return;
      if (sp.parent !== fx) {
        // Over the critters while carried, and a bit bigger in the hand.
        fx.addChild(sp);
        sp.scale.set(F * 1.3);
        tone({ freq: 600, slideTo: 800, duration: 0.06, type: "square", volume: 0.04 });
      }
      const p = toWorld(rootP);
      sp.position.set(p.x + offset.x, p.y + offset.y);
    },
    onEnd() {
      s.held = false;
      fridgeTimer = FRIDGE_OPEN_FOR;
      if (moved <= 8) {
        // A tap: the snack wiggles.
        boing(sp);
        tone({ freq: 880, duration: 0.05, type: "square", volume: 0.04 });
        return;
      }
      const c = critterAt({ x: sp.x, y: sp.y - 3 * F });
      if (c) feed(s, c);
      else putBack(s);
    },
  });
}

function putBack(s: Snack) {
  const sp = s.sprite;
  const x0 = sp.x;
  const y0 = sp.y;
  const { x, y } = s.home;
  void tween(
    300,
    (t) => {
      sp.position.set(x0 + (x - x0) * t, y0 + (y - y0) * t - Math.sin(t * Math.PI) * 30);
      sp.scale.set(F * (1.3 - 0.3 * t));
    },
    ease.outQuad,
    sp,
  ).then(() => {
    if (sp.destroyed) return;
    snackLayer.addChild(sp);
    sp.scale.set(F);
    sp.position.set(x, y);
    // The fridge may have timed out while it was away.
    if (fridgeTimer <= 0) closeFridge();
  });
}

function feed(s: Snack, c: (typeof critters)[number]) {
  s.eaten = true;
  const sp = s.sprite;
  const x0 = sp.x;
  const y0 = sp.y;
  // Into the mouth, shrinking down to the critter's own pixel size.
  void tween(
    220,
    (t) => {
      sp.position.set(x0 + (c.sprite.x - x0) * t, y0 + (c.sprite.y + 4 * C - y0) * t);
      sp.scale.set(F * 1.3 + (C - F * 1.3) * t);
    },
    ease.inQuad,
    sp,
  ).then(() => {
    sp.visible = false;
    if (c.sprite.destroyed) return;
    [660, 520, 660].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.05, type: "square", volume: 0.05 }), i * 110));
    munch(c);
    void c.sprite.hop(14);
    setTimeout(() => {
      if (c.sprite.destroyed) return;
      c.sprite.react("happy", 900);
      chirp(c.owned.look, c.owned.name, { happy: true });
    }, 900);
    // Everything eaten: the fridge closes by itself.
    if (snacks.every((k) => k.eaten)) fridgeTimer = Math.min(fridgeTimer, 1.2);
  });
}

// --- Bath bubbles: they rise from the tub, more with someone bathing; tap to pop.

export interface BathBubble {
  sprite: Sprite;
  vx: number;
  vy: number;
  age: number;
  life: number;
  phase: number;
}
export const bubbles: BathBubble[] = [];
const bubbleTex = [7, 9, 11].map((n) => tex(drawBathBubble(n)));
const MAX_BUBBLES = 7;
const bath = roomDesign(5);
/** In front of the tub and bathers, but under pop-up buttons (in fx) so bubbles never cover them. */
const bubbleLayer = new Container();
furnFront.addChild(bubbleLayer);

export function spawnBubble(): BathBubble | null {
  if (bubbles.length >= MAX_BUBBLES) return null;
  // From the foam at either end of the tub, drifting outwards, so they don't hide a bather's face.
  const side = Math.random() < 0.5 ? -1 : 1;
  const x = TUB_X + side * rand(9, 22) * F;
  const y = tubTop + rand(1, 4) * F;
  const t = bubbleTex[Math.floor(Math.random() * bubbleTex.length)];
  const sprite = new Sprite(t);
  sprite.anchor.set(0.5);
  sprite.scale.set(0);
  sprite.position.set(x, y);
  // Generous touch area for little fingers.
  sprite.hitArea = new Circle(0, 0, Math.max(7, t.width * 0.8));
  bubbleLayer.addChild(sprite);
  const b: BathBubble = { sprite, vx: side * rand(2, 10), vy: -rand(14, 26), age: 0, life: rand(5, 8), phase: rand(0, 6) };
  tappable(sprite, () => popBubble(b, true));
  bubbles.push(b);
  return b;
}

export function popBubble(b: BathBubble, tapped: boolean) {
  const i = bubbles.indexOf(b);
  if (i < 0) return;
  bubbles.splice(i, 1);
  const { x, y } = b.sprite;
  b.sprite.destroy();
  if (!tapped) return;
  tone({ freq: rand(900, 1200), slideTo: rand(1500, 1900), duration: 0.05, type: "sine", volume: 0.09 });
  sparkleBurst(fx, x, y, { count: 5, dist: 22, colors: [palette.sky, 0xffffff, palette.lavender], scale: 1.4 });
  // Bathers giggle at a pop.
  for (const c of critters) if (c.place.spot === "tub" && !c.sleeping && Math.random() < 0.5) c.sprite.react("happy", 500);
}

/** A tap on the tub sends up a few bubbles (the Spa button still pops up too). */
tubBack.on("pointertap", () => {
  for (let i = 0; i < 3; i++) setTimeout(() => spawnBubble(), i * 120);
});

let bubbleClock = 0;
export function tickProps(dt: number) {
  // The fridge closes by itself after a while.
  if (fridgeIsOpen() && fridgeTimer > 0) {
    fridgeTimer -= dt;
    if (fridgeTimer <= 0) closeFridge();
  }

  const bathers = critters.filter((c) => c.place.spot === "tub").length;
  bubbleClock += dt * (0.2 + bathers * 0.7);
  if (bubbleClock >= 1) {
    bubbleClock = 0;
    spawnBubble();
  }
  for (const b of [...bubbles]) {
    b.age += dt;
    const s = b.sprite;
    s.scale.set(F * Math.min(1, b.age * 3));
    s.x += (b.vx + Math.sin(b.age * 2.4 + b.phase) * 10) * dt;
    s.y += b.vy * dt;
    // Stay in the bathroom; burst quietly at the ceiling or when old.
    s.x = Math.max(bath.x + 8, Math.min(bath.x + bath.w - 8, s.x));
    if (b.age > b.life || s.y < bath.y + 8) popBubble(b, false);
  }
}
