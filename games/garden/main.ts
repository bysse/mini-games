import "@shared/base.css";
import { Container, Graphics, Rectangle, Sprite, type Texture, Ticker } from "pixi.js";
import { createGame } from "@shared/app";
import { addToBasket, countKinds, readBasket } from "@shared/basket";
import { addBackButton } from "@shared/chrome";
import { getCollection, type OwnedCritter } from "@shared/collection";
import { CritterSprite } from "@shared/critter-sprite";
import { floatHearts, pixelBurst, sparkleBurst } from "@shared/effects";
import { strings } from "@shared/i18n";
import { critterParam } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import { rand } from "@shared/random";
import { tone } from "@shared/sound";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton } from "@shared/ui";
import { babble, chirp } from "@shared/voice";
import { drawGoArrow } from "../doll-house/art";
import { drawBasket, drawBed, drawCan, drawDrop, drawPacket, drawPlant, drawProduce, type PlantKind, PLANTS, RIPE, soil } from "./art";

const GAME_ID = "garden";

const text = strings({
  en: { title: "Garden" },
  sv: { title: "Trädgården" },
});
document.title = text.title;

const game = await createGame({ width: 1024, height: 768 });
addBackButton();
const { root, app } = game;

const bg = new Graphics();
const bedLayer = new Container();
const helperLayer = new Container();
const fx = new Container();
const ui = new Container();
root.addChild(bg, bedLayer, helperLayer, fx, ui);

const tex = artTexture;
const cache = new Map<string, Texture>();
const cached = (key: string, make: () => Parameters<typeof artTexture>[0]) => {
  let t = cache.get(key);
  if (!t) cache.set(key, (t = tex(make())));
  return t;
};
const plantTex = (k: PlantKind, stage: number) => cached(`${k}:${stage}`, () => drawPlant(k, stage));
const bedTex = (wet: boolean) => cached(`bed:${wet}`, () => drawBed(wet));
const produceTex = (k: PlantKind) => cached(`produce:${k}`, () => drawProduce(k));

/** Design units per garden art pixel (beds), and plants a bit bigger so they read well. */
const S = 4.2;
const PS = S * 1.3;
/** Watered plants grow one stage after this long, even while the game is closed. */
const GROW_MS = 12_000;

// --- Saved garden

interface PlotState {
  plant: PlantKind | null;
  stage: number;
  /** When it was last watered (ms since epoch), or null if the soil is dry. */
  wateredAt: number | null;
}
const PLOTS_KEY = `${GAME_ID}:plots`;
const PLOT_COUNT = 6;

function loadPlots(): PlotState[] {
  const saved = load<PlotState[]>(PLOTS_KEY, []);
  return Array.from({ length: PLOT_COUNT }, (_, i) => {
    const p = Array.isArray(saved) ? saved[i] : undefined;
    const ok = p && (p.plant === null || PLANTS.includes(p.plant)) && typeof p.stage === "number";
    return ok ? { plant: p.plant, stage: Math.max(0, Math.min(RIPE, p.stage)), wateredAt: typeof p.wateredAt === "number" ? p.wateredAt : null } : { plant: null, stage: 0, wateredAt: null };
  });
}
const state = loadPlots();
const saveAll = () => save(PLOTS_KEY, state);

/** Has a watered plant finished growing its next stage? */
const due = (p: PlotState, now = Date.now()) => !!p.plant && p.wateredAt !== null && p.stage < RIPE && now - p.wateredAt >= GROW_MS;

// Plants watered before the game was closed have grown meanwhile.
for (const p of state) {
  if (due(p)) {
    p.stage += 1;
    p.wateredAt = null;
  }
}
saveAll();

// --- Helper critter

const STARTER: OwnedCritter = {
  id: "starter",
  name: "Pinni",
  look: { species: "bunny", color: palette.pink, eyes: "sparkle", mouth: "smile", cheeks: true, accessory: "none", pattern: "none" },
  source: "made",
  born: 0,
};
const owned = getCollection().filter((c) => c && c.look);
const LAST_KEY = `${GAME_ID}:last`;
const wanted = critterParam() ?? load<string | null>(LAST_KEY, null);
const helperOwned = owned.find((c) => c.id === wanted) ?? owned[0] ?? STARTER;
save(LAST_KEY, helperOwned.id);
const helper = new CritterSprite(helperOwned.look, 3);
helperLayer.addChild(helper);
let helperBusy = false;

async function helperTo(x: number, y: number) {
  if (helperBusy) return;
  helperBusy = true;
  const x0 = helper.x;
  const y0 = helper.y;
  const d = Math.hypot(x - x0, y - y0);
  if (d > 10) {
    void tween(Math.min(600, 200 + d), (k) => helper.position.set(x0 + (x - x0) * k, y0 + (y - y0) * k), ease.outQuad, helper);
    await helper.hop(24);
  }
  helper.zIndex = helper.y;
  helperBusy = false;
}

// --- Beds

interface Plot {
  i: number;
  box: Container;
  bed: Sprite;
  plant: Sprite;
  wobble: number;
}
const plots: Plot[] = state.map((_, i) => {
  const box = new Container();
  const bed = new Sprite(bedTex(false));
  bed.anchor.set(0.5, 0.5);
  bed.scale.set(S);
  const plant = new Sprite();
  plant.anchor.set(0.5, 1);
  plant.scale.set(PS);
  // Soil line: the lower part of the soil strip in the bed art.
  plant.y = 1 * S;
  box.addChild(bed, plant);
  box.eventMode = "static";
  box.cursor = "pointer";
  // Touches count on the bed and just above it; tall plants mustn't catch taps meant for the bed behind.
  plant.eventMode = "none";
  box.hitArea = new Rectangle(-22 * S, -9 * S - 100, 44 * S, 18 * S + 100);
  box.on("pointertap", () => tapPlot(i));
  bedLayer.addChild(box);
  return { i, box, bed, plant, wobble: 0 };
});

function refresh(i: number) {
  const s = state[i];
  const p = plots[i];
  p.bed.texture = bedTex(s.wateredAt !== null);
  p.plant.visible = !!s.plant;
  if (s.plant) p.plant.texture = plantTex(s.plant, s.stage);
}
plots.forEach((_, i) => refresh(i));

// --- Toolbar: seed packets and the watering can

type Tool = PlantKind | "can";
let tool: Tool = "can";
const tools: { id: Tool; btn: IconButton }[] = [
  ...PLANTS.map((k) => ({ id: k as Tool, btn: new IconButton(tex(drawPacket(k)), () => pick(k), { size: 104, iconScale: 3.4, color: palette.paper }) })),
  { id: "can" as Tool, btn: new IconButton(tex(drawCan()), () => pick("can"), { size: 104, iconScale: 2.8, color: palette.paper }) },
];
for (const t of tools) ui.addChild(t.btn);

function pick(t: Tool) {
  tool = t;
  for (const x of tools) x.btn.setSelected(x.id === t);
  tone({ freq: t === "can" ? 520 : 660, duration: 0.06, type: "square", volume: 0.05 });
  const b = tools.find((x) => x.id === t)!.btn;
  void tween(200, (k) => b.scale.set(1 + Math.sin(k * Math.PI) * 0.12), ease.linear, b);
}
pick("can");

function wiggle(ids: Tool[]) {
  for (const t of tools) {
    if (!ids.includes(t.id)) continue;
    const b = t.btn;
    void tween(500, (k) => (b.rotation = Math.sin(k * Math.PI * 4) * 0.14 * (1 - k)), ease.linear, b);
  }
  tone({ freq: 440, slideTo: 380, duration: 0.1, type: "triangle", volume: 0.05 });
}

// --- Basket

const basketSprite = new Sprite(tex(drawBasket()));
basketSprite.anchor.set(0.5, 1);
basketSprite.scale.set(3.5);
const basketPile = new Container();
ui.addChild(basketPile, basketSprite);

// With enough food in the basket it becomes the way to the picnic in the Doll House.
const PICNIC_FOODS: PlantKind[] = ["carrot", "strawberry", "pumpkin"];
const PICNIC_MIN = 3;
// The basket is read fresh each time: the picnic may have eaten some since this page loaded.
const picnicReady = () => countKinds(readBasket(), PICNIC_FOODS) >= PICNIC_MIN;
function goPicnic() {
  tone({ freq: 660, slideTo: 1320, duration: 0.18, type: "square", volume: 0.07 });
  location.href = "../doll-house/?picnic=1";
}
const goBadge = new IconButton(tex(drawGoArrow()), goPicnic, { size: 56, iconScale: 2, color: palette.pink });
ui.addChild(goBadge);
basketSprite.eventMode = "static";
basketSprite.cursor = "pointer";
basketSprite.on("pointertap", () => {
  if (picnicReady()) return goPicnic();
  // Not enough yet: the basket gives a little hop.
  const b = basketSprite.scale.x;
  void tween(250, (k) => basketSprite.scale.set(b * (1 + Math.sin(k * Math.PI) * 0.12)), ease.linear, basketSprite);
  tone({ freq: 440, slideTo: 380, duration: 0.1, type: "triangle", volume: 0.05 });
});
const refreshBadge = () => (goBadge.visible = picnicReady());

function drawPile() {
  basketPile.removeChildren().forEach((c) => c.destroy());
  // Up to eight of the most-picked kinds peek out of the basket.
  const basket = readBasket();
  const items = PLANTS.flatMap((k) => Array<PlantKind>(Math.min(3, basket[k] ?? 0)).fill(k)).slice(0, 8);
  items.forEach((k, i) => {
    const s = new Sprite(produceTex(k));
    s.anchor.set(0.5, 1);
    s.scale.set(2.6);
    s.position.set((i % 4) * 26 - 39, -40 - Math.floor(i / 4) * 18);
    basketPile.addChild(s);
  });
}
drawPile();
refreshBadge();
// Back from the picnic with the back gesture: the page comes back as it was, so show what's left.
window.addEventListener("pageshow", (e) => {
  if (!e.persisted) return;
  drawPile();
  refreshBadge();
});

// --- Layout

function layout() {
  const v = game.view;
  bg.clear();
  bg.rect(v.x, v.y, v.width, v.height).fill(0xbfe6ff);
  const lawnY = v.y + 150;
  bg.rect(v.x, lawnY, v.width, v.height).fill(0x9edfa5);
  // Picket fence along the back of the lawn.
  for (let x = Math.floor(v.x / 40) * 40; x < v.x + v.width; x += 40) {
    bg.rect(x + 8, lawnY - 46, 22, 56).fill(0xffffff).poly([x + 8, lawnY - 46, x + 19, lawnY - 58, x + 30, lawnY - 46]).fill(0xffffff);
  }
  bg.rect(v.x, lawnY - 30, v.width, 10).fill(0xffffff);
  bg.circle(v.x + v.width - 200, v.y + 60, 36).fill(palette.lemon);
  for (let i = 0; i < 30; i++) {
    const x = v.x + ((i * 97) % v.width);
    const y = lawnY + 20 + ((i * 53) % (v.height - 200));
    bg.rect(x, y, 8, 8).fill(i % 3 ? palette.pink : palette.lemon);
  }

  const portrait = v.height > v.width;
  const cols = portrait ? 2 : 3;
  const rows = PLOT_COUNT / cols;
  const top = lawnY + 40;
  const bottom = v.y + v.height - 150;
  const cellW = Math.min(340, (v.width - 40) / cols);
  const cellH = (bottom - top) / rows;
  // Beds grow to use the room there is (a portrait tablet has lots).
  const k = Math.min(1.35, cellW / 230, cellH / 190);
  plots.forEach((p, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    p.box.position.set(v.x + v.width / 2 + (c - (cols - 1) / 2) * cellW, top + cellH * (r + 0.72));
    p.box.scale.set(k);
    p.box.zIndex = p.box.y;
  });
  bedLayer.sortableChildren = true;

  const n = tools.length;
  const gap = Math.min(118, (v.width - 40) / n);
  tools.forEach(({ btn }, i) => btn.position.set(v.x + v.width / 2 + (i - (n - 1) / 2) * gap, v.y + v.height - 72));
  // Bottom-right, beside the toolbar, where tall plants can't hide it.
  basketSprite.position.set(v.x + v.width - 80, v.y + v.height - 24);
  basketPile.position.set(basketSprite.x, basketSprite.y);
  goBadge.position.set(basketSprite.x + 36, basketSprite.y - 100);
  if (!helperBusy) helper.position.set(v.x + 90, bottom - 20);
}
game.onResize(layout);

// --- Gardening

const plantPos = (i: number) => {
  const b = plots[i].box;
  return { x: b.x, y: b.y + 1 * S };
};

function tapPlot(i: number) {
  const s = state[i];
  const p = plots[i];
  const at = plantPos(i);
  // The helper hops to the front corner of the bed.
  void helperTo(at.x - 120, at.y + 70);
  if (s.plant && s.stage === RIPE) return harvest(i);
  if (tool !== "can") {
    if (!s.plant) return plant(i, tool);
    // Already growing: hint at the can if it's thirsty.
    if (s.wateredAt === null) wiggle(["can"]);
    p.wobble = 1;
    return;
  }
  if (!s.plant) return wiggle(PLANTS.slice());
  if (s.wateredAt !== null) {
    // Growing already: a little shimmer.
    p.wobble = 1;
    sparkleBurst(fx, at.x, at.y - 40, { count: 3, dist: 30, colors: [palette.mint, palette.lemon], scale: 2 });
    return;
  }
  water(i);
}

function plant(i: number, kind: PlantKind) {
  const s = state[i];
  s.plant = kind;
  s.stage = 0;
  s.wateredAt = null;
  saveAll();
  refresh(i);
  const at = plantPos(i);
  pixelBurst(fx, at.x, at.y - 6, { count: 8, dist: 40, colors: [soil, 0xf3e1b0], scale: 8 });
  const sp = plots[i].plant;
  void tween(260, (k) => sp.scale.set(PS * ease.outBack(k)), ease.linear, sp);
  [392, 523].forEach((f, n) => setTimeout(() => tone({ freq: f, duration: 0.06, type: "square", volume: 0.05 }), n * 80));
}

const canTex = tex(drawCan());
const dropTex = tex(drawDrop());
function water(i: number) {
  const s = state[i];
  s.wateredAt = Date.now();
  saveAll();
  const at = plantPos(i);
  // A watering can tips over the bed and pours.
  const can = new Sprite(canTex);
  can.anchor.set(0.5);
  can.scale.set(3.4);
  can.position.set(at.x - 60, at.y - 150);
  fx.addChild(can);
  void tween(250, (k) => (can.rotation = k * 0.6), ease.outQuad, can);
  for (let n = 0; n < 10; n++) {
    setTimeout(() => {
      const d = new Sprite(dropTex);
      d.anchor.set(0.5);
      d.scale.set(3.4);
      const x0 = at.x + 20 + rand(-30, 30);
      const y0 = at.y - 130;
      d.position.set(x0, y0);
      fx.addChild(d);
      void tween(380, (k) => d.position.set(x0, y0 + k * 120), ease.inQuad, d).then(() => d.destroy());
      tone({ freq: rand(900, 1300), duration: 0.03, type: "sine", volume: 0.03 });
    }, 150 + n * 60);
  }
  setTimeout(() => {
    refresh(i);
    plots[i].wobble = 1;
    void tween(200, (k) => (can.alpha = 1 - k), ease.inQuad, can).then(() => can.destroy());
  }, 800);
}

function grow(i: number) {
  const s = state[i];
  s.stage += 1;
  s.wateredAt = null;
  saveAll();
  refresh(i);
  const sp = plots[i].plant;
  void tween(320, (k) => sp.scale.set(PS * (0.7 + 0.3 * ease.outBack(k))), ease.linear, sp);
  const at = plantPos(i);
  sparkleBurst(fx, at.x, at.y - 50, { count: s.stage === RIPE ? 10 : 5, dist: 60, scale: 2.4 });
  const notes = s.stage === RIPE ? [523, 659, 784, 1047] : [523 + s.stage * 60];
  notes.forEach((f, n) => setTimeout(() => tone({ freq: f, duration: 0.08, type: "square", volume: 0.05 }), n * 90));
  if (s.stage === RIPE) {
    helper.react("happy", 900);
    void helper.hop(30);
    babble(helperOwned.look, 2);
  }
}

function harvest(i: number) {
  const s = state[i];
  const kind = s.plant!;
  const at = plantPos(i);
  s.plant = null;
  s.stage = 0;
  s.wateredAt = null;
  saveAll();
  refresh(i);
  addToBasket(kind);
  // Pop! It flies into the basket.
  const item = new Sprite(produceTex(kind));
  item.anchor.set(0.5);
  item.scale.set(5);
  item.position.set(at.x, at.y - 40);
  fx.addChild(item);
  sparkleBurst(fx, at.x, at.y - 40, { count: 8, dist: 50, scale: 2.4 });
  tone({ freq: 600, slideTo: 1200, duration: 0.12, type: "square", volume: 0.06 });
  const x0 = item.x;
  const y0 = item.y;
  const tx = basketSprite.x;
  const ty = basketSprite.y - 50;
  void tween(650, (k) => {
    item.position.set(x0 + (tx - x0) * k, y0 + (ty - y0) * k - Math.sin(k * Math.PI) * 180);
    item.scale.set(5 - k * 2);
    item.rotation = k * 6;
  }, ease.linear, item).then(() => {
    item.destroy();
    drawPile();
    if (!goBadge.visible && picnicReady()) {
      refreshBadge();
      goBadge.scale.set(0);
      void tween(300, (k) => goBadge.scale.set(ease.outBack(k)), ease.linear, goBadge);
      [523, 659, 784].forEach((f, n) => setTimeout(() => tone({ freq: f, duration: 0.1, type: "square", volume: 0.05 }), n * 90));
    }
    const b = basketSprite.scale.x;
    void tween(250, (k) => basketSprite.scale.set(b * (1 + Math.sin(k * Math.PI) * 0.15)), ease.linear, basketSprite);
    tone({ freq: 1047, duration: 0.08, type: "square", volume: 0.05 });
  });
  helper.react("happy", 1200);
  void helper.hop(36);
  floatHearts(fx, helper.x, helper.y - 50, { count: 3, spread: 20, scale: 2 });
  chirp(helperOwned.look, helperOwned.name, { happy: true });
}

// --- Loop

let time = 0;
let shimmer = 0;
app.ticker.add((ticker: Ticker) => {
  const dt = ticker.deltaMS / 1000;
  time += dt;
  helper.update(dt);
  if (goBadge.visible && Math.random() < dt * 1.2) {
    sparkleBurst(fx, basketSprite.x + rand(-60, 60), basketSprite.y - rand(20, 90), { count: 1, dist: 10, scale: 2 });
  }
  const now = Date.now();
  shimmer -= dt;
  const doShimmer = shimmer <= 0;
  if (doShimmer) shimmer = 0.7;
  plots.forEach((p, i) => {
    const s = state[i];
    if (due(s, now)) grow(i);
    // Plants sway in the breeze; a poke makes them wiggle.
    p.wobble *= Math.pow(0.03, dt);
    p.plant.rotation = Math.sin(time * 1.6 + i) * 0.03 + Math.sin(time * 18) * 0.12 * p.wobble;
    // Watered soil sparkles a little while the plant grows.
    if (doShimmer && s.plant && s.wateredAt !== null) {
      const at = plantPos(i);
      sparkleBurst(fx, at.x + rand(-50, 50), at.y - rand(0, 30), { count: 1, dist: 12, colors: [palette.mint, palette.sky], scale: 1.8 });
    }
  });
});

// Positions on screen for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  const screen = (c: Container) => {
    const g = c.getGlobalPosition();
    return { x: Math.round(g.x), y: Math.round(g.y) };
  };
  (window as unknown as { garden: unknown }).garden = {
    plot: (i: number) => screen(plots[i].box),
    tool: (id: Tool) => screen(tools.find((t) => t.id === id)!.btn),
    get state() {
      return state.map((s) => ({ ...s }));
    },
    get basket() {
      return readBasket();
    },
    /** Pretend time passed: every watered plant grows now. */
    hurry: () => state.forEach((s) => s.wateredAt !== null && (s.wateredAt -= GROW_MS)),
  };
}
