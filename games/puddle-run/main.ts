import "@shared/base.css";
import { Container, Graphics, Rectangle, Sprite, type Texture, Ticker, TilingSprite } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection, type OwnedCritter } from "@shared/collection";
import { CritterSprite, critterTexture } from "@shared/critter-sprite";
import { confettiRain, floatHearts, pixelBurst, sparkleBurst } from "@shared/effects";
import { strings } from "@shared/i18n";
import { playMusic, stopMusic } from "@shared/music";
import { critterParam } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import type { PixelArt } from "@shared/pixel-draw";
import { pick, rand } from "@shared/random";
import { season } from "@shared/season";
import { tone } from "@shared/sound";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton, label } from "@shared/ui";
import { chirp } from "@shared/voice";
import { drawArrowIcon, drawHouseIcon } from "../doll-house/art";
import {
  drawBerry,
  drawClouds,
  drawDot,
  drawFence,
  drawFrontDecor,
  drawGrassEdge,
  drawHand,
  drawHills,
  drawHouse,
  drawLawn,
  drawMushroom,
  drawPath,
  drawPorch,
  drawPuddle,
  drawPuff,
  drawSnail,
  drawSun,
  drawTrees,
  drawWeatherBit,
  HOUSE_DOOR,
  THEMES,
} from "./art";
import { airTime, BODY, BOUNCE, type Course, GRAVITY, JUMP, type Kind, makeCourse, SPEED } from "./course";

const GAME_ID = "puddle-run";

const text = strings({
  en: { title: "Puddle Run" },
  sv: { title: "Pölhoppet" },
});
document.title = text.title;

const game = await createGame({ width: 1024, height: 768 });
addBackButton();
const { root, app } = game;
const theme = THEMES[season()];

/** Design units per art pixel: everything in the garden, and the critter. */
const P = 4;
const CRITTER_PX = 2.5;

const cache = new Map<string, Texture>();
const tex = (key: string, draw: () => PixelArt) => {
  let t = cache.get(key);
  if (!t) cache.set(key, (t = artTexture(draw())));
  return t;
};

// --- Layers, back to front. Parallax strips scroll at a fraction of the path.

const sky = new Graphics();
const sun = new Sprite(tex("sun", drawSun));
sun.anchor.set(0.5);
sun.scale.set(P);

const strip = (t: Texture, factor: number) => {
  const s = new TilingSprite({ texture: t, width: 100, height: t.height });
  s.tileScale.set(P);
  return { s, factor };
};
const clouds = strip(tex("clouds", drawClouds), 0.04);
const hillsFar = strip(tex("hillsFar", () => drawHills(theme, false)), 0.1);
const hillsNear = strip(tex("hillsNear", () => drawHills(theme, true)), 0.2);
const trees = strip(tex("trees", () => drawTrees(theme)), 0.38);
const fence = strip(tex("fence", () => drawFence(theme)), 0.65);
const backGrass = strip(tex("backGrass", () => drawGrassEdge(theme, 61)), 1);
const path = strip(tex("path", () => drawPath(theme)), 1);
const frontEdge = strip(tex("frontEdge", () => drawGrassEdge(theme, 67)), 1);
const lawn = strip(tex("lawn", () => drawLawn(theme)), 1);
const decor = strip(tex("decor", () => drawFrontDecor(theme)), 1.3);
const strips = [clouds, hillsFar, hillsNear, trees, fence, backGrass, path, frontEdge, lawn, decor];

/** The world: things on the path, moved left as the critter runs. */
const world = new Container();
const trail = new Container();
const things = new Container();
const runnerLayer = new Container();
const fx = new Container();
world.addChild(trail, things, runnerLayer, fx);
const weather = new Container();
const ui = new Container();
/** Catches taps anywhere that isn't a button. */
const tapArea = new Graphics();
/** Everything in the garden; zoomed in a little in portrait so it isn't tiny under a tall sky. */
const scene = new Container();
scene.addChild(sky, sun, ...strips.slice(0, 9).map((p) => p.s), world, decor.s, weather);
root.addChild(scene, tapArea, ui);
let zoom = 1;
/** The visible area in scene units. */
const sv = new Rectangle();

// --- Critters

const STARTER: OwnedCritter = {
  id: "starter",
  name: "Pinni",
  look: { species: "bunny", color: palette.pink, eyes: "sparkle", mouth: "smile", cheeks: true, accessory: "none", pattern: "none" },
  source: "made",
  born: 0,
};
const owned = getCollection().filter((c) => c && c.look);
const critters = owned.length ? owned : [STARTER];
const LAST_KEY = `${GAME_ID}:last`;
const wanted = critterParam() ?? load<string | null>(LAST_KEY, null);
let index = Math.max(0, critters.findIndex((c) => c.id === wanted));
const who = () => critters[index];

let critter = new CritterSprite(who().look, CRITTER_PX);
const shadow = new Graphics().ellipse(0, 0, 44, 10).fill({ color: palette.ink, alpha: 0.18 });
runnerLayer.addChild(shadow, critter);

// --- Layout. The path runs along the bottom; in portrait there's more sky and lawn.

/** Screen x of the critter, and the y of its feet on the path. */
let runX = 0;
let runY = 0;

function layout() {
  const full = game.view;
  // Zoom in up to 1.25x when the screen is taller than 4:3, keeping enough path in view to see what's coming.
  zoom = Math.min(1.25, Math.max(1, (full.height / full.width) * (4 / 3) * 0.9));
  scene.scale.set(zoom);
  sv.x = full.x / zoom;
  sv.y = full.y / zoom;
  sv.width = full.width / zoom;
  sv.height = full.height / zoom;
  const v = sv;
  const depth = Math.min(420, Math.max(184, v.height * 0.25));
  const groundY = v.y + v.height - depth;
  runY = groundY + 72;
  runX = v.x + v.width * 0.26;

  // Sky in a few flat bands, retro style.
  sky.clear();
  const bands = 6;
  const skyH = groundY - v.y;
  for (let i = 0; i < bands; i++) {
    const k = i / (bands - 1);
    const c = mixColor(theme.skyTop, theme.skyBottom, k);
    sky.rect(v.x, v.y + (skyH * i) / bands, v.width, skyH / bands + 1).fill(c);
  }
  sky.rect(v.x, groundY - 4, v.width, v.y + v.height - groundY + 4).fill(theme.skyBottom);
  sun.position.set(v.x + v.width * 0.8, Math.max(v.y + 150, groundY - 470));

  const place = (p: { s: TilingSprite }, bottom: number) => {
    p.s.x = v.x;
    p.s.width = v.width;
    p.s.y = bottom - p.s.height;
  };
  for (const p of strips) p.s.height = p.s.texture.height * P;
  clouds.s.y = Math.max(v.y + 110, groundY - 520);
  clouds.s.x = v.x;
  clouds.s.width = v.width;
  place(hillsFar, groundY + 8);
  place(hillsNear, groundY + 8);
  place(trees, groundY + 6);
  place(fence, groundY + 14);
  place(backGrass, groundY + 40);
  path.s.x = v.x;
  path.s.width = v.width;
  path.s.y = groundY + 36;
  path.s.height = runY + 30 - path.s.y;
  place(frontEdge, runY + 40);
  lawn.s.x = v.x;
  lawn.s.width = v.width;
  lawn.s.y = runY + 40;
  lawn.s.height = v.y + v.height - lawn.s.y;
  decor.s.x = v.x;
  decor.s.width = v.width;
  decor.s.y = runY + 44 + Math.min(80, (v.y + v.height - runY - 140) * 0.3);
  tapArea.clear().rect(full.x, full.y, full.width, full.height).fill({ color: 0xffffff, alpha: 0.001 });
  layoutUi();
  scroll();
}

function mixColor(a: number, b: number, t: number) {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s;
  return ch(16) | ch(8) | ch(0);
}

// --- The run

type Phase = "ready" | "run" | "done";
let phase: Phase = "ready";
let course: Course = makeCourse();
/** How far the critter has run, in world units. */
let dist = 0;
let speed = 0;
/** Height of the critter's feet above the path, and its upward speed. */
let height = 0;
let vy = 0;
/** A tap shortly before landing still counts as a hop. */
let buffered = 0;
/** After a bump: running slower for a moment. */
let slow = 0;
let berries = 0;
let hopped = false;
let time = 0;

interface Thing {
  kind: Kind;
  x: number;
  sprite: Sprite;
  /** Hopped over, bumped, or bounced on. */
  done: boolean;
}
interface Berry {
  x: number;
  y: number;
  sprite: Sprite;
  taken: boolean;
}
let hazards: Thing[] = [];
let berryItems: Berry[] = [];
let house: Sprite | null = null;
let porch: Sprite | null = null;

const puddleTex = tex("puddle", () => drawPuddle(theme));
const snailTex = tex("snail", () => drawSnail(theme));
const snailHideTex = tex("snailHide", () => drawSnail(theme, true));
const mushroomTex = tex("mushroom", drawMushroom);
const berryTex = tex("berry", () => drawBerry(theme.berry));
const puffTex = tex("puff", () => drawPuff(theme.snow ? 0xffffff : 0xfff4e0));

function buildCourse() {
  things.removeChildren().forEach((c) => c.destroy());
  trail.removeChildren().forEach((c) => c.destroy());
  course = makeCourse();
  hazards = course.hazards.map((h) => {
    const s = new Sprite(h.kind === "puddle" ? puddleTex : h.kind === "snail" ? snailTex : mushroomTex);
    s.anchor.set(0.5, 1);
    s.scale.set(P);
    s.position.set(h.x, h.kind === "puddle" ? 16 : 6);
    things.addChild(s);
    return { kind: h.kind, x: h.x, sprite: s, done: false };
  });
  berryItems = course.berries.map((b) => {
    const s = new Sprite(berryTex);
    s.anchor.set(0.5);
    s.scale.set(P);
    s.position.set(b.x, -b.y);
    things.addChild(s);
    return { x: b.x, y: b.y, sprite: s, taken: false };
  });
  const look = who().look;
  house = new Sprite(tex(`house-${look.color}`, () => drawHouse(theme, look.color)));
  house.anchor.set((HOUSE_DOOR.x + 1) / house.texture.width, (HOUSE_DOOR.y + 1) / house.texture.height);
  house.scale.set(P);
  house.position.set(course.length, 8);
  porch = new Sprite(tex("porch", () => drawPorch(theme)));
  porch.anchor.set(0.5, 1);
  porch.scale.set(P);
  porch.position.set(course.length + 150, 14);
  things.addChildAt(house, 0);
  things.addChild(porch);
}

function resetRun() {
  buildCourse();
  dist = 0;
  speed = 0;
  height = 0;
  vy = 0;
  slow = 0;
  buffered = 0;
  berries = 0;
  hopped = false;
  critter.alpha = 1;
  critter.scale.set(1);
  critter.rotation = 0;
  critter.calm();
  shadow.visible = true;
  updateBerryCount(false);
  scroll();
}

/** Move the world and every parallax strip to match `dist`. */
function scroll() {
  world.position.set(runX - dist, runY);
  for (const p of strips) p.s.tilePosition.x = -dist * p.factor - (p === clouds ? time * 6 : 0);
  // Only draw what's near the screen.
  const v = sv;
  const left = dist - (runX - v.x) - 200;
  const right = dist + (v.x + v.width - runX) + 200;
  for (const c of things.children) c.visible = c.x > left - 200 && c.x < right + 200;
  placeCritter();
  updateProgress();
}

let runBob = 0;
function placeCritter() {
  const bob = height === 0 && phase === "run" ? Math.abs(Math.sin(runBob)) * 9 : 0;
  critter.position.set(dist, -BODY - height - bob);
  shadow.position.set(dist, 2);
  const s = Math.max(0.35, 1 - height / 500);
  shadow.scale.set(s);
  shadow.alpha = s;
}

// --- Tapping: start, then hop.

function tap() {
  if (phase === "ready") return start();
  if (phase !== "run") return;
  if (height === 0) hop(JUMP);
  else buffered = 0.2;
}

function hop(v: number) {
  vy = v;
  height = Math.max(height, 0.01);
  buffered = 0;
  if (v === JUMP) {
    tone({ freq: 420, slideTo: 840, duration: 0.14, type: "square", volume: 0.05 });
    if (!hopped) {
      hopped = true;
      hideHint();
    }
  }
}

function start() {
  phase = "run";
  switchBtn.visible = false;
  hideHint();
  critter.react("happy", 700);
  void critter.hop(40);
  chirp(who().look, who().name);
  playMusic("dance");
}

tapArea.eventMode = "static";
tapArea.on("pointerdown", tap);
window.addEventListener("keydown", (e) => {
  if (e.code === "Space" || e.code === "ArrowUp") tap();
});

// --- Bumps, hops, bounces and berries

function bump(t: Thing) {
  t.done = true;
  slow = 1;
  critter.react("surprised", 900);
  vy = 380;
  height = Math.max(height, 0.01);
  void tween(500, (k) => (critter.rotation = Math.sin(k * Math.PI * 3) * 0.25 * (1 - k)), ease.linear, critter);
  if (t.kind === "puddle") {
    const blue = theme.snow ? [0xffffff, 0xcfe9ff] : [0x8fcff7, 0xffffff, 0x5fa8e8];
    pixelBurst(fx, t.x, -10, { count: 14, dist: 110, colors: blue, scale: 10 });
    tone({ freq: 700, slideTo: 180, duration: 0.25, type: "sine", volume: 0.12 });
    setTimeout(() => tone({ freq: 500, slideTo: 150, duration: 0.18, type: "sine", volume: 0.08 }), 90);
    const s = t.sprite;
    void tween(400, (k) => s.scale.set(P * (1 + Math.sin(k * Math.PI) * 0.15), P * (1 - Math.sin(k * Math.PI) * 0.3)), ease.linear, s);
  } else {
    t.sprite.texture = snailHideTex;
    tone({ freq: 260, slideTo: 170, duration: 0.18, type: "triangle", volume: 0.12 });
    setTimeout(() => {
      if (!t.sprite.destroyed) t.sprite.texture = snailTex;
    }, 2000);
  }
}

function cleared(t: Thing) {
  t.done = true;
  critter.react("happy", 600);
  sparkleBurst(fx, t.x, -30, { count: 6, dist: 70, scale: 3 });
  tone({ freq: 880, duration: 0.07, type: "triangle", volume: 0.07 });
  setTimeout(() => tone({ freq: 1320, duration: 0.09, type: "triangle", volume: 0.07 }), 70);
}

function bounce(t: Thing) {
  t.done = true;
  hop(BOUNCE);
  critter.react("happy", 1200);
  tone({ freq: 200, slideTo: 900, duration: 0.32, type: "sine", volume: 0.16 });
  const s = t.sprite;
  void tween(450, (k) => {
    const w = Math.sin(k * Math.PI * 2.5) * (1 - k);
    s.scale.set(P * (1 + w * 0.25), P * (1 - w * 0.3));
  }, ease.linear, s);
}

function collect(b: Berry) {
  b.taken = true;
  berries++;
  const s = b.sprite;
  const n = berries;
  tone({ freq: 988 + (n % 5) * 60, duration: 0.07, type: "square", volume: 0.05 });
  setTimeout(() => tone({ freq: 1319 + (n % 5) * 80, duration: 0.08, type: "square", volume: 0.05 }), 60);
  sparkleBurst(fx, s.x, s.y, { count: 5, dist: 40, scale: 2.5, colors: [palette.lemon, palette.pink] });
  // Fly up to the counter.
  const from = s.getGlobalPosition();
  ui.addChild(s);
  s.position.copyFrom(ui.toLocal(from));
  const to = berryIcon.getGlobalPosition();
  const x0 = s.x;
  const y0 = s.y;
  const end = ui.toLocal(to);
  void tween(420, (k) => {
    s.position.set(x0 + (end.x - x0) * k, y0 + (end.y - y0) * k - Math.sin(k * Math.PI) * 60);
  }, ease.inQuad, s).then(() => {
    s.destroy();
    updateBerryCount(true);
  });
}

// --- Arriving home

async function arrive() {
  phase = "done";
  stopMusic();
  const c = critter;
  c.react("happy", 0);
  chirp(who().look, who().name, { happy: true });
  await c.hop(50);
  await c.hop(50);
  // In through the door.
  const y0 = c.y;
  shadow.visible = false;
  await tween(450, (k) => {
    c.y = y0 - k * 10;
    c.scale.set(1 - k * 0.7);
    c.alpha = 1 - k * k;
  }, ease.inQuad, c);
  if (house) {
    const h = house;
    void tween(500, (k) => h.scale.set(P * (1 + Math.sin(k * Math.PI) * 0.08), P * (1 + Math.sin(k * Math.PI) * 0.12)), ease.linear, h);
    floatHearts(fx, h.x, -160, { count: 6, spread: 90, scale: 3, rise: 200 });
    sparkleBurst(fx, h.x, -110, { count: 14, dist: 180, scale: 4 });
  }
  confettiRain(ui, game.view, 60);
  [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.12, type: "square", volume: 0.06 }), i * 110));
  // Show off the berries picked.
  setTimeout(() => {
    void tween(600, (k) => berryBar.scale.set(1 + Math.sin(k * Math.PI) * 0.5), ease.linear, berryBar);
    if (berries > 0) floatHearts(ui, berryBar.x, berryBar.y + 20, { count: 3, spread: 40, scale: 2.5, rise: 90 });
  }, 700);
  setTimeout(() => {
    switchBtn.visible = critters.length > 1;
    nextBtn.visible = true;
    nextBtn.scale.set(0);
    void tween(300, (k) => nextBtn.scale.set(k), ease.outBack, nextBtn);
  }, 1100);
}

function again() {
  if (phase !== "done") return;
  nextBtn.visible = false;
  // Hidden during the fade too, so a switch tap can't start a second reset.
  switchBtn.visible = false;
  tone({ freq: 660, slideTo: 1320, duration: 0.18, type: "square", volume: 0.07 });
  void tween(220, (k) => (world.alpha = 1 - k), ease.inQuad, world).then(() => {
    resetRun();
    void tween(260, (k) => (world.alpha = k), ease.outQuad, world);
    start();
  });
}

// --- Top bar: berries picked, how far to the house, critter switch.

const berryBar = new Container();
const berryIcon = new Sprite(berryTex);
berryIcon.anchor.set(0.5);
berryIcon.scale.set(P);
const berryCount = label("0", { fontSize: 64 });
berryCount.anchor.set(0, 0.5);
berryCount.x = 34;
berryBar.addChild(berryIcon, berryCount);

function updateBerryCount(pop: boolean) {
  berryCount.text = String(berries);
  if (pop) void tween(200, (k) => berryIcon.scale.set(P * (1.4 - 0.4 * k)), ease.outQuad, berryIcon);
}

const track = new Container();
const trackDots: Sprite[] = [];
const dotTex = tex("dot", () => drawDot(palette.paper));
const dotDoneTex = tex("dotDone", () => drawDot(palette.lemon));
const TRACK_DOTS = 12;
for (let i = 0; i < TRACK_DOTS; i++) {
  const d = new Sprite(dotTex);
  d.anchor.set(0.5);
  d.scale.set(3);
  track.addChild(d);
  trackDots.push(d);
}
const trackHouse = new Sprite(tex("houseIcon", drawHouseIcon));
trackHouse.anchor.set(0.5, 0.8);
trackHouse.scale.set(1.8);
const trackCritter = new Sprite(critterTexture(who().look));
trackCritter.anchor.set(0.5);
trackCritter.scale.set(1.25);
track.addChild(trackHouse, trackCritter);
let trackW = 400;

function updateProgress() {
  const k = Math.min(1, dist / course.length);
  trackCritter.x = -trackW / 2 + k * trackW;
  trackCritter.y = height > 0 ? -Math.min(14, height / 20) : 0;
  trackDots.forEach((d, i) => (d.texture = (i + 0.5) / TRACK_DOTS <= k ? dotDoneTex : dotTex));
}

const switchBtn = new IconButton(critterTexture(who().look), () => switchCritter(), { size: 96, iconScale: 1.5, color: palette.lemon });
switchBtn.visible = critters.length > 1;
const nextBtn = new IconButton(tex("arrow", drawArrowIcon), () => again(), { size: 150, iconScale: 5, color: palette.lemon });
nextBtn.visible = false;

/** A hand tapping, until the first hop. */
const hint = new Container();
const hand = new Sprite(tex("hand", drawHand));
hand.anchor.set(0.3, 0);
hand.scale.set(P);
const ring = new Graphics();
hint.addChild(ring, hand);
let hintOn = true;
function hideHint() {
  hintOn = false;
  hint.visible = false;
}
function showHint() {
  hintOn = true;
  hint.visible = true;
}

ui.addChild(berryBar, track, switchBtn, nextBtn, hint);

function layoutUi() {
  const v = game.view;
  berryBar.position.set(v.x + 130, v.y + 58);
  switchBtn.position.set(v.x + v.width - 70, v.y + 64);
  trackW = Math.min(520, v.width - 470);
  track.position.set(v.x + v.width / 2 + 10, v.y + 62);
  trackDots.forEach((d, i) => (d.x = -trackW / 2 + ((i + 0.5) / TRACK_DOTS) * trackW));
  trackHouse.x = trackW / 2 + 34;
  trackHouse.y = 8;
  const ground = runY * zoom;
  nextBtn.position.set(v.x + v.width / 2, v.y + Math.min(v.height * 0.4, ground - 330));
  hint.position.set(v.x + v.width * 0.58, ground - 330);
}

function switchCritter() {
  if (phase === "run") return;
  index = (index + 1) % critters.length;
  save(LAST_KEY, who().id);
  const next = new CritterSprite(who().look, CRITTER_PX);
  runnerLayer.addChild(next);
  critter.destroy();
  critter = next;
  placeCritter();
  switchBtn.setTexture(critterTexture(who().look));
  trackCritter.texture = critterTexture(who().look);
  chirp(who().look, who().name);
  if (phase === "done") {
    // The new critter heads off to its own house.
    again();
  } else {
    // Its own house waits at the end.
    buildCourse();
    void critter.hop(40);
  }
}

// --- Weather: petals, butterflies, leaves or snow drifting by.

interface Bit {
  s: Sprite;
  vx: number;
  vy: number;
  phase: number;
}
const bits: Bit[] = [];
const bitColors =
  theme.weather === "leaves" ? [0xf5964f, 0xe5604e, palette.lemon] : theme.weather === "butterflies" ? [palette.lemon, palette.lavender, palette.pink] : [palette.pink, 0xffd1e3];
const bitTex = bitColors.map((c, i) => tex(`bit-${i}`, () => drawWeatherBit(theme.weather, c)));
const BIT_RATE = theme.weather === "snow" ? 9 : theme.weather === "butterflies" ? 0.8 : 3;

function updateWeather(dt: number) {
  const v = sv;
  if (Math.random() < dt * BIT_RATE) {
    const s = new Sprite(pick(bitTex));
    s.anchor.set(0.5);
    s.scale.set(theme.weather === "snow" ? pick([3, 4]) : P);
    weather.addChild(s);
    if (theme.weather === "butterflies") {
      // Butterflies flutter in from the right instead of falling.
      s.position.set(v.x + v.width + 30, rand(runY - 420, runY - 120));
      bits.push({ s, vx: rand(-40, 30), vy: rand(-12, 12), phase: rand(0, 6) });
    } else {
      s.position.set(rand(v.x, v.x + v.width + 300), v.y - 20);
      bits.push({ s, vx: rand(-30, 10), vy: theme.weather === "snow" ? rand(60, 110) : rand(40, 80), phase: rand(0, 6) });
    }
  }
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i];
    b.phase += dt;
    b.s.x += (b.vx - speed * 0.5) * dt + Math.sin(b.phase * 2) * 0.6;
    b.s.y += b.vy * dt;
    if (theme.weather === "butterflies") {
      b.s.scale.x = P * (0.35 + 0.65 * Math.abs(Math.sin(b.phase * 9)));
      b.s.y += Math.sin(b.phase * 3) * 1.2;
    } else if (theme.weather !== "snow") b.s.rotation = Math.sin(b.phase * 2.5) * 0.6;
    if (b.s.y > runY + 60 || b.s.x < v.x - 40 || b.s.x > v.x + v.width + 400) {
      b.s.destroy();
      bits.splice(i, 1);
    }
  }
}

// --- Dust puffs from running feet

let puffT = 0;
function dropPuff() {
  const s = new Sprite(puffTex);
  s.anchor.set(0.5);
  s.scale.set(P);
  s.position.set(dist - 26, -6);
  trail.addChild(s);
  const x0 = s.x;
  void tween(500, (k) => {
    s.x = x0 - 20 * k;
    s.y = -6 - 16 * k;
    s.alpha = 0.9 * (1 - k);
    s.scale.set(P * (0.6 + k * 0.6));
  }, ease.outQuad, s).then(() => s.destroy());
}

// --- Main loop

/** Collision half-widths (around the thing's middle) and how high it reaches. */
const HIT: Record<Kind, { w: number; h: number }> = {
  puddle: { w: 44, h: 14 },
  snail: { w: 34, h: 50 },
  mushroom: { w: 40, h: 64 },
};
const FEET = 20;
/** The run slows down over this stretch before the house. */
const BRAKE = 520;

function step(dt: number) {
  if (phase === "run") {
    const left = course.length - dist;
    let target = SPEED * (1 - slow * 0.7);
    if (left < BRAKE) target = Math.min(target, Math.max(70, SPEED * (left / BRAKE)));
    speed += (target - speed) * Math.min(1, dt * 6);
    slow = Math.max(0, slow - dt * 0.9);
    dist = Math.min(course.length, dist + speed * dt);
    if (dist >= course.length - 2 && height === 0) {
      dist = course.length;
      speed = 0;
      void arrive();
    }
  }

  // Hop physics.
  if (height > 0) {
    vy -= GRAVITY * dt;
    height += vy * dt;
    if (height <= 0) {
      height = 0;
      vy = 0;
      if (phase === "run") {
        tone({ freq: 220, duration: 0.05, type: "triangle", volume: 0.05 });
        dropPuff();
        if (buffered > 0) hop(JUMP);
      }
    }
  }
  buffered = Math.max(0, buffered - dt);

  if (phase === "run") {
    for (const t of hazards) {
      if (t.done) continue;
      const dx = dist - t.x;
      const hit = HIT[t.kind];
      if (t.kind === "mushroom") {
        if (Math.abs(dx) < hit.w && height < hit.h && vy <= 0) bounce(t);
      } else if (Math.abs(dx) < hit.w + FEET && height < hit.h) bump(t);
      else if (dx > hit.w + FEET) cleared(t);
      // Snails creep along a little while they're in view.
      if (t.kind === "snail" && dx > -700 && dx < 0) {
        t.x -= 8 * dt;
        t.sprite.x = t.x;
      }
    }
    for (const b of berryItems) {
      if (!b.taken && Math.abs(b.x - dist) < 56 && Math.abs(b.y - (BODY + height)) < 80) collect(b);
    }
    runBob += dt * speed * 0.03;
    if (height === 0 && speed > 120) {
      puffT += dt;
      if (puffT > 0.22) {
        puffT = 0;
        dropPuff();
      }
    }
    // Lean into the run, tip back a little on the way up.
    if (slow === 0) critter.rotation = height > 0 ? Math.max(-0.15, Math.min(0.2, -vy / 6000)) : 0.06;
    // Remind with the hand if the first puddle is near and nobody has hopped yet.
    if (!hopped && !hintOn && hazards[0] && hazards[0].x - dist < 520 && hazards[0].x - dist > 0) showHint();
  }
  // Berries twinkle and bob.
  for (const b of berryItems) if (!b.taken) b.sprite.y = -b.y + Math.sin(time * 4 + b.x * 0.01) * 4;
  // The tapping hand bobs, with a ring for each tap.
  if (hintOn) {
    const k = (time * 1.6) % 1;
    hand.y = Math.sin(Math.min(1, k * 2) * Math.PI) * 18;
    ring.clear();
    if (k > 0.25 && k < 0.75) {
      const r = 20 + (k - 0.25) * 120;
      ring.circle(8, 4, r).stroke({ width: 6, color: palette.paper, alpha: 1 - (k - 0.25) * 2 });
    }
  }
  if (phase === "done" && house && Math.random() < dt * 1.2) sparkleBurst(fx, house.x + rand(-100, 100), rand(-220, -60), { count: 1, dist: 10, scale: 3 });
}

save(LAST_KEY, who().id);
game.onResize(() => layout());
resetRun();

app.ticker.add((ticker: Ticker) => {
  const dt = Math.min(0.05, ticker.deltaMS / 1000);
  time += dt;
  critter.update(dt);
  step(dt);
  updateWeather(dt);
  scroll();
});

// Hooks for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  (window as unknown as { puddleRun: unknown }).puddleRun = {
    get state() {
      return { phase, dist, height, speed, berries, length: course.length, hazards: hazards.map((h) => ({ kind: h.kind, x: h.x, done: h.done })) };
    },
    tap,
    airTime: airTime(JUMP),
    /** Jump this many world units before the next hazard (or never, if null). */
    next: () => hazards.find((h) => !h.done && h.kind !== "mushroom" && h.x > dist) ?? null,
  };
}
