import "@shared/base.css";
import { Container, FederatedPointerEvent, Graphics, RenderTexture, Sprite, Texture, type Ticker } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection, type OwnedCritter } from "@shared/collection";
import { CritterSprite, critterTexture } from "@shared/critter-sprite";
import { confettiRain, floatHearts, sparkleBurst } from "@shared/effects";
import { strings } from "@shared/i18n";
import { playMusic } from "@shared/music";
import { critterParam } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import type { PixelArt } from "@shared/pixel-draw";
import { pick, rand, shuffle } from "@shared/random";
import { tone } from "@shared/sound";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton, panel } from "@shared/ui";
import { chirp } from "@shared/voice";
import { drawAgainIcon, drawTapHand } from "../sky-hop/art";
import {
  drawBush,
  drawFence,
  drawFirefly,
  drawFlower,
  drawGrass,
  drawHouse,
  drawItem,
  drawMoon,
  drawOwlTree,
  drawPond,
  drawRock,
  drawSilhouette,
  drawStar,
  drawTree,
  drawZ,
  HOUSE_H,
  HOUSE_W,
  HOUSE_WINDOW,
  type Kind,
  KINDS,
  OWL_SEAT,
} from "./art";

const GAME_ID = "owl-night-hunt";

const text = strings({
  en: { title: "Owl Night Hunt" },
  sv: { title: "Ugglans nattjakt" },
});
document.title = text.title;

const SKY = 0x7d7fd6;
const NIGHT = 0x14123a;
/** How dark the night is while hunting (0 = day, 1 = black). */
const DARK = 0.86;

const game = await createGame({ width: 1024, height: 768, background: SKY });
addBackButton();
const { root, app } = game;
const tex = artTexture;

/** One art pixel, in design units: the garden and everything in it; the owl is a critter at `C`. */
const W = 4;
const C = 3;

// --- Layers: the garden under a night overlay with holes of light in it.
// The moon, stars, the owl's tree and the owl sit above the dark: they shine
// or stand in the moonlight.
const sky = new Graphics();
const ground = new Graphics();
const scenery = new Container();
const itemLayer = new Container();
const darkSprite = new Sprite();
const above = new Container();
const owlLayer = new Container();
const fx = new Container();
const ui = new Container();
root.addChild(sky, ground, scenery, itemLayer, darkSprite, above, owlLayer, fx, ui);
darkSprite.scale.set(W);
darkSprite.alpha = DARK;

// --- Owls: only owls can play. Without one, a starter owl comes along.

const STARTER: OwnedCritter = {
  id: "starter",
  name: "Hoo",
  look: { species: "owl", color: palette.peach, eyes: "sparkle", mouth: "smile", cheeks: true, accessory: "none", pattern: "none" },
  source: "made",
  born: 0,
};
const isOwl = (c: OwnedCritter) => c?.look?.species === "owl";
const owls = getCollection().filter(isOwl);
const critters = owls.length ? owls : [STARTER];
const LAST_KEY = `${GAME_ID}:last`;
const wanted = critterParam() ?? load<string | null>(LAST_KEY, null);
let index = Math.max(0, critters.findIndex((c) => c.id === wanted));
const who = () => critters[index];

// --- The night: a texture at art-pixel size, dark everywhere except where light sprites erase it.

/** A round light in art pixels: clear in the middle, fading in a few hard pixel steps. */
function lightTexture(r: number): Texture {
  const size = r * 2 + 2;
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const ctx = cv.getContext("2d")!;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / r;
      const a = d < 0.68 ? 1 : d < 0.8 ? 0.72 : d < 0.9 ? 0.45 : d < 1 ? 0.2 : 0;
      if (!a) continue;
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const t = Texture.from(cv);
  t.source.scaleMode = "nearest";
  return t;
}

/** The gaze light's radius, in art pixels. */
const LIGHT_R = 38;
const gazeTex = lightTexture(LIGHT_R);
const glowTex = lightTexture(16);
const smallGlowTex = lightTexture(7);
/** The mushroom glows a little brighter once it wakes. */
const mushroomGlowTex = lightTexture(21);

const darkScene = new Container();
const darkFill = new Graphics();
const beam = new Graphics();
beam.blendMode = "erase";
const gaze = new Sprite(gazeTex);
gaze.anchor.set(0.5);
gaze.blendMode = "erase";
const glows = new Container();
darkScene.addChild(darkFill, beam, glows, gaze);
let nightTex: RenderTexture | null = null;

function eraser(t: Texture, alpha = 1): Sprite {
  const s = new Sprite(t);
  s.anchor.set(0.5);
  s.blendMode = "erase";
  s.alpha = alpha;
  glows.addChild(s);
  return s;
}

/** Design units → art pixels in the night texture. */
const nx = (x: number) => (x - game.view.x) / W;
const ny = (y: number) => (y - game.view.y) / W;

// --- Sky: moon, twinkling stars.

const moon = new Sprite(tex(drawMoon()));
moon.anchor.set(0.5);
moon.scale.set(W);
const moonHalo = new Graphics();
above.addChild(moonHalo, moon);

interface Star {
  sprite: Sprite;
  fx: number;
  fy: number;
  phase: number;
}
const starTex = [tex(drawStar(false)), tex(drawStar(true))];
const stars: Star[] = [];
for (let i = 0; i < 22; i++) {
  const s = new Sprite(starTex[i % 5 === 0 ? 1 : 0]);
  s.anchor.set(0.5);
  s.scale.set(W);
  above.addChild(s);
  stars.push({ sprite: s, fx: rand(0.03, 0.97), fy: rand(0.05, 0.92), phase: rand(0, 7) });
}

// --- The owl on its branch.

const owlTree = new Sprite(tex(drawOwlTree()));
owlTree.scale.set(W);
let owl = new CritterSprite(who().look, C);
owlLayer.addChild(owlTree, owl);

// --- The garden: a new layout each round. Positions are fractions of the
// ground area so it reflows on rotation.

interface Prop {
  sprite: Sprite;
  fx: number;
  fy: number;
}
let props: Prop[] = [];
let house: Prop | null = null;
const windowLight = new Graphics();
above.addChild(windowLight);
let windowGlow: Sprite | null = null;

const horizon = () => game.view.y + game.view.height * 0.4;
function groundRect() {
  const v = game.view;
  const top = horizon() + 40;
  return { x: v.x + 110, y: top, w: v.width - 180, h: v.y + v.height - 50 - top };
}
/** Where the owl and its branch are: nothing hides there. */
function owlBox() {
  const v = game.view;
  return { x0: v.x, x1: v.x + 300, y0: v.y, y1: owlSeatY() + 130 };
}
const owlSeatY = () => horizon() + 30;

const propTex = new Map<string, Texture>();
const cachedTex = (key: string, draw: () => PixelArt) => {
  let t = propTex.get(key);
  if (!t) {
    t = tex(draw());
    propTex.set(key, t);
  }
  return t;
};

function addProp(t: Texture, fx: number, fy: number): Prop {
  const s = new Sprite(t);
  s.anchor.set(0.5, 1);
  s.scale.set(W);
  scenery.addChild(s);
  const p = { sprite: s, fx, fy };
  props.push(p);
  return p;
}

function buildGarden() {
  for (const p of props) p.sprite.destroy();
  props = [];
  // Far away along the horizon: the cottage and a couple of round trees.
  const hx = rand(0.45, 0.8);
  house = addProp(cachedTex("house", drawHouse), hx, 0.02);
  for (const fx of [hx - rand(0.18, 0.25), hx + rand(0.15, 0.22)]) {
    if (fx > 0.2 && fx < 1) addProp(cachedTex(`tree${Math.round(fx * 9)}`, () => drawTree(Math.round(fx * 9))), fx, 0.0);
  }
  if (Math.random() < 0.7) addProp(cachedTex("fence5", () => drawFence(5)), rand(0.3, 0.9), rand(0.08, 0.14));
  addProp(cachedTex("pond", () => drawPond(44)), rand(0.35, 0.8), rand(0.55, 0.85));
  const greens = [0x5fa58a, 0x6fb592, 0x58a09a];
  for (let i = 0; i < 5; i++) {
    const w = pick([30, 36, 44]);
    const h = pick([18, 22, 24]);
    const seed = Math.floor(rand(0, 9));
    const c = pick(greens);
    addProp(cachedTex(`bush${w}|${h}|${seed}|${c}`, () => drawBush(w, h, seed, c)), rand(0.05, 0.98), rand(0.12, 1));
  }
  for (let i = 0; i < 2; i++) {
    const w = pick([10, 14]);
    addProp(cachedTex(`rock${w}`, () => drawRock(w)), rand(0.05, 0.98), rand(0.2, 1));
  }
  const petals = [palette.pink, palette.lemon, palette.lavender, 0xffffff, palette.peach];
  for (let i = 0; i < 9; i++) {
    const c = pick(petals);
    addProp(cachedTex(`flower${c}`, () => drawFlower(c)), rand(0.02, 0.98), rand(0.1, 1));
  }
  for (let i = 0; i < 12; i++) addProp(cachedTex("grass", drawGrass), rand(0, 1), rand(0.05, 1));
  // Nearer things in front.
  props.sort((a, b) => a.fy - b.fy);
  props.forEach((p, i) => scenery.setChildIndex(p.sprite, i));
}

// --- Things to find

interface Item {
  kind: Kind;
  fx: number;
  fy: number;
  /** Where it stands now: its spot on the ground, kept out from behind the owl tree. */
  at: { x: number; y: number };
  sprite: Sprite;
  /** The three fireflies of a firefly item. */
  flies: Sprite[];
  z: Sprite | null;
  found: boolean;
  /** Seconds the light has rested on it. */
  dwell: number;
  glow: Sprite | null;
  slot: number;
  phase: number;
}
let items: Item[] = [];
const itemTexture = (kind: Kind, look: "hidden" | "found" | "yawn") => cachedTex(`${kind}|${look}`, () => drawItem(kind, look));
const fireflyTex = { off: tex(drawFirefly(false)), on: tex(drawFirefly(true)) };
const zTex = tex(drawZ());
const sleepers: Kind[] = ["hedgehog", "frog", "snail", "mushroom"];

/** Free fireflies drifting about once found, each with its own little light. */
interface Fly {
  sprite: Sprite;
  glow: Sprite;
  x: number;
  y: number;
  phase: number;
  speed: number;
  /** Seconds left of the swirl up from where they were found. */
  swirl: number;
  sx: number;
  sy: number;
}
let flies: Fly[] = [];

let roundNo = 0;
function placeItems() {
  for (const it of items) {
    it.sprite.destroy();
    it.z?.destroy();
    it.glow?.destroy();
    for (const f of it.flies) f.destroy();
  }
  items = [];
  for (const f of flies) {
    f.sprite.destroy();
    f.glow.destroy();
  }
  flies = [];
  const n = roundNo % 2 ? 6 : 5;
  const kinds = shuffle([...KINDS]).slice(0, n);
  const g = groundRect();
  const box = owlBox();
  if (!moved) light = target = restSpot();
  const spots: { x: number; y: number }[] = [];
  for (const kind of kinds) {
    let best = { x: 0, y: 0 };
    let bestD = -1;
    // Spread them out: of a few random tries, keep the one furthest from the others.
    for (let k = 0; k < 30; k++) {
      const x = g.x + rand(0, g.w);
      const y = g.y + rand(0.05, 1) * g.h;
      if (x < box.x1 && y < box.y1) continue;
      // Not right under the light either, so nothing is found by itself.
      if (Math.hypot(x - light.x, y - light.y) < LIGHT_CLEAR) continue;
      const d = Math.min(9999, ...spots.map((s) => Math.hypot(s.x - x, s.y - y)));
      if (d > bestD) {
        bestD = d;
        best = { x, y };
      }
    }
    spots.push(best);
    const s = new Sprite(itemTexture(kind, "hidden"));
    s.anchor.set(0.5, 1);
    s.scale.set(W);
    const it: Item = {
      kind,
      fx: (best.x - g.x) / g.w,
      fy: (best.y - g.y) / g.h,
      at: best,
      sprite: s,
      flies: [],
      z: null,
      found: false,
      dwell: 0,
      glow: null,
      slot: items.length,
      phase: rand(0, 7),
    };
    if (kind === "fireflies") {
      s.visible = false;
      for (let i = 0; i < 3; i++) {
        const f = new Sprite(fireflyTex.off);
        f.anchor.set(0.5);
        f.scale.set(W);
        itemLayer.addChild(f);
        it.flies.push(f);
      }
    }
    itemLayer.addChild(s);
    if (sleepers.includes(kind)) {
      it.z = new Sprite(zTex);
      it.z.anchor.set(0.5);
      it.z.scale.set(W * 0.75);
      itemLayer.addChild(it.z);
    }
    items.push(it);
  }
  settleItems();
  buildTray();
}

/**
 * Puts each item at its spot on the ground for the current screen. Spots are
 * kept as fractions of the ground, so turning the screen can carry one in
 * behind the owl tree (drawn on top): nudge those right, clear of the tree
 * and of the other items.
 */
function settleItems() {
  const g = groundRect();
  const box = owlBox();
  const placed: { x: number; y: number }[] = [];
  for (const it of items) {
    let x = g.x + it.fx * g.w;
    const y = g.y + it.fy * g.h;
    // Sprites stand on their feet, so only the band above the box's bottom matters.
    const half = it.kind === "fireflies" ? 64 : (it.sprite.texture.width * W) / 2;
    const clear = box.x1 + half + 8;
    if (y < box.y1 && x < clear) {
      x = clear;
      const right = g.x + g.w;
      while (x < right && placed.some((p) => Math.abs(p.x - x) < 100 && Math.abs(p.y - y) < 90)) x += 20;
      x = Math.min(x, right);
    }
    it.at = { x, y };
    placed.push(it.at);
  }
}

const itemPos = (it: Item) => it.at;
/** Middle of an item (sprites stand on their feet). */
const itemCenter = (it: Item) => {
  const p = itemPos(it);
  return { x: p.x, y: p.y - (it.sprite.texture.height * W) / 2 };
};

// --- Tray at the top: what to find, as shadows that fill in.

const tray = new Container();
ui.addChild(tray);
const SLOT = 96;
let slots: Sprite[] = [];
function buildTray() {
  tray.removeChildren().forEach((c) => c.destroy());
  slots = [];
  const w = items.length * SLOT + 28;
  tray.addChild(panel(w, 112, 0x4a4a8c));
  items.forEach((it, i) => {
    const s = new Sprite(cachedTex(`sil|${it.kind}`, () => drawSilhouette(it.kind)));
    s.anchor.set(0.5);
    s.scale.set(3);
    s.position.set((i - (items.length - 1) / 2) * SLOT, 0);
    tray.addChild(s);
    slots.push(s);
  });
}

// --- Buttons and hint

const switchBtn = new IconButton(critterTexture(who().look), () => switchOwl(), { size: 96, iconScale: 1.5, color: palette.lemon });
switchBtn.visible = critters.length > 1;
const againBtn = new IconButton(tex(drawAgainIcon()), () => huntAgain(), { size: 150, iconScale: 5, color: palette.lemon });
againBtn.visible = false;
const hand = new Sprite(tex(drawTapHand()));
hand.anchor.set(0.3, 0);
hand.scale.set(W);
ui.addChild(switchBtn, againBtn, hand);

// --- State

type State = "hunt" | "done" | "switching";
let state: State = "hunt";
let time = 0;
/** How far from the resting light things are hidden, so nothing is found by itself. */
const LIGHT_CLEAR = 260;
let light = { x: 600, y: 500 };
let target = { x: 600, y: 500 };
let moved = false;
let moveDist = 0;
let darkness = DARK;

// --- Layout

function layout() {
  const v = game.view;
  const hz = horizon();
  sky.clear();
  const bands = 7;
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    const c = mixColor(0x5a5cc0, 0xa9a0e8, t);
    sky.rect(v.x, v.y + ((hz - v.y) * i) / bands, v.width, (hz - v.y) / bands + 1).fill(c);
  }
  // Rolling hills and the lawn, in whole art pixels.
  ground.clear();
  for (let x = Math.floor(v.x / W) * W; x < v.x + v.width; x += W) {
    const far = Math.round((Math.sin(x / 170) * 14 + Math.sin(x / 61) * 5) / W) * W;
    ground.rect(x, hz - 40 + far, W, 200).fill(0x84b8b0);
    const near = Math.round((Math.sin(x / 230 + 2) * 10) / W) * W;
    ground.rect(x, hz + near, W, v.y + v.height - hz - near + 4).fill(0x8fcf96);
  }
  ground.rect(v.x, hz + 160, v.width, v.y + v.height - hz).fill(0x8fcf96);

  moon.position.set(v.x + v.width - 190, Math.min(v.y + 200, hz - 110));
  moonHalo.clear();
  for (const [r, a] of [[104, 0.08], [86, 0.1], [72, 0.12]] as const) moonHalo.circle(moon.x, moon.y, r).fill({ color: 0xfff3c4, alpha: a });
  for (const s of stars) s.sprite.position.set(v.x + s.fx * v.width, v.y + s.fy * (hz - 60 - v.y));
  stars.forEach((s) => (s.sprite.visible = Math.hypot(s.sprite.x - moon.x, s.sprite.y - moon.y) > 110 && s.sprite.y > v.y + 130));

  const seatY = owlSeatY();
  owlTree.position.set(v.x - 6 * W, seatY - OWL_SEAT.y * W);
  owl.position.set(owlTree.x + OWL_SEAT.x * W, seatY - 21 * C);

  const g = groundRect();
  for (const p of props) {
    const onHorizon = p.fy < 0.05;
    p.sprite.position.set(g.x + p.fx * g.w, onHorizon ? hz + 8 : g.y + p.fy * g.h);
  }
  if (house) {
    const hx = house.sprite.x - (HOUSE_W / 2) * W + (HOUSE_WINDOW.x + HOUSE_WINDOW.w / 2) * W;
    const hy = house.sprite.y - HOUSE_H * W + (HOUSE_WINDOW.y + HOUSE_WINDOW.h / 2) * W;
    windowLight.clear();
    windowLight
      .rect(hx - (HOUSE_WINDOW.w / 2) * W, hy - (HOUSE_WINDOW.h / 2) * W, HOUSE_WINDOW.w * W, HOUSE_WINDOW.h * W)
      .fill({ color: 0xffd56a, alpha: 0.85 })
      .rect(hx - W / 2, hy - (HOUSE_WINDOW.h / 2) * W, W, HOUSE_WINDOW.h * W)
      .fill(palette.ink)
      .rect(hx - (HOUSE_WINDOW.w / 2) * W, hy - W / 2, HOUSE_WINDOW.w * W, W)
      .fill(palette.ink);
    windowGlow ??= eraser(glowTex, 0.55);
    windowGlow.position.set(nx(hx), ny(hy));
  }

  tray.position.set(v.x + v.width / 2, v.y + 74);
  switchBtn.position.set(v.x + v.width - 70, v.y + 70);
  againBtn.position.set(v.x + v.width / 2, v.y + v.height / 2 + 60);

  // The night texture covers the visible area in art pixels.
  const dw = Math.ceil(v.width / W) + 2;
  const dh = Math.ceil(v.height / W) + 2;
  if (!nightTex || nightTex.width !== dw || nightTex.height !== dh) {
    nightTex?.destroy(true);
    nightTex = RenderTexture.create({ width: dw, height: dh, resolution: 1, scaleMode: "nearest" });
    darkSprite.texture = nightTex;
  }
  darkFill.clear().rect(0, 0, dw, dh).fill(NIGHT);
  darkSprite.position.set(v.x, v.y);
  settleItems();
  if (!moved) light = target = restSpot();
}

/**
 * Where the light rests before the first touch. A turn of the screen moves it
 * and the items differently, so if the usual spot now lands near something
 * hidden, rest where the light is furthest from everything instead.
 */
function restSpot() {
  const v = game.view;
  const g = groundRect();
  const box = owlBox();
  const usual = { x: v.x + v.width * 0.6, y: g.y + g.h * 0.45 };
  const hidden = items.filter((it) => !it.found).map((it) => it.at);
  const gap = (p: { x: number; y: number }) => Math.min(9999, ...hidden.map((h) => Math.hypot(h.x - p.x, h.y - p.y)));
  if (gap(usual) >= LIGHT_CLEAR) return usual;
  let best = usual;
  let bestGap = gap(usual);
  for (let i = 0; i <= 8; i++)
    for (let j = 0; j <= 6; j++) {
      const p = { x: g.x + (g.w * i) / 8, y: g.y + (g.h * j) / 6 };
      if (p.x < box.x1 && p.y < box.y1) continue;
      const d = gap(p);
      if (d > bestGap) {
        best = p;
        bestGap = d;
      }
    }
  return best;
}
game.onResize(() => layout());

function mixColor(a: number, b: number, t: number) {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t) << s;
  return ch(16) | ch(8) | ch(0);
}

// --- Finding

function hoot() {
  tone({ freq: 392, slideTo: 370, duration: 0.2, type: "sine", volume: 0.14 });
  setTimeout(() => tone({ freq: 392, slideTo: 330, duration: 0.32, type: "sine", volume: 0.14 }), 260);
}

function find(it: Item) {
  it.found = true;
  const c = itemCenter(it);
  const s = it.sprite;
  tone({ freq: 1047, slideTo: 1568, duration: 0.12, type: "square", volume: 0.05 });
  setTimeout(hoot, 220);
  owl.react("happy", 1100);
  void owl.hop(26);
  sparkleBurst(fx, c.x, c.y, { count: 10, dist: 110, scale: 4, colors: [palette.lemon, 0xffffff, palette.pink] });
  // Found things stay softly lit; fireflies bring their own lights.
  if (it.kind !== "fireflies") it.glow = eraser(it.kind === "mushroom" ? mushroomGlowTex : glowTex, 0.9);
  if (it.z) {
    const z = it.z;
    it.z = null;
    void tween(300, (k) => (z.alpha = 1 - k), ease.outQuad, z).then(() => z.destroy());
  }
  const pop = (h = 40) =>
    tween(420, (k) => {
      const q = Math.sin(k * Math.PI);
      s.scale.set(W * (1 + q * 0.25), W * (1 + q * 0.35));
      s.pivot.y = (q * h) / W;
    }, ease.linear, s);

  switch (it.kind) {
    case "fireflies":
      for (const f of it.flies) releaseFly(f);
      it.flies = [];
      break;
    case "hedgehog":
      s.texture = itemTexture("hedgehog", "yawn");
      tone({ freq: 500, slideTo: 300, duration: 0.5, type: "triangle", volume: 0.06 });
      setTimeout(() => {
        if (s.destroyed) return;
        s.texture = itemTexture("hedgehog", "found");
        void pop(30);
      }, 900);
      break;
    case "frog":
      s.texture = itemTexture("frog", "found");
      void pop(60).then(() => pop(30));
      [196, 165].forEach((f, i) => setTimeout(() => tone({ freq: f, slideTo: f * 1.3, duration: 0.09, type: "square", volume: 0.06 }), 500 + i * 140));
      break;
    case "teddy":
      void pop();
      floatHearts(fx, c.x, c.y - 30, { count: 3, spread: 30, scale: 3 });
      break;
    case "ball":
      void pop(70).then(() => pop(35)).then(() => pop(12));
      break;
    default:
      s.texture = itemTexture(it.kind, "found");
      void pop();
  }
  flyToTray(it, c);
  if (items.every((i) => i.found)) setTimeout(celebrate, 1300);
}

/** A copy of what was found flies up into its tray slot, which fills with colour. */
function flyToTray(it: Item, from: { x: number; y: number }) {
  const t = itemTexture(it.kind, "found");
  const slot = slots[it.slot];
  const p = new Sprite(t);
  p.anchor.set(0.5);
  p.scale.set(W);
  p.position.set(from.x, from.y);
  fx.addChild(p);
  const to = { x: tray.x + slot.x, y: tray.y + slot.y };
  setTimeout(() => {
    if (p.destroyed) return;
    void tween(600, (k) => {
      p.position.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 80);
      p.scale.set(W + (3 - W) * k);
    }, ease.outQuad, p).then(() => {
      p.destroy();
      if (slot.destroyed) return;
      slot.texture = t;
      sparkleBurst(ui, to.x, to.y, { count: 6, dist: 50, scale: 3 });
      tone({ freq: 1319, duration: 0.08, type: "square", volume: 0.05 });
      void tween(260, (k) => slot.scale.set(3 + Math.sin(k * Math.PI) * 1), ease.linear, slot);
    });
  }, 450);
}

function releaseFly(sprite: Sprite) {
  sprite.texture = fireflyTex.on;
  const g = eraser(smallGlowTex, 0.8);
  flies.push({ sprite, glow: g, x: sprite.x, y: sprite.y, phase: rand(0, 7), speed: rand(0.5, 1), swirl: 1.6, sx: sprite.x, sy: sprite.y });
  [1568, 1760, 2093].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.05, type: "sine", volume: 0.05 }), i * 90));
}

function spawnFly(x: number, y: number) {
  const s = new Sprite(fireflyTex.on);
  s.anchor.set(0.5);
  s.scale.set(W);
  s.position.set(x, y);
  itemLayer.addChild(s);
  releaseFly(s);
}

// --- All found: the garden lights up.

function celebrate() {
  if (state !== "hunt") return;
  state = "done";
  hand.visible = false;
  void tween(1600, (k) => (darkness = DARK * (1 - k * 0.85)), ease.outQuad, darkSprite);
  owl.react("happy", 0);
  chirp(who().look, who().name, { happy: true });
  void owl.hop(36);
  floatHearts(fx, owl.x, owl.y - 60, { count: 5, spread: 50, scale: 3 });
  confettiRain(ui, game.view, 60);
  const g = groundRect();
  for (let i = 0; i < 8; i++) setTimeout(() => spawnFly(g.x + rand(0, g.w), g.y + rand(0, g.h)), i * 120);
  [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.12, type: "square", volume: 0.06 }), 300 + i * 110));
  setTimeout(hoot, 1100);
  setTimeout(() => {
    againBtn.visible = true;
    againBtn.scale.set(0);
    void tween(300, (k) => againBtn.scale.set(k), ease.outBack, againBtn);
  }, 1800);
}

async function huntAgain() {
  if (state !== "done") return;
  tone({ freq: 660, slideTo: 1320, duration: 0.18, type: "square", volume: 0.07 });
  againBtn.visible = false;
  const d0 = darkness;
  await tween(700, (k) => (darkness = d0 + (DARK - d0) * k), ease.outQuad, darkSprite);
  roundNo++;
  newRound();
}

function newRound() {
  buildGarden();
  placeItems();
  layout();
  owl.calm();
  state = "hunt";
}

function switchOwl() {
  index = (index + 1) % critters.length;
  save(LAST_KEY, who().id);
  const next = new CritterSprite(who().look, C);
  next.position.copyFrom(owl.position);
  owlLayer.addChild(next);
  owl.destroy({ children: true });
  owl = next;
  switchBtn.setTexture(critterTexture(who().look));
  void owl.hop(30);
  chirp(who().look, who().name);
}

// --- Input: drag (or move the mouse) to look around.

const stage = app.stage;
stage.eventMode = "static";
stage.hitArea = app.screen;
const inUi = (t: unknown) => {
  for (let n = t as Container | null; n; n = n.parent) if (n === switchBtn || n === againBtn) return true;
  return false;
};
let down = false;
const lookAt = (e: FederatedPointerEvent) => {
  if (inUi(e.target)) return;
  const p = root.toLocal(e.global);
  moveDist += Math.hypot(p.x - target.x, p.y - target.y);
  target = { x: p.x, y: p.y };
  moved = true;
  if (moveDist > 120) hand.visible = false;
};
stage.on("pointerdown", (e: FederatedPointerEvent) => {
  down = true;
  lookAt(e);
});
stage.on("pointermove", (e: FederatedPointerEvent) => {
  if (down || e.pointerType === "mouse") lookAt(e);
});
const up = () => (down = false);
stage.on("pointerup", up);
stage.on("pointerupoutside", up);
// Pixi doesn't pass the browser's pointercancel on, so listen on the page.
window.addEventListener("pointercancel", () => (down = false));

// --- Start

save(LAST_KEY, who().id);
buildGarden();
placeItems();
layout();
chirp(who().look, who().name);
playMusic("night");

app.ticker.add((ticker: Ticker) => {
  const dt = Math.min(0.05, ticker.deltaMS / 1000);
  time += dt;
  const v = game.view;

  // The light glides after the finger.
  const k = Math.min(1, dt * 14);
  light = { x: light.x + (target.x - light.x) * k, y: light.y + (target.y - light.y) * k };
  owl.update(dt);
  owl.lookToward(Math.max(-1, Math.min(1, (light.x - owl.x) / 500)), 0.3);

  for (const s of stars) s.sprite.alpha = 0.55 + 0.45 * Math.sin(time * 2 + s.phase);

  // Things in the garden: gentle life, and finding them under the light.
  for (const it of items) {
    const p = itemPos(it);
    it.sprite.position.set(p.x, p.y);
    if (it.z) {
      const zt = (time * 0.6 + it.phase) % 1;
      it.z.position.set(p.x + 20 + zt * 26, p.y - it.sprite.texture.height * W - 6 - zt * 40);
      it.z.alpha = Math.sin(zt * Math.PI);
    }
    it.flies.forEach((f, i) => {
      const a = time * 0.8 + i * 2.1 + it.phase;
      f.position.set(p.x + Math.cos(a) * 26 + (i - 1) * 18, p.y - 30 + Math.sin(a * 1.3) * 10);
    });
    const c = itemCenter(it);
    if (it.glow) it.glow.position.set(nx(c.x), ny(c.y));
    if (it.found || state !== "hunt") continue;
    const reach = LIGHT_R * W * 0.62 + Math.max(it.sprite.texture.width, it.sprite.texture.height) * W * 0.3;
    if (Math.hypot(c.x - light.x, c.y - light.y) < reach) {
      it.dwell += dt;
      if (it.dwell > 0.22) find(it);
    } else it.dwell = Math.max(0, it.dwell - dt);
  }

  // Free fireflies: a swirl up from where they were, then a lazy drift.
  const g = groundRect();
  for (const f of flies) {
    if (f.swirl > 0) {
      f.swirl -= dt;
      const t = 1 - Math.max(0, f.swirl) / 1.6;
      const a = t * Math.PI * 4 + f.phase;
      f.x = f.sx + Math.cos(a) * 50 * (1 - t * 0.5);
      f.y = f.sy - ease.outQuad(t) * 180 + Math.sin(a) * 20;
      if (f.swirl <= 0) {
        f.sx = f.x;
        f.sy = f.y;
      }
    } else {
      f.phase += dt * f.speed * 0.5;
      f.x += Math.cos(f.phase * 1.7) * 40 * dt * f.speed;
      f.y += Math.sin(f.phase * 2.3) * 30 * dt * f.speed;
      f.x = Math.max(v.x + 30, Math.min(v.x + v.width - 30, f.x));
      f.y = Math.max(horizon() - 120, Math.min(g.y + g.h, f.y));
    }
    f.sprite.position.set(f.x, f.y);
    f.sprite.scale.x = Math.cos(f.phase * 1.7) < 0 ? -W : W;
    f.glow.position.set(nx(f.x), ny(f.y));
    f.glow.alpha = 0.6 + 0.3 * Math.sin(time * 5 + f.phase * 3);
  }

  // The owl's gaze: a soft beam from its eyes to the round light.
  gaze.position.set(nx(light.x), ny(light.y));
  const ex = nx(owl.x + 4 * C);
  const ey = ny(owl.y - 2 * C);
  const dx = gaze.x - ex;
  const dy = gaze.y - ey;
  const len = Math.hypot(dx, dy) || 1;
  const px = (-dy / len) * LIGHT_R * 0.6;
  const py = (dx / len) * LIGHT_R * 0.6;
  beam.clear();
  if (state === "hunt") beam.poly([ex, ey, gaze.x + px, gaze.y + py, gaze.x - px, gaze.y - py]).fill({ color: 0xffffff, alpha: 0.14 });

  darkSprite.alpha = darkness;
  if (nightTex) app.renderer.render({ container: darkScene, target: nightTex, clear: true, clearColor: [0, 0, 0, 0] });

  if (hand.visible) {
    const a = time * 1.6;
    hand.position.set(light.x + Math.cos(a) * 60, light.y + 30 + Math.sin(a) * 30);
  }
});

// Positions and helpers for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  (window as unknown as { owlHunt: unknown }).owlHunt = {
    get state() {
      return state;
    },
    get found() {
      return items.filter((i) => i.found).length;
    },
    get total() {
      return items.length;
    },
    critters: () => critters.map((c) => c.id),
    /** Unfound things, in screen (CSS) pixels. */
    hidden: () =>
      items
        .filter((i) => !i.found)
        .map((i) => {
          const p = root.toGlobal(itemCenter(i));
          return { kind: i.kind, x: p.x, y: p.y };
        }),
    again: huntAgain,
  };
}
