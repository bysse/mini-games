import "@shared/base.css";
import { Container, FederatedPointerEvent, Graphics, Sprite, Ticker } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection, type OwnedCritter } from "@shared/collection";
import { CritterSprite, critterTexture } from "@shared/critter-sprite";
import { confettiRain, floatHearts, sparkleBurst, sparkleTexture } from "@shared/effects";
import { strings } from "@shared/i18n";
import { playMusic } from "@shared/music";
import { critterParam } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import { light, mix, PixelArt } from "@shared/pixel-draw";
import { pick, rand } from "@shared/random";
import { tone } from "@shared/sound";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton } from "@shared/ui";
import { chirp } from "@shared/voice";
import { drawStar } from "../sky-hop/art";
import { drawStarSlot } from "../rainbow-slide/art";
import { type Animal, ANIMAL_H, ANIMAL_W, ANIMALS, drawGlow, drawHand, drawHintRing, drawMoon, drawSkyStar } from "./art";

const GAME_ID = "starry-sky";
type Pt = { x: number; y: number };
const smooth = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));

const text = strings({
  en: { title: "Starry Sky" },
  sv: { title: "Stjärnhimlen" },
});
document.title = text.title;

const NIGHT = 0x2b2d6e;
const game = await createGame({ width: 1024, height: 768, background: NIGHT });
addBackButton();
const { root, app } = game;
const tex = artTexture;

/** One art pixel, in design units: world things (stars, moon, hill). */
const W = 4;
/** One critter art pixel. */
const C = 3;
/** Constellations per round, before the shooting stars. */
const PER_ROUND = 3;
/** How close (design units) a finger must come to a star to reach it. Big: small fingers. */
const HIT = 78;
/** How close a first touch must be to a star to pick it up. */
const GRAB = 140;

// --- Layers

const bg = new Graphics();
const tiny = new Container();
const moon = new Sprite(tex(drawMoon()));
moon.anchor.set(0.5);
moon.scale.set(W);
const hill = new Graphics();
const conLayer = new Container();
const critterLayer = new Container();
const fx = new Container();
const ui = new Container();
root.addChild(bg, tiny, moon, conLayer, hill, critterLayer, fx, ui);

// --- Critters: only those with stars in their fur watch the starry sky.

const STARTER: OwnedCritter = {
  id: "starter",
  name: "Stella",
  look: { species: "cat", color: palette.lavender, eyes: "sparkle", mouth: "smile", cheeks: true, accessory: "none", pattern: "stars" },
  source: "made",
  born: 0,
};
const starry = getCollection().filter((c) => c?.look?.pattern === "stars");
const critters = starry.length ? starry : [STARTER];
const LAST_KEY = `${GAME_ID}:last`;
const wanted = critterParam() ?? load<string | null>(LAST_KEY, null);
let index = Math.max(0, critters.findIndex((c) => c.id === wanted));
const who = () => critters[index];

let critter = new CritterSprite(who().look, C);
critterLayer.addChild(critter);
const seat = { x: 0, y: 0 };

// --- Background: tiny twinkling stars at fractions of the view, so turning the tablet keeps them spread.

interface Tiny {
  s: Sprite;
  fx: number;
  fy: number;
  phase: number;
}
const tinies: Tiny[] = [];
// One or two pixels of soft starlight.
const dotTex = [1, 2].map((n) => tex(new PixelArt(n, n).rect(0, 0, n, n, 0xfff6d8)));
for (let i = 0; i < 70; i++) {
  const s = new Sprite(pick(dotTex));
  s.scale.set(W);
  tiny.addChild(s);
  tinies.push({ s, fx: rand(0, 1), fy: rand(0, 1), phase: rand(0, 10) });
}

// --- The constellation in play

const starTex = tex(drawSkyStar(false));
const litTex = tex(drawSkyStar(true));
const glowTex = tex(drawGlow());
const ringTex = tex(drawHintRing());

interface SkyStar {
  sprite: Sprite;
  glow: Sprite;
  lit: boolean;
  /** Where it sits in the animal art, in art pixels. */
  at: Pt;
}
interface Con {
  animal: Animal;
  /** Holds the art, lines and stars in animal art pixels; scaled by `A`. */
  box: Container;
  art: Sprite;
  lines: Graphics;
  live: Graphics;
  stars: SkyStar[];
  drawn: Set<string>;
}

let A = 9;
let con: Con | null = null;
const ring = new Sprite(ringTex);
ring.anchor.set(0.5);
const edgeKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** Where the constellation may sit: above the hill and under the HUD. */
function skyArea() {
  const v = game.view;
  return { x0: v.x + 30, x1: v.x + v.width - 30, y0: v.y + 120, y1: v.y + v.height - 190 };
}
const conCenter = (): Pt => {
  const a = skyArea();
  return { x: (a.x0 + a.x1) / 2, y: (a.y0 + a.y1) / 2 };
};

let bag: Animal[] = [];
function nextAnimal(): Animal {
  if (!bag.length) {
    bag = [...ANIMALS].sort(() => Math.random() - 0.5);
    // Don't start a new bag with the animal just seen.
    if (con && bag[0].id === con.animal.id) bag.push(bag.shift()!);
  }
  return bag.shift()!;
}

function newConstellation() {
  const animal = nextAnimal();
  const box = new Container();
  box.pivot.set(ANIMAL_W / 2, ANIMAL_H / 2);
  const art = new Sprite(tex(animal.draw()));
  art.position.set(-1, -1);
  art.alpha = 0;
  const lines = new Graphics();
  const live = new Graphics();
  box.addChild(art, lines, live);
  const stars = animal.stars.map(([x, y], i): SkyStar => {
    const at = { x: x + 0.5, y: y + 0.5 };
    const glow = new Sprite(glowTex);
    glow.anchor.set(0.5);
    glow.alpha = 0;
    glow.position.set(at.x, at.y);
    const sprite = new Sprite(starTex);
    sprite.anchor.set(0.5);
    sprite.position.set(at.x, at.y);
    sprite.scale.set(0);
    box.addChild(glow, sprite);
    setTimeout(() => {
      if (sprite.destroyed) return;
      tone({ freq: PENTA[i % PENTA.length] * 2, duration: 0.06, type: "triangle", volume: 0.035 });
      void tween(350, (k) => sprite.scale.set((W / A) * k), ease.outBack, sprite);
    }, 200 + i * 110);
    return { sprite, glow, lit: false, at };
  });
  box.addChild(ring);
  ring.alpha = 0;
  conLayer.addChild(box);
  con = { animal, box, art, lines, live, stars, drawn: new Set() };
  current = -1;
  lastStar = -1;
  placeCon();
  state = "play";
  idleTime = 0;
}

function placeCon() {
  if (!con) return;
  con.box.scale.set(A);
  const c = conCenter();
  con.box.position.set(c.x, c.y);
}

/** A glowing pixel line from a to b (art pixels), squares snapped to the world pixel grid. */
function pixelLine(g: Graphics, a: Pt, b: Pt, bright = 1) {
  const px = W / A;
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(1, Math.ceil(len / (px * 0.8)));
  const seen = new Set<string>();
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const gx = Math.round((a.x + (b.x - a.x) * t) / px);
    const gy = Math.round((a.y + (b.y - a.y) * t) / px);
    const k = `${gx},${gy}`;
    if (seen.has(k)) continue;
    seen.add(k);
    g.rect((gx - 1) * px, (gy - 1) * px, px * 3, px * 3).fill({ color: light(palette.lavender, 0.3), alpha: 0.22 * bright });
    g.rect(gx * px, gy * px, px, px).fill({ color: mix(palette.lemon, 0xffffff, 0.6), alpha: bright });
  }
}

function redrawLines() {
  if (!con) return;
  con.lines.clear();
  for (const [a, b] of con.animal.edges) if (con.drawn.has(edgeKey(a, b))) pixelLine(con.lines, con.stars[a].at, con.stars[b].at);
}

function lightUp(i: number) {
  const s = con!.stars[i];
  if (s.lit) return;
  s.lit = true;
  s.sprite.texture = litTex;
  sparkleBurst(fx, ...xy(con!.box.toGlobal(s.at)), { count: 6, dist: 50, scale: 3, colors: [palette.lemon, 0xffffff, palette.lavender] });
}
/** A point in the stage's global space → design units, as [x, y]. */
const xy = (g: Pt): [number, number] => {
  const p = root.toLocal(g);
  return [p.x, p.y];
};

// --- State

type State = "play" | "joined" | "leaving" | "party";
let state: State = "play";
let time = 0;
let idleTime = 0;
let joinedEver = false;
/** Star the finger is drawing from, or -1 when no finger is down. */
let current = -1;
/** The star the last line ended on, so the hint can carry on from there. */
let lastStar = -1;
let pointerId = -1;
let finger: Pt | null = null;
let done = 0;
let leaveT = 0;

const PENTA = [523, 587, 659, 784, 880, 1047, 1175, 1319];

/** Nearest star to a design-units point within `r`, or -1. */
function starNear(p: Pt, r: number, except = -1): number {
  if (!con) return -1;
  const local = con.box.toLocal(root.toGlobal(p));
  let best = -1;
  let bestD = r / A;
  con.stars.forEach((s, i) => {
    if (i === except) return;
    const d = Math.hypot(s.at.x - local.x, s.at.y - local.y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

function grab(p: Pt) {
  const i = starNear(p, GRAB);
  if (i < 0) return false;
  current = i;
  finger = p;
  idleTime = 0;
  lightUp(i);
  tone({ freq: 880, duration: 0.07, type: "sine", volume: 0.05 });
  void tween(160, (k) => con && con.stars[i].sprite.scale.set((W / A) * (1.4 - k * 0.4)), ease.outQuad);
  return true;
}

function drag(p: Pt) {
  if (!con || current < 0) return;
  finger = p;
  critter.lookToward(p.x < critter.x ? -1 : 1, 0.6);
  const i = starNear(p, HIT, current);
  if (i < 0) return;
  const linked = con.animal.edges.some(([a, b]) => (a === current && b === i) || (b === current && a === i));
  if (!linked) return;
  const key = edgeKey(current, i);
  if (!con.drawn.has(key)) {
    con.drawn.add(key);
    joinedEver = true;
    idleTime = 0;
    redrawLines();
    lightUp(i);
    const n = con.drawn.size;
    tone({ freq: PENTA[Math.min(PENTA.length - 1, n - 1)], duration: 0.12, type: "triangle", volume: 0.07 });
    setTimeout(() => tone({ freq: PENTA[Math.min(PENTA.length - 1, n - 1)] * 2, duration: 0.08, type: "sine", volume: 0.03 }), 80);
    if (n === 1) critter.react("happy", 800);
  }
  current = i;
  lastStar = i;
  if (con.drawn.size >= con.animal.edges.length) join();
}

function release() {
  if (current >= 0) lastStar = current;
  current = -1;
  finger = null;
  pointerId = -1;
  con?.live.clear();
}

// --- A finished constellation turns into its animal and goes off across the sky.

function join() {
  if (!con) return;
  release();
  state = "joined";
  const c = con;
  ring.alpha = 0;
  c.stars.forEach((s) => (s.lit = true));
  const center = xy(c.box.toGlobal({ x: ANIMAL_W / 2, y: ANIMAL_H / 2 }));
  [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.14, type: "triangle", volume: 0.06 }), i * 90));
  sparkleBurst(fx, center[0], center[1], { count: 14, dist: 220, scale: 4, colors: [palette.lemon, 0xffffff, palette.lavender, palette.sky] });
  void tween(900, (k) => {
    c.art.alpha = k;
    c.lines.alpha = 1 - k * 0.85;
    const pop = 1 + Math.sin(k * Math.PI) * 0.12;
    c.box.scale.set(A * pop);
  }, ease.outQuad, c.box);
  critter.react("happy", 0);
  void critter.hop(30);
  setTimeout(() => chirp(who().look, who().name, { happy: true }), 300);
  floatHearts(fx, critter.x, critter.y - 60, { count: 3, spread: 40, scale: 2.5, rise: 110 });

  // Slot at the top fills in.
  const slot = slots[done];
  done++;
  if (slot) {
    slot.star.visible = true;
    void tween(300, (k) => slot.star.scale.set(W * (1.6 - k * 0.6)), ease.outQuad, slot.star);
  }
  setTimeout(() => {
    if (con !== c) return;
    state = "leaving";
    leaveT = 0;
    tone({ freq: 660, slideTo: 990, duration: 0.2, type: "sine", volume: 0.05 });
  }, 1500);
}

/** How long an animal takes to cross the sky, seconds. */
const LEAVE = 3.2;
function leave(dt: number) {
  if (!con) return;
  leaveT += dt;
  const k = Math.min(1, leaveT / LEAVE);
  const v = game.view;
  const c = conCenter();
  const dist = v.x + v.width + (ANIMAL_W * A) / 2 + 60 - c.x;
  let x = dist * (k * k * 0.4 + k * 0.6);
  let y = 0;
  let rot = 0;
  let sx = 1;
  let sy = 1;
  switch (con.animal.motion) {
    case "hop": {
      const h = Math.abs(Math.sin(k * Math.PI * 4));
      y = -h * 110;
      sy = h < 0.15 ? 0.9 : 1.04;
      sx = 2 - sy;
      break;
    }
    case "swim":
      y = Math.sin(k * Math.PI * 4) * 36;
      rot = Math.cos(k * Math.PI * 4) * 0.14;
      break;
    case "fly":
      y = -k * 140 + Math.sin(k * Math.PI * 6) * 24;
      sy = 1 + Math.sin(leaveT * 22) * 0.06;
      rot = -0.08;
      break;
  }
  x = Math.round(x);
  con.box.position.set(c.x + x, c.y + y);
  con.box.scale.set(A * sx, A * sy);
  con.box.rotation = rot;
  // A trail of starlight.
  if (Math.random() < dt * 30) {
    const p = xy(con.box.toGlobal({ x: rand(4, ANIMAL_W - 4), y: rand(6, ANIMAL_H - 4) }));
    sparkle(p[0], p[1], pick([palette.lemon, 0xffffff, palette.lavender]));
  }
  if (k >= 1) {
    // The ring is shared between constellations; take it back first.
    con.box.removeChild(ring);
    const artTex = con.art.texture;
    con.box.destroy({ children: true });
    artTex.destroy(true);
    con = null;
    if (done >= PER_ROUND) party();
    else newConstellation();
  }
}

function sparkle(x: number, y: number, color: number) {
  const p = new Sprite(sparkleTexture(color));
  p.anchor.set(0.5);
  p.scale.set(3);
  p.position.set(x, y);
  fx.addChild(p);
  const y0 = p.y;
  void tween(rand(500, 800), (k) => {
    p.y = y0 + 30 * k;
    p.alpha = 1 - k;
  }, ease.outQuad, p).then(() => p.destroy());
}

// --- The round's end: shooting stars!

function shootingStar(delay: number) {
  setTimeout(() => {
    const v = game.view;
    const s = new Sprite(litTex);
    s.anchor.set(0.5);
    s.scale.set(W);
    fx.addChild(s);
    const x0 = v.x + rand(0.3, 1.1) * v.width;
    const y0 = v.y + rand(-0.05, 0.25) * v.height;
    const len = rand(500, 800);
    const dx = -len * 0.8;
    const dy = len * 0.5;
    tone({ freq: rand(1400, 1900), slideTo: 500, duration: 0.5, type: "sine", volume: 0.045 });
    let lastTrail = 0;
    void tween(rand(900, 1200), (k) => {
      s.position.set(x0 + dx * k, y0 + dy * k);
      s.rotation = k * 4;
      s.alpha = k > 0.8 ? (1 - k) * 5 : 1;
      if (k - lastTrail > 0.025) {
        lastTrail = k;
        sparkle(s.x, s.y, pick([palette.lemon, 0xffffff, palette.pink, palette.sky]));
      }
    }, ease.linear, s).then(() => s.destroy());
  }, delay);
}

function party() {
  state = "party";
  chirp(who().look, who().name, { happy: true });
  for (let i = 0; i < 8; i++) shootingStar(200 + i * 330 + rand(0, 150));
  setTimeout(() => confettiRain(ui, game.view, 50), 600);
  [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.12, type: "square", volume: 0.05 }), 250 + i * 120));
  slots.forEach(({ star }, i) => setTimeout(() => void tween(400, (k) => (star.y = -Math.sin(k * Math.PI) * 26), ease.linear, star), 300 + i * 100));
  critter.react("happy", 0);
  setTimeout(() => void critter.hop(40), 500);
  setTimeout(() => void critter.hop(40), 1100);
  setTimeout(() => void critter.hop(40), 1700);
  setTimeout(() => {
    critter.calm();
    done = 0;
    for (const { star } of slots) star.visible = false;
    newConstellation();
  }, 4200);
}

// --- HUD: progress stars and the critter switch.

const slotTex = tex(drawStarSlot());
const goldTex = tex(drawStar());
const hud = new Container();
const slots: { slot: Sprite; star: Sprite }[] = [];
for (let i = 0; i < PER_ROUND; i++) {
  const slot = new Sprite(slotTex);
  const star = new Sprite(goldTex);
  for (const s of [slot, star]) {
    s.anchor.set(0.5);
    s.scale.set(W);
    s.x = (i - (PER_ROUND - 1) / 2) * 74;
    hud.addChild(s);
  }
  star.visible = false;
  slots.push({ slot, star });
}
const switchBtn = new IconButton(critterTexture(who().look), () => switchCritter(), { size: 96, iconScale: 1.5, color: palette.lemon });
switchBtn.visible = critters.length > 1;
const hand = new Sprite(tex(drawHand()));
hand.anchor.set(0.3, 0);
hand.scale.set(W);
hand.visible = false;
ui.addChild(hud, switchBtn, hand);

function switchCritter() {
  if (current >= 0) return;
  index = (index + 1) % critters.length;
  save(LAST_KEY, who().id);
  const next = new CritterSprite(who().look, C);
  next.position.copyFrom(critter.position);
  critterLayer.addChild(next);
  critter.destroy({ children: true });
  critter = next;
  switchBtn.setTexture(critterTexture(who().look));
  void critter.hop(30);
  chirp(who().look, who().name);
}

// --- Layout

/** Top of the hill at x, in design units: a soft mound under the critter. */
function hillTop(x: number) {
  const v = game.view;
  const bump = Math.exp(-(((x - seat.x) / 230) ** 2));
  const y = v.y + v.height - 95 - bump * 75 - Math.sin(x / 140) * 10;
  return Math.round(y / W) * W;
}

const HILL = 0x3d4a8a;
const HILL_TOP = 0x5866a8;
const flowers: { fx: number; color: number }[] = Array.from({ length: 18 }, () => ({ fx: rand(0, 1), color: pick([palette.pink, palette.lemon, palette.lavender, palette.sky]) }));

function layout() {
  const v = game.view;
  bg.clear();
  const bands = 7;
  for (let i = 0; i < bands; i++) {
    const c = mix(0x232463, 0x6a539e, i / (bands - 1));
    bg.rect(v.x, v.y + (v.height * i) / bands, v.width, v.height / bands + 1).fill(c);
  }
  for (const t of tinies) t.s.position.set(Math.round((v.x + t.fx * v.width) / W) * W, Math.round((v.y + t.fy * (v.height - 160)) / W) * W);
  moon.position.set(v.x + v.width - 200, v.y + 170);
  if (critters.length < 2) moon.x = v.x + v.width - 110;

  seat.x = v.x + Math.max(130, Math.min(260, v.width * 0.17));
  hill.clear();
  const bottom = v.y + v.height + 4;
  for (let x = Math.floor(v.x / W) * W; x < v.x + v.width; x += W) {
    const top = hillTop(x + W / 2);
    hill.rect(x, top - W, W, W).fill(palette.ink);
    hill.rect(x, top, W, W * 2).fill(HILL_TOP);
    hill.rect(x, top + W * 2, W, bottom - top).fill(HILL);
  }
  for (const f of flowers) {
    const x = Math.round((v.x + f.fx * v.width) / W) * W;
    if (Math.abs(x - seat.x) < 70) continue;
    const top = hillTop(x + W / 2);
    hill.rect(x, top - W * 2, W, W * 2).fill(0x7fbf8a);
    hill.rect(x - W, top - W * 4, W * 3, W).fill(f.color);
    hill.rect(x, top - W * 5, W, W * 3).fill(f.color);
    hill.rect(x, top - W * 4, W, W).fill(palette.lemon === f.color ? 0xffffff : palette.lemon);
  }
  seat.y = hillTop(seat.x) - 58;

  hud.position.set(v.x + v.width / 2, v.y + 62);
  switchBtn.position.set(v.x + v.width - 70, v.y + 64);

  // The constellation gets as big as fits, with one pixel size for every animal.
  const a = skyArea();
  // Bigger in portrait, where the whole game is drawn smaller on screen.
  const most = Math.min(12, Math.round((9 * v.height) / 768));
  A = Math.max(5, Math.min(most, Math.floor(Math.min((a.x1 - a.x0) / (ANIMAL_W + 4), (a.y1 - a.y0) / (ANIMAL_H + 4)))));
  if (con) {
    if (state !== "leaving") placeCon();
    for (const s of con.stars) s.sprite.scale.set(W / A);
  }
}

// --- Input: put a finger on a star, slide to the next.

const stage = app.stage;
stage.eventMode = "static";
stage.hitArea = app.screen;
const inUi = (t: unknown) => {
  for (let n = t as Container | null; n; n = n.parent) if (n === switchBtn) return true;
  return false;
};
const local = (e: FederatedPointerEvent): Pt => root.toLocal(e.global);
let musicOn = false;
stage.on("pointerdown", (e: FederatedPointerEvent) => {
  if (!musicOn) {
    musicOn = true;
    playMusic("night");
  }
  if (state !== "play" || current >= 0 || inUi(e.target)) return;
  if (grab(local(e))) pointerId = e.pointerId;
});
stage.on("globalpointermove", (e: FederatedPointerEvent) => {
  if (state === "play" && current >= 0 && e.pointerId === pointerId) drag(local(e));
});
const up = (e: FederatedPointerEvent) => {
  if (current >= 0 && e.pointerId === pointerId) release();
};
stage.on("pointerup", up);
stage.on("pointerupoutside", up);
// Pixi doesn't pass the browser's pointercancel on: if the system takes the
// touch away mid-line, let go so the game never stays stuck.
window.addEventListener("pointercancel", (e) => {
  if (current >= 0 && e.pointerId === pointerId) release();
});

// --- Hints: the star to go to next pulses; a finger shows how when nothing happens.

/** [from, to] of the line to suggest, or null. */
function suggestion(): [number, number] | null {
  if (!con) return null;
  const from = current >= 0 ? current : lastStar;
  const open = con.animal.edges.filter(([a, b]) => !con!.drawn.has(edgeKey(a, b)));
  if (!open.length) return null;
  const mine = open.find(([a, b]) => a === from || b === from);
  if (mine) return mine[0] === from ? [mine[0], mine[1]] : [mine[1], mine[0]];
  return open[0];
}

// --- Start

game.onResize(() => layout());
save(LAST_KEY, who().id);
newConstellation();
chirp(who().look, who().name);

app.ticker.add((ticker: Ticker) => {
  const dt = Math.min(0.05, ticker.deltaMS / 1000);
  time += dt;
  critter.update(dt);
  critter.position.set(seat.x, seat.y);

  for (const t of tinies) t.s.alpha = 0.35 + 0.65 * Math.max(0, Math.sin(time * 1.3 + t.phase));
  moon.rotation = Math.sin(time * 0.6) * 0.06;

  if (state === "leaving") leave(dt);

  if (con) {
    const px = W / A;
    con.stars.forEach((s, i) => {
      s.sprite.rotation = s.lit ? 0 : Math.sin(time * 2 + i * 1.7) * 0.1;
      const tw = 0.5 + 0.5 * Math.sin(time * 3 + i * 2.1);
      s.glow.scale.set(px * (s.lit ? 1.1 : 0.7 + tw * 0.25));
      s.glow.alpha = s.lit ? 0.3 : 0.1 + tw * 0.12;
      if (state === "joined" || state === "leaving") s.glow.alpha = 0.15 + 0.2 * Math.sin(time * 6 + i * 1.3);
    });

    // The line under the finger.
    con.live.clear();
    if (current >= 0 && finger) {
      const f = con.box.toLocal(root.toGlobal(finger));
      pixelLine(con.live, con.stars[current].at, f, 0.55);
    }
  }

  // Hints.
  if (state === "play" && current < 0) idleTime += dt;
  const sug = state === "play" ? suggestion() : null;
  if (con && sug) {
    const target = con.stars[current >= 0 ? sug[1] : sug[0]];
    const pulse = (time * 1.2) % 1;
    ring.position.set(target.at.x, target.at.y);
    ring.scale.set((W / A) * (0.7 + pulse * 0.6));
    ring.alpha = (1 - pulse) * 0.7;
  } else ring.alpha = 0;

  const hinting = !!(con && sug && state === "play" && current < 0 && idleTime > (joinedEver ? 7 : 1.5));
  hand.visible = hinting;
  if (hinting && con && sug) {
    const k = Math.min(1, ((idleTime % 2.2) / 1.6));
    const a = con.box.toGlobal(con.stars[sug[0]].at);
    const b = con.box.toGlobal(con.stars[sug[1]].at);
    const p = root.toLocal({ x: a.x + (b.x - a.x) * smooth(k), y: a.y + (b.y - a.y) * smooth(k) });
    hand.position.set(p.x, p.y + 10);
    hand.alpha = k >= 1 ? 0.5 : 1;
  }
});

// Positions and helpers for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  (window as unknown as { starrySky: unknown }).starrySky = {
    get state() {
      return state;
    },
    get done() {
      return done;
    },
    get animal() {
      return con?.animal.id ?? null;
    },
    get drawn() {
      return con?.drawn.size ?? 0;
    },
    /** Star positions in design units. */
    stars: () => (con ? con.stars.map((s) => xy(con!.box.toGlobal(s.at))) : []),
    edges: () => con?.animal.edges ?? [],
    toPage: (x: number, y: number) => {
      const g = root.toGlobal({ x, y });
      const r = app.canvas.getBoundingClientRect();
      return { x: r.left + g.x, y: r.top + g.y };
    },
    critters: () => critters.map((c) => c.id),
  };
}
