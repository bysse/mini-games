import "@shared/base.css";
import { Container, Graphics, Point, Rectangle, Sprite, Texture } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection, updateCritter } from "@shared/collection";
import { critterParam } from "@shared/nav";
import type { CritterLook } from "@shared/critter";
import { CritterSprite } from "@shared/critter-sprite";
import { draggable } from "@shared/drag";
import { common, strings } from "@shared/i18n";
import { artTexture } from "@shared/pixel";
import { heartTexture, sparkleTexture } from "@shared/effects";
import type { PixelArt } from "@shared/pixel-draw";
import { pick, rand } from "@shared/random";
import { tone } from "@shared/sound";
import { sayName } from "@shared/voice";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton, label, messageCard, panel } from "@shared/ui";
import {
  drawArrow,
  drawBrush,
  drawBubble,
  drawDroplet,
  drawDuck,
  drawFallingDrop,
  drawMud,
  drawPaw,
  drawShower,
  drawSoap,
  drawStar,
  drawTwinkle,
  drawStrawberry,
  drawTowel,
  drawTubBack,
  drawTubFront,
  drawTuft,
  strawberryRed,
  TUB_FOAM,
  TUB_W,
  type ToolArt,
} from "./art";

const text = strings({
  en: {
    title: "Critter Spa",
    allDone: "ALL DONE!",
    happy: (name: string) => `${name} IS HAPPY!`,
    next: "NEXT",
  },
  sv: {
    title: "Djurspa",
    allDone: "KLART!",
    happy: (name: string) => `${name} ÄR GLAD!`,
    next: "NÄSTA",
  },
});
document.title = text.title;

/** Used when the shared collection is empty, so the game always works. */
const STARTER = {
  id: "starter",
  name: "Pippi",
  look: {
    species: "bunny",
    color: palette.pink,
    eyes: "sparkle",
    mouth: "cat",
    cheeks: true,
    accessory: "bow",
    pattern: "none",
  } satisfies CritterLook as CritterLook,
};

// --- Layout (design units, 1024 × 768)

const CX = 512;
const CY = 300; // critter centre
const PX = 7; // critter art pixel
const HEAD_Y = 5; // head centre below the art centre, in art px
const HEAD_RX = 15;
const HEAD_RY = 13.5;
const MOUTH = new Point(CX, CY + 11 * PX);
const TUB_PX = 5;
const RIM_Y = 414; // top of the tub rim
const TOOL_PX = 4;
const TOOL_REST = 0.8; // tool scale while in the bar
const BAR_Y = 694;
const SLOT = 150;
const STEP_Y = 58;

const game = await createGame({ width: 1024, height: 768 });
addBackButton();

const { root } = game;
const bg = new Graphics();
const back = new Container(); // tub back
const critterLayer = new Container();
const front = new Container(); // tub front, paws, duck, name plate
const fx = new Container();
const hud = new Container();
const toolLayer = new Container();
const overlay = new Container();
root.addChild(bg, back, critterLayer, front, fx, hud, toolLayer, overlay);

const tex = (art: PixelArt) => artTexture(art);
const T = {
  mud: [0, 1, 2].map((i) => tex(drawMud(i))),
  bubble: [1.5, 2.5, 3.5].map((r) => tex(drawBubble(r))),
  droplet: tex(drawDroplet()),
  drop: tex(drawFallingDrop()),
  sparkle: sparkleTexture(),
  twinkle: tex(drawTwinkle()),
  heart: heartTexture(),
  heartLemon: heartTexture(palette.lavender),
  starOn: tex(drawStar(true)),
  starOff: tex(drawStar(false)),
  arrowR: tex(drawArrow()),
  arrowL: tex(drawArrow().flipX()),
};

function sprite(t: Texture, scale = 1, x = 0, y = 0): Sprite {
  const s = new Sprite(t);
  s.anchor.set(0.5);
  s.scale.set(scale);
  s.position.set(x, y);
  return s;
}

// --- Bathroom background: tiled wall and checked floor, bled to the edges.

const WALL_END = 470;
game.onResize((v) => {
  bg.clear();
  const tile = 64;
  const x0 = Math.floor(v.x / tile) * tile;
  const x1 = v.x + v.width;
  // Wall
  bg.rect(v.x, v.y, v.width, WALL_END - v.y).fill(0xc9eedd);
  for (let y = WALL_END - tile; y > v.y - tile; y -= tile) {
    for (let x = x0; x < x1; x += tile) {
      bg.rect(x + 4, y + 4, tile - 4, tile - 4).fill(0xe2f8ee);
      bg.rect(x + 4, y + 4, tile - 4, 6).fill(0xf3fdf8);
      bg.rect(x + 4, y + 4, 6, tile - 4).fill(0xf3fdf8);
    }
  }
  // Little pink tile accents in a scattered pattern.
  for (let y = WALL_END - tile, row = 0; y > v.y - tile; y -= tile, row++) {
    for (let x = x0, col = Math.floor(x0 / tile); x < x1; x += tile, col++) {
      if ((col * 3 + row * 5) % 7 === 0) {
        bg.rect(x + 4, y + 4, tile - 4, tile - 4).fill(0xffe0ea);
        bg.rect(x + 24, y + 28, 16, 8).fill(0xffc2d6);
        bg.rect(x + 28, y + 24, 8, 16).fill(0xffc2d6);
      }
    }
  }
  // Skirting stripe
  bg.rect(v.x, WALL_END, v.width, 20).fill(palette.pink);
  bg.rect(v.x, WALL_END, v.width, 4).fill(0xffb8d2);
  bg.rect(v.x, WALL_END + 20, v.width, 4).fill(palette.ink);
  // Floor
  const fy = WALL_END + 24;
  bg.rect(v.x, fy, v.width, v.y + v.height - fy).fill(0xfff4e6);
  for (let y = fy, row = 0; y < v.y + v.height; y += tile, row++) {
    for (let x = x0, col = Math.floor(x0 / tile); x < x1; x += tile, col++) {
      if ((row + col) % 2 === 0) bg.rect(x, y, tile, tile).fill(0xffdbe6);
    }
  }
  // Soft shadow under the tub
  bg.ellipse(CX, 600, 250, 22).fill({ color: palette.ink, alpha: 0.12 });
});

// Tub back, critter, tub front.
const tubBack = sprite(tex(drawTubBack()), TUB_PX);
tubBack.anchor.set(0.5, 0);
tubBack.position.set(CX, RIM_Y - 9 * TUB_PX);
back.addChild(tubBack);

const tubFront = sprite(tex(drawTubFront()), TUB_PX);
tubFront.anchor.set(0.5, 0);
tubFront.position.set(CX, RIM_Y - TUB_FOAM * TUB_PX);
const paws = new Container();
const duck = sprite(tex(drawDuck()), 4, CX + TUB_W * TUB_PX * 0.5 - 70, RIM_Y - 18);
const plate = new Container();
// Tap the name plate to hear the critter say its name.
plate.eventMode = "static";
plate.cursor = "pointer";
plate.on("pointertap", () => sayName(critters[index].look, critters[index].name));
plate.position.set(CX, RIM_Y + 92);
front.addChild(tubFront, paws, duck, plate);

// --- The critter

interface Owned {
  id: string;
  name: string;
  look: CritterLook;
}

let critters: Owned[] = [];
let index = 0;
let critter: CritterSprite;
/** Things on the fur; follows the critter sprite's transform, in art pixels. */
const onFur = new Container();
const furTufts = new Container();
const furDirt = new Container();
const furBubbles = new Container();
const furDrops = new Container();
onFur.addChild(furTufts, furDirt, furBubbles, furDrops);

interface Spot {
  s: Sprite;
  v: number;
}
let dirt: Spot[] = [];
let bubbles: Spot[] = [];
let droplets: Spot[] = [];

const STEPS = ["clean", "rinse", "dry", "brush", "feed"] as const;
type Step = (typeof STEPS)[number];
const done: Record<Step, boolean> = { clean: false, rinse: false, dry: false, brush: false, feed: false };
let brushTime = 0;
let state: "care" | "party" = "care";
let time = 0;
let touched = false;
window.addEventListener("pointerdown", () => (touched = true), { once: true });

function loadCritters() {
  const list = getCollection().filter((c) => c && c.look);
  critters = list.length ? list : [STARTER];
  // A critter sent from another game (e.g. the Doll House tub) wins over the last one used here.
  const wanted = critterParam() ?? load<string | null>("critter-spa:last", null);
  index = Math.max(0, critters.findIndex((c) => c.id === wanted));
}

/** Design point → art-pixel coordinates relative to the critter's centre. */
function toFur(p: Point): Point {
  return onFur.toLocal(p, root);
}

/** Is an art-local point on the head? `k` > 1 makes the target more forgiving. */
function onHead(l: Point, k = 1): boolean {
  const dx = l.x / (HEAD_RX * k);
  const dy = (l.y - HEAD_Y) / (HEAD_RY * k);
  return dx * dx + dy * dy <= 1;
}

/** Random point on the head (art-local), inside `k` of the radius. */
function randomOnHead(k = 0.85, near?: number): Point {
  for (;;) {
    const x = near === undefined ? rand(-HEAD_RX, HEAD_RX) * k : near + rand(-9, 9);
    const y = HEAD_Y + rand(-HEAD_RY, HEAD_RY * 0.6) * k;
    const p = new Point(x, y);
    if (onHead(p, k)) return p;
    if (near !== undefined) near *= 0.8;
  }
}

function clampToHead(l: Point, k = 0.9): Point {
  const dx = l.x / (HEAD_RX * k);
  const dy = (l.y - HEAD_Y) / (HEAD_RY * k);
  const d = Math.hypot(dx, dy);
  if (d <= 1) return l;
  return new Point(l.x / d, HEAD_Y + (l.y - HEAD_Y) / d);
}

function setupCritter() {
  const c = critters[index];
  save("critter-spa:last", c.id);
  if (critter) {
    critter.removeChild(onFur);
    critter.destroy({ children: true });
  }
  critter = new CritterSprite(c.look, PX);
  critter.position.set(CX, CY);
  critter.addChild(onFur);
  critterLayer.addChild(critter);

  paws.removeChildren().forEach((p) => p.destroy());
  const pawTex = tex(drawPaw(c.look.color));
  paws.addChild(sprite(pawTex, PX, CX - 80, RIM_Y + 4), sprite(pawTex, PX, CX + 80, RIM_Y + 4));

  plate.removeChildren().forEach((p) => p.destroy({ children: true }));
  const name = label(c.name.toUpperCase(), { fontSize: 48 });
  if (name.width > 260) name.scale.set(260 / name.width);
  plate.addChild(panel(Math.max(150, name.width + 56), 68, palette.lemon, 5), name);
  name.y = -2;

  arrows.forEach((a) => (a.visible = critters.length > 1));
}

/** Get dirty again and reset all steps. */
function startCare() {
  overlay.removeChildren().forEach((c) => c.destroy({ children: true }));
  state = "care";
  arrows.forEach((a) => (a.visible = critters.length > 1));
  for (const layer of [furTufts, furDirt, furBubbles, furDrops]) layer.removeChildren().forEach((c) => c.destroy());
  dirt = [];
  bubbles = [];
  droplets = [];
  brushTime = 0;
  for (const s of STEPS) done[s] = false;
  badges.forEach((b) => b.set(false, false));

  const spots: [number, number][] = [
    [-1, -6],
    [-10, 6],
    [10, 7],
    [11, -2],
    [-11, -1],
  ];
  const chosen = spots.sort(() => Math.random() - 0.5).slice(0, 4);
  chosen.forEach(([x, y], i) => {
    const s = sprite(pick(T.mud), 1, x + rand(-1, 1), y + rand(-1, 1));
    s.scale.x = Math.random() < 0.5 ? -1 : 1;
    s.visible = false;
    furDirt.addChild(s);
    dirt.push({ s, v: 1 });
    setTimeout(() => {
      if (s.destroyed) return;
      s.visible = true;
      const sx = s.scale.x;
      void tween(220, (k) => s.scale.set(sx * k, k), ease.outBack, s);
      // No sounds before the first touch: browsers block audio until then.
      if (touched) tone({ freq: 180 - i * 15, slideTo: 110, duration: 0.12, type: "triangle", volume: 0.12 });
    }, 300 + i * 160);
  });
  setTimeout(() => critter.react("surprised", 900), 400);
}

// --- HUD: step badges along the top.

class Badge extends Container {
  private bg: Graphics;
  private readonly icon: Sprite;
  private readonly star: Sprite;
  constructor(tool: ToolArt) {
    super();
    this.bg = panel(84, 84, palette.paper, 5);
    const scale = 56 / Math.max(tool.art.w, tool.art.h);
    this.icon = sprite(tex(tool.art), scale);
    this.icon.position.set(-2, -2);
    this.star = sprite(T.starOff, 3, 32, 32);
    this.addChild(this.bg, this.icon, this.star);
    this.set(false, false);
  }

  set(on: boolean, animate = true) {
    const old = this.bg;
    this.bg = panel(84, 84, on ? palette.lemon : 0xf4eefa, 5);
    this.addChildAt(this.bg, 0);
    old.destroy();
    this.icon.alpha = on ? 1 : 0.45;
    this.star.texture = on ? T.starOn : T.starOff;
    if (on && animate) {
      void tween(380, (k) => this.scale.set(1 + Math.sin(k * Math.PI) * 0.35), ease.linear, this);
      burst(this.x, this.y, 8, 70);
    }
  }
}

// --- Tools

interface Tool {
  step: Step;
  art: ToolArt;
  view: Container;
  slot: Point;
  /** Lift the tool above the finger a little so it isn't hidden. */
  lift: number;
}

const toolArts: [Step, ToolArt, number][] = [
  ["clean", drawSoap(), 30],
  ["rinse", drawShower(), 0],
  ["dry", drawTowel(), 30],
  ["brush", drawBrush(), 0],
  ["feed", drawStrawberry(), 30],
];

const badges = toolArts.map(([, art], i) => {
  const b = new Badge(art);
  b.position.set(CX + (i - 2) * 100, STEP_Y);
  hud.addChild(b);
  return b;
});

const bar = panel(SLOT * 5 + 30, 148, 0xfff0f6, 6);
bar.position.set(CX, BAR_Y);
hud.addChild(bar);
for (let i = 0; i < 5; i++) {
  const slot = new Graphics().circle(0, 0, 58).fill(0xffe0ec);
  slot.position.set(CX + (i - 2) * SLOT, BAR_Y);
  hud.addChild(slot);
}

const tools: Tool[] = toolArts.map(([step, art, lift], i) => {
  const view = new Container();
  const s = new Sprite(tex(art.art));
  s.scale.set(TOOL_PX);
  s.anchor.set((art.grip[0] + 0.5) / art.art.w, (art.grip[1] + 0.5) / art.art.h);
  view.addChild(s);
  const pad = 14;
  const gx = (art.grip[0] + 0.5) * TOOL_PX;
  const gy = (art.grip[1] + 0.5) * TOOL_PX;
  view.hitArea = new Rectangle(-gx - pad, -gy - pad, art.art.w * TOOL_PX + pad * 2, art.art.h * TOOL_PX + pad * 2);
  const slot = new Point(
    CX + (i - 2) * SLOT + (gx - (art.art.w * TOOL_PX) / 2) * TOOL_REST,
    BAR_Y + (gy - (art.art.h * TOOL_PX) / 2) * TOOL_REST,
  );
  view.position.copyFrom(slot);
  view.scale.set(TOOL_REST);
  toolLayer.addChild(view);
  return { step, art, view, slot, lift };
});

/** Where the tool touches the critter, in design units. */
function activePoint(t: Tool): Point {
  const k = TOOL_PX * t.view.scale.x;
  return new Point(t.view.x + (t.art.active[0] - t.art.grip[0]) * k, t.view.y + (t.art.active[1] - t.art.grip[1]) * k);
}

let dragging: Tool | null = null;
let lastRub = -1;
let travel = 0; // design units moved since the last bubble/sparkle
let lastSound = 0;
let treatEaten = false;

for (const t of tools) {
  draggable(game, t.view, {
    onStart() {
      if (state !== "care" || dragging) return false;
      dragging = t;
      t.view.rotation = 0;
      toolLayer.addChild(t.view); // on top of the other tools
      void tween(120, (k) => t.view.scale.set(TOOL_REST + (1 - TOOL_REST) * k), ease.outQuad, t.view);
      tone({ freq: 520, slideTo: 700, duration: 0.07, type: "square", volume: 0.05 });
      if (t.step === "feed") treatEaten = false;
    },
    onMove(p, delta) {
      t.view.position.set(p.x, p.y - t.lift);
      useTool(t, Math.hypot(delta.x, delta.y));
    },
    onEnd() {
      dragging = null;
      const from = t.view.position.clone();
      const s0 = t.view.scale.x;
      if (t.step === "feed" && treatEaten) {
        // A fresh strawberry grows back in the bar.
        t.view.position.copyFrom(t.slot);
        t.view.alpha = 1;
        void tween(300, (k) => t.view.scale.set(TOOL_REST * k), ease.outBack, t.view);
        return;
      }
      tone({ freq: 440, slideTo: 330, duration: 0.08, type: "triangle", volume: 0.08 });
      void tween(
        260,
        (k) => {
          t.view.position.set(from.x + (t.slot.x - from.x) * k, from.y + (t.slot.y - from.y) * k);
          t.view.scale.set(s0 + (TOOL_REST - s0) * k);
        },
        ease.outBack,
        t.view,
      );
    },
  });
}

function useTool(t: Tool, moved: number) {
  const ap = activePoint(t);
  const l = toFur(ap);
  const over = onHead(l, 1.35);
  if (t.step === "feed") {
    if (treatEaten) return;
    const d = Math.hypot(ap.x - MOUTH.x, ap.y - MOUTH.y);
    if (d < 80) eat(t);
    else if (d < 180) critter.react("surprised", 250);
    return;
  }
  if (!over || moved <= 0) return;
  lastRub = time;
  travel += moved;
  if (t.step === "clean") scrub(l, moved);
  else if (t.step === "dry") rub(l, moved);
  else if (t.step === "brush") {
    critter.react("happy", 400);
    if (travel > 45) {
      travel = 0;
      burst(ap.x + rand(-30, 30), ap.y + rand(-30, 30), 3, 50);
      if (time - lastSound > 0.12) {
        lastSound = time;
        tone({ freq: rand(1300, 1800), duration: 0.06, type: "square", volume: 0.035 });
      }
    }
  }
}

function scrub(l: Point, moved: number) {
  critter.react("happy", 500);
  for (const d of dirt) {
    const dist = Math.hypot(d.s.x - l.x, d.s.y - l.y);
    d.v -= moved / 2400 + (dist < 10 ? moved / 380 : 0);
  }
  for (const d of dirt.filter((d) => d.v <= 0)) {
    burst(CX + d.s.x * PX, CY + d.s.y * PX, 5, 40, T.bubble[0]);
    d.s.destroy();
  }
  dirt = dirt.filter((d) => d.v > 0);
  for (const d of dirt) {
    d.s.alpha = 0.25 + d.v * 0.75;
    const sx = Math.sign(d.s.scale.x);
    d.s.scale.set(sx * (0.55 + 0.45 * d.v), 0.55 + 0.45 * d.v);
  }
  if (travel > 26 && bubbles.length < 22) {
    travel = 0;
    const p = clampToHead(new Point(l.x + rand(-4, 4), l.y + rand(-4, 4)));
    const s = sprite(pick(T.bubble), 0, p.x, p.y);
    furBubbles.addChild(s);
    bubbles.push({ s, v: 1 });
    void tween(200, (k) => s.scale.set(k), ease.outBack, s);
    tone({ freq: rand(700, 1000), slideTo: rand(1100, 1400), duration: 0.06, volume: 0.06 });
  }
  if (time - lastSound > 0.5) {
    lastSound = time;
    giggle();
  }
  if (dirt.length === 0) complete("clean");
}

function rub(l: Point, moved: number) {
  critter.react("happy", 400);
  for (const d of droplets) {
    const dist = Math.hypot(d.s.x - l.x, d.s.y - l.y);
    d.v -= moved / 1500 + (dist < 11 ? moved / 160 : 0);
    d.s.alpha = Math.max(0, d.v);
  }
  for (const d of droplets.filter((d) => d.v <= 0)) d.s.destroy();
  droplets = droplets.filter((d) => d.v > 0);
  if (time - lastSound > 0.18) {
    lastSound = time;
    tone({ freq: rand(160, 220), slideTo: rand(280, 340), duration: 0.09, type: "triangle", volume: 0.07 });
  }
  if (done.rinse && droplets.length === 0) complete("dry");
}

function eat(t: Tool) {
  treatEaten = true;
  critter.react("munch", 1100);
  void tween(180, (k) => t.view.scale.set(1 - k), ease.inQuad, t.view);
  [0, 160, 320].forEach((ms, i) =>
    setTimeout(() => {
      tone({ freq: 260 - i * 20, slideTo: 200, duration: 0.07, type: "square", volume: 0.07 });
      for (let j = 0; j < 4; j++) {
        const c = new Sprite(Texture.WHITE);
        c.tint = pick([strawberryRed, palette.lemon, 0x6cc48f]);
        c.width = c.height = 8;
        c.anchor.set(0.5);
        c.position.set(MOUTH.x + rand(-30, 30), MOUTH.y + 10);
        addParticle(c, rand(-140, 140), rand(-260, -120), 900, 650);
      }
    }, ms),
  );
  setTimeout(() => {
    hearts(5);
    critter.hop(26);
    tone({ freq: 880, slideTo: 1320, duration: 0.12, type: "sine", volume: 0.12 });
  }, 520);
  setTimeout(() => complete("feed"), 700);
}

function giggle() {
  const f = rand(700, 820);
  tone({ freq: f, slideTo: f * 1.25, duration: 0.07, type: "triangle", volume: 0.09 });
  setTimeout(() => tone({ freq: f * 1.1, slideTo: f * 1.4, duration: 0.07, type: "triangle", volume: 0.08 }), 90);
}

// --- Shower: drops fall from the nozzle while it's held.

let dropAcc = 0;
let dropletAcc = 0;
function shower(dt: number, t: Tool) {
  const n = activePoint(t);
  dropAcc += dt * 45;
  const spread = 7 * TOOL_PX * t.view.scale.x;
  while (dropAcc >= 1) {
    dropAcc -= 1;
    const x = n.x + rand(-spread, spread);
    const s = sprite(T.drop, 5, x, n.y + rand(0, 10));
    // Stop on top of the head, or fall to the floor.
    const dx = (x - CX) / (HEAD_RX * PX);
    const topY = Math.abs(dx) < 1 ? CY + HEAD_Y * PX - HEAD_RY * PX * Math.sqrt(1 - dx * dx) + rand(0, 40) : 0;
    const endY = topY > n.y ? topY : Math.max(n.y + 60, Math.min(n.y + 420, 640));
    const vy = rand(650, 800);
    addParticle(s, rand(-15, 15), vy, ((endY - s.y) / vy) * 1000, 0);
  }
  if (time - lastSound > 0.08) {
    lastSound = time;
    tone({ freq: rand(1400, 2200), duration: 0.025, type: "sine", volume: 0.025 });
  }
  const over = Math.abs(n.x - CX) < HEAD_RX * PX + 40 && n.y < CY + (HEAD_Y + HEAD_RY) * PX;
  if (!over) return;
  critter.react("blink", 260);
  let popped = 0;
  for (const b of bubbles) {
    if (Math.abs(CX + b.s.x * PX - n.x) < spread + 30) {
      b.v -= dt * 1.8;
      b.s.alpha = 0.3 + 0.7 * Math.max(0, b.v);
    }
  }
  for (const b of bubbles.filter((b) => b.v <= 0)) {
    popped++;
    b.s.destroy();
  }
  bubbles = bubbles.filter((b) => b.v > 0);
  if (popped) tone({ freq: rand(900, 1200), slideTo: 500, duration: 0.05, volume: 0.06 });
  // Forgiving: water also washes off leftover dirt, slowly.
  for (const d of dirt) d.v -= dt * 0.12;
  scrub(new Point(999, 999), 0);
  dropletAcc += dt;
  if (dropletAcc > 0.16 && droplets.length < 12) {
    dropletAcc = 0;
    const p = randomOnHead(0.8, toFur(n).x);
    const s = sprite(T.droplet, 0, p.x, p.y);
    furDrops.addChild(s);
    droplets.push({ s, v: 1 });
    void tween(160, (k) => s.scale.set(k), ease.outBack, s);
  }
  if (done.clean && bubbles.length === 0) complete("rinse");
}

// --- Progress

function complete(step: Step) {
  if (done[step] || state !== "care") return;
  done[step] = true;
  badges[STEPS.indexOf(step)].set(true);
  tone({ freq: 660, duration: 0.1, type: "square", volume: 0.06 });
  setTimeout(() => tone({ freq: 990, duration: 0.16, type: "square", volume: 0.06 }), 100);
  if (step !== "feed") {
    critter.react("happy", 900);
    void critter.hop(22);
  }
  if (STEPS.every((s) => done[s])) setTimeout(celebrate, 600);
}

function celebrate() {
  if (state !== "care") return;
  state = "party";
  arrows.forEach((a) => (a.visible = false));
  const cared = critters[index];
  if (cared !== STARTER) updateCritter(cared.id, { pampered: Date.now() });
  [784, 988, 1175, 1568, 1319, 1568].forEach((f, i) =>
    setTimeout(() => tone({ freq: f, duration: 0.14, type: "square", volume: 0.07 }), i * 120),
  );
  critter.react("happy", 3000);
  for (let i = 0; i < 3; i++) {
    setTimeout(() => {
      void critter.hop(40);
      hearts(6);
      burst(CX + rand(-160, 160), CY + rand(-120, 40), 10, 110);
    }, i * 420);
  }

  setTimeout(() => {
    const blocker = new Graphics().rect(game.view.x, game.view.y, game.view.width, game.view.height).fill({ color: palette.cream, alpha: 0.01 });
    blocker.eventMode = "static";
    const actions = [{ label: common.again, onTap: startCare, color: palette.pink as number }];
    if (critters.length > 1) {
      actions.push({
        label: text.next,
        color: palette.sky,
        onTap: () => {
          index = (index + 1) % critters.length;
          setupCritter();
          startCare();
        },
      });
    }
    const card = messageCard({
      title: text.allDone,
      body: text.happy(critters[index].name.toUpperCase()),
      actions,
      width: 640,
      height: 320,
    });
    card.position.set(CX, 576);
    overlay.addChild(blocker, card);
  }, 1500);
}

// --- Particles

interface Particle {
  s: Sprite;
  vx: number;
  vy: number;
  g: number;
  t: number;
  life: number;
  fade: boolean;
}
const particles: Particle[] = [];

function addParticle(s: Sprite, vx: number, vy: number, lifeMs: number, g = 0, fade = true) {
  fx.addChild(s);
  particles.push({ s, vx, vy, g, t: 0, life: Math.max(lifeMs, 1) / 1000, fade });
}

function burst(x: number, y: number, n: number, dist: number, t: Texture = T.sparkle) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3);
    const sp = sprite(t, t === T.sparkle ? 4 : 5, x, y);
    const v = dist * rand(1.4, 2.2);
    addParticle(sp, Math.cos(a) * v, Math.sin(a) * v, 450, 0);
  }
}

function hearts(n: number) {
  for (let i = 0; i < n; i++) {
    const s = sprite(i % 3 === 2 ? T.heartLemon : T.heart, 2.8, CX + rand(-110, 110), CY + rand(-40, 40));
    addParticle(s, rand(-40, 40), rand(-260, -160), rand(900, 1300), 60);
  }
}

// --- Critter picker arrows

const arrows = [-1, 1].map((dir) => {
  const b = new IconButton(dir < 0 ? T.arrowL : T.arrowR, () => {
    if (state !== "care" || dragging) return;
    index = (index + dir + critters.length) % critters.length;
    setupCritter();
    startCare();
    sayName(critters[index].look, critters[index].name);
  }, { size: 120, iconScale: 5, color: palette.paper });
  b.position.set(CX + dir * 372, CY + 20);
  hud.addChild(b);
  return b;
});

// --- Main loop

game.app.ticker.add((ticker) => {
  const dt = Math.min(ticker.deltaMS / 1000, 0.05);
  time += dt;
  critter.update(dt);
  // Keep fur things glued to the (breathing, hopping) sprite.
  onFur.position.copyFrom(critter.sprite.position);
  onFur.scale.copyFrom(critter.sprite.scale);
  duck.y = RIM_Y - 18 + Math.sin(time * 2.4) * 3;
  duck.rotation = Math.sin(time * 1.7) * 0.06;
  furTufts.children.forEach((t, i) => {
    if (i >= 3 && t.scale.x >= 1) t.alpha = 0.55 + 0.45 * Math.sin(time * 4 + i * 1.7);
  });

  if (dragging?.step === "rinse" && state === "care") shower(dt, dragging);
  if (dragging?.step === "brush" && state === "care" && time - lastRub < 0.2 && done.dry) {
    brushTime += dt;
    updateTufts();
    if (brushTime >= 1.5) complete("brush");
  }

  // Hint: the tool for the next step wiggles gently.
  const next = STEPS.findIndex((s) => !done[s]);
  tools.forEach((t, i) => {
    if (t === dragging) return;
    t.view.rotation = i === next && state === "care" ? Math.sin(time * 7) * 0.1 * (Math.sin(time * 1.3) > 0 ? 1 : 0) : 0;
  });

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.t += dt;
    p.vy += p.g * dt;
    p.s.x += p.vx * dt;
    p.s.y += p.vy * dt;
    if (p.fade) p.s.alpha = Math.min(1, 2 * (1 - p.t / p.life));
    if (p.t >= p.life) {
      p.s.destroy();
      particles.splice(i, 1);
    }
  }
});

/** Brushing shows a fluffy crest on top of the head and twinkles on the fur, a bit at a time. */
const FLUFF: [number, number][] = [
  [0, -9.5], [-3.5, -9], [3.5, -9], [-6, 1], [6.5, -1], [-2, 9], [9, 7], [-10, 6],
];
let tuftTex: Texture | null = null;
let tuftColor = -1;
function updateTufts() {
  const want = Math.min(FLUFF.length, Math.floor((brushTime / 1.5) * FLUFF.length) + 1);
  const color = critters[index].look.color;
  if (!tuftTex || tuftColor !== color) {
    tuftTex = tex(drawTuft(color));
    tuftColor = color;
  }
  while (furTufts.children.length < want) {
    const i = furTufts.children.length;
    const [x, y] = FLUFF[i];
    // First three: a fluffy crest; the rest: shiny twinkles on the fur.
    const s = i < 3 ? sprite(tuftTex, 0, x, y + HEAD_Y) : sprite(T.twinkle, 0, x, y + HEAD_Y);
    furTufts.addChild(s);
    void tween(200, (k) => s.scale.set(k), ease.outBack, s);
  }
}

loadCritters();
setupCritter();
startCare();

// Expose a little state for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  (window as unknown as { spa: unknown }).spa = {
    get state() {
      return { state, done: { ...done }, dirt: dirt.length, bubbles: bubbles.length, droplets: droplets.length, brushTime, name: critters[index].name };
    },
  };
}
