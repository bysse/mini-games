import "@shared/base.css";
import { Container, FederatedPointerEvent, Graphics, Sprite, Texture, Ticker } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection, type OwnedCritter } from "@shared/collection";
import { CritterSprite, critterTexture } from "@shared/critter-sprite";
import { confettiRain, floatHearts, sparkleBurst, sparkleTexture } from "@shared/effects";
import { strings } from "@shared/i18n";
import { critterParam } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import { pick, rand } from "@shared/random";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton } from "@shared/ui";
import { chirp } from "@shared/voice";
import { drawTapHand } from "../sky-hop/art";
import { CAVE, CRYSTAL_H, CRYSTALS, drawCave, drawCrystal, drawGlow, drawNote } from "./art";
import { chime, hum, NOTES } from "./chime";

const GAME_ID = "crystal-cave";

const text = strings({
  en: { title: "Crystal Cave" },
  sv: { title: "Kristallgrottan" },
});
document.title = text.title;

const game = await createGame({ width: 1024, height: 768, background: CAVE.deep });
addBackButton();
const { root, app } = game;
const tex = artTexture;

/** One art pixel, in design units: world things (cave, crystals). */
const W = 4;
/** One critter art pixel. */
const C = 2.5;
/** One pixel of the darkness, in design units: chunky, retro light rings. */
const D = 8;

// --- Layers: the cave, then the darkness, then glows and the things that shine.
const caveLayer = new Sprite();
const darkness = new Sprite();
const glowLayer = new Container();
const shimmer = new Graphics();
const crystalLayer = new Container();
const riderLayer = new Container();
const fx = new Container();
const ui = new Container();
glowLayer.blendMode = "add";
shimmer.blendMode = "add";
root.addChild(caveLayer, darkness, glowLayer, shimmer, crystalLayer, riderLayer, fx, ui);

// --- The critter: only shiny critters find the crystal cave.

const STARTER: OwnedCritter = {
  id: "starter",
  name: "Gnistra",
  look: { species: "cat", color: palette.lavender, eyes: "sparkle", mouth: "cat", cheeks: true, accessory: "none", pattern: "none", shiny: true },
  source: "made",
  born: 0,
};
const shiny = getCollection().filter((c) => c?.look?.shiny === true);
const critters = shiny.length ? shiny : [STARTER];
const LAST_KEY = `${GAME_ID}:last`;
const wanted = critterParam() ?? load<string | null>(LAST_KEY, null);
let index = Math.max(0, critters.findIndex((c) => c.id === wanted));
const who = () => critters[index];

const rider = new Container();
const halo = new Sprite(tex(drawGlow(36, 0xfff2b8)));
halo.anchor.set(0.5);
halo.scale.set(W);
halo.blendMode = "add";
halo.alpha = 0.55;
let critter = new CritterSprite(who().look, C);
rider.addChild(halo, critter);
riderLayer.addChild(rider);

// --- Crystals: one per note, low notes on the left, standing in a row.

interface Crystal {
  i: number;
  sprite: Sprite;
  glow: Sprite;
  x: number;
  /** Where the crystal stands (its bottom). */
  y: number;
  /** Lit by the player since the cave last went to sleep. */
  lit: boolean;
  /** Bright flash after being played, fading 1 → 0. */
  flash: number;
}
const asleepTex = CRYSTALS.map((_, i) => tex(drawCrystal(i, false)));
const litTex = CRYSTALS.map((_, i) => tex(drawCrystal(i, true)));
const crystals: Crystal[] = CRYSTALS.map((color, i) => {
  const glow = new Sprite(tex(drawGlow(30, color)));
  glow.anchor.set(0.5);
  glow.scale.set(W);
  glow.alpha = 0;
  glowLayer.addChild(glow);
  const sprite = new Sprite(asleepTex[i]);
  sprite.anchor.set(0.5, 1);
  sprite.scale.set(W);
  crystalLayer.addChild(sprite);
  return { i, sprite, glow, x: 0, y: 0, lit: false, flash: 0 };
});
const CRYSTAL_TALL = CRYSTAL_H * W;
let spacing = 120;
let floorY = 0;
let riderY = 0;

// --- HUD: critter switch, "your turn" note, the hint hand.

const switchBtn = new IconButton(critterTexture(who().look), () => switchCritter(), { size: 96, iconScale: 1.5, color: palette.lemon });
switchBtn.visible = critters.length > 1;
ui.addChild(switchBtn);

const note = new Sprite(tex(drawNote()));
note.anchor.set(0.5);
note.scale.set(0);
fx.addChild(note);

const hand = new Sprite(tex(drawTapHand()));
hand.anchor.set(0.3, 0);
hand.scale.set(W);
hand.visible = false;
ui.addChild(hand);

// --- Darkness: a small canvas, redrawn every frame with holes of light.

const darkCanvas = document.createElement("canvas");
const darkCtx = darkCanvas.getContext("2d")!;
let darkTex: Texture | null = null;
let caveTex: Texture | null = null;

function layout() {
  const v = game.view;
  floorY = v.y + v.height * (v.height > v.width ? 0.6 : 0.64);
  riderY = floorY + 70;
  // The cave backdrop at the world pixel size.
  const cw = Math.ceil(v.width / W) + 1;
  const ch = Math.ceil(v.height / W) + 1;
  const old = caveTex;
  caveTex = tex(drawCave(cw, ch, Math.round((floorY - 18 - v.y) / W)));
  caveLayer.texture = caveTex;
  caveLayer.position.set(v.x, v.y);
  caveLayer.scale.set(W);
  old?.destroy(true);
  // The darkness covers the whole view.
  darkCanvas.width = Math.ceil(v.width / D) + 2;
  darkCanvas.height = Math.ceil(v.height / D) + 2;
  darkTex?.destroy(true);
  darkTex = Texture.from(darkCanvas);
  darkTex.source.scaleMode = "nearest";
  darkness.texture = darkTex;
  darkness.position.set(v.x - D, v.y - D);
  darkness.scale.set(D);
  // Crystals in a row across the cave, rising a little in the middle.
  const n = crystals.length;
  spacing = Math.min(150, (v.width - 120) / n);
  crystals.forEach((c, i) => {
    const t = i / (n - 1);
    c.x = v.x + v.width / 2 + (i - (n - 1) / 2) * spacing;
    c.y = floorY + 6 - Math.sin(t * Math.PI) * 34 + (i % 2 ? -10 : 10);
    c.sprite.position.set(c.x, c.y);
    c.glow.position.set(c.x, c.y - CRYSTAL_TALL * 0.45);
  });
  switchBtn.position.set(v.x + v.width - 70, v.y + 64);
  // Keep the critter in the cave when the tablet turns.
  rider.x = Math.max(v.x + 80, Math.min(v.x + v.width - 80, rider.x || v.x + v.width / 2));
  rider.y = riderY;
  hopTo = null;
}

/** Light around a point: stepped rings, strongest in the middle. */
function hole(x: number, y: number, r: number, strength: number) {
  const v = game.view;
  const cx = (x - v.x + D) / D;
  const cy = (y - v.y + D) / D;
  const rr = r / D;
  const g = darkCtx.createRadialGradient(cx, cy, 0, cx, cy, rr);
  const steps: [number, number][] = [
    [0, 1],
    [0.42, 1],
    [0.42, 0.72],
    [0.66, 0.72],
    [0.66, 0.42],
    [0.86, 0.42],
    [0.86, 0.16],
    [1, 0.16],
  ];
  for (const [at, a] of steps) g.addColorStop(at, `rgba(0,0,0,${a * strength})`);
  g.addColorStop(1, "rgba(0,0,0,0)");
  darkCtx.fillStyle = g;
  darkCtx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
}

/** How dark the cave is: 1 is a normal cave, lower while it shimmers. */
let gloom = 1;
function drawDarkness() {
  const w = darkCanvas.width;
  const h = darkCanvas.height;
  darkCtx.globalCompositeOperation = "source-over";
  darkCtx.clearRect(0, 0, w, h);
  darkCtx.fillStyle = `rgba(10, 6, 22, ${0.9 * gloom})`;
  darkCtx.fillRect(0, 0, w, h);
  darkCtx.globalCompositeOperation = "destination-out";
  const flicker = 1 + Math.sin(time * 3.1) * 0.02 + Math.sin(time * 7.3) * 0.01;
  hole(rider.x, rider.y - 10, 230 * flicker, 0.95);
  for (const c of crystals) {
    const r = c.lit ? 150 + c.flash * 60 : 70 + c.flash * 120;
    hole(c.x, c.y - CRYSTAL_TALL * 0.45, r, c.lit ? 0.8 : 0.4 + c.flash * 0.5);
  }
  darkTex?.source.update();
}

// --- Playing a crystal

type State = "free" | "humming" | "echo" | "party";
let state: State = "free";
let time = 0;
/** Seconds since the player last touched a crystal. */
let quiet = 0;
let playedEver = false;
let tuneIn = 8;
let tune: number[] = [];
let echo: number[] = [];
let echoWait = 0;

function ring(c: Crystal, by: "player" | "cave") {
  c.flash = 1;
  c.sprite.texture = litTex[c.i];
  if (by === "player") chime(NOTES[c.i]);
  else hum(NOTES[c.i]);
  sparkleBurst(fx, c.x, c.y - CRYSTAL_TALL * 0.7, { count: by === "player" ? 5 : 3, dist: 60, scale: 3, colors: [CRYSTALS[c.i], 0xffffff] });
  if (by !== "player") return;
  quiet = 0;
  playedEver = true;
  hopToward(c);
  if (state === "echo") {
    echo.push(c.i);
    echoWait = 0;
  }
  if (!c.lit) {
    c.lit = true;
    if (state !== "party" && crystals.every((k) => k.lit)) setTimeout(party, 500);
  }
}

// --- The critter hops over to the crystal that rang.

let hopTo: number | null = null;
let hopping = false;
function hopToward(c: Crystal) {
  const v = game.view;
  const side = rider.x < c.x ? -1 : 1;
  const x = Math.max(v.x + 80, Math.min(v.x + v.width - 80, c.x + side * spacing * 0.5));
  critter.lookToward(c.x - rider.x);
  hopTo = x;
  if (!hopping) void hopLoop();
}

async function hopLoop() {
  hopping = true;
  while (hopTo !== null) {
    const x1 = hopTo;
    hopTo = null;
    const x0 = rider.x;
    if (Math.abs(x1 - x0) < 12) {
      await critter.hop(18);
      continue;
    }
    // Long ways in a few hops, never a giant leap.
    const step = Math.sign(x1 - x0) * Math.min(Math.abs(x1 - x0), 260);
    void critter.hop(Math.min(46, 16 + Math.abs(step) * 0.12));
    await tween(360, (k) => (rider.x = x0 + step * k), ease.linear, rider);
    if (Math.abs(x0 + step - x1) > 1 && hopTo === null) hopTo = x1;
  }
  hopping = false;
}

// --- A little tune now and then, for the player to echo back.

async function hummTune() {
  state = "humming";
  const len = Math.random() < 0.5 ? 3 : 4;
  let at = Math.floor(rand(1, crystals.length - 1));
  tune = [];
  for (let k = 0; k < len; k++) {
    tune.push(at);
    // Small steps up and down, sometimes the same crystal twice.
    at = Math.max(0, Math.min(crystals.length - 1, at + pick([-2, -1, -1, 1, 1, 2, 0])));
  }
  critter.react("surprised", 500);
  await wait(500);
  for (const i of tune) {
    if (state !== "humming") return;
    const c = crystals[i];
    ring(c, "cave");
    critter.lookToward(c.x - rider.x, 0.6);
    await wait(620);
  }
  if (state !== "humming") return;
  state = "echo";
  echo = [];
  echoWait = 0;
  void tween(300, (k) => note.scale.set(W * ease.outBack(k)), ease.linear, note);
}

function endEcho() {
  if (state !== "echo") return;
  state = "free";
  void tween(200, (k) => note.scale.set(W * (1 - k)), ease.linear, note);
  tuneIn = rand(14, 24);
  if (!echo.length) return;
  // Any answer is a good answer; the very same tune gets a little extra.
  const same = echo.length === tune.length && echo.every((n, k) => n === tune[k]);
  critter.react("happy", 1200);
  chirp(who().look, who().name, { happy: same });
  floatHearts(fx, rider.x, rider.y - 60, { count: same ? 5 : 3, spread: 50, scale: 2.5, rise: 130 });
  void critter.hop(34);
  if (same) {
    for (const i of new Set(tune)) {
      const c = crystals[i];
      c.flash = 1;
      sparkleBurst(fx, c.x, c.y - CRYSTAL_TALL * 0.6, { count: 8, dist: 90, scale: 3, colors: [CRYSTALS[i], 0xffffff] });
    }
    [0, 2, 4, 7].forEach((k, j) => chime(NOTES[k] * 2, 0.06, 0.25 + j * 0.09));
  }
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// --- Every crystal lit: the cave shimmers in rainbow colours.

let partyT = -1;
async function party() {
  if (state === "party") return;
  if (state === "echo") void tween(200, (k) => note.scale.set(W * (1 - k)), ease.linear, note);
  state = "party";
  partyT = 0;
  critter.react("happy", 0);
  chirp(who().look, who().name, { happy: true });
  confettiRain(ui, game.view, 60);
  // A sweep up all the crystals and back down.
  const sweep = [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 0];
  sweep.forEach((i, k) => setTimeout(() => {
    const c = crystals[i];
    c.flash = 1;
    chime(NOTES[i], 0.08);
    sparkleBurst(fx, c.x, c.y - CRYSTAL_TALL * 0.7, { count: 6, dist: 110, scale: 3, colors: [...CRYSTALS] });
  }, 300 + k * 110));
  setTimeout(() => void critter.hop(44), 600);
  setTimeout(() => void critter.hop(44), 1200);
  setTimeout(() => void critter.hop(44), 1800);
  setTimeout(() => floatHearts(fx, rider.x, rider.y - 60, { count: 5, spread: 60, scale: 3, rise: 150 }), 900);
  await wait(4600);
  // Calm again: the crystals doze off one by one, ready to be lit anew.
  partyT = -1;
  critter.calm();
  for (const c of crystals) {
    c.lit = false;
    c.sprite.texture = asleepTex[c.i];
    await wait(90);
  }
  state = "free";
  quiet = 0;
  tuneIn = rand(12, 20);
}

function switchCritter() {
  if (state === "party") return;
  index = (index + 1) % critters.length;
  save(LAST_KEY, who().id);
  const next = new CritterSprite(who().look, C);
  rider.addChild(next);
  critter.destroy({ children: true });
  critter = next;
  switchBtn.setTexture(critterTexture(who().look));
  void critter.hop(30);
  chirp(who().look, who().name);
}

// --- Input: touch crystals, or slide across them like a harp. Every finger counts.

/** The crystal under a point, if any: generous boxes that meet in the middle. */
function crystalAt(x: number, y: number): Crystal | null {
  for (const c of crystals) {
    if (Math.abs(x - c.x) <= spacing / 2 && y > c.y - CRYSTAL_TALL - 30 && y < c.y + 40) return c;
  }
  return null;
}

interface Finger {
  x: number;
  y: number;
  on: Crystal | null;
}
const fingers = new Map<number, Finger>();
const stage = app.stage;
stage.eventMode = "static";
stage.hitArea = app.screen;
const inUi = (t: unknown) => {
  for (let n = t as Container | null; n; n = n.parent) if (n === switchBtn) return true;
  return false;
};
stage.on("pointerdown", (e: FederatedPointerEvent) => {
  if (inUi(e.target)) return;
  const p = root.toLocal(e.global);
  const c = crystalAt(p.x, p.y);
  fingers.set(e.pointerId, { x: p.x, y: p.y, on: c });
  if (c) ring(c, "player");
});
stage.on("globalpointermove", (e: FederatedPointerEvent) => {
  const f = fingers.get(e.pointerId);
  if (!f) return;
  const p = root.toLocal(e.global);
  // Check along the way, so a quick swipe doesn't skip a crystal.
  const steps = Math.max(1, Math.ceil(Math.hypot(p.x - f.x, p.y - f.y) / 16));
  for (let s = 1; s <= steps; s++) {
    const c = crystalAt(f.x + ((p.x - f.x) * s) / steps, f.y + ((p.y - f.y) * s) / steps);
    if (c !== f.on) {
      f.on = c;
      if (c) ring(c, "player");
    }
  }
  f.x = p.x;
  f.y = p.y;
});
const lift = (e: { pointerId: number }) => fingers.delete(e.pointerId);
stage.on("pointerup", lift);
stage.on("pointerupoutside", lift);
// Pixi doesn't pass the browser's pointercancel on.
window.addEventListener("pointercancel", lift);

// --- Start

game.onResize(() => layout());
save(LAST_KEY, who().id);
chirp(who().look, who().name);

let twinkleT = 0;
app.ticker.add((ticker: Ticker) => {
  const dt = Math.min(0.05, ticker.deltaMS / 1000);
  time += dt;
  critter.update(dt);
  const v = game.view;
  rider.x = Math.max(v.x + 80, Math.min(v.x + v.width - 80, rider.x));
  halo.alpha = 0.5 + Math.sin(time * 2) * 0.08;
  halo.scale.set(W * (1 + Math.sin(time * 1.3) * 0.04));

  // The shiny critter twinkles now and then.
  twinkleT -= dt;
  if (twinkleT < 0) {
    twinkleT = rand(0.35, 0.8);
    const s = new Sprite(sparkleTexture(pick([0xffffff, palette.lemon, CRYSTALS[index % CRYSTALS.length]])));
    s.anchor.set(0.5);
    s.scale.set(0);
    s.position.set(rider.x + rand(-60, 60), rider.y + rand(-70, 30));
    fx.addChild(s);
    void tween(700, (k) => s.scale.set(3 * Math.sin(k * Math.PI)), ease.linear, s).then(() => s.destroy());
  }

  for (const c of crystals) {
    c.flash = Math.max(0, c.flash - dt * 1.4);
    if (!c.lit && c.flash === 0 && c.sprite.texture !== asleepTex[c.i] && state !== "party") c.sprite.texture = asleepTex[c.i];
    const pop = 1 + c.flash * c.flash * 0.1;
    c.sprite.scale.set(W * pop, W * (1 + c.flash * c.flash * 0.14));
    const hush = c.lit ? 0.45 + Math.sin(time * 2 + c.i) * 0.08 : 0;
    c.glow.alpha = Math.min(1, hush + c.flash * 0.9);
    c.glow.scale.set(W * (1 + c.flash * 0.3));
  }

  // Rainbow shimmer while the cave celebrates.
  shimmer.clear();
  if (partyT >= 0) {
    partyT += dt;
    const fade = Math.min(1, partyT / 0.4) * Math.min(1, Math.max(0, (4.6 - partyT) / 0.8));
    gloom = 1 - fade * 0.75;
    const band = 64;
    for (let y = v.y - band; y < v.y + v.height; y += band) {
      const k = Math.floor((y - v.y) / band + partyT * 6);
      shimmer.rect(v.x, y, v.width, band).fill({ color: CRYSTALS[((k % 8) + 8) % 8], alpha: 0.14 * fade });
    }
    // Crystals take turns wearing every colour.
    crystals.forEach((c, i) => (c.sprite.texture = litTex[(i + Math.floor(partyT * 8)) % CRYSTALS.length]));
  } else gloom += (1 - gloom) * Math.min(1, dt * 2);
  drawDarkness();

  // Now and then the crystals hum a tune, but never in the middle of a strum.
  quiet += dt;
  if (state === "free" && playedEver) {
    tuneIn -= dt;
    if (tuneIn < 0 && quiet > 2.5) void hummTune();
  }
  if (state === "echo") {
    echoWait += dt;
    note.position.set(rider.x + 88, rider.y - 30 + Math.sin(time * 4) * 6);
    note.rotation = Math.sin(time * 3) * 0.15;
    if (echo.length >= tune.length || (echo.length && echoWait > 1.6) || echoWait > 7) endEcho();
  }

  // Hint: a finger strumming across a few crystals until the first touch, and after a long quiet.
  const hinting = state === "free" && (playedEver ? quiet > 14 : time > 1.2);
  hand.visible = hinting;
  if (hinting) {
    const cyc = (time % 2.6) / 2;
    const k = Math.min(1, cyc);
    const a = crystals[2];
    const b = crystals[5];
    hand.position.set(a.x + (b.x - a.x) * ease.outQuad(k), a.y - CRYSTAL_TALL * 0.45 + Math.sin(k * Math.PI) * 10);
    hand.alpha = cyc > 1 ? 0.5 : 1;
  }
});

// Positions and helpers for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  (window as unknown as { crystalCave: unknown }).crystalCave = {
    get state() {
      return state;
    },
    get tune() {
      return [...tune];
    },
    get rider() {
      return { x: rider.x, y: rider.y };
    },
    lit: () => crystals.map((c) => c.lit),
    crystals: () => crystals.map((c) => ({ x: c.x, y: c.y - CRYSTAL_TALL * 0.45 })),
    hummNow: () => {
      tuneIn = 0;
      quiet = 99;
    },
    /** Design units to page (CSS) pixels, for driving the mouse. */
    toPage: (x: number, y: number) => {
      const g = root.toGlobal({ x, y });
      const r = app.canvas.getBoundingClientRect();
      return { x: r.left + g.x, y: r.top + g.y };
    },
    critters: () => critters.map((c) => c.id),
  };
}
