import "@shared/base.css";
import { Container, FederatedPointerEvent, Graphics, Sprite, Texture, type Ticker } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection, type OwnedCritter } from "@shared/collection";
import type { CritterLook } from "@shared/critter";
import { CritterSprite, critterTexture } from "@shared/critter-sprite";
import { floatHearts, sparkleBurst } from "@shared/effects";
import { strings } from "@shared/i18n";
import { playMusic } from "@shared/music";
import { critterParam } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import { mix } from "@shared/pixel-draw";
import { pick, rand, shuffle } from "@shared/random";
import { tone } from "@shared/sound";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton } from "@shared/ui";
import { chirp } from "@shared/voice";
import { drawAgainIcon, drawTapHand, drawWing, flightLook, SHOULDER, WING_FRAMES, WING_H, WING_PIVOT, WING_W, wingStyle } from "../sky-hop/art";
import {
  CANDLE,
  drawFirefly,
  drawFloatLantern,
  drawFloatReflection,
  drawHook,
  drawFlower,
  drawHills,
  drawLantern,
  drawMoon,
  drawPond,
  drawPost,
  drawStar,
  drawTree,
  drawTuft,
  FLOAT_H,
  FLOAT_WATER,
  HOOK_H,
  HOOK_HANG,
  HOOK_W,
  glowCanvas,
  LANTERN_COLORS,
  LANTERN_MID,
  POND_TOP,
  POST_H,
  TREE_H,
  TREE_HANGS,
  TREE_LEAVES,
  TREE_W,
} from "./art";

const GAME_ID = "lantern-night";

const text = strings({
  en: { title: "Lantern Night" },
  sv: { title: "Lyktnatt" },
});
document.title = text.title;

const game = await createGame({ width: 1024, height: 768, background: 0x231c47 });
addBackButton();
const { root, app } = game;
const tex = artTexture;

/** One art pixel, in design units: the garden and everything in it. */
const W = 4;
/** One art pixel for the dragon. */
const C = 2.5;

// --- Layers, back to front. The darkness sits over the garden with holes
// where there is light. Lantern glows warm the garden under it; fireflies
// shine on top.
const sky = new Graphics();
const skyThings = new Container();
const scenery = new Container();
const lanternLayer = new Container();
const reflections = new Container();
const dragonLayer = new Container();
const darkness = new Sprite();
const glows = new Container();
const fireGlows = new Container();
const fx = new Container();
const ui = new Container();
const curtain = new Graphics();
root.addChild(sky, skyThings, scenery, glows, reflections, lanternLayer, dragonLayer, darkness, fireGlows, fx, ui, curtain);

// --- Dragons only: they're the ones who can breathe sparks.

const STARTER: OwnedCritter = {
  id: "starter",
  name: "Glöd",
  look: { species: "dragon", color: palette.mint, eyes: "sparkle", mouth: "smile", cheeks: true, accessory: "none", pattern: "none" },
  source: "made",
  born: 0,
};
const isDragon = (look: CritterLook) => look.species === "dragon";
const dragons = getCollection().filter((c) => c?.look && isDragon(c.look));
const critters = dragons.length ? dragons : [STARTER];
const LAST_KEY = `${GAME_ID}:last`;
const wanted = critterParam() ?? load<string | null>(LAST_KEY, null);
let index = Math.max(0, critters.findIndex((c) => c.id === wanted));
const who = () => critters[index];

// --- The dragon: the critter with flapping wings, flying from lantern to lantern.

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

class Dragon extends Container {
  readonly body = new Container();
  readonly critter: CritterSprite;
  private readonly left = new Sprite();
  private readonly right = new Sprite();
  private readonly frames: { left: Texture[]; right: Texture[] };
  private time = Math.random() * 5;
  /** Where it's flying to, and what to do on arrival. */
  target: { x: number; y: number } | null = null;
  private arrived: (() => void) | null = null;
  /** Hover spot it bobs around when it has nothing to do. */
  home = { x: 0, y: 0 };
  moving = false;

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
  }

  /** Fly over to (x, y); resolves on arrival. */
  flyTo(x: number, y: number): Promise<void> {
    this.arrived?.();
    this.target = { x, y };
    this.moving = true;
    return new Promise((res) => (this.arrived = res));
  }

  /** Carry on with another dragon's flight (when switching dragons mid-air). */
  takeOver(other: Dragon) {
    this.target = other.target;
    this.arrived = other.arrived;
    this.moving = other.moving;
    other.arrived = null;
  }

  /** Turn to face left (-1) or right (1). */
  face(dir: number) {
    this.body.scale.x = dir < 0 ? -1 : 1;
  }

  update(dt: number) {
    this.time += dt;
    this.critter.update(dt);
    let flapSpeed = 4;
    if (this.target) {
      const dx = this.target.x - this.x;
      const dy = this.target.y - this.y;
      const d = Math.hypot(dx, dy);
      if (d < 6) {
        this.position.set(this.target.x, this.target.y);
        this.home = { ...this.target };
        this.target = null;
        this.moving = false;
        this.time = 0;
        const done = this.arrived;
        this.arrived = null;
        done?.();
      } else {
        const step = Math.min(d, Math.max(160, Math.min(d * 3.2, 620)) * dt);
        this.x += (dx / d) * step;
        this.y += (dy / d) * step;
        if (Math.abs(dx) > 20) this.face(dx);
        this.rotation = Math.max(-0.2, Math.min(0.2, dx / 900));
        flapSpeed = 12;
      }
    } else {
      this.position.set(this.home.x + Math.sin(this.time * 1.1) * 6, this.home.y + Math.sin(this.time * 2.2) * 8);
      this.rotation *= 0.9;
    }
    const seq = [1, 2, 3, 2];
    const f = seq[Math.floor(this.time * flapSpeed) % seq.length];
    this.left.texture = this.frames.left[f];
    this.right.texture = this.frames.right[f];
  }

  /** Where sparks come out, in design units. */
  mouth() {
    return { x: this.x + this.body.scale.x * 16, y: this.y + 14 };
  }
}

let dragon = new Dragon(who().look);
dragonLayer.addChild(dragon);

// --- Garden layouts. A garden is a recipe (where the pond, trees and
// lantern string go, which colours) that is laid out to fit the screen, so it
// survives turning the tablet.

type Slot = { kind: "tree"; fx: number; dy: number; leaf: number; seed: number; hangs: number[] } | { kind: "string"; fx0: number; fx1: number; dy: number; count: number };

interface Recipe {
  slots: Slot[];
  pondFx: number;
  floats: number;
  colors: number[];
  hillSeed: number;
  /** A shepherd's hook on the lawn with one more lantern, away from the pond. */
  hook: { fx: number; fy: number; dir: 1 | -1 };
  tufts: { fx: number; fy: number; flower: number | null }[];
  stars: { fx: number; fy: number; phase: number }[];
  lit: boolean[];
}

function newRecipe(): Recipe {
  const layouts: Slot["kind"][][] = [
    ["tree", "string", "tree"],
    ["string", "tree", "tree"],
    ["tree", "tree", "string"],
  ];
  const kinds = pick(layouts);
  const leaves = shuffle([...TREE_LEAVES]);
  const slots: Slot[] = [];
  let x = 0.1;
  const widths = kinds.map((k) => (k === "tree" ? 0.22 : 0.38));
  const spare = 0.82 - widths.reduce((s, w) => s + w, 0);
  kinds.forEach((k, i) => {
    const w = widths[i];
    if (k === "tree") {
      const two = Math.random() < 0.6;
      const hangs = two ? [0, 1] : [Math.random() < 0.5 ? 0 : 1];
      slots.push({ kind: "tree", fx: x + w / 2, dy: rand(0, 40), leaf: leaves[i % leaves.length], seed: Math.floor(rand(1, 9999)), hangs });
    } else {
      slots.push({ kind: "string", fx0: x + 0.02, fx1: x + w - 0.02, dy: rand(10, 50), count: 3 });
    }
    x += w + spare / 2;
  });
  let count = 0;
  for (const s of slots) count += s.kind === "tree" ? s.hangs.length : s.count;
  const floats = pick([1, 2, 2]);
  count += floats + 1;
  const pondFx = pick([0.3, 0.5, 0.7]);
  const hookFx = pondFx < 0.5 ? 0.8 : pondFx > 0.5 ? 0.2 : pick([0.12, 0.88]);
  const hook = { fx: hookFx, fy: rand(0.6, 0.8), dir: hookFx < 0.5 ? 1 : -1 } as const;
  const colors: number[] = [];
  while (colors.length < count) colors.push(...shuffle([...LANTERN_COLORS]));
  const tufts = Array.from({ length: 22 }, () => ({ fx: rand(0.03, 0.97), fy: rand(0.04, 0.96), flower: Math.random() < 0.4 ? pick([palette.pink, palette.lavender, palette.lemon, palette.sky]) : null }));
  const stars = Array.from({ length: 26 }, () => ({ fx: rand(0, 1), fy: rand(0.02, 0.95), phase: rand(0, 6) }));
  return { slots, pondFx, hook, floats, colors: colors.slice(0, count), hillSeed: Math.floor(rand(0, 500)), tufts, stars, lit: new Array(count).fill(false) };
}

interface Lantern {
  i: number;
  kind: "hang" | "float";
  /** Hangs from here (or floats here on the water). */
  holder: Container;
  sprite: Sprite;
  glow: Sprite;
  textures: LanternTextures;
  /** Distance from the hook to the lantern's middle. */
  drop: number;
  lit: boolean;
  /** 0 … 1 while its light spreads out. */
  glowK: number;
  sway: number;
  swayT: number;
  phase: number;
  /** Middle of the lantern now, in design units. */
  cx: number;
  cy: number;
}

interface Firefly {
  sprite: Sprite;
  glow: Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  /** Seconds since it came out, for fading in. */
  age: number;
}

interface LanternTextures {
  off: Texture;
  on: Texture;
  /** Upside-down in the pond (floating lanterns). */
  reflection?: Texture;
}
const lanternTex = new Map<string, LanternTextures>();
function lanternTextures(kind: Lantern["kind"], color: number) {
  const key = `${kind}|${color}`;
  let t = lanternTex.get(key);
  if (!t) {
    t = kind === "hang" ? { off: tex(drawLantern(color, false)), on: tex(drawLantern(color, true)) } : { off: tex(drawFloatLantern(color, false)), on: tex(drawFloatLantern(color, true)), reflection: tex(drawFloatReflection(color)) };
    lanternTex.set(key, t);
  }
  return t;
}

const glowTex = Texture.from(glowCanvas(32));
glowTex.source.scaleMode = "nearest";
const postTex = tex(drawPost());
const hookTex = { 1: tex(drawHook()), [-1]: tex(drawHook().flipX()) };
const moonTex = tex(drawMoon());
const starTex = tex(drawStar());
const fireflyTex = tex(drawFirefly());
const tuftTex = tex(drawTuft());
const flowerTex = new Map<number, Texture>();
const treeTex = new Map<string, Texture>();

let recipe = newRecipe();
let lanterns: Lantern[] = [];
let fireflies: Firefly[] = [];
let stars: { sprite: Sprite; phase: number }[] = [];
const moon = new Sprite(moonTex);
moon.anchor.set(0.5);
moon.scale.set(W);
let pond = { x: 0, y: 0, w: 0, h: 0 };
let shimmer: Sprite[] = [];
let horizon = 0;
/** Owned per-layout textures (pond, hills), freed on the next layout. */
let layoutTextures: Texture[] = [];

type State = "playing" | "done" | "changing";
let state: State = "playing";
let time = 0;
/** How dark the night is: lifts a little with every lantern. */
let darkLevel = 0.62;

const sprite = (t: Texture, x: number, y: number, ax = 0.5, ay = 0.5, s = W) => {
  const sp = new Sprite(t);
  sp.anchor.set(ax, ay);
  sp.scale.set(s);
  sp.position.set(x, y);
  return sp;
};

/** Lay the current recipe out over the visible area. */
function buildGarden() {
  const v = game.view;
  for (const c of [skyThings, scenery, lanternLayer, reflections, glows]) c.removeChildren().forEach((ch) => ch !== moon && ch.destroy({ children: true }));
  for (const f of fireflies) f.sprite.destroy(), f.glow.destroy();
  fireGlows.removeChildren();
  fireflies = [];
  for (const t of layoutTextures) t.destroy(true);
  layoutTextures = [];
  lanterns = [];
  stars = [];
  shimmer = [];

  const tall = v.height > v.width;
  horizon = v.y + v.height * (tall ? 0.42 : 0.53);
  const bottom = v.y + v.height;

  // Sky in pixel bands, deep blue at the top to dusky lilac at the hills.
  sky.clear();
  const bands = 7;
  const top = v.y;
  for (let i = 0; i < bands; i++) {
    const k = i / (bands - 1);
    const c = mix(0x241d4d, 0x6a4f8e, k);
    sky.rect(v.x, top + ((horizon - top) * i) / bands, v.width, (horizon - top) / bands + 1).fill(c);
  }
  sky.rect(v.x, horizon - 4, v.width, bottom - horizon + 4).fill(0x2f5a4c);
  // Lawn in a few bands so it reads as depth.
  for (let i = 1; i < 4; i++) {
    const y = horizon + ((bottom - horizon) * i * i) / 16;
    sky.rect(v.x, y, v.width, W).fill(0x356454);
  }

  for (const s of recipe.stars) {
    const sp = sprite(starTex, v.x + s.fx * v.width, top + 30 + s.fy * (horizon - top - 140), 0.5, 0.5, W);
    skyThings.addChild(sp);
    stars.push({ sprite: sp, phase: s.phase });
  }
  moon.position.set(v.x + v.width - Math.min(200, v.width * 0.2), top + 150);
  skyThings.addChild(moon);

  const hillsTex = tex(drawHills(Math.ceil(v.width / W) + 2, recipe.hillSeed));
  layoutTextures.push(hillsTex);
  scenery.addChild(sprite(hillsTex, v.x, horizon + 2 * W, 0, 1));

  // Lawn tufts and night flowers.
  for (const t of recipe.tufts) {
    const y = horizon + 30 + t.fy * (bottom - horizon - 50);
    const x = v.x + t.fx * v.width;
    if (t.flower !== null) {
      let ft = flowerTex.get(t.flower);
      if (!ft) flowerTex.set(t.flower, (ft = tex(drawFlower(t.flower))));
      scenery.addChild(sprite(ft, x, y, 0.5, 1));
    } else scenery.addChild(sprite(tuftTex, x, y, 0.5, 1));
  }

  // The pond, low on the lawn.
  const pw = Math.round((tall ? Math.min(v.width * 0.6, 600) : Math.min(v.width * 0.46, 480)) / W);
  const ph = Math.round(pw * 0.32);
  const pondTex = tex(drawPond(pw, ph));
  layoutTextures.push(pondTex);
  const pcx = v.x + recipe.pondFx * v.width;
  const pcy = horizon + (bottom - horizon) * (tall ? 0.4 : 0.55);
  const pondSprite = sprite(pondTex, pcx, pcy - (POND_TOP / 2) * W, 0.5, 0.5);
  pond = { x: pcx, y: pcy, w: (pw - 8) * W, h: (ph - 7) * W };

  // Trees and the lantern string.
  let li = 0;
  const addLantern = (kind: Lantern["kind"], x: number, y: number, drop: number) => {
    const i = li++;
    const textures = lanternTextures(kind, recipe.colors[i]);
    const holder = new Container();
    holder.position.set(x, y);
    if (kind === "hang" && drop > 0) {
      const cord = new Sprite(Texture.WHITE);
      cord.tint = palette.ink;
      cord.width = W / 2;
      cord.height = drop;
      cord.x = -W / 4;
      holder.addChild(cord);
    }
    const s = new Sprite(textures.off);
    s.scale.set(W);
    if (kind === "hang") {
      s.anchor.set(0.5, 0);
      s.y = drop - W;
    } else s.anchor.set(0.5, FLOAT_WATER / FLOAT_H);
    holder.addChild(s);
    lanternLayer.addChild(holder);
    const glow = new Sprite(glowTex);
    glow.anchor.set(0.5);
    glow.blendMode = "add";
    glow.tint = 0xff9a4a;
    glow.alpha = 0;
    glows.addChild(glow);
    const l: Lantern = { i, kind, holder, sprite: s, glow, textures, drop, lit: false, glowK: 0, sway: 0, swayT: 0, phase: rand(0, 6), cx: x, cy: y };
    if (recipe.lit[i]) setLit(l, true);
    lanterns.push(l);
  };

  for (const slot of recipe.slots) {
    const base = horizon + 26 + slot.dy;
    if (slot.kind === "tree") {
      const key = `${slot.leaf}|${slot.seed}`;
      let t = treeTex.get(key);
      if (!t) treeTex.set(key, (t = tex(drawTree(slot.leaf, slot.seed))));
      const x = v.x + slot.fx * v.width;
      const tree = sprite(t, x, base, 0.5, (TREE_H + 1) / (TREE_H + 2));
      scenery.addChild(tree);
      for (const h of slot.hangs) {
        const [hx, hy] = TREE_HANGS[h];
        addLantern("hang", x + (hx - TREE_W / 2) * W, base - (TREE_H - hy) * W, 10 + ((slot.seed * (h + 3)) % 24));
      }
    } else {
      const x0 = v.x + slot.fx0 * v.width;
      const x1 = v.x + slot.fx1 * v.width;
      const ty = base - (POST_H - 2) * W;
      for (const x of [x0, x1]) scenery.addChild(sprite(postTex, x, base, 0.5, (POST_H + 1) / (POST_H + 2)));
      const sag = 50;
      const at = (k: number) => ({ x: x0 + (x1 - x0) * k, y: ty + Math.sin(k * Math.PI) * sag });
      // The string: a row of pixel dots.
      const g = new Graphics();
      const n = Math.ceil((x1 - x0) / W);
      for (let j = 0; j <= n; j++) {
        const p = at(j / n);
        g.rect(Math.round(p.x / W) * W - W / 2, Math.round(p.y / W) * W - W / 2, W, W).fill(palette.ink);
      }
      scenery.addChild(g);
      for (let j = 0; j < slot.count; j++) {
        const p = at((j + 1) / (slot.count + 1));
        addLantern("hang", p.x, p.y, j === 1 ? 16 : 6);
      }
    }
  }
  scenery.addChild(pondSprite);
  {
    const { fx: hx, fy, dir } = recipe.hook;
    const x = v.x + hx * v.width;
    const base = horizon + (bottom - horizon) * fy;
    scenery.addChild(sprite(hookTex[dir], x, base, 0.5, (HOOK_H + 1) / (HOOK_H + 2)));
    addLantern("hang", x + dir * (HOOK_HANG.x - HOOK_W / 2 + 0.5) * W, base - (HOOK_H - HOOK_HANG.y) * W, 4);
  }
  for (let j = 0; j < recipe.floats; j++) {
    const off = recipe.floats === 1 ? -0.1 : j ? 0.22 : -0.24;
    addLantern("float", pcx + off * pond.w, pcy + (j ? 0.12 : -0.08) * pond.h, 0);
  }

  // The pond's reflections: shown once every lantern is lit.
  const mask = new Graphics().ellipse(pond.x, pond.y, pond.w / 2, pond.h / 2).fill(0xffffff);
  reflections.addChild(mask);
  reflections.mask = mask;
  for (const l of lanterns) {
    if (!l.textures.reflection) continue;
    const r = sprite(l.textures.reflection, l.holder.x, l.holder.y + 2 * W, 0.5, 0);
    r.scale.y = -W;
    r.anchor.y = 1;
    r.alpha = 0.45;
    reflections.addChild(r);
  }
  // A path of moonlight.
  const mx = Math.max(pond.x - pond.w * 0.3, Math.min(pond.x + pond.w * 0.3, moon.x));
  for (let j = 0; j < 4; j++) {
    const s = new Sprite(Texture.WHITE);
    s.tint = 0xfff1b8;
    s.width = W * (8 - j * 2);
    s.height = W;
    s.position.set(Math.round((mx - s.width / 2) / W) * W, pond.y - pond.h * 0.3 + j * 3 * W);
    reflections.addChild(s);
    shimmer.push(s);
  }
  for (let j = 0; j < 8; j++) {
    const s = new Sprite(Texture.WHITE);
    s.tint = j % 2 ? CANDLE : 0xffc27a;
    s.width = W * pick([3, 4, 6]);
    s.height = W;
    s.position.set(pond.x + rand(-0.38, 0.38) * pond.w, pond.y + rand(-0.3, 0.35) * pond.h);
    reflections.addChild(s);
    shimmer.push(s);
  }
  reflections.alpha = state === "done" ? 1 : 0;

  // The dragon waits in the open air, away from the edges.
  dragon.home = { x: v.x + v.width * 0.5, y: horizon - 40 };
  if (!dragon.moving) dragon.position.set(dragon.home.x, dragon.home.y);
  resizeDarkness();
  layoutUi();
}

// --- Darkness: a small canvas (one pixel per art pixel) filled with night,
// with stepped round holes cut out wherever there's light.

const darkCanvas = document.createElement("canvas");
const dctx = darkCanvas.getContext("2d")!;
let darkTex: Texture | null = null;

function resizeDarkness() {
  const v = game.view;
  darkCanvas.width = Math.ceil(v.width / W) + 2;
  darkCanvas.height = Math.ceil(v.height / W) + 2;
  darkTex?.destroy(true);
  darkTex = Texture.from(darkCanvas);
  darkTex.source.scaleMode = "nearest";
  darkness.texture = darkTex;
  darkness.scale.set(W);
  darkness.position.set(Math.floor(v.x / W) * W, Math.floor(v.y / W) * W);
}

function hole(x: number, y: number, r: number) {
  if (r <= 1) return;
  const px = (x - darkness.x) / W;
  const py = (y - darkness.y) / W;
  const rr = r / W;
  for (const [k, a] of [[1, 0.3], [0.72, 0.38], [0.45, 0.5]]) {
    dctx.fillStyle = `rgba(0,0,0,${a})`;
    dctx.beginPath();
    dctx.arc(Math.round(px), Math.round(py), Math.round(rr * k), 0, Math.PI * 2);
    dctx.fill();
  }
}

function drawDarkness() {
  dctx.globalCompositeOperation = "source-over";
  dctx.clearRect(0, 0, darkCanvas.width, darkCanvas.height);
  dctx.fillStyle = `rgba(16,10,42,${darkLevel})`;
  dctx.fillRect(0, 0, darkCanvas.width, darkCanvas.height);
  dctx.globalCompositeOperation = "destination-out";
  hole(moon.x, moon.y, 150);
  hole(dragon.x, dragon.y, 90);
  for (const l of lanterns) {
    // Sleeping lanterns get a faint glow so they're easy to find.
    if (!l.lit) hole(l.cx, l.cy, 44);
    else hole(l.cx, l.cy, 190 * ease.outBack(l.glowK) * (1 + Math.sin(time * 5 + l.phase) * 0.025));
  }
  for (const f of fireflies) hole(f.x, f.y, 26 * f.sprite.alpha);
  darkTex?.source.update();
}

// --- UI: critter switch, the next-garden button, the tap hint.

const switchBtn = new IconButton(critterTexture(who().look), () => switchCritter(), { size: 96, iconScale: 1.5, color: palette.lemon });
switchBtn.visible = critters.length > 1;
const nextBtn = new IconButton(tex(drawAgainIcon()), () => nextGarden(), { size: 150, iconScale: 5, color: palette.lemon });
nextBtn.visible = false;
const hand = new Sprite(tex(drawTapHand()));
hand.anchor.set(0.3, 0);
hand.scale.set(W);
let hinted = false;
ui.addChild(hand, switchBtn, nextBtn);

function layoutUi() {
  const v = game.view;
  switchBtn.position.set(v.x + v.width - 70, v.y + 64);
  // Top middle, in the open sky between the Back and dragon buttons.
  nextBtn.position.set(v.x + v.width / 2, v.y + 110);
}

// --- Lighting lanterns

/** Pentatonic notes, rising as more lanterns glow. */
const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
const sparkColors = [0xffd36b, 0xff9a52, CANDLE, 0xffb36b];

function setLit(l: Lantern, instant = false) {
  l.lit = true;
  recipe.lit[l.i] = true;
  l.sprite.texture = l.textures.on;
  if (instant) l.glowK = 1;
}

function chime(k: number) {
  const f = NOTES[Math.min(NOTES.length - 1, k)];
  tone({ freq: f, duration: 0.5, type: "triangle", volume: 0.06 });
  tone({ freq: f / 2, duration: 0.7, type: "sine", volume: 0.05 });
}

function swing(l: Lantern, amount: number) {
  l.sway = amount;
  l.swayT = 0;
}

function lightLantern(l: Lantern) {
  if (l.lit) return;
  setLit(l);
  const n = lanterns.filter((x) => x.lit).length;
  void tween(700, (k) => (l.glowK = k), ease.linear, l.holder);
  swing(l, 0.35);
  sparkleBurst(fx, l.cx, l.cy, { count: 10, dist: 90, scale: 3, colors: [palette.lemon, CANDLE, palette.peach] });
  chime(n - 1);
  dragon.critter.react("happy", 800);
  darkLevel = 0.62 - (n / lanterns.length) * 0.1;
  if (n === lanterns.length) void celebrate();
}

/** A stream of warm sparks from the dragon's mouth to (x, y). */
function puff(x: number, y: number, count = 14): Promise<void> {
  const m = dragon.mouth();
  tone({ freq: 160, slideTo: 380, duration: 0.3, type: "sine", volume: 0.08 });
  for (let i = 0; i < 4; i++) setTimeout(() => tone({ freq: rand(900, 1500), duration: 0.03, type: "triangle", volume: 0.03 }), 60 + i * 70);
  for (let i = 0; i < count; i++) {
    setTimeout(() => {
      const p = new Sprite(Texture.WHITE);
      p.tint = pick(sparkColors);
      p.width = p.height = W * pick([1, 1, 2]);
      p.anchor.set(0.5);
      fx.addChild(p);
      const bend = rand(-50, 50);
      const sx = m.x;
      const sy = m.y;
      const ex = x + rand(-14, 14);
      const ey = y + rand(-14, 14);
      void tween(rand(260, 380), (k) => {
        p.position.set(sx + (ex - sx) * k, sy + (ey - sy) * k + Math.sin(k * Math.PI) * bend);
        p.alpha = k < 0.8 ? 1 : (1 - k) * 5;
      }, ease.outQuad, p).then(() => p.destroy());
    }, i * 22);
  }
  return new Promise((r) => setTimeout(r, count * 22 + 260));
}

/**
 * Lanterns the dragon is on its way to light, in tap order, by index. A
 * rotation rebuilds the garden with new Lantern objects, so the current one is
 * looked up again after every wait.
 */
const queue: number[] = [];
let busy = false;

const lanternAt = (i: number) => lanterns.find((l) => l.i === i);

async function work() {
  if (busy) return;
  busy = true;
  while (queue.length) {
    const i = queue[0];
    const l = lanternAt(i);
    if (!l || l.lit) {
      queue.shift();
      continue;
    }
    // Hover beside the lantern, on the side it's coming from, facing it.
    const v = game.view;
    let side = dragon.x < l.cx ? -1 : 1;
    if (l.cx + side * 110 < v.x + 70 || l.cx + side * 110 > v.x + v.width - 70) side = -side;
    await dragon.flyTo(l.cx + side * 110, l.cy - 4);
    // The garden was laid out again on the way: fly to where it is now.
    if (lanternAt(i) !== l) continue;
    dragon.face(-side);
    await puff(l.cx, l.cy);
    queue.shift();
    const now = lanternAt(i);
    if (now) lightLantern(now);
    await new Promise((r) => setTimeout(r, 180));
  }
  busy = false;
}

function tapAt(x: number, y: number) {
  if (state !== "playing" && state !== "done") return;
  const near = (list: Lantern[], r: number) => {
    let best: Lantern | null = null;
    let bd = r;
    for (const l of list) {
      const d = Math.hypot(l.cx - x, l.cy - y);
      if (d < bd) (bd = d), (best = l);
    }
    return best;
  };
  const dark = near(
    lanterns.filter((l) => !l.lit && !queue.includes(l.i)),
    170,
  );
  if (dark && state === "playing") {
    hinted = true;
    queue.push(dark.i);
    swing(dark, 0.12);
    tone({ freq: 660, slideTo: 880, duration: 0.06, type: "triangle", volume: 0.04 });
    void work();
    return;
  }
  const lit = near(
    lanterns.filter((l) => l.lit),
    110,
  );
  if (lit) {
    swing(lit, 0.3);
    chime(lanterns.indexOf(lit));
    sparkleBurst(fx, lit.cx, lit.cy, { count: 6, dist: 60, scale: 3, colors: [palette.lemon, CANDLE] });
    return;
  }
  // Nothing there: the dragon flutters over and puffs a few sparks for fun.
  if (!busy) {
    const v = game.view;
    const tx = Math.max(v.x + 80, Math.min(v.x + v.width - 80, x));
    const ty = Math.max(v.y + 140, Math.min(v.y + v.height - 80, y));
    busy = true;
    void dragon.flyTo(tx, ty).then(async () => {
      chirp(who().look, who().name);
      await puff(dragon.x + dragon.body.scale.x * 90, dragon.y - 30, 8);
      busy = false;
      void work();
    });
  }
}

// --- All lit: fireflies, the pond shines, a little tune, then a new garden.

async function celebrate() {
  state = "done";
  await new Promise((r) => setTimeout(r, 500));
  [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.25, type: "triangle", volume: 0.05 }), i * 150));
  void tween(1600, (k) => {
    reflections.alpha = k;
    darkLevel = 0.52 - 0.1 * k;
  }, ease.outQuad, reflections);
  chirp(who().look, who().name, { happy: true });
  dragon.critter.react("happy", 2500);
  void dragon.critter.hop(30);
  floatHearts(fx, dragon.x, dragon.y - 40, { count: 5, spread: 60, scale: 2.5, rise: 160 });
  for (const l of lanterns) setTimeout(() => swing(l, 0.25), rand(0, 600));
  for (let i = 0; i < 22; i++) setTimeout(() => addFirefly(), i * 120);
  setTimeout(() => {
    if (state !== "done") return;
    nextBtn.visible = true;
    nextBtn.scale.set(0);
    void tween(300, (k) => nextBtn.scale.set(k), ease.outBack, nextBtn);
  }, 2400);
}

function addFirefly() {
  if (state !== "done") return;
  const v = game.view;
  const s = sprite(fireflyTex, 0, 0, 0.5, 0.5, W);
  const g = new Sprite(glowTex);
  g.anchor.set(0.5);
  g.blendMode = "add";
  g.tint = 0xd8ff6a;
  g.scale.set(0.9);
  fireGlows.addChild(g);
  fx.addChild(s);
  // They rise out of the grass and the pond's reeds.
  const x = v.x + rand(0.05, 0.95) * v.width;
  const y = horizon + rand(20, v.y + v.height - horizon - 40);
  fireflies.push({ sprite: s, glow: g, x, y, vx: rand(-30, 30), vy: rand(-40, -10), phase: rand(0, 6), age: 0 });
}

async function nextGarden() {
  if (state !== "done") return;
  state = "changing";
  tone({ freq: 660, slideTo: 1320, duration: 0.18, type: "square", volume: 0.06 });
  nextBtn.visible = false;
  await tween(500, (k) => (curtain.alpha = k), ease.inQuad, curtain);
  recipe = newRecipe();
  darkLevel = 0.62;
  queue.length = 0;
  state = "playing";
  buildGarden();
  await tween(600, (k) => (curtain.alpha = 1 - k), ease.outQuad, curtain);
}

function switchCritter() {
  index = (index + 1) % critters.length;
  save(LAST_KEY, who().id);
  const next = new Dragon(who().look);
  next.position.copyFrom(dragon.position);
  next.home = dragon.home;
  next.face(dragon.body.scale.x);
  dragonLayer.addChild(next);
  const old = dragon;
  dragon = next;
  // The new dragon carries on with wherever the old one was flying.
  next.takeOver(old);
  old.destroy({ children: true });
  switchBtn.setTexture(critterTexture(who().look));
  void dragon.critter.hop(30);
  chirp(who().look, who().name);
}

// --- Input: tap anywhere but the buttons.

const stage = app.stage;
stage.eventMode = "static";
stage.hitArea = app.screen;
const inUi = (t: unknown) => {
  for (let n = t as Container | null; n; n = n.parent) if (n === switchBtn || n === nextBtn) return true;
  return false;
};
stage.on("pointerdown", (e: FederatedPointerEvent) => {
  if (inUi(e.target)) return;
  const p = root.toLocal(e.global);
  tapAt(p.x, p.y);
});

// --- Start

game.onResize(() => {
  curtain.clear().rect(game.view.x - 10, game.view.y - 10, game.view.width + 20, game.view.height + 20).fill(0x100a2a);
  buildGarden();
  // Fireflies come back out after turning the tablet.
  if (state === "done") for (let i = 0; i < 22; i++) addFirefly();
});
curtain.alpha = 0;
// The fade-out curtain must never catch taps meant for the buttons under it.
curtain.eventMode = "none";
save(LAST_KEY, who().id);
playMusic("night");
chirp(who().look, who().name);

app.ticker.add((ticker: Ticker) => {
  const dt = Math.min(0.05, ticker.deltaMS / 1000);
  time += dt;
  dragon.update(dt);

  for (const l of lanterns) {
    l.swayT += dt;
    l.sway *= Math.exp(-dt * 1.2);
    if (l.kind === "hang") {
      // A soft breeze, plus a swing when tapped or lit.
      const breeze = Math.sin(time * 1.3 + l.phase) * 0.03;
      l.holder.rotation = breeze + Math.sin(l.swayT * 4.2) * l.sway;
      const d = l.drop + (LANTERN_MID - 1) * W;
      l.cx = l.holder.x - Math.sin(l.holder.rotation) * d;
      l.cy = l.holder.y + Math.cos(l.holder.rotation) * d;
    } else {
      l.sprite.y = Math.sin(time * 1.6 + l.phase) * 3 - Math.abs(Math.sin(l.swayT * 5)) * l.sway * 30;
      l.sprite.rotation = Math.sin(l.swayT * 5) * l.sway * 0.4;
      l.cx = l.holder.x;
      l.cy = l.holder.y + l.sprite.y - 9 * W;
    }
    l.glow.position.set(l.cx, l.cy);
    l.glow.alpha = l.lit ? 0.32 * l.glowK * (1 + Math.sin(time * 6 + l.phase) * 0.06) : 0;
    l.glow.scale.set(4.2 * Math.max(0.01, l.glowK));
  }

  for (const s of stars) s.sprite.alpha = 0.55 + Math.sin(time * 1.7 + s.phase) * 0.45;
  for (const [j, s] of shimmer.entries()) s.alpha = 0.35 + Math.sin(time * 2 + j * 1.7) * 0.35;

  const v = game.view;
  for (const f of fireflies) {
    f.vx += rand(-60, 60) * dt;
    f.vy += rand(-60, 60) * dt;
    f.vx *= 0.98;
    f.vy *= 0.98;
    if (f.y > v.y + v.height - 30) f.vy -= 40 * dt;
    if (f.y < v.y + 150) f.vy += 40 * dt;
    if (f.x < v.x + 20) f.vx += 40 * dt;
    if (f.x > v.x + v.width - 20) f.vx -= 40 * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    const blink = 0.55 + 0.45 * Math.sin(time * 3 + f.phase);
    f.sprite.position.set(Math.round(f.x / W) * W, Math.round(f.y / W) * W);
    f.age += dt;
    f.sprite.alpha = Math.min(1, f.age) * blink;
    f.glow.position.set(f.x, f.y);
    f.glow.alpha = 0.35 * f.sprite.alpha;
  }

  if (!hinted && !busy && state === "playing") {
    const first = lanterns.find((l) => !l.lit);
    hand.visible = !!first;
    if (first) hand.position.set(first.cx + 10, first.cy + 30 + Math.abs(Math.sin(time * 4)) * -18);
  } else hand.visible = false;

  drawDarkness();
});

// Positions and helpers for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  const screen = (x: number, y: number) => root.toGlobal({ x, y });
  (window as unknown as { lanternNight: unknown }).lanternNight = {
    get state() {
      return state;
    },
    get busy() {
      return busy;
    },
    /** Lanterns' middles in screen pixels, and whether they're lit. */
    lanterns: () => lanterns.map((l) => ({ ...screen(l.cx, l.cy), lit: l.lit, kind: l.kind })),
    dragon: () => screen(dragon.x, dragon.y),
    critters: () => critters.map((c) => c.id),
    next: nextGarden,
    nextButton: () => (nextBtn.visible ? screen(nextBtn.x, nextBtn.y) : null),
  };
}
