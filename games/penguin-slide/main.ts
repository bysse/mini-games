import "@shared/base.css";
import { Container, FederatedPointerEvent, Graphics, Sprite, type Texture, Ticker, TilingSprite } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection, type OwnedCritter } from "@shared/collection";
import type { CritterLook } from "@shared/critter";
import { CritterSprite, critterTexture } from "@shared/critter-sprite";
import { confettiRain, floatHearts, sparkleBurst } from "@shared/effects";
import { strings } from "@shared/i18n";
import { critterParam } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import { pick, rand, shuffle } from "@shared/random";
import { tone } from "@shared/sound";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton, label } from "@shared/ui";
import { chirp } from "@shared/voice";
import {
  BODY_H,
  BODY_W,
  BUMP_W,
  DRIFT_H,
  DRIFT_W,
  type DriftFace,
  drawAgainIcon,
  drawBody,
  drawBump,
  drawDragHand,
  drawDrift,
  drawDrop,
  drawFish,
  drawPool,
  drawPoolIcon,
  drawPuff,
  drawRing,
  drawRipple,
  drawShadow,
  drawSnowTile,
  drawTree,
  FISH_COLORS,
  HEAD_AT,
  RING_HOLE,
  SNOW,
} from "./art";

const GAME_ID = "penguin-slide";

const text = strings({
  en: { title: "Penguin Slide" },
  sv: { title: "Pingvinrutschen" },
});
document.title = text.title;

const game = await createGame({ width: 1024, height: 768, background: SNOW });
addBackButton();
const { root, app } = game;
const tex = artTexture;

/** One art pixel, in design units: the hill and everything on it, and the penguin. */
const W = 4;
const C = 2.5;

// --- Layers. The hill scrolls up past the penguin; everything on it (penguin
// included) lives in `world`, sorted by how far down the hill it stands so
// nearer things cover farther ones.
const ground = new TilingSprite({ texture: tex(drawSnowTile()), width: 100, height: 100 });
ground.tileScale.set(W);
const world = new Container();
world.sortableChildren = true;
const trail = new Graphics();
trail.zIndex = -1e9;
world.addChild(trail);
const fx = new Container();
const ui = new Container();
root.addChild(ground, world, fx, ui);

// --- Critters: only penguins can slide on their bellies.

const STARTER: OwnedCritter = {
  id: "starter",
  name: "Plupp",
  look: { species: "penguin", color: 0x7b83d6, eyes: "sparkle", mouth: "smile", cheeks: true, accessory: "none", pattern: "none" },
  source: "made",
  born: 0,
};
const penguins = getCollection().filter((c) => c?.look?.species === "penguin");
const critters = penguins.length ? penguins : [STARTER];
const LAST_KEY = `${GAME_ID}:last`;
const wanted = critterParam() ?? load<string | null>(LAST_KEY, null);
let index = Math.max(0, critters.findIndex((c) => c.id === wanted));
const who = () => critters[index];

// --- The penguin: its critter head with a round body, flippers out, behind it.

const bodyCache = new Map<number, [Texture, Texture]>();
const bodyTextures = (color: number) => {
  let t = bodyCache.get(color);
  if (!t) {
    t = [tex(drawBody(color, 0)), tex(drawBody(color, 1))];
    bodyCache.set(color, t);
  }
  return t;
};
const shadowTex = tex(drawShadow());
const rippleTex = tex(drawRipple());

class Slider extends Container {
  /** Everything that lifts off the ground in a jump. */
  readonly fig = new Container();
  readonly critter: CritterSprite;
  private readonly body = new Sprite();
  private readonly shadow = new Sprite(shadowTex);
  private readonly ripple = new Sprite(rippleTex);
  private readonly frames: [Texture, Texture];
  private time = Math.random() * 5;
  swimming = false;

  constructor(readonly look: CritterLook) {
    super();
    this.critter = new CritterSprite(look, C);
    this.frames = bodyTextures(look.color);
    this.body.texture = this.frames[0];
    this.body.anchor.set((HEAD_AT.x + 1) / (BODY_W + 2), (HEAD_AT.y + 1) / (BODY_H + 2));
    this.body.scale.set(C);
    this.shadow.anchor.set(0.5);
    this.shadow.scale.set(C);
    this.shadow.alpha = 0.35;
    this.shadow.y = 10 * C;
    this.ripple.anchor.set(0.5);
    this.ripple.scale.set(C);
    this.ripple.y = 16 * C;
    this.ripple.visible = false;
    this.fig.addChild(this.body, this.critter, this.ripple);
    this.addChild(this.shadow, this.fig);
  }

  /** In the pool: just the head above a ring of water. */
  swim(on: boolean) {
    this.swimming = on;
    this.body.visible = this.shadow.visible = !on;
    this.ripple.visible = on;
  }

  update(dt: number, lift: number, flapping: boolean) {
    this.time += dt;
    this.critter.update(dt);
    this.fig.y = this.swimming ? Math.sin(this.time * 3) * 4 : -lift;
    const s = 1 - Math.min(0.4, lift / 400);
    this.shadow.scale.set(C * s);
    this.shadow.alpha = 0.35 * s;
    const rate = flapping ? (lift > 0 ? 12 : 4) : 0;
    this.body.texture = this.frames[rate && Math.floor(this.time * rate) % 2 ? 1 : 0];
  }
}

let slider = new Slider(who().look);
world.addChild(slider);

// --- The course: fish, rings, snow bumps and sleepy snowdrifts down to the pool.

/** World units per second at full speed, and how far a slide goes. */
const SPEED = 360;
const LENGTH = 8400;
const POOL_Y = LENGTH + 560;

type Kind = "fish" | "ring" | "bump" | "drift" | "tree";
interface Item {
  kind: Kind;
  /** Across the hill: −1 (left edge of the run) … 1 (right edge). Trees use `side`/`off`. */
  xf: number;
  y: number;
  sprite: Sprite;
  done: boolean;
  side?: number;
  off?: number;
  faces?: Record<DriftFace, Texture>;
  color?: number;
}

let items: Item[] = [];
const fishTex = new Map<number, Texture>();
const fishTexture = (c: number) => {
  let t = fishTex.get(c);
  if (!t) fishTex.set(c, (t = tex(drawFish(c))));
  return t;
};
const ringColors = [palette.lemon, palette.pink, palette.mint, palette.lavender, palette.peach];
const ringTex = new Map<number, Texture>();
const ringTexture = (c: number) => {
  let t = ringTex.get(c);
  if (!t) ringTex.set(c, (t = tex(drawRing(c))));
  return t;
};
const driftFaces = [1, 2, 3].map((seed) => {
  const faces: DriftFace[] = ["sleepy", "surprised", "happy"];
  return Object.fromEntries(faces.map((f) => [f, tex(drawDrift(f, seed * 4711))])) as Record<DriftFace, Texture>;
});
const bumpTex = tex(drawBump());
const treeTex = [1, 2, 3].map((s) => tex(drawTree(s)));

const pool = new Sprite(tex(drawPool()));
pool.anchor.set(0.5);
pool.scale.set(W);
pool.position.set(0, POOL_Y);
pool.zIndex = -1e8;
world.addChild(pool);

function add(kind: Kind, xf: number, y: number, texture: Texture, extra: Partial<Item> = {}): Item {
  const s = new Sprite(texture);
  // Flat things lie on the snow; upright ones stand on their base.
  s.anchor.set(0.5, kind === "fish" || kind === "bump" ? 0.5 : 0.94);
  s.scale.set(W);
  world.addChild(s);
  const it: Item = { kind, xf, y, sprite: s, done: false, ...extra };
  items.push(it);
  return it;
}

const addFish = (xf: number, y: number) => {
  const color = pick(FISH_COLORS);
  add("fish", Math.max(-0.85, Math.min(0.85, xf)), y, fishTexture(color), { color });
};

/** A new course: short patterns in a shuffled order so each slide is a little different. */
function buildCourse() {
  for (const it of items) it.sprite.destroy();
  items = [];
  let colors = shuffle([...ringColors]);
  const patterns = shuffle(["ring", "ring", "ring", "ring", "ring", "fish", "fish", "fish", "bump", "bump", "bump", "bump", "drift", "drift", "drift", "drift"]);
  // Never two snowdrifts in a row, so there's always room to breathe.
  for (let i = 1; i < patterns.length; i++) {
    if (patterns[i] === "drift" && patterns[i - 1] === "drift") {
      const j = patterns.findIndex((p, k) => k > i && p !== "drift");
      if (j > 0) [patterns[i], patterns[j]] = [patterns[j], patterns[i]];
    }
  }
  const start = 900;
  const step = (LENGTH - start - 600) / patterns.length;
  patterns.forEach((p, i) => {
    const y = start + i * step;
    if (p === "ring") {
      const xf = rand(-0.55, 0.55);
      if (!colors.length) colors = shuffle([...ringColors]);
      const color = colors.pop()!;
      add("ring", xf, y + step * 0.65, ringTexture(color), { color });
      // A little trail of fish leading in.
      for (let k = 0; k < 3; k++) addFish(xf * (0.4 + k * 0.2), y + k * 90);
    } else if (p === "fish") {
      const mid = rand(-0.4, 0.4);
      for (let k = 0; k < 5; k++) addFish(mid + Math.sin(k * 1.1) * 0.35, y + k * 85);
    } else if (p === "bump") {
      const xf = rand(-0.5, 0.5);
      add("bump", xf, y + step * 0.3, bumpTex);
      // Fish to catch in the air after the jump.
      for (let k = 0; k < 3; k++) addFish(xf, y + step * 0.3 + 90 + k * 75);
    } else {
      const xf = pick([-0.55, 0, 0.55]) + rand(-0.1, 0.1);
      add("drift", xf, y + step * 0.5, driftFaces[i % 3].sleepy, { faces: driftFaces[i % 3] });
      // Fish in the free lane beside it.
      const free = xf > 0.25 ? xf - 0.8 : xf < -0.25 ? xf + 0.8 : pick([-0.65, 0.65]);
      for (let k = 0; k < 3; k++) addFish(free, y + step * 0.25 + k * 85);
    }
  });
  // Snowy pines along both sides, all the way down and around the pool.
  for (let y = -500; y < POOL_Y + 900; y += rand(180, 300)) {
    for (const side of [-1, 1]) {
      if (Math.random() < 0.85) add("tree", 0, y + rand(-60, 60), pick(treeTex), { side, off: rand(60, 110) });
      if (Math.random() < 0.5) add("tree", 0, y + rand(40, 140), pick(treeTex), { side, off: rand(230, 320) });
    }
  }
  items.sort((a, b) => a.y - b.y);
}

// --- State

type State = "ready" | "sliding" | "splash" | "done";
let state: State = "ready";
/** How far down the hill the penguin is (its world y), and where it is across. */
let dist = 0;
let px = 0;
let targetX = 0;
/** Camera: the world y shown at the penguin's screen row. */
let cam = 0;
let speedMul = 1;
/** Jump progress 0…1, or −1 on the ground. */
let airT = -1;
let fishCount = 0;
let ringCount = 0;
let jumpCount = 0;
let time = 0;
let trailPts: { x: number; y: number; air: boolean }[] = [];

const JUMP_TIME = 0.8;
const JUMP_HEIGHT = 110;

/** Half the width of the run, in design units. */
const trackHalf = () => Math.max(260, Math.min(game.view.width / 2 - 120, 430));
const penScreenY = () => game.view.y + Math.max(170, game.view.height * 0.3);
const itemX = (it: Item) => (it.kind === "tree" ? it.side! * (trackHalf() + it.off!) : it.xf * trackHalf());
const lift = () => (airT < 0 ? 0 : Math.sin(airT * Math.PI) * JUMP_HEIGHT);

// --- HUD: how far to the pool, fish caught, critter switch.

const track = new Graphics();
const trackFlag = new Sprite(tex(drawPoolIcon()));
trackFlag.anchor.set(0.5);
trackFlag.scale.set(3);
const marker = new Sprite(critterTexture(who().look));
marker.anchor.set(0.5);
marker.scale.set(1.25);
const fishIcon = new Sprite(fishTexture(palette.sky));
fishIcon.anchor.set(0.5);
fishIcon.scale.set(3.5);
const fishLabel = label("0", { fontSize: 60, fill: palette.ink });
fishLabel.anchor.set(0, 0.5);
ui.addChild(track, trackFlag, marker, fishIcon, fishLabel);

const switchBtn = new IconButton(critterTexture(who().look), () => switchCritter(), { size: 96, iconScale: 1.5, color: palette.lemon });
switchBtn.visible = critters.length > 1;
ui.addChild(switchBtn);

const againBtn = new IconButton(tex(drawAgainIcon()), () => slideAgain(), { size: 150, iconScale: 5, color: palette.lemon });
againBtn.visible = false;
ui.addChild(againBtn);

const hand = new Sprite(tex(drawDragHand()));
hand.anchor.set(0.5, 0);
hand.scale.set(W);
ui.addChild(hand);

let trackX0 = 0;
let trackX1 = 0;
function layout() {
  const v = game.view;
  ground.position.set(v.x, v.y);
  ground.width = v.width;
  ground.height = v.height;
  world.x = v.x + v.width / 2;

  const right = switchBtn.visible ? v.x + v.width - 140 : v.x + v.width - 30;
  trackX0 = v.x + 130;
  trackX1 = right - 190;
  const ty = v.y + 62;
  track.clear();
  for (let x = trackX0; x < trackX1 - 30; x += 24) track.rect(x, ty - 4, 12, 8).fill(palette.sky);
  trackFlag.position.set(trackX1, ty);
  fishIcon.position.set(right - 120, ty);
  fishLabel.position.set(right - 80, ty + 2);
  switchBtn.position.set(v.x + v.width - 70, v.y + 64);
  againBtn.position.set(v.x + v.width / 2, v.y + v.height - 120);
}
game.onResize(() => layout());

// --- Sliding

function begin() {
  if (state !== "ready") return;
  state = "sliding";
  hand.visible = false;
  tone({ freq: 392, slideTo: 784, duration: 0.2, type: "triangle", volume: 0.07 });
}

function catchFish(it: Item) {
  it.done = true;
  fishCount++;
  fishLabel.text = String(fishCount);
  const s = it.sprite;
  sparkleBurst(world, s.x, s.y, { count: 6, dist: 50, scale: 3, colors: [it.color!, 0xffffff] });
  tone({ freq: pick([1175, 1319, 1397]), duration: 0.07, type: "square", volume: 0.05 });
  fishIcon.texture = s.texture;
  fishIcon.scale.set(4.5);
  void tween(220, (k) => fishIcon.scale.set(4.5 - k), ease.outQuad, fishIcon);
  s.zIndex = 1e9;
  const y0 = s.y;
  void tween(280, (k) => {
    s.y = y0 - k * 60;
    s.scale.set(W * (1 + k * 0.5));
    s.alpha = 1 - k;
  }, ease.outQuad, s).then(() => (s.visible = false));
}

function passRing(it: Item) {
  it.done = true;
  ringCount++;
  const s = it.sprite;
  sparkleBurst(world, s.x, s.y - 90, { count: 12, dist: 150, scale: 4, colors: [palette.lemon, 0xffffff, palette.pink] });
  [784, 988, 1175, 1568].forEach((fq, i) => setTimeout(() => tone({ freq: fq, duration: 0.09, type: "square", volume: 0.05 }), i * 60));
  slider.critter.react("happy", 800);
  void tween(500, (k) => s.scale.set(W * (1 + Math.sin(k * Math.PI) * 0.15)), ease.linear, s);
}

function jump() {
  airT = 0;
  jumpCount++;
  slider.critter.react("happy", 900);
  tone({ freq: 330, slideTo: 880, duration: 0.25, type: "triangle", volume: 0.07 });
}

function landJump() {
  airT = -1;
  tone({ freq: 200, slideTo: 120, duration: 0.1, type: "sine", volume: 0.09 });
  puffs(px, dist + 20, 4, 70);
}

const puffTex = tex(drawPuff());
/** Snow puffs drifting out from a point in the world. */
function puffs(x: number, y: number, n: number, d0: number) {
  for (let i = 0; i < n; i++) {
    const p = new Sprite(puffTex);
    p.anchor.set(0.5);
    p.scale.set(W * rand(0.6, 0.9));
    p.position.set(x, y);
    p.zIndex = 1e8;
    world.addChild(p);
    const ang = (i / n) * Math.PI * 2 + rand(-0.3, 0.3);
    const d = rand(d0 * 0.6, d0);
    const s0 = p.scale.x;
    void tween(650, (k) => {
      p.position.set(x + Math.cos(ang) * d * k, y + Math.sin(ang) * d * k * 0.6 - 30 * k);
      p.alpha = 1 - k * k;
      p.scale.set(s0 * (1 + k * 0.5));
    }, ease.outQuad, p).then(() => p.destroy());
  }
}

function bumpDrift(it: Item) {
  it.done = true;
  const s = it.sprite;
  speedMul = 0.3;
  // Nudged off to the side, away from the middle of the drift.
  const away = Math.sign(px - s.x) || pick([-1, 1]);
  px += away * 50;
  targetX += away * 40;
  slider.critter.react("surprised", 700);
  s.texture = it.faces!.surprised;
  tone({ freq: 300, slideTo: 150, duration: 0.22, type: "triangle", volume: 0.09 });
  setTimeout(() => tone({ freq: 520, slideTo: 700, duration: 0.1, type: "sine", volume: 0.05 }), 220);
  puffs((s.x + px) / 2, s.y - 40, 8, 120);
  // The drift squishes like a pillow, then smiles.
  void tween(600, (k) => {
    const w = Math.sin(k * Math.PI * 3) * (1 - k) * 0.2;
    s.scale.set(W * (1 + w), W * (1 - w));
  }, ease.linear, s).then(() => {
    if (!s.destroyed) s.texture = it.faces!.happy;
  });
}

// --- The splash at the bottom

const dropTex = tex(drawDrop());
function splashDrops(x: number, y: number) {
  for (let i = 0; i < 16; i++) {
    const p = new Sprite(dropTex);
    p.anchor.set(0.5);
    p.scale.set(W * rand(0.7, 1));
    p.position.set(x, y);
    p.zIndex = 1e9;
    world.addChild(p);
    const vx = rand(-260, 260);
    const vy = rand(-560, -320);
    void tween(rand(800, 1100), (k) => {
      const t = k * 1.1;
      p.position.set(x + vx * t, y + vy * t + 900 * t * t);
      p.alpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
    }, ease.linear, p).then(() => p.destroy());
  }
}

async function splash() {
  state = "splash";
  const x0 = px;
  const y0 = dist;
  const cam0 = cam;
  const camTo = POOL_Y + penScreenY() - (game.view.y + game.view.height * 0.47);
  // A last little hop off the edge, right into the middle of the pool.
  tone({ freq: 330, slideTo: 990, duration: 0.3, type: "triangle", volume: 0.07 });
  await tween(1100, (k) => {
    px = x0 + (0 - x0) * k;
    dist = y0 + (POOL_Y - y0) * k;
    airT = k;
    cam = cam0 + (camTo - cam0) * ease.outQuad(k);
  }, ease.linear, slider);
  airT = -1;
  dist = POOL_Y;
  px = 0;
  slider.swim(true);
  splashDrops(px, POOL_Y);
  [880, 660, 520, 440, 360].forEach((f, i) => setTimeout(() => tone({ freq: f + rand(-30, 30), duration: 0.08, type: "triangle", volume: 0.08 }), i * 45));
  state = "done";
  const look = who().look;
  setTimeout(() => {
    slider.critter.react("happy", 0);
    chirp(look, who().name, { happy: true });
    void slider.critter.hop(24);
    const sy = slider.y + world.y;
    floatHearts(fx, world.x, sy - 40, { count: 5, spread: 60, scale: 2.5, rise: 160 });
    sparkleBurst(fx, world.x, sy, { count: 14, dist: 240, scale: 4 });
    confettiRain(ui, game.view, 60);
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.12, type: "square", volume: 0.06 }), i * 110));
    showTally();
  }, 500);
  setTimeout(() => {
    againBtn.visible = true;
    againBtn.scale.set(0);
    void tween(300, (k) => againBtn.scale.set(k), ease.outBack, againBtn);
  }, 1900);
}

const tally = new Container();
ui.addChild(tally);
function showTally() {
  tally.removeChildren().forEach((c) => c.destroy());
  const v = game.view;
  tally.position.set(v.x + v.width / 2, v.y + Math.max(190, v.height * 0.26));
  const icon = new Sprite(fishTexture(palette.sky));
  icon.anchor.set(0.5);
  icon.scale.set(6);
  icon.x = -60;
  const n = label(String(fishCount), { fontSize: 110, fill: palette.paper, stroke: { color: palette.ink, width: 10 } });
  n.anchor.set(0, 0.5);
  n.x = 10;
  tally.addChild(icon, n);
  tally.scale.set(0);
  setTimeout(() => {
    void tween(350, (k) => tally.scale.set(k), ease.outBack, tally);
    tone({ freq: 880, slideTo: 1320, duration: 0.15, type: "square", volume: 0.06 });
  }, 500);
}

function slideAgain() {
  if (state !== "done") return;
  tone({ freq: 660, slideTo: 1320, duration: 0.18, type: "square", volume: 0.07 });
  againBtn.visible = false;
  tally.removeChildren().forEach((c) => c.destroy());
  startSlide();
}

function startSlide() {
  buildCourse();
  dist = cam = px = targetX = 0;
  airT = -1;
  speedMul = 1;
  fishCount = ringCount = jumpCount = 0;
  fishLabel.text = "0";
  trailPts = [];
  state = "ready";
  slider.swim(false);
  slider.critter.calm();
  hand.visible = true;
  layout();
}

function switchCritter() {
  if (state === "splash") return;
  index = (index + 1) % critters.length;
  save(LAST_KEY, who().id);
  const next = new Slider(who().look);
  next.position.copyFrom(slider.position);
  next.swim(slider.swimming);
  world.addChild(next);
  slider.destroy({ children: true });
  slider = next;
  switchBtn.setTexture(critterTexture(who().look));
  marker.texture = critterTexture(who().look);
  void slider.critter.hop(30);
  chirp(who().look, who().name);
}

// --- Input: drag anywhere (except the buttons) to steer; arrow keys work too.

const stage = app.stage;
stage.eventMode = "static";
stage.hitArea = app.screen;
const inUi = (t: unknown) => {
  for (let n = t as Container | null; n; n = n.parent) if (n === switchBtn || n === againBtn) return true;
  return false;
};
let dragId: number | null = null;
const steerTo = (e: FederatedPointerEvent) => {
  const p = root.toLocal(e.global);
  const th = trackHalf();
  targetX = Math.max(-th, Math.min(th, p.x - world.x));
};
stage.on("pointerdown", (e: FederatedPointerEvent) => {
  if (inUi(e.target) || dragId !== null) return;
  if (state !== "ready" && state !== "sliding") return;
  dragId = e.pointerId;
  steerTo(e);
  begin();
});
stage.on("pointermove", (e: FederatedPointerEvent) => {
  if (e.pointerId === dragId && state === "sliding") steerTo(e);
});
const release = (e: FederatedPointerEvent) => {
  if (e.pointerId === dragId) dragId = null;
};
stage.on("pointerup", release);
stage.on("pointerupoutside", release);
// Pixi doesn't pass the browser's pointercancel on: let go of the steering
// finger when the system takes the touch away, or steering would lock.
window.addEventListener("pointercancel", (e) => {
  if (e.pointerId === dragId) dragId = null;
});
const keys = new Set<string>();
window.addEventListener("keydown", (e) => {
  if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
    e.preventDefault();
    keys.add(e.code);
    begin();
  }
});
window.addEventListener("keyup", (e) => keys.delete(e.code));

// --- The belly groove left in the snow, in chunky pixel steps.

function drawTrail() {
  trail.clear();
  const top = cam - game.view.height;
  trailPts = trailPts.filter((p) => p.y > top);
  const q = (v: number) => Math.round(v / W) * W;
  for (let i = 1; i < trailPts.length; i++) {
    const a = trailPts[i - 1];
    const b = trailPts[i];
    if (a.air || b.air) continue;
    const h = Math.max(W, q(b.y) - q(a.y));
    trail.rect(q(a.x) - 9 * W, q(a.y), 18 * W, h + W).fill(0xdfe9f8);
  }
  for (let i = 1; i < trailPts.length; i++) {
    const a = trailPts[i - 1];
    const b = trailPts[i];
    if (a.air || b.air) continue;
    const h = Math.max(W, q(b.y) - q(a.y));
    trail.rect(q(a.x) - 6 * W, q(a.y), 12 * W, h + W).fill(0xc9dbf2);
    trail.rect(q(a.x) - 2 * W, q(a.y), 4 * W, h + W).fill(0xdfe9f8);
  }
}

// --- Start

save(LAST_KEY, who().id);
startSlide();
chirp(who().look, who().name);

app.ticker.add((ticker: Ticker) => {
  const dt = Math.min(0.05, ticker.deltaMS / 1000);
  time += dt;
  const th = trackHalf();
  const v = game.view;

  if (keys.size) {
    const dir = (keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0);
    targetX = Math.max(-th, Math.min(th, targetX + dir * 700 * dt));
  }

  let vx = 0;
  if (state === "sliding") {
    speedMul += (1 - speedMul) * Math.min(1, dt * 0.8);
    dist += SPEED * speedMul * dt;
    const before = px;
    px += (Math.max(-th, Math.min(th, targetX)) - px) * Math.min(1, dt * 5);
    vx = (px - before) / dt;
    if (airT >= 0) {
      airT += dt / JUMP_TIME;
      if (airT >= 1) landJump();
    }
    cam = dist;
    const last = trailPts[trailPts.length - 1];
    if (!last || dist - last.y > 10 || last.air !== airT >= 0) trailPts.push({ x: px, y: dist, air: airT >= 0 });
  } else if (state === "ready") {
    px = Math.sin(time * 1.5) * 6;
  }

  slider.position.set(px, dist);
  slider.zIndex = airT >= 0 || (state !== "sliding" && state !== "ready") ? 1e8 : dist + 20;
  if (state === "ready" || state === "sliding") {
    const lean = Math.atan2(vx, SPEED * speedMul) * 0.7;
    slider.fig.rotation += (Math.max(-0.4, Math.min(0.4, -lean)) - slider.fig.rotation) * Math.min(1, dt * 8);
  } else {
    slider.fig.rotation *= 0.9;
  }
  slider.update(dt, lift(), state === "sliding" || state === "splash");

  world.y = penScreenY() - cam;
  ground.tilePosition.y = -cam;
  drawTrail();

  // Place things on the hill; hide what's off screen.
  const top = cam - penScreenY() + v.y - 200;
  const bottom = top + v.height + 400;
  for (const it of items) {
    const on = it.y > top && it.y < bottom;
    it.sprite.visible = on && !(it.kind === "fish" && it.done && it.sprite.alpha <= 0.01);
    if (!on) continue;
    it.sprite.x = itemX(it);
    if (!(it.kind === "fish" && it.done)) {
      it.sprite.y = it.y;
      it.sprite.zIndex = it.y;
    }
    if (it.kind === "fish" && !it.done) it.sprite.y += Math.sin(time * 5 + it.y) * 3;
  }

  if (state === "sliding") {
    for (const it of items) {
      if (it.done || it.kind === "tree") continue;
      const dy = it.y - dist;
      if (dy > 400) break;
      const dx = it.sprite.x - px;
      if (it.kind === "fish") {
        if (Math.abs(dx) < 70 && Math.abs(dy) < 60) catchFish(it);
        else if (dy < -80) it.done = true;
      } else if (it.kind === "ring") {
        const hole = RING_HOLE * W - 55;
        // A gentle pull toward the middle of a ring coming up.
        if (dy > 0 && dy < 320 && Math.abs(dx) < hole * 1.5) px += dx * Math.min(1, dt * 2.2);
        if (dy <= 0) {
          if (Math.abs(dx) < hole) passRing(it);
          else it.done = true;
        }
      } else if (it.kind === "bump") {
        if (dy <= 0) {
          it.done = true;
          if (airT < 0 && Math.abs(dx) < (BUMP_W / 2) * W + 20) jump();
        }
      } else if (it.kind === "drift") {
        // The penguin's belly reaches the drift's foot.
        const ny = (dy - 95) / 45;
        const nx = dx / ((DRIFT_W / 2) * W + 30);
        if (airT < 0 && nx * nx + ny * ny < 1) bumpDrift(it);
        else if (dy < -DRIFT_H * W) it.done = true;
      }
    }
    if (dist >= LENGTH) void splash();
  }

  // Progress marker along the dotted line to the pool.
  marker.x = trackX0 + (trackX1 - trackX0) * Math.min(1, dist / LENGTH);
  marker.y = v.y + 62 + (state === "sliding" ? Math.sin(time * 8) * 2 : 0);
  trackFlag.rotation = Math.sin(time * 2) * 0.06;
  if (hand.visible) {
    hand.position.set(world.x + Math.sin(time * 2.5) * 70, penScreenY() + 110);
  }
});

// Positions and helpers for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  (window as unknown as { penguinSlide: unknown }).penguinSlide = {
    get state() {
      return state;
    },
    get dist() {
      return dist;
    },
    get x() {
      return px;
    },
    get fish() {
      return fishCount;
    },
    get rings() {
      return ringCount;
    },
    get jumps() {
      return jumpCount;
    },
    get bumps() {
      return items.filter((i) => i.kind === "drift" && i.sprite.texture !== i.faces!.sleepy).length;
    },
    critters: () => critters.map((c) => c.id),
    skipTo: (d: number) => {
      dist = cam = d;
      trailPts = [];
    },
    /** Steer toward a spot across the run (−1 … 1). */
    steer: (xf: number) => {
      targetX = xf * trackHalf();
    },
    /** Next unpassed item of a kind, relative to the penguin. */
    next: (kind: Kind) => {
      const r = items.find((i) => i.kind === kind && !i.done && i.y > dist);
      return r ? { xf: r.xf, dy: r.y - dist } : null;
    },
    begin,
    again: slideAgain,
  };
}
