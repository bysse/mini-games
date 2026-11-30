import "@shared/base.css";
import { Container, FederatedPointerEvent, Graphics, Sprite, type Texture, Ticker } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection, type OwnedCritter } from "@shared/collection";
import { drawCritter, type CritterLook } from "@shared/critter";
import { CritterSprite, critterTexture } from "@shared/critter-sprite";
import { confettiRain, floatHearts, sparkleBurst, sparkleTexture } from "@shared/effects";
import { strings } from "@shared/i18n";
import { clamp } from "@shared/math";
import { critterParam } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import { EMPTY, mix } from "@shared/pixel-draw";
import { pick, rand } from "@shared/random";
import { tone } from "@shared/sound";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton } from "@shared/ui";
import { chirp } from "@shared/voice";
import { drawArrowIcon } from "../doll-house/art";
import {
  drawBigPillow,
  drawCloud,
  drawFarCloud,
  drawGroundTile,
  drawPillow,
  drawRainbow,
  drawStar,
  drawStarSlot,
  drawTiltIcon,
  grass,
} from "./art";

const GAME_ID = "bounce-tower";

const text = strings({
  en: { title: "Bounce Tower" },
  sv: { title: "Studstornet" },
});
document.title = text.title;

const game = await createGame({ width: 1024, height: 768 });
addBackButton();
const { root, app } = game;
const tex = artTexture;

/** Design units per art pixel: the world (clouds, pillows, stars) and the critter. */
const P = 4;
const C = 2.5;
/** The play column is the design width; the sky bleeds past it on wide screens. */
const COL = 1024;

// Physics, in design units and seconds. A normal bounce rises about 300 units,
// platforms are 150–175 apart, so every jump has room to spare.
const GRAV = 1500;
const JUMP = 960;
const PILLOW_JUMP = 1100;
const MAX_SPEED = 1000;

// --- Layers

const bg = new Graphics();
const far = new Container();
const world = new Container();
const groundLayer = new Container();
const platformLayer = new Container();
const starLayer = new Container();
const heroLayer = new Container();
const fx = new Container();
world.addChild(groundLayer, platformLayer, starLayer, heroLayer, fx);
const ui = new Container();
root.addChild(bg, far, world, ui);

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

/** Distance from the critter's centre to the bottom of its art, in design units. */
function footOffset(look: CritterLook): number {
  const art = drawCritter(look);
  let bottom = art.h - 1;
  outer: for (; bottom > 0; bottom--) for (let x = 0; x < art.w; x++) if (art.get(x, bottom) !== EMPTY) break outer;
  return (bottom + 1 - art.h / 2) * C;
}

/** The hero: a container standing at the critter's feet, so squash and stretch keep the feet put. */
const hero = new Container();
heroLayer.addChild(hero);
let critter = new CritterSprite(who().look, C);
let foot = footOffset(who().look);
critter.y = -foot;
hero.addChild(critter);

// --- Art

const cloudTex = tex(drawCloud());
const goalCloudTex = tex(drawCloud(84));
const pillowColors = [palette.pink, palette.mint, palette.peach, palette.sky, palette.lemon];
const pillowTex = new Map(pillowColors.map((c) => [c, tex(drawPillow(c))]));
const starTex = tex(drawStar());
const slotEmpty = tex(drawStarSlot(false));
const slotFull = tex(drawStarSlot(true));
const groundTex = tex(drawGroundTile());
const farCloudTex = [tex(drawFarCloud(0xbfe6ff)), tex(drawFarCloud(0xd6ccff)), tex(drawFarCloud(0xffd3ea))];
const rainbow = new Sprite(tex(drawRainbow()));
rainbow.anchor.set(0.5, 1);
rainbow.scale.set(P);
const rescue = new Sprite(tex(drawBigPillow()));
rescue.anchor.set(0.5, 0);
rescue.scale.set(P);
rescue.visible = false;

// --- The round: platforms going up to a goal cloud with a rainbow

type Kind = "ground" | "cloud" | "pillow" | "goal" | "rescue";

interface Platform {
  kind: Kind;
  x: number;
  /** Top surface (where the feet land), world y; up is negative. */
  y: number;
  /** Half the catch width. Wider than the art so near misses still land. */
  half: number;
  sprite?: Sprite;
  /** How far the feet sink into it, i.e. its art top is this far above `y`. */
  sink: number;
  baseX: number;
  drift: number;
  phase: number;
  squash: number;
}

interface Star {
  x: number;
  y: number;
  sprite: Sprite;
  taken: boolean;
}

const LEVEL_KEY = `${GAME_ID}:level`;
let level = Math.max(0, load<number>(LEVEL_KEY, 0) | 0);

let platforms: Platform[] = [];
let stars: Star[] = [];
let ground: Platform;
let goal: Platform;
const rescuePad: Platform = { kind: "rescue", x: COL / 2, y: 0, half: COL, sink: 2 * P, baseX: COL / 2, drift: 0, phase: 0, squash: 0 };
let rescueOn = false;
let lastLand: Platform;
let state: "play" | "won" = "play";

const hero$ = { x: COL / 2, y: 0, vx: 0, vy: -JUMP };
let squashT = 0;
let camTop = 0;
let time = 0;

function makePlatform(kind: Kind, x: number, y: number, texture?: Texture, sink = 0, half = 0): Platform {
  let sprite: Sprite | undefined;
  if (texture) {
    sprite = new Sprite(texture);
    sprite.anchor.set(0.5, 0);
    sprite.scale.set(P);
    sprite.position.set(x, y - sink);
    platformLayer.addChild(sprite);
  }
  return { kind, x, y, half: half || (texture ? (texture.width * P) / 2 + 30 : 0), sprite, sink, baseX: x, drift: 0, phase: 0, squash: 0 };
}

function buildRound() {
  for (const l of [groundLayer, platformLayer, starLayer, far]) l.removeChildren().forEach((c) => c !== rainbow && c !== rescue && c.destroy());
  platforms = [];
  stars = [];

  // Meadow at the bottom.
  for (let i = -6; i < 10; i++) {
    const t = new Sprite(groundTex);
    t.scale.set(P);
    t.position.set(i * 64 * P, -6 * P);
    groundLayer.addChild(t);
  }
  groundLayer.addChild(new Graphics().rect(-2000, 22 * P - 1, COL + 4000, 3000).fill(grass));
  ground = makePlatform("ground", COL / 2, 0, undefined, 0, COL * 2);
  platforms.push(ground);

  const n = Math.min(10 + level * 2, 22);
  let x = COL / 2;
  let y = 0;
  for (let i = 1; i <= n; i++) {
    y -= rand(150, 175);
    // Sideways hops of 90–280 units: always some steering, never a long dash.
    let dir = pick([-1, 1]);
    if (x < 300) dir = 1;
    else if (x > COL - 300) dir = -1;
    x = clamp(x + dir * rand(90, 280), 130, COL - 130);
    const pillow = Math.random() < 0.3;
    const p = pillow
      ? makePlatform("pillow", x, y, pillowTex.get(pick(pillowColors))!, 3 * P)
      : makePlatform("cloud", x, y, cloudTex, 5 * P);
    // From the third round some clouds drift gently side to side.
    if (!pillow && level >= 2 && i > 1 && Math.random() < 0.35) {
      p.drift = rand(50, 80);
      p.phase = rand(0, Math.PI * 2);
      p.baseX = clamp(x, 130 + p.drift, COL - 130 - p.drift);
    }
    platforms.push(p);
  }
  // Stars hang in the arc above some platforms, so bouncing straight up catches them.
  const count = clamp(Math.round(n / 3), 3, 7);
  const spots = platforms.slice(1).filter((_, i) => i % 3 === 1).slice(0, count);
  for (const p of spots) {
    const s = new Sprite(starTex);
    s.anchor.set(0.5);
    s.scale.set(P);
    const sx = clamp(p.baseX + rand(-50, 50), 80, COL - 80);
    const sy = p.y - rand(210, 240);
    s.position.set(sx, sy);
    starLayer.addChild(s);
    stars.push({ x: sx, y: sy, sprite: s, taken: false });
  }

  // The goal: a big cloud with a rainbow behind it.
  y -= 190;
  goal = makePlatform("goal", COL / 2, y, goalCloudTex, 5 * P);
  platforms.push(goal);
  rainbow.position.set(COL / 2, y + 2 * P);
  platformLayer.addChildAt(rainbow, platformLayer.getChildIndex(goal.sprite!));
  rescue.visible = false;
  rescueOn = false;
  platformLayer.addChild(rescue);

  // Far clouds and twinkles drift past slower than the world.
  const depth = 0.35;
  for (let fy = 300; fy > y * depth - 900; fy -= rand(120, 220)) {
    const s = new Sprite(farCloudTex[clamp(Math.floor((fy / (y * depth)) * 3), 0, 2)]);
    s.anchor.set(0.5);
    s.scale.set(P);
    s.position.set(rand(-500, COL + 500), fy);
    s.alpha = 0.9;
    far.addChild(s);
  }
  for (let fy = (y * depth) / 2; fy > y * depth - 900; fy -= rand(40, 90)) {
    const s = new Sprite(sparkleTexture(pick([0xffffff, palette.lemon])));
    s.anchor.set(0.5);
    s.scale.set(pick([2, 3]));
    s.position.set(rand(-500, COL + 500), fy);
    far.addChild(s);
  }

  hero$.x = COL / 2;
  hero$.y = 0;
  hero$.vx = 0;
  hero$.vy = -JUMP;
  lastLand = ground;
  state = "play";
  critter.calm();
  camTop = cameraTarget();
  drawSlots();
  nextBtn.visible = false;
}

// --- Camera: the platform last landed on sits low on screen; follow the critter up, and down when it falls.

function cameraTarget(): number {
  const h = game.view.height;
  // At the top, lift the goal up a little to leave room for the next button.
  if (state === "won") return goal.y - 0.55 * h;
  let t = Math.min(lastLand.y - 0.72 * h, hero$.y - foot * 2 - 0.3 * h);
  t = Math.max(t, hero$.y + 140 - h);
  // Show the rescue pillow as soon as it puffs in.
  if (rescueOn) t = Math.max(t, rescuePad.y + 110 - h);
  return Math.min(t, 24 * P - h + 120);
}

// --- Sky: stepped bands from day blue through lavender to pink near the top.

const SKY: [number, number][] = [
  [0, 0xbfe6ff],
  [0.55, 0xd6ccff],
  [1, 0xffd3ea],
];
function skyAt(y: number): number {
  const f = clamp(y / goal.y, 0, 1);
  for (let i = 1; i < SKY.length; i++) {
    if (f <= SKY[i][0]) return mix(SKY[i - 1][1], SKY[i][1], (f - SKY[i - 1][0]) / (SKY[i][0] - SKY[i - 1][0]));
  }
  return SKY[SKY.length - 1][1];
}
function drawSky() {
  const v = game.view;
  bg.clear();
  const BAND = 64;
  const first = Math.floor(camTop / BAND) * BAND;
  for (let wy = first; wy < camTop + v.height; wy += BAND) {
    const sy = v.y + wy - camTop;
    bg.rect(v.x, sy, v.width, BAND + 1).fill(skyAt(wy + BAND / 2));
  }
}

// --- HUD: stars found, a progress track up the side, critter switch, tilt toggle, next button.

const slotBar = new Container();
const track = new Graphics();
const trackStar = new Sprite(starTex);
trackStar.anchor.set(0.5);
trackStar.scale.set(3);
const trackHead = new Sprite(critterTexture(who().look));
trackHead.anchor.set(0.5);
trackHead.scale.set(1.1);
ui.addChild(slotBar, track, trackStar, trackHead);

function drawSlots() {
  slotBar.removeChildren().forEach((c) => c.destroy());
  stars.forEach((s, i) => {
    const sp = new Sprite(s.taken ? slotFull : slotEmpty);
    sp.anchor.set(0.5);
    sp.scale.set(4);
    sp.x = (i - (stars.length - 1) / 2) * 72;
    slotBar.addChild(sp);
  });
}

const switchBtn = new IconButton(critterTexture(who().look), () => switchCritter(), { size: 96, iconScale: 1.5, color: palette.lemon });
switchBtn.visible = critters.length > 1;
const TILT_KEY = `${GAME_ID}:tilt`;
let tiltOn = false;
const canTilt = typeof window.DeviceOrientationEvent !== "undefined";
const tiltBtn = new IconButton(tex(drawTiltIcon()), () => void toggleTilt(), { size: 80, iconScale: 2.6 });
tiltBtn.visible = canTilt;
const nextBtn = new IconButton(tex(drawArrowIcon()), () => nextRound(), { size: 150, iconScale: 5, color: palette.lemon });
nextBtn.visible = false;
ui.addChild(switchBtn, tiltBtn, nextBtn);

let trackTop = 0;
let trackBottom = 0;
let trackX = 0;
function layoutUi() {
  const v = game.view;
  slotBar.position.set(v.x + v.width / 2, v.y + 48);
  switchBtn.position.set(v.x + v.width - 70, v.y + 64);
  tiltBtn.position.set(v.x + v.width - (switchBtn.visible ? 180 : 64), v.y + 58);
  // Below the goal cloud, clear of the critter and the rainbow.
  nextBtn.position.set(v.x + v.width / 2, v.y + v.height - Math.min(150, v.height * 0.16));
  trackX = v.x + v.width - 34;
  trackTop = v.y + 170;
  trackBottom = v.y + v.height - 50;
  track.clear();
  for (let y = trackTop + 30; y < trackBottom; y += 16) track.rect(trackX - 3, y - 3, 6, 6).fill(0xffffff);
  trackStar.position.set(trackX, trackTop);
}
game.onResize(() => layoutUi());

function switchCritter() {
  if (state !== "play") return;
  index = (index + 1) % critters.length;
  save(LAST_KEY, who().id);
  const next = new CritterSprite(who().look, C);
  foot = footOffset(who().look);
  next.y = -foot;
  hero.addChild(next);
  critter.destroy();
  critter = next;
  switchBtn.setTexture(critterTexture(who().look));
  trackHead.texture = critterTexture(who().look);
  chirp(who().look, who().name);
}

// --- Steering: a finger anywhere pulls the critter towards its column; optional tilt.

let fingerId: number | null = null;
let fingerX: number | null = null;
const toCol = (e: FederatedPointerEvent) => world.toLocal(e.global).x;
const stage = app.stage;
stage.eventMode = "static";
stage.hitArea = app.screen;
stage.on("pointerdown", (e: FederatedPointerEvent) => {
  // Anywhere but on a button.
  if (fingerId !== null || e.target !== stage) return;
  fingerId = e.pointerId;
  fingerX = toCol(e);
});
stage.on("globalpointermove", (e: FederatedPointerEvent) => {
  if (e.pointerId === fingerId) fingerX = toCol(e);
});
const endSteer = (e: FederatedPointerEvent) => {
  if (e.pointerId !== fingerId) return;
  fingerId = null;
  fingerX = null;
};
stage.on("pointerup", endSteer);
stage.on("pointerupoutside", endSteer);
// Pixi doesn't pass the browser's pointercancel on; let go of the steering
// finger when the system takes the touch away, or when the page is hidden.
const releaseFinger = () => {
  fingerId = null;
  fingerX = null;
};
window.addEventListener("pointercancel", (e) => {
  if (e.pointerId === fingerId) releaseFinger();
});
window.addEventListener("blur", releaseFinger);

/** Sideways tilt in degrees, positive to the right, whichever way the tablet is held. */
let tilt = 0;
function onOrient(e: DeviceOrientationEvent) {
  const angle = screen.orientation?.angle ?? 0;
  const beta = e.beta ?? 0;
  const gamma = e.gamma ?? 0;
  tilt = angle === 90 ? beta : angle === 270 || angle === -90 ? -beta : angle === 180 ? -gamma : gamma;
}
async function setTilt(on: boolean) {
  if (on) {
    const req = (window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
    if (req) {
      try {
        if ((await req()) !== "granted") on = false;
      } catch {
        on = false;
      }
    }
  }
  tiltOn = on;
  tilt = 0;
  window.removeEventListener("deviceorientation", onOrient);
  if (on) window.addEventListener("deviceorientation", onOrient);
  tiltBtn.setSelected(on);
  save(TILT_KEY, on);
}
async function toggleTilt() {
  await setTilt(!tiltOn);
  tone({ freq: tiltOn ? 660 : 440, slideTo: tiltOn ? 990 : 330, duration: 0.12, type: "square", volume: 0.05 });
}
// Tilt stays off unless it was switched on here before (iOS asks again after a tap).
if (canTilt && load<boolean>(TILT_KEY, false) && !("requestPermission" in window.DeviceOrientationEvent)) void setTilt(true);

// --- Sounds

const puff = () => tone({ freq: rand(520, 600), slideTo: 900, duration: 0.09, type: "triangle", volume: 0.08 });
function boing(deep = false) {
  const f = deep ? 110 : 170;
  tone({ freq: f, slideTo: f * 3, duration: deep ? 0.42 : 0.3, type: "sine", volume: 0.22 });
  setTimeout(() => tone({ freq: f * 2, slideTo: f * 2.6, duration: 0.18, type: "triangle", volume: 0.06 }), 90);
}
const thump = () => tone({ freq: 240, slideTo: 380, duration: 0.12, type: "sine", volume: 0.12 });

// --- Bouncing

function land(p: Platform) {
  const pillowy = p.kind === "pillow" || p.kind === "rescue";
  hero$.y = p.y;
  hero$.vy = -(p.kind === "pillow" ? PILLOW_JUMP : JUMP);
  squashT = 1;
  p.squash = 1;
  if (p.kind === "rescue") {
    boing(true);
    critter.react("happy", 900);
    floatHearts(fx, hero$.x, p.y - 40, { count: 3, spread: 60, scale: 3, rise: 140 });
  } else if (pillowy) boing();
  else if (p.kind === "ground") thump();
  else puff();
  if (p.kind === "cloud" || p.kind === "goal") sparkleBurst(fx, hero$.x, p.y, { count: 4, dist: 60, scale: 2.5, colors: [0xffffff] });

  if (p.kind !== "rescue") {
    lastLand = p;
    if (rescueOn) hideRescue();
  }
  if (p.kind === "goal") void win();
}

/** A missed jump: the big pillow puffs in a little below the last platform. */
function showRescue() {
  rescueOn = true;
  rescuePad.y = Math.max(lastLand.y + 175, hero$.y + 60);
  rescue.position.set(COL / 2, rescuePad.y - rescuePad.sink);
  rescue.visible = true;
  rescue.alpha = 0;
  tone({ freq: 700, slideTo: 380, duration: 0.35, type: "sine", volume: 0.06 });
  void tween(220, (k) => {
    rescue.alpha = k;
    rescue.scale.set(P * (0.7 + 0.3 * k), P * k);
  }, ease.outBack, rescue);
}
function hideRescue() {
  rescueOn = false;
  void tween(300, (k) => (rescue.alpha = 1 - k), ease.inQuad, rescue).then(() => {
    if (!rescueOn) rescue.visible = false;
  });
}

function collect(s: Star, i: number) {
  s.taken = true;
  sparkleBurst(fx, s.x, s.y, { count: 8, dist: 90, scale: 3 });
  [880, 1175].forEach((f, j) => setTimeout(() => tone({ freq: f, duration: 0.08, type: "square", volume: 0.06 }), j * 80));
  critter.react("happy", 600);
  const sp = s.sprite;
  void tween(350, (k) => {
    sp.scale.set(P * (1 + k));
    sp.alpha = 1 - k;
    sp.y = s.y - k * 50;
  }, ease.outQuad, sp).then(() => (sp.visible = false));
  drawSlots();
  const slot = slotBar.children[i];
  if (slot) {
    slot.scale.set(6.5);
    void tween(250, (k) => slot.scale.set(6.5 - 2.5 * k), ease.outQuad, slot);
  }
}

async function win() {
  state = "won";
  hero$.vx = 0;
  hero$.vy = 0;
  critter.react("happy", 0);
  chirp(who().look, who().name, { happy: true });
  const top = goal.y - 140;
  sparkleBurst(fx, COL / 2, top, { count: 14, dist: 220, scale: 4 });
  floatHearts(fx, hero$.x, goal.y - 80, { count: 5, spread: 100, scale: 3.5, rise: 200 });
  confettiRain(ui, game.view, 60);
  [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.12, type: "square", volume: 0.06 }), i * 110));
  level += 1;
  save(LEVEL_KEY, level);
  for (let i = 0; i < 3; i++) {
    await new Promise((r) => setTimeout(r, 380));
    if (state !== "won") return;
    void critter.hop(40);
  }
  nextBtn.visible = true;
  nextBtn.scale.set(0);
  void tween(300, (k) => nextBtn.scale.set(k), ease.outBack, nextBtn);
}

function nextRound() {
  if (state !== "won" || !nextBtn.visible) return;
  nextBtn.visible = false;
  tone({ freq: 660, slideTo: 1320, duration: 0.18, type: "square", volume: 0.07 });
  void tween(250, (k) => (world.alpha = far.alpha = 1 - k), ease.inQuad, world).then(() => {
    buildRound();
    void tween(300, (k) => (world.alpha = far.alpha = k), ease.outQuad, world);
  });
}

function step(dt: number) {
  // Sideways.
  if (fingerX !== null) hero$.vx = clamp((fingerX - hero$.x) * 7, -MAX_SPEED, MAX_SPEED);
  else if (tiltOn && Math.abs(tilt) > 3) hero$.vx += (clamp(tilt / 25, -1, 1) * MAX_SPEED * 0.8 - hero$.vx) * Math.min(1, dt * 6);
  else hero$.vx *= Math.exp(-dt * 6);
  hero$.x = clamp(hero$.x + hero$.vx * dt, 60, COL - 60);
  if (Math.abs(hero$.vx) > 150) critter.lookToward(Math.sign(hero$.vx), 0.2);

  // Up and down.
  const prev = hero$.y;
  hero$.vy += GRAV * dt;
  hero$.y += hero$.vy * dt;
  if (hero$.vy > 0) {
    let hit: Platform | null = null;
    const pads = rescueOn ? [...platforms, rescuePad] : platforms;
    for (const p of pads) {
      if (prev <= p.y + 1 && hero$.y >= p.y && Math.abs(hero$.x - p.x) <= p.half && (!hit || p.y < hit.y)) hit = p;
    }
    if (hit) land(hit);
    else if (!rescueOn && lastLand !== ground && hero$.y > lastLand.y + 50) {
      showRescue();
      critter.react("surprised", 500);
    }
  }

  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    if (!s.taken && Math.hypot(s.x - hero$.x, s.y - (hero$.y - foot)) < 90) collect(s, i);
  }
}

// --- Start

save(LAST_KEY, who().id);
buildRound();
chirp(who().look, who().name);

app.ticker.add((ticker: Ticker) => {
  const dt = Math.min(0.05, ticker.deltaMS / 1000);
  time += dt;
  for (const p of platforms) {
    if (p.drift) {
      p.x = p.baseX + Math.sin(time * 0.9 + p.phase) * p.drift;
      if (p.sprite) p.sprite.x = p.x;
    }
  }
  if (state === "play") step(dt);
  critter.update(dt);

  // Squash on landing, a little stretch in the air.
  squashT = Math.max(0, squashT - dt * 6);
  const stretch = state === "play" ? clamp(Math.abs(hero$.vy) / 9000, 0, 0.08) : 0;
  const sq = Math.sin(squashT * Math.PI) * 0.22;
  hero.scale.set(1 + sq - stretch * 0.6, 1 - sq + stretch);
  hero.position.set(hero$.x, hero$.y);

  for (const p of [...platforms, rescuePad]) {
    const s = p === rescuePad ? (rescue.visible ? rescue : undefined) : p.sprite;
    if (!s || p.squash <= 0) continue;
    p.squash = Math.max(0, p.squash - dt * 4);
    const k = Math.sin(p.squash * Math.PI);
    s.y = p.y - p.sink + k * 3 * P;
    s.scale.set(P * (1 + k * 0.05), P * (1 - k * 0.08));
  }
  for (const s of stars) if (!s.taken) s.sprite.y = s.y + Math.sin(time * 3 + s.x) * 6;
  if (state === "won" && Math.random() < dt * 4) sparkleBurst(fx, COL / 2 + rand(-180, 180), goal.y - rand(60, 200), { count: 1, dist: 10, scale: 3 });

  // Camera.
  const target = cameraTarget();
  camTop += (target - camTop) * (1 - Math.exp(-dt * 3.5));
  const v = game.view;
  world.y = v.y - camTop;
  far.y = (v.y - camTop) * 0.35;
  drawSky();

  // Progress up the side.
  const f = clamp(hero$.y / goal.y, 0, 1);
  trackHead.position.set(trackX, trackBottom - (trackBottom - trackTop - 30) * f);
});

// Hooks for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  const screen = (x: number, y: number) => {
    const g = world.toGlobal({ x, y });
    return { x: Math.round(g.x), y: Math.round(g.y) };
  };
  (window as unknown as { bounceTower: unknown }).bounceTower = {
    /** Screen position of the platform after the last one landed on. */
    next: () => {
      const i = platforms.indexOf(lastLand);
      const p = platforms[Math.min(i + 1, platforms.length - 1)];
      return { ...screen(p.x, p.y), kind: p.kind };
    },
    hero: () => ({ ...screen(hero$.x, hero$.y), vy: hero$.vy }),
    get state() {
      return state;
    },
    get level() {
      return level;
    },
    get landed() {
      return platforms.indexOf(lastLand);
    },
    get count() {
      return platforms.length;
    },
    get rescue() {
      return rescueOn;
    },
    stars: () => stars.filter((s) => s.taken).length + "/" + stars.length,
    nextRound,
  };
}
