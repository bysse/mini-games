import "@shared/base.css";
import { Container, Graphics, Point, Rectangle, Sprite, Texture } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection, updateCritter, type OwnedCritter } from "@shared/collection";
import { CritterSprite } from "@shared/critter-sprite";
import { draggable } from "@shared/drag";
import { confettiRain, floatHearts, sparkleBurst } from "@shared/effects";
import { common, strings } from "@shared/i18n";
import { backHref, critterParam } from "@shared/nav";
import { tellHouse } from "@shared/news";
import { artTexture } from "@shared/pixel";
import type { PixelArt } from "@shared/pixel-draw";
import { rand } from "@shared/random";
import { tone } from "@shared/sound";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { messageCard, panel } from "@shared/ui";
import { chirp } from "@shared/voice";
import {
  drawClinicSign,
  drawCloth,
  drawDrip,
  drawExamBed,
  drawFlush,
  drawHeat,
  drawPlaster,
  drawScrape,
  drawSpoon,
  drawSticker,
  drawStuckPlaster,
  drawSwirl,
  drawSymptomIcon,
  drawTissue,
  SYMPTOMS,
  type Symptom,
  type ToolArt,
} from "./art";

/*
 * Critter Clinic: a critter from the Doll House feels poorly. It has one or
 * two of four little ailments, each with its own tool on the tray:
 *
 *   sniffles  drippy nose, sneezes   tissue
 *   booboo    a scrape               plaster
 *   fever     flushed, heat lines    cold cloth (held on for a moment)
 *   tummy     a grumbly swirl        a spoon of syrup
 *
 * The right tool on the critter fixes it; a wrong one just tickles. Nothing
 * is scary and nothing can go wrong. All better: a star sticker, and back home.
 */

const text = strings({
  en: { title: "Critter Clinic", better: "ALL BETTER!", happy: (n: string) => `${n} FEELS GREAT!`, home: "HOME" },
  sv: { title: "Djurdoktorn", better: "FRISK IGEN!", happy: (n: string) => `${n} MÅR BRA!`, home: "HEM" },
});
document.title = text.title;

/** Used when the collection is empty, so the clinic always works. */
const STARTER: OwnedCritter = {
  id: "starter",
  name: "Pippi",
  look: { species: "bunny", color: palette.pink, eyes: "sparkle", mouth: "cat", cheeks: true, accessory: "bow", pattern: "none" },
  source: "made",
  born: 0,
};

// --- Layout (design units, 1024 × 768)

const CX = 512;
const CY = 312; // critter centre
const PX = 7; // critter art pixel
const HEAD_Y = 5; // head centre below the art centre, in art px
const HEAD_RX = 15;
const HEAD_RY = 13.5;
const BED_PX = 6;
const TOOL_PX = 4;
const TOOL_REST = 0.85;
const BAR_Y = 680;
const SLOT = 170;
const CHART_Y = 60;
/** Seconds the cold cloth must rest on the head. */
const COOL_TIME = 1.2;

const game = await createGame({ width: 1024, height: 768 });
addBackButton();
const { root } = game;
const tex = (art: PixelArt) => artTexture(art);

const bg = new Graphics();
const back = new Container();
const critterLayer = new Container();
const fx = new Container();
const hud = new Container();
const toolLayer = new Container();
const overlay = new Container();
root.addChild(bg, back, critterLayer, fx, hud, toolLayer, overlay);

function sprite(t: Texture, scale = 1, x = 0, y = 0): Sprite {
  const s = new Sprite(t);
  s.anchor.set(0.5);
  s.scale.set(scale);
  s.position.set(x, y);
  return s;
}

// --- The room: a soft mint wall, a pink stripe and a checked floor, bled to the edges.

const WALL_END = 470;
game.onResize((v) => {
  bg.clear();
  bg.rect(v.x, v.y, v.width, WALL_END - v.y).fill(0xe6f7f0);
  // Thin vertical stripes on the wallpaper.
  for (let x = Math.floor(v.x / 48) * 48; x < v.x + v.width; x += 48) bg.rect(x, v.y, 8, WALL_END - v.y).fill(0xd8f1e6);
  bg.rect(v.x, WALL_END, v.width, 20).fill(palette.pink);
  bg.rect(v.x, WALL_END, v.width, 4).fill(0xffb8d2);
  bg.rect(v.x, WALL_END + 20, v.width, 4).fill(palette.ink);
  const fy = WALL_END + 24;
  bg.rect(v.x, fy, v.width, v.y + v.height - fy).fill(0xfff4e6);
  const tile = 64;
  for (let y = fy, row = 0; y < v.y + v.height; y += tile, row++) {
    for (let x = Math.floor(v.x / tile) * tile, col = Math.floor(v.x / tile); x < v.x + v.width; x += tile, col++) {
      if ((row + col) % 2 === 0) bg.rect(x, y, tile, tile).fill(0xd9f3ea);
    }
  }
  bg.ellipse(CX, 588, 230, 20).fill({ color: palette.ink, alpha: 0.12 });
});

const sign = sprite(tex(drawClinicSign()), 5, 150, 210);
const bed = sprite(tex(drawExamBed()), BED_PX);
bed.anchor.set(0.5, 0);
bed.position.set(CX, CY + 17 * PX - 9 * BED_PX);
back.addChild(sign, bed);

// --- The patient

const collection = getCollection().filter((c) => c && c.look);
const critters = collection.length ? collection : [STARTER];
// The Doll House sends the critter that feels poorly; from the overview, anyone may be.
const wanted = critterParam();
const sent = critters.find((c) => c.id === wanted);
const patient = sent ?? critters[Math.floor(Math.random() * critters.length)];

const critter = new CritterSprite(patient.look, PX);
critter.position.set(CX, CY);
critter.eventMode = "static";
critter.on("pointertap", () => chirp(patient.look, patient.name));
critterLayer.addChild(critter);
/** Things on the fur (art pixels from the critter's centre): they breathe and hop along. */
const onFur = new Container();
critter.overlay.addChild(onFur);

/** Where each ailment shows on the fur, in art pixels. */
const SPOT: Record<Symptom, [number, number]> = {
  sniffles: [3, 10],
  booboo: [10, -1],
  fever: [0, -2],
  tummy: [-7, 15],
};

interface Ailment {
  kind: Symptom;
  /** Sprites on the fur showing it. */
  marks: Sprite[];
  cured: boolean;
}
let ailments: Ailment[] = [];
let state: "care" | "party" = "care";
let time = 0;
let sinceCure = 0;
let nextSneeze = 3;
let nextGurgle = 4;
let cool = 0;
let touched = false;
window.addEventListener("pointerdown", () => (touched = true), { once: true });

const T = {
  drip: tex(drawDrip()),
  scrape: tex(drawScrape()),
  heat: tex(drawHeat()),
  flush: tex(drawFlush()),
  swirl: tex(drawSwirl()),
  plaster: tex(drawStuckPlaster()),
  sticker: tex(drawSticker()),
};

function marksFor(kind: Symptom): Sprite[] {
  const [x, y] = SPOT[kind];
  if (kind === "sniffles") return [sprite(T.drip, 1, x, y + 3)];
  if (kind === "booboo") return [sprite(T.scrape, 1, x, y)];
  if (kind === "tummy") return [sprite(T.swirl, 1, x, y)];
  return [sprite(T.flush, 1, 0, 9.5), sprite(T.heat, 1, -21, 0), sprite(T.heat, 1, 21, 0)];
}

// --- Chart: one badge per ailment along the top; a star when it's better.

class Badge extends Container {
  private bg: Graphics;
  private readonly star: Sprite;
  constructor(readonly kind: Symptom) {
    super();
    this.bg = panel(96, 96, palette.paper, 5);
    const icon = sprite(tex(drawSymptomIcon(kind)), 3.4, 0, -2);
    this.star = sprite(T.sticker, 1.6, 34, 34);
    this.star.visible = false;
    this.addChild(this.bg, icon, this.star);
  }

  cure() {
    const old = this.bg;
    this.bg = panel(96, 96, palette.lemon, 5);
    this.addChildAt(this.bg, 0);
    old.destroy();
    this.star.visible = true;
    void tween(380, (k) => this.scale.set(1 + Math.sin(k * Math.PI) * 0.35), ease.linear, this);
    sparkleBurst(fx, this.x, this.y, { count: 8, dist: 70, scale: 3 });
  }
}
let badges: Badge[] = [];

/** A new visit: one or two ailments. */
function startVisit() {
  overlay.removeChildren().forEach((c) => c.destroy({ children: true }));
  onFur.removeChildren().forEach((c) => c.destroy());
  for (const b of badges) b.destroy({ children: true });
  state = "care";
  sinceCure = 0;
  cool = 0;
  const n = Math.random() < 0.6 ? 2 : 1;
  const kinds = [...SYMPTOMS].sort(() => Math.random() - 0.5).slice(0, n);
  ailments = kinds.map((kind, i) => {
    const marks = marksFor(kind);
    for (const m of marks) {
      const sx = m.scale.x;
      m.scale.set(0);
      onFur.addChild(m);
      setTimeout(() => !m.destroyed && void tween(240, (k) => m.scale.set(sx * k), ease.outBack, m), 400 + i * 250);
    }
    return { kind, marks, cured: false };
  });
  badges = kinds.map((kind, i) => {
    const b = new Badge(kind);
    b.position.set(CX + (i - (kinds.length - 1) / 2) * 120, CHART_Y);
    hud.addChild(b);
    return b;
  });
  setTimeout(() => critter.react("blink", 900), 300);
}

const ailing = (kind: Symptom) => ailments.some((a) => a.kind === kind && !a.cured);

function cure(kind: Symptom) {
  const a = ailments.find((x) => x.kind === kind && !x.cured);
  if (!a || state !== "care") return;
  a.cured = true;
  sinceCure = 0;
  for (const m of a.marks) {
    const s0 = m.scale.x;
    void tween(300, (k) => {
      m.scale.set(s0 * (1 - k));
      m.alpha = 1 - k;
    }, ease.inQuad, m).then(() => m.destroy());
  }
  if (kind === "booboo") {
    // The plaster stays on, over where the scrape was.
    const [x, y] = SPOT.booboo;
    const p = sprite(T.plaster, 0, x, y);
    p.rotation = -0.3;
    onFur.addChild(p);
    void tween(220, (k) => p.scale.set(k), ease.outBack, p);
  }
  badges.find((b) => b.kind === kind)?.cure();
  critter.react("happy", 1000);
  void critter.hop(24);
  floatHearts(fx, CX, CY - 60, { count: 4, spread: 60, scale: 2.6 });
  tone({ freq: 660, duration: 0.1, type: "square", volume: 0.06 });
  setTimeout(() => tone({ freq: 990, duration: 0.16, type: "square", volume: 0.06 }), 100);
  if (ailments.every((x) => x.cured)) setTimeout(celebrate, 900);
}

// --- Tools on the tray

interface Tool {
  kind: Symptom;
  art: ToolArt;
  view: Container;
  slot: Point;
  /** Lift above the finger so it isn't hidden. */
  lift: number;
  /** Used up this drag (tissue, plaster, syrup): a fresh one grows back on the tray. */
  used: boolean;
  /** Already giggled at this drag. */
  tickled: boolean;
}

const tray = panel(SLOT * 4 + 40, 150, 0xfff0f6, 6);
tray.position.set(CX, BAR_Y);
hud.addChild(tray);
for (let i = 0; i < 4; i++) {
  const slot = new Graphics().circle(0, 0, 60).fill(0xffe0ec);
  slot.position.set(CX + (i - 1.5) * SLOT, BAR_Y);
  hud.addChild(slot);
}

const toolArts: [Symptom, ToolArt, number][] = [
  ["sniffles", drawTissue(), 30],
  ["booboo", drawPlaster(), 30],
  ["fever", drawCloth(), 30],
  ["tummy", drawSpoon(), 20],
];

const tools: Tool[] = toolArts.map(([kind, art, lift], i) => {
  const view = new Container();
  const s = new Sprite(tex(art.art));
  s.scale.set(TOOL_PX);
  s.anchor.set((art.grip[0] + 1.5) / art.art.w, (art.grip[1] + 1.5) / art.art.h);
  view.addChild(s);
  const pad = 18;
  const gx = (art.grip[0] + 1.5) * TOOL_PX;
  const gy = (art.grip[1] + 1.5) * TOOL_PX;
  view.hitArea = new Rectangle(-gx - pad, -gy - pad, art.art.w * TOOL_PX + pad * 2, art.art.h * TOOL_PX + pad * 2);
  const slot = new Point(
    CX + (i - 1.5) * SLOT + (gx - (art.art.w * TOOL_PX) / 2) * TOOL_REST,
    BAR_Y + (gy - (art.art.h * TOOL_PX) / 2) * TOOL_REST,
  );
  view.position.copyFrom(slot);
  view.scale.set(TOOL_REST);
  toolLayer.addChild(view);
  return { kind, art, view, slot, lift, used: false, tickled: false };
});

/** Where the tool touches the critter, in design units. */
function activePoint(t: Tool): Point {
  const k = TOOL_PX * t.view.scale.x;
  return new Point(t.view.x + (t.art.active[0] - t.art.grip[0]) * k, t.view.y + (t.art.active[1] - t.art.grip[1]) * k);
}

/** Is a design point on the critter's head (with some slack)? */
function onHead(p: Point, k = 1.3): boolean {
  const l = onFur.toLocal(p, root);
  const dx = l.x / (HEAD_RX * k);
  const dy = (l.y - HEAD_Y) / (HEAD_RY * k);
  return dx * dx + dy * dy <= 1;
}

let dragging: Tool | null = null;

for (const t of tools) {
  draggable(game, t.view, {
    onStart() {
      if (state !== "care" || dragging) return false;
      dragging = t;
      t.used = false;
      t.tickled = false;
      t.view.rotation = 0;
      toolLayer.addChild(t.view);
      void tween(120, (k) => t.view.scale.set(TOOL_REST + (1 - TOOL_REST) * k), ease.outQuad, t.view);
      tone({ freq: 520, slideTo: 700, duration: 0.07, type: "square", volume: 0.05 });
    },
    onMove(p) {
      t.view.position.set(p.x, p.y - t.lift);
      useTool(t);
    },
    onEnd() {
      dragging = null;
      cool = 0;
      if (t.used) {
        // A fresh one grows back on the tray.
        t.view.position.copyFrom(t.slot);
        t.view.alpha = 1;
        void tween(300, (k) => t.view.scale.set(TOOL_REST * k), ease.outBack, t.view);
        return;
      }
      const from = t.view.position.clone();
      const s0 = t.view.scale.x;
      tone({ freq: 440, slideTo: 330, duration: 0.08, type: "triangle", volume: 0.08 });
      void tween(260, (k) => {
        t.view.position.set(from.x + (t.slot.x - from.x) * k, from.y + (t.slot.y - from.y) * k);
        t.view.scale.set(s0 + (TOOL_REST - s0) * k);
      }, ease.outBack, t.view);
    },
  });
}

function useTool(t: Tool) {
  if (t.used || state !== "care") return;
  const ap = activePoint(t);
  if (!onHead(ap)) return;
  if (!ailing(t.kind)) {
    // Not what's wrong: it only tickles.
    if (!t.tickled) {
      t.tickled = true;
      tickle();
    }
    return;
  }
  // The cold cloth has to rest on the head for a moment (see the main loop).
  if (t.kind === "fever") return;
  t.used = true;
  void tween(180, (k) => t.view.scale.set(1 - k), ease.inQuad, t.view);
  if (t.kind === "sniffles") {
    // A big honk into the tissue.
    tone({ freq: 220, slideTo: 140, duration: 0.18, type: "square", volume: 0.08 });
    setTimeout(() => tone({ freq: 260, slideTo: 170, duration: 0.14, type: "square", volume: 0.07 }), 200);
    critter.react("blink", 500);
  } else if (t.kind === "booboo") {
    tone({ freq: 900, slideTo: 1300, duration: 0.08, type: "sine", volume: 0.08 });
  } else {
    critter.react("munch", 900);
    [0, 160, 320].forEach((ms, i) => setTimeout(() => tone({ freq: 300 + i * 40, duration: 0.07, type: "square", volume: 0.06 }), ms));
  }
  setTimeout(() => cure(t.kind), t.kind === "tummy" ? 550 : 250);
}

function tickle() {
  critter.react("happy", 600);
  void critter.hop(10);
  const f = rand(700, 820);
  tone({ freq: f, slideTo: f * 1.25, duration: 0.07, type: "triangle", volume: 0.09 });
  setTimeout(() => tone({ freq: f * 1.1, slideTo: f * 1.4, duration: 0.07, type: "triangle", volume: 0.08 }), 90);
  // A little head shake: not that one!
  void tween(420, (k) => (critter.rotation = Math.sin(k * Math.PI * 4) * 0.08 * (1 - k)), ease.linear, critter);
}

/** The ailments' little habits: sneezes, grumbles, wobbling heat. */
function symptomsTick(dt: number) {
  if (state !== "care") return;
  if (ailing("sniffles") && (nextSneeze -= dt) <= 0) {
    nextSneeze = rand(3.5, 6);
    critter.react("blink", 450);
    setTimeout(() => {
      critter.react("surprised", 350);
      void critter.hop(14);
      if (touched) {
        tone({ freq: 500, slideTo: 800, duration: 0.25, type: "triangle", volume: 0.06 });
        setTimeout(() => tone({ freq: 900, slideTo: 300, duration: 0.12, type: "square", volume: 0.07 }), 280);
      }
    }, 450);
  }
  if (ailing("tummy") && (nextGurgle -= dt) <= 0) {
    nextGurgle = rand(4, 7);
    if (touched) [0, 120, 240].forEach((ms) => setTimeout(() => tone({ freq: rand(90, 130), slideTo: rand(60, 90), duration: 0.1, type: "triangle", volume: 0.12 }), ms));
  }
  const fever = ailments.find((a) => a.kind === "fever" && !a.cured);
  if (fever) {
    for (const [i, heat] of fever.marks.slice(1).entries()) {
      heat.y = -((time * 4 + i * 1.5) % 3);
      heat.alpha = 0.6 + 0.4 * Math.sin(time * 5 + i);
    }
  }
  const tummy = ailments.find((a) => a.kind === "tummy" && !a.cured);
  if (tummy) {
    // A grumbly pulse (no rotation: it would smear the pixels).
    const k = 1 + 0.15 * Math.max(0, Math.sin(time * 6));
    tummy.marks[0].scale.set(k);
  }
}

/** The cold cloth cools a hot head while it's held there. */
function coolTick(dt: number) {
  const t = dragging;
  if (!t || t.kind !== "fever" || !ailing("fever") || !onHead(activePoint(t))) {
    cool = Math.max(0, cool - dt);
    return;
  }
  cool += dt;
  critter.react("blink", 200);
  if (Math.random() < dt * 10) {
    const ap = activePoint(t);
    sparkleBurst(fx, ap.x + rand(-40, 40), ap.y + rand(-10, 20), { count: 1, dist: 30, colors: [palette.sky, palette.paper], scale: 3 });
  }
  if (Math.random() < dt * 4) tone({ freq: rand(1500, 2000), duration: 0.04, type: "sine", volume: 0.03 });
  if (cool >= COOL_TIME) {
    cool = 0;
    cure("fever");
  }
}

// --- All better

function celebrate() {
  if (state !== "care") return;
  state = "party";
  if (patient !== STARTER) {
    updateCritter(patient.id, { healed: Date.now() });
    tellHouse("healed", patient.id);
  }
  // The star sticker flies down onto the fur.
  const s = sprite(T.sticker, PX, CX, -60);
  fx.addChild(s);
  const to = { x: CX - 11 * PX, y: CY + 14 * PX };
  void tween(600, (k) => s.position.set(CX + (to.x - CX) * k, -60 + (to.y + 60) * k - Math.sin(k * Math.PI) * 80), ease.linear, s).then(() => {
    s.destroy();
    const stuck = sprite(T.sticker, 0.4, -11, 14);
    onFur.addChild(stuck);
    sparkleBurst(fx, to.x, to.y, { count: 10, dist: 70, scale: 3 });
  });
  confettiRain(fx, game.view, 60);
  [784, 988, 1175, 1568, 1319, 1568].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.14, type: "square", volume: 0.07 }), i * 120));
  critter.react("happy", 3000);
  for (let i = 0; i < 3; i++) setTimeout(() => {
    void critter.hop(36);
    floatHearts(fx, CX, CY - 40, { count: 5, spread: 100, scale: 2.6 });
  }, 600 + i * 420);
  setTimeout(() => chirp(patient.look, patient.name, { happy: true }), 900);

  setTimeout(() => {
    const blocker = new Graphics().rect(game.view.x, game.view.y, game.view.width, game.view.height).fill({ color: palette.cream, alpha: 0.01 });
    blocker.eventMode = "static";
    const card = messageCard({
      title: text.better,
      body: text.happy(patient.name.toUpperCase()),
      actions: [
        { label: text.home, color: palette.pink, onTap: () => (location.href = backHref()) },
        { label: common.again, color: palette.sky, onTap: startVisit },
      ],
      width: 640,
      height: 320,
    });
    card.position.set(CX, 560);
    overlay.addChild(blocker, card);
  }, 2400);
}

// --- Main loop

game.app.ticker.add((ticker) => {
  const dt = Math.min(ticker.deltaMS / 1000, 0.05);
  time += dt;
  sinceCure += dt;
  critter.update(dt);
  symptomsTick(dt);
  coolTick(dt);
  // Hint: after a while, the tool for the next ailment wiggles.
  const next = ailments.find((a) => !a.cured)?.kind;
  for (const t of tools) {
    if (t === dragging) continue;
    const hint = state === "care" && t.kind === next && sinceCure > 6;
    t.view.rotation = hint ? Math.sin(time * 7) * 0.12 * (Math.sin(time * 1.3) > 0 ? 1 : 0) : 0;
  }
});

startVisit();

// Expose a little state for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  (window as unknown as { clinic: unknown }).clinic = {
    get state() {
      return { state, ailments: ailments.map((a) => ({ kind: a.kind, cured: a.cured })), name: patient.name };
    },
    tool: (kind: Symptom) => {
      const t = tools.find((x) => x.kind === kind)!;
      return root.toGlobal(t.view.position);
    },
    critter: () => root.toGlobal(new Point(CX, CY)),
  };
}
