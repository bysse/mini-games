import "@shared/base.css";
import { Container, FederatedPointerEvent, Graphics, Sprite, type Texture, Ticker } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection, type OwnedCritter } from "@shared/collection";
import type { Species } from "@shared/critter";
import { CritterSprite } from "@shared/critter-sprite";
import { confettiRain, floatHearts, sparkleBurst } from "@shared/effects";
import { strings } from "@shared/i18n";
import { critterParams } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import { dark } from "@shared/pixel-draw";
import { pick, rand, shuffle } from "@shared/random";
import { audio, tone } from "@shared/sound";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton } from "@shared/ui";
import { chirp } from "@shared/voice";
import {
  drawArrow,
  drawBalloon,
  drawBubble,
  drawCloud,
  drawDrop,
  drawDuck,
  drawHoop,
  drawSlot,
  drawSun,
  drawSwimRing,
  foam,
  water,
} from "./art";

const text = strings({
  en: { title: "Splash Hoops" },
  sv: { title: "Plaskringar" },
});
document.title = text.title;

const game = await createGame({ width: 1024, height: 768, background: 0xbfe6ff });
addBackButton();
const { root, app } = game;

/** Design units per art pixel: critters, and everything else in the pool world. */
const C_PX = 2.5;
const W_PX = 4;
/** Hoops caught per round. */
const GOAL = 6;
/** Gravity, design units per second². */
const G = 1500;
/** How far a floating critter's centre sits above the water line. */
const REST = 34;
/** Finger travel for a full-power press and for full sideways aim. */
const MAX_DEPTH = 170;
const MAX_AIM = 160;
const MAX_VX = 620;
const MIN_RISE = 70;
/** Width of one water column. */
const COL = 8;

// --- Layers

const sky = new Graphics();
const clouds = new Container();
const pool = new Graphics();
const hoopsBack = new Container();
const actors = new Container();
const hoopsFront = new Container();
const waterG = new Graphics();
const under = new Container(); // bubbles
const fx = new Container();
const aimDots = new Graphics();
const ui = new Container();
root.addChild(sky, clouds, pool, hoopsBack, actors, hoopsFront, waterG, under, aimDots, fx, ui);

const tex = artTexture;
const dropTex = tex(drawDrop());
const bubbleTex = [1, 2, 3].map((r) => tex(drawBubble(r)));
const slotEmpty = tex(drawSlot(false));
const slotFull = tex(drawSlot(true));

// --- Layout

let surfaceY = 500;
let maxRise = 400;
let hoopTop = 170;
let hoopBottom = 320;

const sun = new Sprite(tex(drawSun()));
sun.anchor.set(0.5);
sun.scale.set(W_PX);
clouds.addChild(sun);
const cloudTex = tex(drawCloud());
const cloudList = [0.15, 0.5, 0.7].map((at, i) => {
  const s = new Sprite(cloudTex);
  s.anchor.set(0.5);
  s.scale.set(W_PX);
  s.alpha = 0.95;
  clouds.addChild(s);
  return { s, fx: at, fy: 0.12 + (i % 2) * 0.12, speed: rand(6, 12) };
});

function layout() {
  const v = game.view;
  const depth = Math.max(250, Math.min(420, v.height * 0.34));
  surfaceY = Math.round(v.y + v.height - depth);
  hoopTop = v.y + 230;
  hoopBottom = surfaceY - 190;
  maxRise = surfaceY - REST - (v.y + 110);

  // Sky in three soft bands, distant hills, then the pool behind the water.
  sky.clear();
  const bands = [0x9fd4fb, 0xb3defd, 0xc8e8ff];
  const bh = (surfaceY - v.y) / bands.length;
  bands.forEach((c, i) => sky.rect(v.x, v.y + Math.round(i * bh), v.width, Math.ceil(bh) + 1).fill(c));
  const hill = 0x9edfa5;
  for (let x = v.x - 40; x < v.x + v.width + 120; x += 220) {
    sky.ellipse(x, surfaceY + 10, 150, 70).fill(hill);
  }
  for (let x = v.x + 70; x < v.x + v.width + 120; x += 260) {
    sky.ellipse(x, surfaceY + 16, 110, 46).fill(dark(hill, 0.08));
  }
  sky.rect(v.x, surfaceY - 6, v.width, v.height).fill(0xc8e8ff);

  pool.clear();
  const top = surfaceY + 100;
  pool.rect(v.x, top, v.width, v.y + v.height - top).fill(0xa8def7);
  const tile = 64;
  for (let x = v.x + ((-v.x % tile) + tile) % tile; x < v.x + v.width; x += tile) pool.rect(Math.round(x), top, 4, v.y + v.height - top).fill(0x8ccdf0);
  for (let y = top + 40; y < v.y + v.height; y += tile) pool.rect(v.x, Math.round(y), v.width, 4).fill(0x8ccdf0);

  sun.position.set(v.x + v.width - 120, v.y + 110);
  for (const c of cloudList) c.s.position.set(v.x + v.width * c.fx, v.y + (surfaceY - v.y) * c.fy + 40);

  resetWater();
  swimmers.forEach((s, i) => (s.homeX = homeX(i)));
  // A press started in the old layout: let go gently, the finger's place has moved.
  for (const s of swimmers) if (s.state === "press") ((s.depth = 0), release(s));
  // Hoops placed for the old screen may now be off it or out of reach: send
  // them off and bring new ones that fit.
  for (const h of hoops) if (h.state !== "out") ((h.state = "out"), (h.t = 0), (h.scored = false));
  topUpHoops(0.3);
  layoutUi();
}

// --- Water: a row of springy columns, pressed down by critters and pushed by splashes.

let cols = 0;
let wh = new Float32Array(0);
let wv = new Float32Array(0);
let ys = new Float32Array(0);

function resetWater() {
  cols = Math.ceil(game.view.width / COL) + 2;
  wh = new Float32Array(cols);
  wv = new Float32Array(cols);
  ys = new Float32Array(cols);
}

const colX = (j: number) => game.view.x + j * COL;
const colOf = (x: number) => Math.max(0, Math.min(cols - 1, Math.round((x - game.view.x) / COL)));

/** How far the pressing critters push the water down at x: a dent with slightly raised rims. */
function dip(x: number): number {
  let d = 0;
  for (const s of swimmers) if (s.state === "press") d += dipOf(s, x);
  return d;
}

function dipOf(s: Swimmer, x: number): number {
  const u = (x - s.x) / 85;
  return s.depth * 0.55 * (1 - u * u) * Math.exp(-u * u);
}

const surfaceAt = (x: number) => surfaceY + wh[colOf(x)] + dip(x);

function stepWater() {
  for (let j = 0; j < cols; j++) {
    wv[j] += -0.03 * wh[j] - 0.03 * wv[j];
    wh[j] += wv[j];
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let j = 0; j < cols; j++) {
      if (j > 0) {
        const l = 0.22 * (wh[j] - wh[j - 1]);
        wv[j - 1] += l;
      }
      if (j < cols - 1) {
        const r = 0.22 * (wh[j] - wh[j + 1]);
        wv[j + 1] += r;
      }
    }
  }
}

/** Push the water down (positive) or up around x. */
function pushWater(x: number, amount: number, width = 3) {
  const c = colOf(x);
  for (let j = c - width; j <= c + width; j++) {
    if (j < 0 || j >= cols) continue;
    wv[j] += amount * (1 - Math.abs(j - c) / (width + 1));
  }
}

function drawWater() {
  const v = game.view;
  const bottom = v.y + v.height + 4;
  for (let j = 0; j < cols; j++) ys[j] = Math.round((surfaceY + wh[j] + dip(colX(j) + COL / 2)) / W_PX) * W_PX;
  const g = waterG.clear();
  const pts: number[] = [colX(0), bottom];
  for (let j = 0; j < cols; j++) pts.push(colX(j), ys[j], colX(j) + COL, ys[j]);
  pts.push(colX(cols - 1) + COL, bottom);
  g.poly(pts).fill({ color: water, alpha: 0.62 });
  g.rect(v.x, surfaceY + 150, v.width, bottom - surfaceY - 150).fill({ color: dark(water, 0.2), alpha: 0.18 });
  for (let j = 0; j < cols; j++) {
    const x = colX(j);
    g.rect(x, ys[j], COL, W_PX).fill(foam);
    g.rect(x, ys[j] - W_PX, COL, W_PX).fill(palette.ink);
    if (j < cols - 1 && ys[j + 1] !== ys[j]) {
      const a = ys[j];
      const b = ys[j + 1];
      // A short ink wall where the water steps, on the lower column.
      if (b > a) g.rect(x + COL, a - W_PX, W_PX, b - a).fill(palette.ink);
      else g.rect(x + COL - W_PX, b - W_PX, W_PX, a - b).fill(palette.ink);
    }
  }
  // Glints drifting on the water.
  for (let i = 0; i < 6; i++) {
    const x = v.x + ((i * 173 + time * 18) % v.width);
    const y = surfaceY + 40 + ((i * 61) % 140);
    g.rect(Math.round(x / 4) * 4, Math.round(y / 4) * 4, 16 + (i % 3) * 8, 4).fill({ color: 0xffffff, alpha: 0.35 });
  }
}

// --- Sound

let noiseBuf: AudioBuffer | null = null;

/** A whoosh of water: filtered noise, bigger splashes are louder and lower. */
function splashSound(strength: number) {
  const ac = audio();
  if (!ac) return;
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = Math.max(0.15, Math.min(1.4, strength));
  const now = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  const f = ac.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.setValueAtTime(2600 + 1400 * s, now);
  f.frequency.exponentialRampToValueAtTime(350, now + 0.25 + 0.2 * s);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.09 + 0.12 * s, now + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3 + 0.25 * s);
  src.connect(f).connect(g).connect(ac.destination);
  src.start(now);
  src.stop(now + 0.6);
  tone({ freq: 320 - 80 * s, slideTo: 110, duration: 0.18, type: "sine", volume: 0.12 * s });
}

const squeak = () => [0, 120].forEach((d) => setTimeout(() => tone({ freq: 1250, slideTo: 880, duration: 0.09, type: "square", volume: 0.05 }), d));
const boing = () => tone({ freq: 180, slideTo: 620, duration: 0.25, type: "sine", volume: 0.18 });

// --- Critters

const STARTER: OwnedCritter = {
  id: "starter",
  name: "Pinni",
  look: { species: "bunny", color: palette.pink, eyes: "sparkle", mouth: "smile", cheeks: true, accessory: "none", pattern: "none" },
  source: "made",
  born: 0,
};
const owned = getCollection().filter((c) => c && c.look);
const pool0 = owned.length ? owned : [STARTER];

/**
 * How a species flies: heavy ones arc fast and land with a big splash, light
 * ones hang in the air longer. Every critter can still reach every hoop.
 */
interface Build {
  gravity: number;
  splash: number;
  bouncy?: boolean;
}
const BUILDS: Partial<Record<Species, Build>> = {
  bear: { gravity: 1.15, splash: 1.5 },
  pig: { gravity: 1.15, splash: 1.5 },
  dragon: { gravity: 1.1, splash: 1.4 },
  unicorn: { gravity: 1.1, splash: 1.3 },
  chick: { gravity: 0.82, splash: 0.7 },
  mouse: { gravity: 0.82, splash: 0.7 },
  owl: { gravity: 0.78, splash: 0.7 },
  bunny: { gravity: 0.9, splash: 0.85 },
  slime: { gravity: 1, splash: 1, bouncy: true },
  frog: { gravity: 0.95, splash: 0.9, bouncy: true },
};
const NORMAL: Build = { gravity: 1, splash: 1 };

type State = "float" | "press" | "fly";

interface Swimmer {
  owned: OwnedCritter;
  sprite: CritterSprite;
  build: Build;
  homeX: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  state: State;
  /** Bob below the water line after a landing, and its speed. */
  off: number;
  offV: number;
  pointer: number | null;
  /** Where the finger went down, and how far it has pushed. */
  sx: number;
  sy: number;
  baseX: number;
  depth: number;
  aim: number;
  level: number;
  bubbleT: number;
  flyT: number;
  flyTotal: number;
  flip: number;
  bounced: boolean;
  /** Hoops this flight went through, for the double-hoop cheer. */
  caught: number;
}

let swimmers: Swimmer[] = [];
const homeX = (i: number) => game.view.x + (game.view.width * (i + 1)) / (swimmers.length + 1);

/** Up to three critters swim in the pool: the ones passed in the URL, else a random few. */
function chooseCritters(): OwnedCritter[] {
  const wanted = critterParams();
  const first = pool0.filter((c) => wanted.includes(c.id));
  const rest = shuffle(pool0.filter((c) => !wanted.includes(c.id)));
  return [...first, ...rest].slice(0, 3);
}

function makeSwimmers() {
  for (const s of swimmers) s.sprite.destroy();
  const list = chooseCritters();
  swimmers = list.map((o) => {
    const sprite = new CritterSprite(o.look, C_PX);
    actors.addChild(sprite);
    return {
      owned: o,
      sprite,
      build: BUILDS[o.look.species] ?? NORMAL,
      homeX: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      state: "float" as State,
      off: -200,
      offV: 0,
      pointer: null,
      sx: 0,
      sy: 0,
      baseX: 0,
      depth: 0,
      aim: 0,
      level: 0,
      bubbleT: 0,
      flyT: 0,
      flyTotal: 1,
      flip: 0,
      bounced: false,
      caught: 0,
    };
  });
  swimmers.forEach((s, i) => {
    s.homeX = homeX(i);
    s.x = s.homeX;
    s.y = surfaceY - REST - 200;
    // Each drops in with a splash, one after another.
    s.state = "fly";
    s.vx = 0;
    s.vy = 0;
    s.flyT = -0.25 * i;
    s.flyTotal = 99;
    s.flip = 0;
  });
}

// --- Hoops

const HOOP_COLORS = [palette.pink, palette.mint, palette.sky, palette.lavender, palette.peach];
const BALLOON_COLORS = [palette.pink, palette.lemon, palette.mint, palette.lavender, 0xff9e80];
const hoopTex = new Map<number, { back: Texture; front: Texture }>();
const hoopTextures = (c: number) => {
  let t = hoopTex.get(c);
  if (!t) {
    t = { back: tex(drawHoop(c, "back")), front: tex(drawHoop(c, "front")) };
    hoopTex.set(c, t);
  }
  return t;
};
const balloonTex = new Map<number, Texture>();
const balloonTexture = (c: number) => {
  let t = balloonTex.get(c);
  if (!t) balloonTex.set(c, (t = tex(drawBalloon(c))));
  return t;
};

/** Half the inside height of a hoop, in design units. */
const HOOP_IN = 15 * W_PX;
const HOOP_HALF_H = 21 * W_PX;

interface Hoop {
  back: Sprite;
  front: Sprite;
  balloon: Sprite;
  ax: number;
  ay: number;
  x: number;
  y: number;
  phase: number;
  /** Arriving, waiting to be flown through, or leaving. */
  state: "in" | "wait" | "out";
  scored: boolean;
  t: number;
  fromX: number;
}

let hoops: Hoop[] = [];
let score = 0;
let roundOver = false;
const hoopCount = () => (game.view.width > 1300 ? 3 : 2);

/** Apex height and sideways speed for a critter at x to fly through (hx, hy) at the top of its arc. */
function shotFor(fromX: number, hx: number, hy: number, gravity = 1) {
  const rise = surfaceY - REST - hy;
  const vy = Math.sqrt(2 * G * gravity * rise);
  const t = vy / (G * gravity);
  return { rise, vx: (hx - fromX) / t };
}

function reachable(hx: number, hy: number) {
  return swimmers.some((s) => {
    const { rise, vx } = shotFor(s.homeX, hx, hy);
    return rise <= maxRise * 0.95 && Math.abs(vx) < MAX_VX * 0.75;
  });
}

function spawnHoop(delay = 0) {
  const v = game.view;
  let ax = 0;
  let ay = 0;
  for (let i = 0; i < 40; i++) {
    ax = rand(v.x + 150, v.x + v.width - 150);
    ay = rand(hoopTop, Math.max(hoopTop + 10, hoopBottom));
    const clear = hoops.every((h) => h.state === "out" || Math.abs(h.ax - ax) > 280);
    if (clear && reachable(ax, ay)) break;
  }
  const color = pick(HOOP_COLORS);
  const t = hoopTextures(color);
  const back = new Sprite(t.back);
  const front = new Sprite(t.front);
  for (const s of [back, front]) {
    s.anchor.set(0.5);
    s.scale.set(W_PX);
  }
  const balloon = new Sprite(balloonTexture(pick(BALLOON_COLORS.filter((c) => c !== color))));
  balloon.anchor.set(0.5, 1);
  balloon.scale.set(W_PX);
  hoopsBack.addChild(balloon, back);
  hoopsFront.addChild(front);
  const fromX = ax < v.x + v.width / 2 ? v.x - 120 : v.x + v.width + 120;
  const h: Hoop = { back, front, balloon, ax, ay, x: fromX, y: ay, phase: rand(0, 6), state: "in", scored: false, t: -delay, fromX };
  hoops.push(h);
  placeHoop(h);
}

function placeHoop(h: Hoop) {
  h.back.position.set(h.x, h.y);
  h.front.position.set(h.x, h.y);
  h.balloon.position.set(h.x + 2, h.y - HOOP_HALF_H + 8);
}

function updateHoop(h: Hoop, dt: number) {
  h.t += dt;
  const drift = (t: number) => ({ x: h.ax + Math.sin(t * 0.45 + h.phase) * 50, y: h.ay + Math.sin(t * 0.9 + h.phase) * 10 });
  if (h.state === "in") {
    if (h.t < 0) return;
    const k = Math.min(1, h.t / 1.4);
    const e = ease.outQuad(k);
    const d = drift(time);
    h.x = h.fromX + (d.x - h.fromX) * e;
    h.y = d.y + Math.sin(k * Math.PI) * -30;
    if (k >= 1) h.state = "wait";
  } else if (h.state === "wait") {
    const d = drift(time);
    h.x = d.x;
    h.y = d.y;
  } else {
    // Leaving: carried up and away by the balloon.
    const k = h.t / 1.6;
    h.y -= (180 + k * 500) * dt;
    if (h.scored) {
      const spin = Math.cos(Math.min(1, k * 1.3) * Math.PI * 4);
      h.back.scale.x = h.front.scale.x = W_PX * spin;
    }
    const a = k < 0.6 ? 1 : Math.max(0, 1 - (k - 0.6) / 0.4);
    h.back.alpha = h.front.alpha = h.balloon.alpha = a;
    if (k >= 1) {
      h.back.destroy();
      h.front.destroy();
      h.balloon.destroy();
      hoops = hoops.filter((o) => o !== h);
      return;
    }
  }
  h.balloon.rotation = Math.sin(time * 1.3 + h.phase) * 0.08;
  placeHoop(h);
}

function catchHoop(h: Hoop, s: Swimmer) {
  h.scored = true;
  h.state = "out";
  h.t = 0;
  s.caught += 1;
  score = Math.min(GOAL, score + 1);
  sparkleBurst(fx, h.x, h.y, { count: 12, dist: 130, scale: 4, colors: [palette.lemon, 0xffffff, palette.pink] });
  floatHearts(fx, h.x, h.y - 40, { count: 3, spread: 40, scale: 3, rise: 120 });
  const base = s.caught > 1 ? 784 : 659;
  [base, base * 1.26, base * 1.5, base * 2].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.1, type: "square", volume: 0.06 }), i * 70));
  s.sprite.react("happy", 1200);
  drawSlots(true);
  if (score >= GOAL) setTimeout(celebrate, 700);
  else setTimeout(() => topUpHoops(), 900);
}

// --- Floaties: a rubber duck and a swim ring bob on the water as bonus targets.

interface Floaty {
  kind: "duck" | "ring";
  sprite: Sprite;
  x: number;
  dir: number;
  speed: number;
  hop: number;
  hopV: number;
}
const floaties: Floaty[] = [];
function makeFloaties() {
  const v = game.view;
  const duck = new Sprite(tex(drawDuck()));
  duck.anchor.set(0.5, 0.8);
  duck.scale.set(W_PX);
  const ring = new Sprite(tex(drawSwimRing(palette.pink)));
  ring.anchor.set(0.5, 0.45);
  ring.scale.set(W_PX);
  actors.addChildAt(duck, 0);
  actors.addChildAt(ring, 0);
  floaties.push({ kind: "duck", sprite: duck, x: v.x + v.width * 0.3, dir: 1, speed: 22, hop: 0, hopV: 0 });
  floaties.push({ kind: "ring", sprite: ring, x: v.x + v.width * 0.72, dir: -1, speed: 16, hop: 0, hopV: 0 });
}

function updateFloaty(f: Floaty, dt: number) {
  const v = game.view;
  f.x += f.dir * f.speed * dt;
  if (f.x < v.x + 60) f.dir = 1;
  if (f.x > v.x + v.width - 60) f.dir = -1;
  f.sprite.scale.x = (f.kind === "duck" ? f.dir : 1) * W_PX;
  f.hopV += 2400 * dt;
  f.hop = Math.min(0, f.hop + f.hopV * dt);
  if (f.hop === 0) f.hopV = 0;
  const l = surfaceAt(f.x - 30);
  const r = surfaceAt(f.x + 30);
  f.sprite.position.set(f.x, (l + r) / 2 + f.hop + (f.kind === "ring" ? 2 : 6));
  f.sprite.rotation = Math.atan2(r - l, 60) * 0.8;
}

// --- Effects: drops, bubbles, ripples

interface Particle {
  sprite: Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
}
let drops: Particle[] = [];
let bubbles: (Particle & { phase: number })[] = [];
interface Ripple {
  g: Graphics;
  x: number;
  t: number;
  size: number;
}
let ripples: Ripple[] = [];

function addDrop(x: number, y: number, vx: number, vy: number) {
  if (drops.length > 160) return;
  const s = new Sprite(dropTex);
  s.anchor.set(0.5);
  s.scale.set(W_PX);
  fx.addChild(s);
  drops.push({ sprite: s, x, y, vx, vy });
}

function addBubble(x: number, y: number, size = Math.floor(rand(0, 3))) {
  if (bubbles.length > 120) return;
  const s = new Sprite(bubbleTex[size]);
  s.anchor.set(0.5);
  s.scale.set(W_PX);
  under.addChild(s);
  bubbles.push({ sprite: s, x, y, vx: rand(-20, 20), vy: -rand(70, 140) - size * 20, phase: rand(0, 6) });
}

function addRipple(x: number, size: number, delay = 0) {
  const g = new Graphics();
  fx.addChildAt(g, 0);
  ripples.push({ g, x, t: -delay, size });
}

/** Splash where a critter hits (or leaves) the water. */
function splash(x: number, strength: number, out = false) {
  const s = Math.max(0.2, strength);
  const y = surfaceAt(x);
  const n = Math.round(6 + s * 14);
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1;
    addDrop(x + rand(-30, 30), y - 4, side * rand(60, 160 + s * 160), -rand(250, 420 + s * 380));
  }
  // A tall crown of drops in the middle for big ones.
  if (s > 0.8) for (let i = 0; i < 5; i++) addDrop(x + rand(-12, 12), y - 8, rand(-50, 50), -rand(600, 800 + s * 200));
  pushWater(x, out ? -6 * s : 16 * s, 3);
  addRipple(x, s);
  addRipple(x, s * 0.8, 0.18);
  if (!out) for (let i = 0; i < 4 + s * 6; i++) addBubble(x + rand(-40, 40), y + rand(20, 70));
  splashSound(out ? s * 0.5 : s);
}

// --- Pressing and launching

/** Launch speed for a press: deeper is higher, sideways aims the other way (a slingshot). */
function launchFor(s: Swimmer) {
  const p = s.depth / MAX_DEPTH;
  const rise = MIN_RISE + (maxRise - MIN_RISE) * Math.pow(p, 0.9);
  const sub = s.y - (surfaceY - REST);
  const gr = G * s.build.gravity;
  const vy = -Math.sqrt(2 * gr * (rise + Math.max(0, sub)));
  const vx = -(s.aim / MAX_AIM) * MAX_VX;
  return { vx, vy, p, gr };
}

const pressY = (s: Swimmer) => surfaceY - REST + s.depth * 0.9;

function grab(e: FederatedPointerEvent) {
  if (roundOver) return;
  const p = root.toLocal(e.global);
  let best: Swimmer | null = null;
  let bestD = 140;
  for (const s of swimmers) {
    if (s.state !== "float") continue;
    const d = Math.hypot(p.x - s.x, p.y - s.y);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  if (!best) return;
  const s = best;
  s.state = "press";
  s.pointer = e.pointerId;
  s.sx = p.x;
  s.sy = p.y;
  s.baseX = s.x;
  s.depth = 0;
  s.aim = 0;
  s.level = 0;
  s.sprite.react("surprised", 0);
  tone({ freq: 240, duration: 0.05, type: "square", volume: 0.04 });
}

function movePress(s: Swimmer, x: number, y: number) {
  const v = game.view;
  const room = v.y + v.height - 70 - (surfaceY - REST);
  s.depth = Math.max(0, Math.min(MAX_DEPTH, room / 0.9, y - s.sy));
  s.aim = Math.max(-MAX_AIM, Math.min(MAX_AIM, x - s.sx));
  // Creaks up in pitch like a spring being squeezed, one click per step.
  const level = Math.round((s.depth / MAX_DEPTH) * 10);
  if (level !== s.level) {
    if (level > s.level) tone({ freq: 220 + level * 55, slideTo: 240 + level * 60, duration: 0.06, type: "triangle", volume: 0.09 });
    s.level = level;
  }
}

function release(s: Swimmer) {
  s.pointer = null;
  if (s.depth < 12) {
    // Just a tap: a little bob and a hello.
    s.state = "float";
    s.depth = 0;
    s.off = 14;
    s.offV = -80;
    s.sprite.calm();
    chirp(s.owned.look, s.owned.name);
    pushWater(s.x, 4, 2);
    return;
  }
  const { vx, vy, p, gr } = launchFor(s);
  // The dent springs back as a wave.
  for (let j = 0; j < cols; j++) wh[j] += dipOf(s, colX(j) + COL / 2);
  s.state = "fly";
  s.depth = 0;
  s.vx = vx;
  s.vy = vy;
  s.flyT = 0;
  s.flyTotal = (-2 * vy) / gr;
  s.flip = p > 0.72 ? (vx >= 0 ? 1 : -1) : 0;
  s.bounced = false;
  s.caught = 0;
  s.sprite.react("happy", 0);
  tone({ freq: 160 + p * 140, slideTo: 420 + p * 1100, duration: 0.2 + p * 0.15, type: "triangle", volume: 0.16 });
  for (let i = 0; i < 6 + p * 10; i++) addBubble(s.x + rand(-30, 30), s.y + rand(0, 40));
}

const stage = app.stage;
stage.eventMode = "static";
stage.hitArea = app.screen;
// Anywhere but a button: grab the nearest floating critter.
stage.on("pointerdown", (e: FederatedPointerEvent) => e.target === stage && grab(e));
stage.on("globalpointermove", (e: FederatedPointerEvent) => {
  const s = swimmers.find((o) => o.pointer === e.pointerId && o.state === "press");
  if (!s) return;
  const p = root.toLocal(e.global);
  movePress(s, p.x, p.y);
});
const up = (e: FederatedPointerEvent) => {
  const s = swimmers.find((o) => o.pointer === e.pointerId && o.state === "press");
  if (s) release(s);
};
stage.on("pointerup", up);
stage.on("pointerupoutside", up);
// The system took the touch away: let go gently instead of launching. (Pixi
// doesn't pass pointercancel on, so listen on the page.)
window.addEventListener("pointercancel", (e) => {
  const s = swimmers.find((o) => o.pointer === e.pointerId && o.state === "press");
  if (!s) return;
  s.depth = 0;
  release(s);
});

// --- Aim preview: dots along the arc up to its top, more of them for a deeper press.

const AIM_STEP = 0.06;
function drawAim() {
  aimDots.clear();
  for (const s of swimmers) {
    if (s.state !== "press" || s.depth < 12) continue;
    const { vx, vy, p, gr } = launchFor(s);
    const tTop = -vy / gr;
    const surf = surfaceY - REST;
    let shown = 0;
    for (let t = AIM_STEP; t <= tTop + 0.001; t += AIM_STEP) {
      const x = s.x + vx * t;
      const y = s.y + vy * t + 0.5 * gr * t * t;
      if (y > surf) continue;
      shown++;
      const size = shown % 3 === 0 ? 12 : 8;
      const k = t / tTop;
      const dx = Math.round(x / 4) * 4 - size / 2;
      const dy = Math.round(y / 4) * 4 - size / 2;
      const a = 1 - 0.45 * k;
      aimDots.rect(dx - 4, dy - 4, size + 8, size + 8).fill({ color: palette.ink, alpha: a });
      aimDots.rect(dx, dy, size, size).fill({ color: 0xffffff, alpha: a });
    }
    // A star where the arc tops out.
    const tx = s.x + vx * tTop;
    const ty = s.y + vy * tTop + 0.5 * gr * tTop * tTop;
    const c = p > 0.72 ? palette.pink : palette.lemon;
    const r = 8 + p * 6;
    const rx = Math.round(tx / 4) * 4;
    const ry = Math.round(ty / 4) * 4;
    const rr = Math.round(r / 4) * 4;
    aimDots.rect(rx - rr - 4, ry - 8, rr * 2 + 8, 16).fill(palette.ink);
    aimDots.rect(rx - 8, ry - rr - 4, 16, rr * 2 + 8).fill(palette.ink);
    aimDots.rect(rx - rr, ry - 4, rr * 2, 8).fill(c);
    aimDots.rect(rx - 4, ry - rr, 8, rr * 2).fill(c);
  }
}

// --- Top bar: the hoops caught this round.

const slotBar = new Container();
ui.addChild(slotBar);
function drawSlots(pop = false) {
  slotBar.removeChildren().forEach((c) => c.destroy());
  for (let i = 0; i < GOAL; i++) {
    const s = new Sprite(i < score ? slotFull : slotEmpty);
    s.anchor.set(0.5);
    s.scale.set(W_PX);
    s.x = (i - (GOAL - 1) / 2) * 72;
    slotBar.addChild(s);
    if (pop && i === score - 1) {
      s.scale.set(W_PX * 1.6);
      void tween(300, (k) => s.scale.set(W_PX * (1.6 - 0.6 * k)), ease.outBack, s);
    }
  }
}

const nextBtn = new IconButton(tex(drawArrow()), () => nextRound(), { size: 150, iconScale: 5, color: palette.lemon });
nextBtn.visible = false;
ui.addChild(nextBtn);

function layoutUi() {
  const v = game.view;
  slotBar.position.set(v.x + v.width / 2, v.y + 56);
  nextBtn.position.set(v.x + v.width / 2, v.y + (surfaceY - v.y) / 2 + 20);
}

// --- Rounds

function celebrate() {
  roundOver = true;
  for (const h of hoops) if (h.state !== "out") ((h.state = "out"), (h.t = 0));
  confettiRain(ui, game.view, 60);
  [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.12, type: "square", volume: 0.06 }), i * 110));
  // Everyone does a happy jump.
  swimmers.forEach((s, i) => {
    setTimeout(() => {
      if (s.state === "press") s.pointer = null;
      if (s.state !== "fly") {
        s.state = "fly";
        s.depth = 0;
        s.vx = 0;
        s.vy = -Math.sqrt(2 * G * s.build.gravity * 260);
        s.flyT = 0;
        s.flyTotal = (-2 * s.vy) / (G * s.build.gravity);
        s.flip = i % 2 ? -1 : 1;
        s.caught = 0;
        s.bounced = true;
        splash(s.x, 0.6, true);
      }
      s.sprite.react("happy", 2000);
      chirp(s.owned.look, s.owned.name, { happy: true });
      floatHearts(fx, s.x, s.y - 60, { count: 3, spread: 30, scale: 3 });
    }, 300 + i * 350);
  });
  setTimeout(() => {
    nextBtn.visible = true;
    nextBtn.scale.set(0);
    void tween(300, (k) => nextBtn.scale.set(k), ease.outBack, nextBtn);
  }, 1800);
}

function nextRound() {
  if (!roundOver) return;
  tone({ freq: 660, slideTo: 1320, duration: 0.18, type: "square", volume: 0.07 });
  nextBtn.visible = false;
  startRound(pool0.length > 3);
}

function startRound(newCritters: boolean) {
  score = 0;
  roundOver = false;
  drawSlots();
  if (newCritters || !swimmers.length) makeSwimmers();
  topUpHoops(0.6);
}

/** Bring in hoops until there are enough waiting (none once the round is won). */
function topUpHoops(delay = 0) {
  if (roundOver || !swimmers.length) return;
  const have = hoops.filter((h) => h.state !== "out").length;
  for (let i = 0; i < hoopCount() - have; i++) spawnHoop(delay + i * 0.5);
}

// --- Per-frame

let time = 0;

function updateSwimmer(s: Swimmer, dt: number) {
  const v = game.view;
  const c = s.sprite;
  if (s.state === "fly") {
    s.flyT += dt;
    if (s.flyT < 0) {
      c.visible = false;
      return;
    }
    c.visible = true;
    const gr = G * s.build.gravity;
    const px = s.x;
    const py = s.y;
    s.vy += gr * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    // Soft walls at the sides so nobody flies away.
    if (s.x < v.x + 60) ((s.x = v.x + 60), (s.vx = Math.abs(s.vx) * 0.6));
    if (s.x > v.x + v.width - 60) ((s.x = v.x + v.width - 60), (s.vx = -Math.abs(s.vx) * 0.6));
    // Leaving the water.
    const surf = surfaceAt(s.x);
    if (py > surf - 10 && s.y <= surf - 10 && s.vy < 0) splash(s.x, Math.min(1, -s.vy / 1400), true);
    // Through a hoop: crossing its middle line inside the opening, or right through the middle.
    if (!roundOver) {
      for (const h of hoops) {
        if (h.state === "out" || h.state === "in") continue;
        const crossed = (px - h.x) * (s.x - h.x) <= 0 && px !== s.x;
        let through = false;
        if (crossed) {
          const k = (h.x - px) / (s.x - px);
          const yy = py + (s.y - py) * k;
          through = Math.abs(yy - h.y) < HOOP_IN;
        }
        if (!through) through = Math.hypot(s.x - h.x, s.y - h.y) < HOOP_IN * 0.7;
        if (through) catchHoop(h, s);
      }
    }
    // Landing.
    if (s.vy > 0 && s.y >= surf - REST + 6) {
      const ring = floaties.find((f) => f.kind === "ring" && Math.abs(f.x - s.x) < 70);
      const duck = floaties.find((f) => f.kind === "duck" && Math.abs(f.x - s.x) < 70);
      if ((ring || s.build.bouncy) && !s.bounced && s.flyTotal < 50) {
        // Boing! Back up for a little extra hop.
        s.bounced = true;
        s.vy = -Math.max(500, s.vy * 0.6);
        s.y = surf - REST + 6;
        s.flip = 0;
        boing();
        if (ring) {
          ring.hopV = 0;
          ring.sprite.scale.y = W_PX * 0.6;
          void tween(300, (k) => (ring.sprite.scale.y = W_PX * (0.6 + 0.4 * ease.outBack(k))), ease.linear, ring.sprite);
          sparkleBurst(fx, ring.x, surf - 20, { count: 8, dist: 80, scale: 3 });
        } else pushWater(s.x, 6, 2);
      } else {
        const strength = Math.min(1.3, (s.vy / 1300) * s.build.splash);
        s.state = "float";
        s.off = 10;
        s.offV = s.vy * 0.28 * s.build.splash;
        s.vx *= 0.25;
        splash(s.x, strength);
        if (s.caught === 0) s.sprite.calm();
        if (duck) {
          duck.hopV = -700;
          squeak();
          floatHearts(fx, duck.x, surf - 60, { count: 2, spread: 20, scale: 2.5, rise: 100 });
          s.sprite.react("happy", 900);
        }
      }
    }
    // Spin: a somersault on big shots, else a lean along the arc.
    const k = Math.min(1, s.flyT / Math.max(0.1, s.flyTotal));
    c.rotation = s.flip ? s.flip * Math.PI * 2 * ease.outQuad(k) : Math.max(-0.35, Math.min(0.35, s.vx / 1600));
    const stretch = Math.min(0.22, Math.abs(s.vy) / 4500);
    c.scale.set(1 - stretch * 0.5, 1 + stretch);
  } else if (s.state === "press") {
    const p = s.depth / MAX_DEPTH;
    s.x = s.baseX + (s.aim / MAX_AIM) * 26;
    const target = pressY(s);
    s.y += (target - s.y) * Math.min(1, dt * 18);
    c.rotation = (-s.aim / MAX_AIM) * 0.3;
    // Squashed like a spring: wider and flatter the deeper it goes, with a tremble near full power.
    const shake = p > 0.85 ? Math.sin(time * 60) * 0.02 : 0;
    c.scale.set(1 + 0.18 * p + shake, 1 - 0.24 * p - shake);
    s.bubbleT += dt * (2 + p * 30);
    while (s.bubbleT > 1) {
      s.bubbleT -= 1;
      addBubble(s.x + rand(-40, 40), s.y + rand(-30, 30), p > 0.6 ? Math.floor(rand(0, 3)) : Math.floor(rand(0, 2)));
    }
  } else {
    // Floating: bob back up after a landing, drift home to its own spot.
    s.offV += (-70 * s.off - 7 * s.offV) * dt;
    s.off += s.offV * dt;
    s.vx *= Math.exp(-dt * 2);
    s.x += s.vx * dt;
    const toHome = s.homeX - s.x;
    s.x += Math.sign(toHome) * Math.min(Math.abs(toHome), 70 * dt);
    s.y = surfaceAt(s.x) - REST + s.off + Math.sin(time * 2 + s.homeX) * 3;
    c.rotation = (surfaceAt(s.x + 30) - surfaceAt(s.x - 30)) / 200 + (Math.abs(toHome) > 4 ? Math.sin(time * 9) * 0.05 : 0);
    c.scale.set(1);
    if (Math.random() < dt * 0.4) addBubble(s.x + rand(-30, 30), surfaceY + rand(30, 60), 0);
  }
  c.update(dt);
  c.position.set(Math.round(s.x), Math.round(s.y));
}

let acc = 0;
actors.sortableChildren = true;
makeFloaties();
game.onResize(() => layout());
startRound(true);

app.ticker.add((ticker: Ticker) => {
  const dt = Math.min(0.05, ticker.deltaMS / 1000);
  time += dt;
  const v = game.view;

  acc += dt;
  while (acc > 1 / 60) {
    acc -= 1 / 60;
    stepWater();
  }

  for (const cl of cloudList) {
    cl.s.x += cl.speed * dt;
    if (cl.s.x > v.x + v.width + 80) cl.s.x = v.x - 80;
  }
  sun.rotation = Math.sin(time * 0.8) * 0.06;

  for (const h of [...hoops]) updateHoop(h, dt);
  for (const s of swimmers) updateSwimmer(s, dt);
  for (const f of floaties) updateFloaty(f, dt);
  // Flying critters go in front of the floaties.
  for (const s of swimmers) s.sprite.zIndex = s.state === "fly" ? 2 : 1;

  drops = drops.filter((d) => {
    d.vy += 1700 * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.sprite.position.set(Math.round(d.x), Math.round(d.y));
    if (d.vy > 0 && d.y > surfaceAt(d.x)) {
      if (Math.random() < 0.3) pushWater(d.x, 1.2, 0);
      d.sprite.destroy();
      return false;
    }
    return true;
  });
  bubbles = bubbles.filter((b) => {
    b.y += b.vy * dt;
    b.x += Math.sin(time * 5 + b.phase) * 30 * dt + b.vx * dt;
    b.sprite.position.set(Math.round(b.x / 4) * 4, Math.round(b.y / 4) * 4);
    if (b.y < surfaceAt(b.x) + 8) {
      b.sprite.destroy();
      return false;
    }
    return true;
  });
  ripples = ripples.filter((r) => {
    r.t += dt;
    r.g.clear();
    if (r.t < 0) return true;
    const k = r.t / 0.9;
    if (k >= 1) {
      r.g.destroy();
      return false;
    }
    const rx = 30 + k * (90 + 110 * r.size);
    const y = surfaceY + 6;
    r.g.ellipse(r.x, y, rx, rx * 0.16).stroke({ color: 0xffffff, width: 4, alpha: (1 - k) * 0.9 });
    return true;
  });

  drawWater();
  drawAim();
});

// Hooks for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  const screen = (x: number, y: number) => {
    const g = root.toGlobal({ x, y });
    return { x: Math.round(g.x), y: Math.round(g.y) };
  };
  (window as unknown as { splashHoops: unknown }).splashHoops = {
    get score() {
      return score;
    },
    get roundOver() {
      return roundOver;
    },
    /** Drop the first critter from above a floaty, to see the duck squeak or the ring bounce. */
    dropOn: (kind: "duck" | "ring") => {
      const f = floaties.find((o) => o.kind === kind)!;
      const s = swimmers[0];
      Object.assign(s, { state: "fly", x: f.x, y: surfaceY - 300, vx: 0, vy: 0, flyT: 0, flyTotal: 1, flip: 0, bounced: false, caught: 0 });
    },
    nextButton: () => (nextBtn.visible ? screen(nextBtn.x, nextBtn.y) : null),
    swimmers: () => swimmers.map((s) => ({ ...screen(s.x, s.y), state: s.state, species: s.owned.look.species })),
    hoops: () => hoops.map((h) => ({ ...screen(h.x, h.y), state: h.state })),
    /**
     * A press (finger down and up, in screen pixels) that sends a floating
     * critter through a waiting hoop, aimed where the hoop will be.
     */
    plan: (lead = 0.9) => {
      const h = hoops.find((o) => o.state === "wait");
      if (!h) return null;
      for (const s of swimmers) {
        if (s.state !== "float") continue;
        const gr = s.build.gravity;
        const hx = h.ax + Math.sin((time + lead) * 0.45 + h.phase) * 50;
        const hy = h.ay + Math.sin((time + lead) * 0.9 + h.phase) * 10;
        // Pressed position and arc solved together: depth sets the rise, aim the sideways speed.
        const { rise } = shotFor(s.x, hx, hy, gr);
        const p = Math.pow(Math.max(0, (rise - MIN_RISE) / (maxRise - MIN_RISE)), 1 / 0.9);
        if (p > 1) continue;
        const depth = p * MAX_DEPTH;
        const sub = depth * 0.9;
        const vy = Math.sqrt(2 * G * gr * (rise + sub));
        const t = vy / (G * gr);
        let aim = 0;
        for (let i = 0; i < 4; i++) {
          const launchX = s.x + (aim / MAX_AIM) * 26;
          const vx = (hx - launchX) / t;
          aim = Math.max(-MAX_AIM, Math.min(MAX_AIM, (-vx / MAX_VX) * MAX_AIM));
        }
        const start = screen(s.x, s.y);
        const end = screen(s.x + aim, s.y + depth);
        return { start, end };
      }
      return null;
    },
  };
}
