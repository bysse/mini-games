import "@shared/base.css";
import { Container, FederatedPointerEvent, Graphics, Sprite, type Texture, Ticker, TilingSprite } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection, type OwnedCritter } from "@shared/collection";
import { hasWings, type CritterLook } from "@shared/critter";
import { CritterSprite, critterTexture } from "@shared/critter-sprite";
import { confettiRain, floatHearts, sparkleBurst } from "@shared/effects";
import { strings } from "@shared/i18n";
import { critterParam } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import { light } from "@shared/pixel-draw";
import { pick, rand, shuffle } from "@shared/random";
import { tone } from "@shared/sound";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton, label } from "@shared/ui";
import { chirp } from "@shared/voice";
import {
  type CloudFace,
  drawAgainIcon,
  drawCloud,
  drawCloudSea,
  drawIsland,
  drawRing,
  drawStar,
  drawTapHand,
  drawWing,
  flightLook,
  ISLAND_H,
  ISLAND_LAND,
  ISLAND_W,
  RING_H,
  SHOULDER,
  WING_FRAMES,
  WING_H,
  WING_PIVOT,
  WING_W,
  wingStyle,
} from "./art";

const GAME_ID = "sky-hop";

const text = strings({
  en: { title: "Sky Hop" },
  sv: { title: "Himmelshopp" },
});
document.title = text.title;

const SKY = 0xbfe6ff;
const game = await createGame({ width: 1024, height: 768, background: SKY });
addBackButton();
const { root, app } = game;
const tex = artTexture;

/** One art pixel, in design units: world things (clouds, rings, stars, island) and critters. */
const W = 4;
const C = 2.5;

// --- Layers. `back` and `front` scroll with the world; the flyer sits between them
// so it passes through the rings.
const bg = new Graphics();
const far = new Container();
const seaBack = new TilingSprite({ texture: tex(drawCloudSea(light(palette.sky, 0.55))), width: 100, height: 30 });
const back = new Container();
const flyerLayer = new Container();
const front = new Container();
const sea = new TilingSprite({ texture: tex(drawCloudSea()), width: 100, height: 30 });
const fx = new Container();
const ui = new Container();
seaBack.tileScale.set(W);
sea.tileScale.set(W);
root.addChild(bg, far, seaBack, back, flyerLayer, front, sea, fx, ui);

// --- Critters: only winged ones can fly.

const STARTER: OwnedCritter = {
  id: "starter",
  name: "Hoppa",
  look: { species: "owl", color: palette.lavender, eyes: "sparkle", mouth: "smile", cheeks: true, accessory: "none", pattern: "none" },
  source: "made",
  born: 0,
};
const winged = getCollection().filter((c) => c?.look && hasWings(c.look));
const critters = winged.length ? winged : [STARTER];
const LAST_KEY = `${GAME_ID}:last`;
const wanted = critterParam() ?? load<string | null>(LAST_KEY, null);
let index = Math.max(0, critters.findIndex((c) => c.id === wanted));
const who = () => critters[index];

// --- The flyer: the critter with a flapping wing on each side, behind it.

const wingCache = new Map<string, { left: Texture[]; right: Texture[] }>();
function wingTextures(look: CritterLook) {
  const style = wingStyle(look);
  const key = `${style.kind}|${style.color}`;
  let t = wingCache.get(key);
  if (!t) {
    const arts = WING_FRAMES.map((ang) => drawWing(style, ang));
    t = { left: arts.map((a) => tex(a)), right: arts.map((a) => tex(a.flipX())) };
    wingCache.set(key, t);
  }
  return t;
}

class Flyer extends Container {
  readonly body: Container = new Container();
  readonly critter: CritterSprite;
  private readonly left = new Sprite();
  private readonly right = new Sprite();
  private readonly frames: { left: Texture[]; right: Texture[] };
  private flapT = 1;
  private time = Math.random() * 5;
  folded = false;

  constructor(readonly look: CritterLook) {
    super();
    this.critter = new CritterSprite(flightLook(look), C);
    this.frames = wingTextures(look);
    const fw = WING_W + 2;
    const fh = WING_H + 2;
    this.left.anchor.set((WING_PIVOT.x + 1) / fw, (WING_PIVOT.y + 1) / fh);
    this.right.anchor.set(1 - (WING_PIVOT.x + 1) / fw, (WING_PIVOT.y + 1) / fh);
    this.left.scale.set(C);
    this.right.scale.set(C);
    this.left.position.set((SHOULDER.x - 24) * C, (SHOULDER.y - 24) * C);
    this.right.position.set((48 - SHOULDER.x - 24) * C, (SHOULDER.y - 24) * C);
    this.body.addChild(this.left, this.right, this.critter);
    this.addChild(this.body);
    this.setFrame(1);
  }

  flap() {
    this.flapT = 0;
  }

  private setFrame(i: number) {
    this.left.texture = this.frames.left[i];
    this.right.texture = this.frames.right[i];
  }

  update(dt: number, vy: number) {
    this.time += dt;
    this.critter.update(dt);
    if (this.flapT < 1) {
      // One strong stroke: up, then sweep down, then back to gliding.
      this.flapT = Math.min(1, this.flapT + dt / 0.32);
      const seq = [0, 1, 2, 3, 3, 2, 1];
      this.setFrame(seq[Math.min(seq.length - 1, Math.floor(this.flapT * seq.length))]);
    } else if (this.folded) {
      this.setFrame(3);
    } else if (vy > 120) {
      // Sinking: wings held up like a little parachute.
      this.setFrame(Math.floor(this.time * 5) % 2 ? 0 : 1);
    } else {
      // Gliding: a lazy flutter.
      this.setFrame(Math.floor(this.time * 3) % 2 ? 1 : 2);
    }
  }
}

let flyer = new Flyer(who().look);
flyerLayer.addChild(flyer);

// --- The course: rings, stars and sleepy clouds along the way to a floating island.

/** World units per second at full speed, and how far a flight goes. */
const SPEED = 270;
const LENGTH = 9000;

type Kind = "ring" | "star" | "cloud";
interface Item {
  kind: Kind;
  x: number;
  /** Height in the flying band, 0 (top) … 1 (bottom). */
  yf: number;
  sprite: Sprite;
  /** Front half of a ring. */
  front?: Sprite;
  done: boolean;
  /** Cloud size in design units, for bumping. */
  w?: number;
  h?: number;
  faces?: Record<CloudFace, Texture>;
  /** Ring colour. */
  color?: number;
}

let items: Item[] = [];
const starTex = tex(drawStar());
const ringColors = [palette.lemon, palette.pink, palette.mint, palette.lavender, palette.sky, palette.peach];
const ringTex = new Map<number, { back: Texture; front: Texture; flash: Texture }>();
const ringTextures = (c: number) => {
  let t = ringTex.get(c);
  if (!t) {
    t = { back: tex(drawRing("back", c)), front: tex(drawRing("front", c)), flash: tex(drawRing("front", 0xffffff)) };
    ringTex.set(c, t);
  }
  return t;
};
const cloudFaces = new Map<string, Record<CloudFace, Texture>>();
function cloudTextures(w: number, h: number, seed: number) {
  const key = `${w}|${h}|${seed}`;
  let t = cloudFaces.get(key);
  if (!t) {
    const faces: CloudFace[] = ["none", "sleepy", "surprised", "happy"];
    t = Object.fromEntries(faces.map((f) => [f, tex(drawCloud(w, h, seed, f))])) as Record<CloudFace, Texture>;
    cloudFaces.set(key, t);
  }
  return t;
}

const island = new Sprite();
island.anchor.set(0.5, 0.5);
island.scale.set(W);
let islandTex: Texture | null = null;

function addStar(x: number, yf: number) {
  const s = new Sprite(starTex);
  s.anchor.set(0.5);
  s.scale.set(W);
  back.addChild(s);
  items.push({ kind: "star", x, yf, sprite: s, done: false });
}

function addRing(x: number, yf: number, color: number) {
  const t = ringTextures(color);
  const b = new Sprite(t.back);
  const f = new Sprite(t.front);
  for (const s of [b, f]) {
    s.anchor.set(0.5);
    s.scale.set(W);
  }
  back.addChild(b);
  front.addChild(f);
  items.push({ kind: "ring", x, yf, sprite: b, front: f, done: false, color });
}

function addCloud(x: number, yf: number) {
  const w = pick([38, 44, 50]);
  const h = pick([24, 26, 28]);
  const faces = cloudTextures(w, h, Math.floor(rand(1, 9999)));
  const s = new Sprite(faces.sleepy);
  s.anchor.set(0.5);
  s.scale.set(W);
  back.addChild(s);
  items.push({ kind: "cloud", x, yf, sprite: s, done: false, w: w * W, h: h * W, faces });
}

/** A new course: short patterns in a shuffled order so each flight is a little different. */
function buildCourse() {
  for (const it of items) {
    it.sprite.destroy();
    it.front?.destroy();
  }
  items = [];
  let colors = shuffle([...ringColors]);
  const patterns = shuffle(["ring", "ring", "ring", "ring", "ring", "ring", "arc", "arc", "arc", "cloudTop", "cloudBottom", "cloudMid", "cloudTop", "cloudBottom", "cloudMid"]);
  // Never two cloud patterns in a row, so there's always room to breathe.
  for (let i = 1; i < patterns.length; i++) {
    if (patterns[i].startsWith("cloud") && patterns[i - 1].startsWith("cloud")) {
      const j = patterns.findIndex((p, k) => k > i && !p.startsWith("cloud"));
      if (j > 0) [patterns[i], patterns[j]] = [patterns[j], patterns[i]];
    }
  }
  const step = (LENGTH - 1500) / patterns.length;
  patterns.forEach((p, i) => {
    const x = 1100 + i * step;
    if (p === "ring") {
      const yf = rand(0.25, 0.75);
      if (!colors.length) colors = shuffle([...ringColors]);
      addRing(x + step * 0.6, yf, colors.pop()!);
      // A little trail of stars leading in.
      for (let k = 0; k < 3; k++) addStar(x + k * 70, yf + (0.5 - yf) * (0.3 - k * 0.1));
    } else if (p === "arc") {
      const mid = rand(0.3, 0.7);
      for (let k = 0; k < 5; k++) addStar(x + k * 85, mid - Math.sin((k / 4) * Math.PI) * 0.22);
    } else {
      const yf = p === "cloudTop" ? rand(0.05, 0.2) : p === "cloudBottom" ? rand(0.8, 0.95) : rand(0.4, 0.6);
      addCloud(x + step * 0.4, yf);
      // Stars in the free space beside the cloud.
      const free = yf < 0.5 ? Math.min(0.9, yf + 0.5) : Math.max(0.1, yf - 0.5);
      for (let k = 0; k < 3; k++) addStar(x + step * 0.25 + k * 80, free);
    }
  });
  items.sort((a, b) => a.x - b.x);
  islandTex?.destroy(true);
  islandTex = tex(drawIsland(pick([palette.pink, palette.lavender, palette.peach, palette.sky])));
  island.texture = trackFlag.texture = islandTex;
  island.x = LENGTH + 420;
  back.addChild(island);
}

// --- Background: soft sky bands and far-away clouds drifting slowly.

interface FarCloud {
  sprite: Sprite;
  x: number;
  yf: number;
  depth: number;
}
const farClouds: FarCloud[] = [];
for (let i = 0; i < 7; i++) {
  const s = new Sprite(tex(drawCloud(pick([30, 36, 44]), pick([14, 16, 18]), i * 97 + 3, "none", light(palette.sky, 0.75))));
  s.anchor.set(0.5);
  s.scale.set(W);
  far.addChild(s);
  farClouds.push({ sprite: s, x: i * 420 + rand(0, 200), yf: rand(0.05, 0.75), depth: rand(0.15, 0.35) });
}

// --- State

type State = "ready" | "flying" | "landing" | "landed";
let state: State = "ready";
let dist = 0;
let y = 0;
let vy = 0;
let speedMul = 1;
let starCount = 0;
let ringCount = 0;
let time = 0;

const GRAVITY = 760;
const FLAP = -390;
const MAX_FALL = 250;

/** Flying band in design units (top and bottom of where things are placed). */
function band() {
  const v = game.view;
  const top = v.y + 150;
  const bottom = seaTop() - 50;
  return { top, bottom, h: bottom - top };
}
const seaTop = () => game.view.y + game.view.height - 30 * W * 0.75;
const flyerX = () => game.view.x + Math.max(190, Math.min(320, game.view.width * 0.26));
const itemY = (yf: number) => band().top + yf * band().h;

// --- HUD: how far to the island, stars found, critter switch.

const track = new Graphics();
const trackFlag = new Sprite();
const marker = new Sprite(critterTexture(who().look));
marker.anchor.set(0.5);
marker.scale.set(1.25);
trackFlag.anchor.set(0.5);
trackFlag.scale.set(1);
const starIcon = new Sprite(starTex);
starIcon.anchor.set(0.5);
starIcon.scale.set(3.5);
const starLabel = label("0", { fontSize: 60, fill: palette.ink });
starLabel.anchor.set(0, 0.5);
ui.addChild(track, trackFlag, marker, starIcon, starLabel);

const switchBtn = new IconButton(critterTexture(who().look), () => switchCritter(), { size: 96, iconScale: 1.5, color: palette.lemon });
switchBtn.visible = critters.length > 1;
ui.addChild(switchBtn);

const againBtn = new IconButton(tex(drawAgainIcon()), () => flyAgain(), { size: 150, iconScale: 5, color: palette.lemon });
againBtn.visible = false;
ui.addChild(againBtn);

const hand = new Sprite(tex(drawTapHand()));
hand.anchor.set(0.3, 0);
hand.scale.set(W);
ui.addChild(hand);

let trackX0 = 0;
let trackX1 = 0;
function layout() {
  const v = game.view;
  bg.clear();
  // Pixel-y bands from deep sky at the top to pale near the clouds.
  const bands = 6;
  for (let i = 0; i < bands; i++) {
    const c = light(0x8fcfff, (i / (bands - 1)) * 0.6);
    bg.rect(v.x, v.y + (v.height * i) / bands, v.width, v.height / bands + 1).fill(c);
  }
  for (const s of [sea, seaBack]) {
    s.width = v.width;
    s.x = v.x;
  }
  sea.y = seaTop();
  sea.height = v.y + v.height - sea.y + 4;
  seaBack.y = sea.y - 12 * W;
  seaBack.height = 30 * W;

  const right = switchBtn.visible ? v.x + v.width - 140 : v.x + v.width - 30;
  trackX0 = v.x + 130;
  trackX1 = right - 175;
  const ty = v.y + 62;
  track.clear();
  for (let x = trackX0; x < trackX1 - 20; x += 24) track.rect(x, ty - 4, 12, 8).fill(0xffffff);
  trackFlag.position.set(trackX1, ty);
  marker.y = ty;
  starIcon.position.set(right - 110, ty);
  starLabel.position.set(right - 80, ty + 2);
  switchBtn.position.set(v.x + v.width - 70, v.y + 64);
  againBtn.position.set(v.x + v.width / 2, v.y + v.height / 2 + 40);
  if (state === "ready") y = band().top + band().h * 0.45;
}
game.onResize(() => layout());

// --- Flying

function flap() {
  if (state === "ready") {
    state = "flying";
    hand.visible = false;
  }
  if (state !== "flying") return;
  vy = FLAP;
  flyer.flap();
  tone({ freq: 340, slideTo: 560, duration: 0.09, type: "triangle", volume: 0.05 });
}

function collectStar(it: Item) {
  it.done = true;
  starCount++;
  starLabel.text = String(starCount);
  const s = it.sprite;
  const sx = s.x + back.x;
  sparkleBurst(fx, sx, s.y, { count: 6, dist: 50, scale: 3 });
  tone({ freq: pick([1175, 1319, 1397]), duration: 0.07, type: "square", volume: 0.05 });
  starIcon.scale.set(4.5);
  void tween(220, (k) => starIcon.scale.set(4.5 - k), ease.outQuad, starIcon);
  void tween(260, (k) => {
    s.scale.set(W * (1 + k * 0.6));
    s.alpha = 1 - k;
  }, ease.outQuad, s).then(() => (s.visible = false));
}

function passRing(it: Item) {
  it.done = true;
  ringCount++;
  const f = it.front!;
  const sx = f.x + front.x;
  sparkleBurst(fx, sx, f.y, { count: 12, dist: 150, scale: 4, colors: [palette.lemon, 0xffffff, palette.pink] });
  [784, 988, 1175, 1568].forEach((fq, i) => setTimeout(() => tone({ freq: fq, duration: 0.09, type: "square", volume: 0.05 }), i * 60));
  flyer.critter.react("happy", 700);
  const color = ringTextures(it.color!);
  f.texture = color.flash;
  void tween(500, (k) => {
    const s = W * (1 + Math.sin(k * Math.PI) * 0.2);
    f.scale.set(s);
    it.sprite.scale.set(s);
  }, ease.linear, f).then(() => {
    if (!f.destroyed) f.texture = color.front;
  });
}

const puffTex = tex(drawCloud(12, 8, 5));
function bumpCloud(it: Item) {
  it.done = true;
  const s = it.sprite;
  const sx = s.x + back.x;
  speedMul = 0.35;
  vy = Math.sign(y - s.y || 1) * 170;
  flyer.critter.react("surprised", 600);
  s.texture = it.faces!.surprised;
  tone({ freq: 300, slideTo: 150, duration: 0.22, type: "triangle", volume: 0.09 });
  setTimeout(() => tone({ freq: 520, slideTo: 700, duration: 0.1, type: "sine", volume: 0.05 }), 220);
  // Puffs drift out from where they touched.
  const px = (sx + flyerX()) / 2;
  const py = (s.y + y) / 2;
  for (let i = 0; i < 7; i++) {
    const p = new Sprite(puffTex);
    p.anchor.set(0.5);
    p.scale.set(W * rand(0.5, 0.8));
    p.position.set(px, py);
    fx.addChild(p);
    const ang = (i / 7) * Math.PI * 2 + rand(-0.3, 0.3);
    const d = rand(60, 110);
    const s0 = p.scale.x;
    void tween(650, (k) => {
      p.position.set(px + Math.cos(ang) * d * k, py + Math.sin(ang) * d * k - 20 * k);
      p.alpha = 1 - k * k;
      p.scale.set(s0 * (1 + k * 0.5));
    }, ease.outQuad, p).then(() => p.destroy());
  }
  // The cloud squishes like a pillow, then smiles.
  void tween(600, (k) => {
    const w = Math.sin(k * Math.PI * 3) * (1 - k) * 0.22;
    s.scale.set(W * (1 + w), W * (1 - w));
  }, ease.linear, s).then(() => {
    if (!s.destroyed) s.texture = it.faces!.happy;
  });
}

function seaBounce() {
  vy = -330;
  flyer.flap();
  tone({ freq: 220, slideTo: 440, duration: 0.15, type: "sine", volume: 0.07 });
  const px = flyerX();
  for (let i = 0; i < 4; i++) {
    const p = new Sprite(puffTex);
    p.anchor.set(0.5);
    p.scale.set(W * 0.6);
    p.position.set(px + (i - 1.5) * 34, y + 40);
    fx.addChild(p);
    const dx = (i - 1.5) * 30;
    void tween(500, (k) => {
      p.x = px + (i - 1.5) * 34 + dx * k;
      p.y = y + 40 - 30 * k;
      p.alpha = 1 - k;
    }, ease.outQuad, p).then(() => p.destroy());
  }
}

// --- Landing on the island

async function land() {
  state = "landing";
  const look = who().look;
  const target = {
    x: island.x + back.x + (ISLAND_LAND.x - ISLAND_W / 2) * W,
    y: island.y + (ISLAND_LAND.y - ISLAND_H / 2) * W - 18 * C,
  };
  const x0 = flyer.x;
  const y0 = flyer.y;
  await tween(1300, (k) => {
    flyer.x = x0 + (target.x - x0) * k;
    flyer.y = y0 + (target.y - y0) * k - Math.sin(k * Math.PI) * 90;
    flyer.rotation = 0;
    if (Math.random() < 0.25) flyer.flap();
  }, ease.outQuad, flyer);
  y = flyer.y;
  state = "landed";
  flyer.folded = true;
  flyer.critter.react("happy", 0);
  chirp(look, who().name, { happy: true });
  void flyer.critter.hop(30);
  const ix = island.x + back.x;
  floatHearts(fx, target.x, target.y - 40, { count: 5, spread: 60, scale: 2.5, rise: 160 });
  sparkleBurst(fx, ix, island.y - 60, { count: 14, dist: 220, scale: 4 });
  confettiRain(ui, game.view, 60);
  [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.12, type: "square", volume: 0.06 }), 300 + i * 110));
  // Stars found fly up in a little row.
  showTally();
  setTimeout(() => {
    againBtn.visible = true;
    againBtn.scale.set(0);
    void tween(300, (k) => againBtn.scale.set(k), ease.outBack, againBtn);
  }, 1400);
}

const tally = new Container();
ui.addChild(tally);
function showTally() {
  tally.removeChildren().forEach((c) => c.destroy());
  const v = game.view;
  tally.position.set(v.x + v.width / 2, v.y + v.height / 2 - 150);
  const icon = new Sprite(starTex);
  icon.anchor.set(0.5);
  icon.scale.set(6);
  icon.x = -50;
  const n = label(String(starCount), { fontSize: 110, fill: palette.paper, stroke: { color: palette.ink, width: 10 } });
  n.anchor.set(0, 0.5);
  n.x = 10;
  tally.addChild(icon, n);
  tally.scale.set(0);
  setTimeout(() => {
    void tween(350, (k) => tally.scale.set(k), ease.outBack, tally);
    tone({ freq: 880, slideTo: 1320, duration: 0.15, type: "square", volume: 0.06 });
  }, 600);
}

function flyAgain() {
  if (state !== "landed") return;
  tone({ freq: 660, slideTo: 1320, duration: 0.18, type: "square", volume: 0.07 });
  againBtn.visible = false;
  tally.removeChildren().forEach((c) => c.destroy());
  startFlight();
}

function startFlight() {
  buildCourse();
  dist = 0;
  vy = 0;
  speedMul = 1;
  starCount = 0;
  ringCount = 0;
  starLabel.text = "0";
  state = "ready";
  flyer.folded = false;
  flyer.critter.calm();
  flyer.rotation = 0;
  hand.visible = true;
  layout();
  y = band().top + band().h * 0.45;
}

function switchCritter() {
  if (state === "landing") return;
  index = (index + 1) % critters.length;
  save(LAST_KEY, who().id);
  const next = new Flyer(who().look);
  next.position.copyFrom(flyer.position);
  next.folded = flyer.folded;
  flyerLayer.addChild(next);
  flyer.destroy({ children: true });
  flyer = next;
  switchBtn.setTexture(critterTexture(who().look));
  marker.texture = critterTexture(who().look);
  void flyer.critter.hop(30);
  flyer.flap();
  chirp(who().look, who().name);
}

// --- Input: tap anywhere (except the buttons) to flap; space works too.

const stage = app.stage;
stage.eventMode = "static";
stage.hitArea = app.screen;
const inUi = (t: unknown) => {
  for (let n = t as Container | null; n; n = n.parent) if (n === switchBtn || n === againBtn) return true;
  return false;
};
stage.on("pointerdown", (e: FederatedPointerEvent) => {
  if (!inUi(e.target)) flap();
});
window.addEventListener("keydown", (e) => {
  if (e.code === "Space" || e.code === "ArrowUp") {
    e.preventDefault();
    flap();
  }
});

// --- Start

save(LAST_KEY, who().id);
startFlight();
chirp(who().look, who().name);

app.ticker.add((ticker: Ticker) => {
  const dt = Math.min(0.05, ticker.deltaMS / 1000);
  time += dt;
  const fxX = flyerX();
  const b = band();

  if (state === "ready") {
    y = b.top + b.h * 0.45 + Math.sin(time * 2.4) * 12;
    vy = 0;
  } else if (state === "flying") {
    speedMul += (1 - speedMul) * Math.min(1, dt * 0.9);
    dist += SPEED * speedMul * dt;
    vy = Math.min(MAX_FALL, vy + GRAVITY * dt);
    y += vy * dt;
    if (y < b.top - 60) {
      y = b.top - 60;
      vy = Math.max(vy, 0);
    }
    if (y > seaTop() - 30) {
      y = seaTop() - 30;
      seaBounce();
    }
  }

  if (state === "ready" || state === "flying") {
    flyer.position.set(fxX, y);
    flyer.rotation = Math.max(-0.16, Math.min(0.18, vy / 1600));
  }
  flyer.update(dt, state === "flying" ? vy : 0);

  // Scroll the world.
  if (state === "flying" || state === "ready") {
    back.x = front.x = fxX - dist;
  }
  for (const it of items) {
    const iy = itemY(it.yf);
    it.sprite.position.set(it.x, iy);
    if (it.kind === "ring") it.front!.position.set(it.x, iy);
    if (it.kind === "star" && !it.done) it.sprite.y += Math.sin(time * 4 + it.x) * 4;
    if (it.kind === "cloud") it.sprite.y += Math.sin(time * 1.3 + it.x) * 5;
  }
  island.y = b.top + b.h * 0.62 + Math.sin(time * 1.5) * 6;
  sea.tilePosition.x = -dist;
  seaBack.tilePosition.x = -dist * 0.6 + time * 8;
  for (const f of farClouds) {
    const span = game.view.width + 400;
    let sx = (f.x - dist * f.depth - time * 6) % span;
    if (sx < 0) sx += span;
    f.sprite.position.set(game.view.x - 200 + sx, game.view.y + 140 + f.yf * (seaTop() - game.view.y - 260));
  }

  if (state === "flying") {
    for (const it of items) {
      if (it.done) continue;
      const sx = it.x + back.x;
      const dx = sx - fxX;
      if (dx > 400) break;
      const dy = it.sprite.y - y;
      if (it.kind === "star") {
        if (Math.hypot(dx, dy) < 72) collectStar(it);
      } else if (it.kind === "ring") {
        const hole = (RING_H / 2 - 6) * W;
        // A gentle pull toward the middle of a ring coming up.
        if (dx > 0 && dx < 320 && Math.abs(dy) < hole * 1.3) y += dy * Math.min(1, dt * 1.6);
        if (dx <= 0) {
          if (Math.abs(dy) < hole) passRing(it);
          else it.done = true;
        }
      } else if (it.kind === "cloud") {
        const nx = dx / (it.w! / 2 + 30);
        const ny = dy / (it.h! / 2 + 26);
        if (nx * nx + ny * ny < 1) bumpCloud(it);
        else if (dx < -it.w!) it.done = true;
      }
    }
    if (dist >= LENGTH) void land();
  }

  // Progress marker along the dotted line to the island.
  marker.x = trackX0 + (trackX1 - trackX0) * Math.min(1, dist / LENGTH);
  marker.y = game.view.y + 62 + (state === "flying" ? Math.sin(time * 8) * 2 : 0);
  trackFlag.rotation = Math.sin(time * 2) * 0.06;
  if (hand.visible) {
    hand.position.set(fxX + 30, y + 70 + Math.abs(Math.sin(time * 4)) * -18);
  }
});

// Positions and helpers for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  (window as unknown as { skyHop: unknown }).skyHop = {
    get state() {
      return state;
    },
    get dist() {
      return dist;
    },
    get y() {
      return y;
    },
    get stars() {
      return starCount;
    },
    get rings() {
      return ringCount;
    },
    get bumps() {
      return items.filter((i) => i.kind === "cloud" && i.sprite.texture !== i.faces!.sleepy).length;
    },
    critters: () => critters.map((c) => c.id),
    skipTo: (d: number) => {
      dist = d;
    },
    /** Next unpassed ring's height in design units, if any. */
    nextRing: () => {
      const r = items.find((i) => i.kind === "ring" && !i.done && i.x > dist);
      return r ? { x: r.x - dist, y: r.sprite.y } : null;
    },
    flap,
    again: flyAgain,
  };
}
