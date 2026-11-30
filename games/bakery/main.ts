/**
 * Bakery: free play, nothing to get right. Pick a shape and a batter, drag it
 * into the oven, then decorate it (decorate.ts) and tap the tick: the cake
 * goes to the Doll House kitchen table until the critters have eaten it.
 */
import "@shared/base.css";
import { Container, Graphics, Sprite, Texture, Ticker } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection } from "@shared/collection";
import { randomLook } from "@shared/critter";
import { CritterSprite } from "@shared/critter-sprite";
import { draggable } from "@shared/drag";
import { confettiRain, floatHearts, sparkleBurst } from "@shared/effects";
import { strings } from "@shared/i18n";
import { critterParam, gameHref } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import type { PixelArt } from "@shared/pixel-draw";
import { pick, rand } from "@shared/random";
import { tone } from "@shared/sound";
import { load } from "@shared/storage";
import { saveTableCake } from "@shared/table-cake";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton } from "@shared/ui";
import { chirp } from "@shared/voice";
import { drawGoArrow, drawHouseIcon, drawPuff } from "../doll-house/art";
import { PLANTS, type PlantKind } from "../garden/art";
import {
  BATTERS,
  type Batter,
  drawBag,
  drawBakeryIcon,
  drawBase,
  drawBaked,
  drawBowl,
  drawJar,
  drawMiniProduce,
  drawOven,
  drawPlate,
  drawRaw,
  drawTick,
  drawUndo,
  ICINGS,
  JARS,
  OVEN_MOUTH,
  type OvenState,
  type Shape,
  SHAPES,
  TOPPINGS,
} from "./art";
import { Board, Decoration, shrink, Tray } from "./decorate";

const text = strings({
  en: { title: "Bakery" },
  sv: { title: "Bageriet" },
});
document.title = text.title;

const game = await createGame({ width: 1024, height: 768 });
addBackButton();
const { root, app } = game;

const bg = new Graphics();
const pickLayer = new Container();
const deco = new Container();
const fx = new Container();
root.addChild(bg, pickLayer, deco, fx);

const tex = (art: PixelArt): Texture => artTexture(art);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Show a freshly drawn picture on a sprite and free the one it replaces. */
function swap(s: Sprite, t: Texture) {
  const old = s.texture;
  s.texture = t;
  if (old !== t && old !== Texture.EMPTY) old.destroy(true);
}

/** Design units per art pixel: the oven scene, and the cake while decorating (set by the layout). */
let P_OVEN = 5;
let P_DECO = 8;
const BTN = 112;

type Stage = "pick" | "baking" | "decorate" | "done";
let stage: Stage = "pick";
let shape: Shape = "round";
let batter: Batter = "vanilla";

// --- Kitchen: striped wall, a window, the counter.

let counterTop = 600;
const portrait = () => game.view.height > game.view.width * 1.05;

function drawKitchen() {
  const v = game.view;
  bg.clear();
  bg.rect(v.x, v.y, v.width, v.height).fill(0xfff0f5);
  for (let x = Math.floor(v.x / 72) * 72; x < v.x + v.width; x += 72) bg.rect(x, v.y, 30, counterTop - v.y).fill(0xffe4ee);
  // Scalloped awning along the top.
  for (let x = Math.floor(v.x / 64) * 64, i = 0; x < v.x + v.width; x += 64, i++) {
    const c = i % 2 ? palette.paper : palette.pink;
    bg.rect(x, v.y, 64, 34).fill(c);
    bg.circle(x + 32, v.y + 34, 32).fill(c);
  }
  bg.rect(v.x, v.y, v.width, 6).fill(palette.ink);
  bg.rect(v.x, counterTop, v.width, 28).fill(0xd9a873);
  bg.rect(v.x, counterTop, v.width, 6).fill(0xe8c49a);
  bg.rect(v.x, counterTop + 28, v.width, 6).fill(palette.ink);
  bg.rect(v.x, counterTop + 34, v.width, v.y + v.height - counterTop - 34).fill(palette.mint);
  for (let x = Math.floor(v.x / 48) * 48; x < v.x + v.width; x += 48) bg.rect(x, counterTop + 34, 20, v.y + v.height - counterTop - 34).fill(0xb4f0d2);
}

// --- Pick: shape and batter buttons, the tin on the counter, the oven.

const shapeButtons = SHAPES.map((s) => {
  const btn = new IconButton(tex(drawBaked(s, batter)), () => chooseShape(s), { size: BTN, iconScale: 1.7, color: palette.paper });
  pickLayer.addChild(btn);
  return { s, btn };
});
const batterButtons = BATTERS.map((b) => {
  const btn = new IconButton(tex(drawBowl(b)), () => chooseBatter(b), { size: BTN, iconScale: 3.6, color: palette.paper });
  pickLayer.addChild(btn);
  return { b, btn };
});

const ovenTex: Record<OvenState, Texture> = { open: tex(drawOven("open")), closed: tex(drawOven("closed")), hot: tex(drawOven("hot")), hotter: tex(drawOven("hotter")) };
const oven = new Sprite(ovenTex.open);
oven.anchor.set(0.5, 1);
oven.scale.set(P_OVEN);
const tin = new Sprite(tex(drawRaw(shape, batter)));
tin.anchor.set(0.5, 1);
tin.scale.set(P_OVEN);
const hint = new Sprite(tex(drawGoArrow()));
hint.anchor.set(0.5);
hint.scale.set(5);
pickLayer.addChild(oven, hint, tin);
const puffTex = tex(drawPuff());

let tinHome = { x: 300, y: 600 };

function refreshPick() {
  for (const { s, btn } of shapeButtons) {
    swap(btn.icon, tex(drawBaked(s, batter)));
    btn.setSelected(s === shape);
  }
  for (const { b, btn } of batterButtons) btn.setSelected(b === batter);
  swap(tin, tex(drawRaw(shape, batter)));
}

function chooseShape(s: Shape) {
  if (stage !== "pick") return;
  shape = s;
  refreshPick();
  tone({ freq: 520, slideTo: 780, duration: 0.08, type: "square", volume: 0.05 });
  hop(tin, P_OVEN);
}

function chooseBatter(b: Batter) {
  if (stage !== "pick") return;
  batter = b;
  refreshPick();
  // A glug of batter.
  [392, 330, 440].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.06, type: "sine", volume: 0.08 }), i * 70));
  hop(tin, P_OVEN);
}

function hop(s: Sprite, scale: number) {
  void tween(260, (k) => s.scale.set(scale * (1 + Math.sin(k * Math.PI) * 0.1), scale * (1 - Math.sin(k * Math.PI) * 0.08)), ease.linear, s).then(() => s.scale.set(scale));
}

function layoutPick() {
  if (stage !== "pick" && stage !== "baking") return;
  const v = game.view;
  const rowW = (n: number) => (n - 1) * (BTN + 18);
  const cx = v.x + v.width / 2;
  // The two rows of buttons sit in the middle of the wall above the oven (but not under the awning).
  const ovenTop = counterTop + 10 - 60 * P_OVEN;
  const y0 = Math.max(v.y + 115, (v.y + 60 + ovenTop) / 2 - (BTN + 24) / 2);
  shapeButtons.forEach(({ btn }, i) => btn.position.set(cx - rowW(4) / 2 + i * (BTN + 18), y0));
  batterButtons.forEach(({ btn }, i) => btn.position.set(cx - rowW(4) / 2 + i * (BTN + 18), y0 + BTN + 24));
  for (const s of [oven, tin]) s.scale.set(P_OVEN);
  const span = Math.min(v.width * 0.5, 88 * P_OVEN);
  tinHome = { x: cx - span / 2 - 20, y: counterTop + 8 };
  if (stage === "pick") tin.position.set(tinHome.x, tinHome.y);
  oven.position.set(cx + span / 2 + 20, counterTop + 10);
  hintX = (tinHome.x + 24 * P_OVEN + oven.x - 30 * P_OVEN) / 2;
  hint.position.set(hintX, counterTop - 26 * P_OVEN);
}
let hintX = 0;

// Drag the tin into the oven (a tap sends it in too).
let tinMoved = 0;
let tinGrab = { x: 0, y: 0 };
draggable(game, tin, {
  onStart(p) {
    if (stage !== "pick") return false;
    tinMoved = 0;
    tinGrab = { x: tin.x - p.x, y: tin.y - p.y };
    tin.scale.set(P_OVEN * 1.06);
  },
  onMove(p, d) {
    tinMoved += Math.hypot(d.x, d.y);
    tin.position.set(p.x + tinGrab.x, p.y + tinGrab.y);
  },
  onEnd(p) {
    tin.scale.set(P_OVEN);
    const inOven = Math.abs(p.x - oven.x) < oven.width * 0.55 && p.y > oven.y - oven.height - 40 && p.y < oven.y + 40;
    if (tinMoved < 12 || inOven) void bake();
    else {
      const from = { x: tin.x, y: tin.y };
      void tween(260, (k) => tin.position.set(from.x + (tinHome.x - from.x) * k, from.y + (tinHome.y - from.y) * k), ease.outQuad, tin);
    }
  },
});

// --- Baking

/** The fresh bake between the oven and the plate. */
const baked = new Sprite();
baked.anchor.set(0.5, 1);
fx.addChild(baked);
baked.visible = false;

const mouth = () => ({ x: oven.x + (OVEN_MOUTH.x + 1 - oven.texture.width / 2) * P_OVEN, y: oven.y + (OVEN_MOUTH.y + 1 - oven.texture.height) * P_OVEN });

async function bake() {
  stage = "baking";
  hint.visible = false;
  // Into the oven.
  const from = { x: tin.x, y: tin.y };
  const m = mouth();
  const into = { x: m.x, y: m.y + 40 };
  tone({ freq: 600, slideTo: 300, duration: 0.2, type: "triangle", volume: 0.07 });
  await tween(350, (k) => {
    tin.position.set(from.x + (into.x - from.x) * k, from.y + (into.y - from.y) * k - Math.sin(k * Math.PI) * 80);
    tin.scale.set(P_OVEN * (1 - 0.55 * k));
  }, ease.inQuad, tin);
  tin.visible = false;
  oven.texture = ovenTex.closed;
  tone({ freq: 160, duration: 0.1, type: "square", volume: 0.08 });
  hop(oven, P_OVEN);
  await wait(250);
  // Glowing and ticking.
  const t0 = performance.now();
  let n = 0;
  while (performance.now() - t0 < 3000) {
    oven.texture = n % 2 ? ovenTex.hotter : ovenTex.hot;
    tone({ freq: n % 2 ? 1200 : 1000, duration: 0.03, type: "square", volume: 0.03 });
    if (n % 2 === 0) puff(oven.x + rand(-60, 60), oven.y - oven.height + 10);
    n++;
    await wait(250);
  }
  // Ding!
  [1319, 1760].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.5, type: "sine", volume: 0.12 }), i * 160));
  oven.texture = ovenTex.closed;
  hop(oven, P_OVEN);
  await wait(350);
  oven.texture = ovenTex.open;
  // Out it comes, risen and golden.
  swap(baked, tex(drawBaked(shape, batter)));
  baked.visible = true;
  baked.position.set(m.x, m.y + 40);
  baked.scale.set(P_OVEN * 0.45);
  sparkleBurst(fx, m.x, m.y - 40, { count: 10, dist: 140, scale: 3 });
  tone({ freq: 520, slideTo: 1040, duration: 0.2, type: "square", volume: 0.06 });
  const up = { x: m.x - 40, y: m.y - 60 };
  await tween(380, (k) => {
    baked.position.set(m.x + (up.x - m.x) * k, m.y + 40 + (up.y - m.y - 40) * k);
    baked.scale.set(P_OVEN * (0.45 + 0.55 * ease.outBack(k)));
  }, ease.linear, baked);
  await wait(250);
  await toDecorate();
}

function puff(x: number, y: number) {
  const s = new Sprite(puffTex);
  s.anchor.set(0.5);
  s.scale.set(P_OVEN);
  s.position.set(x, y);
  fx.addChild(s);
  void tween(1000, (k) => {
    s.position.set(x + Math.sin(k * 6) * 8, y - 90 * k);
    s.alpha = 1 - k;
  }, ease.outQuad, s).then(() => s.destroy());
}

// --- Decorating

/** Garden harvest picked so far shows up as bonus toppings (nothing gets used up). */
function harvested(): PlantKind[] {
  const basket = load<Partial<Record<PlantKind, number>>>("garden:basket", {});
  return PLANTS.filter((k) => basket && typeof basket === "object" && (basket[k] ?? 0) > 0);
}

let board: Board | null = null;
let tray: Tray | null = null;
const plate = new Sprite(tex(drawPlate()));
plate.anchor.set(0.5, 0.5);
plate.scale.set(P_DECO);
deco.addChild(plate);
const undoBtn = new IconButton(tex(drawUndo()), () => undo(), { size: 124, iconScale: 4, color: palette.pink });
const tickBtn = new IconButton(tex(drawTick()), () => void finish(), { size: 124, iconScale: 4, color: palette.mint });
deco.addChild(undoBtn, tickBtn);
deco.visible = false;

/** Where the cake stands (its bottom centre) while decorating. */
let cakeAt = { x: 400, y: 560 };

function layoutDeco() {
  const v = game.view;
  const gap = BTN - 4;
  if (portrait()) {
    cakeAt = { x: v.x + v.width / 2, y: counterTop - 3 * P_DECO };
    undoBtn.position.set(v.x + v.width - 230, v.y + 110);
    tickBtn.position.set(v.x + v.width - 90, v.y + 110);
    if (tray) {
      const cols = Math.max(4, Math.min(tray.buttons.length, Math.floor((v.width - 40) / gap)));
      const rows = Math.ceil(tray.buttons.length / cols);
      tray.buttons.forEach((b, i) => {
        const r = Math.floor(i / cols);
        const inRow = Math.min(cols, tray!.buttons.length - r * cols);
        b.position.set(v.x + v.width / 2 + ((i % cols) - (inRow - 1) / 2) * gap, counterTop + 34 + (v.y + v.height - counterTop - 34) / 2 + (r - (rows - 1) / 2) * gap);
      });
    }
  } else {
    const cols = 4;
    const trayW = cols * gap;
    const right = v.x + v.width - 24 - trayW;
    cakeAt = { x: v.x + (right - v.x) / 2 + 10, y: counterTop - 3 * P_DECO };
    undoBtn.position.set(right + trayW / 2 - 70, v.y + 100);
    tickBtn.position.set(right + trayW / 2 + 70, v.y + 100);
    tray?.buttons.forEach((b, i) => b.position.set(right + gap / 2 + (i % cols) * gap, v.y + 226 + Math.floor(i / cols) * gap));
  }
  // The cake stands in the middle of the plate, not on its rim.
  plate.position.set(cakeAt.x, cakeAt.y - 2 * P_DECO);
  plate.scale.set(P_DECO);
  board?.position.set(cakeAt.x, cakeAt.y);
  board?.setPixel(P_DECO);
  if (finale) layoutFinale();
}

async function toDecorate() {
  // The oven and the buttons make room; the bake moves onto the plate.
  const v = game.view;
  deco.visible = true;
  deco.alpha = 1;
  plate.visible = true;
  undoBtn.visible = tickBtn.visible = false;
  const ovenX = oven.x;
  void tween(400, (k) => {
    pickLayer.alpha = 1 - k;
    oven.x = ovenX + k * (v.width * 0.6);
  }, ease.inQuad, pickLayer);
  stage = "decorate";
  layout();
  const from = { x: baked.x, y: baked.y };
  const s0 = baked.scale.x;
  await tween(520, (k) => {
    baked.position.set(from.x + (cakeAt.x - from.x) * k, from.y + (cakeAt.y - from.y) * k - Math.sin(k * Math.PI) * 100);
    baked.scale.set(s0 + (P_DECO - s0) * k);
  }, ease.outQuad, baked);
  pickLayer.visible = false;
  tone({ freq: 220, slideTo: 160, duration: 0.08, type: "sine", volume: 0.14 });

  const toppings = [
    ...TOPPINGS.map((t) => ({ id: t.id, art: t.draw() })),
    ...harvested().map((k) => ({ id: k, art: drawMiniProduce(k) })),
  ];
  const decoration = new Decoration(drawBase(shape, batter), new Map(toppings.map((t) => [t.id, t.art])));
  board = new Board(game, decoration, P_DECO, ICINGS[0]);
  deco.addChildAt(board, deco.getChildIndex(plate) + 1);
  tray = new Tray(game, board, { icings: ICINGS, bagIcon: drawBag, jars: JARS.map((j) => ({ ...j, icon: drawJar(j) })), toppings }, fx, BTN - 12);
  board.onChange = updateUndo;
  baked.visible = false;
  undoBtn.visible = tickBtn.visible = true;
  layoutDeco();
  for (const [i, b] of [undoBtn, tickBtn, ...tray.buttons].entries()) {
    deco.addChild(b);
    b.scale.set(0);
    setTimeout(() => void tween(220, (k) => b.scale.set(ease.outBack(k)), ease.linear, b), i * 30);
  }
  updateUndo();
}

function updateUndo() {
  const any = (board?.deco.steps.length ?? 0) > 0;
  undoBtn.alpha = any ? 1 : 0.45;
}

function undo() {
  if (stage !== "decorate" || !board) return;
  if (!board.undo()) {
    tone({ freq: 200, duration: 0.06, type: "triangle", volume: 0.05 });
    return;
  }
  tone({ freq: 700, slideTo: 350, duration: 0.15, type: "triangle", volume: 0.07 });
  const at = fx.toLocal(board.getGlobalPosition());
  sparkleBurst(fx, at.x, at.y - board.height / 2, { count: 6, dist: 90, scale: 2.4, colors: [palette.paper, palette.pink] });
}

// --- Finished: the cake goes to the Doll House; a critter is delighted.

interface Finale {
  critter: CritterSprite;
  house: IconButton;
  again: IconButton;
}
let finale: Finale | null = null;

function pickCritter() {
  const owned = getCollection().filter((c) => c && c.look);
  const sent = owned.find((c) => c.id === critterParam());
  const who = sent ?? (owned.length ? pick(owned) : null);
  return who ? { look: who.look, name: who.name } : { look: randomLook(), name: "" };
}

async function finish() {
  if (stage !== "decorate" || !board || !tray) return;
  stage = "done";
  board.enabled = false;
  saveTableCake(shrink(board.deco.render(), 2));
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.12, type: "square", volume: 0.06 }), i * 100));
  for (const b of [undoBtn, tickBtn, ...tray.buttons]) void tween(180, (k) => b.scale.set(1 - k), ease.inQuad, b).then(() => (b.visible = false));
  const at = fx.toLocal(board.getGlobalPosition());
  sparkleBurst(fx, at.x, at.y - board.height / 2, { count: 14, dist: 220, scale: 3.5 });
  confettiRain(fx, game.view, 50);
  await wait(300);

  const who = pickCritter();
  const critter = new CritterSprite(who.look, portrait() ? 4 : 5);
  deco.addChild(critter);
  const house = new IconButton(tex(drawHouseIcon()), () => {
    tone({ freq: 660, slideTo: 1320, duration: 0.18, type: "square", volume: 0.07 });
    location.href = gameHref("doll-house");
  }, { size: 132, iconScale: 2.8, color: palette.sky });
  const again = new IconButton(tex(drawBakeryIcon()), () => restart(), { size: 132, iconScale: 2, color: palette.lemon });
  house.visible = again.visible = false;
  deco.addChild(house, again);
  finale = { critter, house, again };
  layoutFinale();
  const v = game.view;
  const x1 = critter.x;
  const x0 = v.x + v.width + 160;
  critter.x = x0;
  void tween(900, (k) => (critter.x = x0 + (x1 - x0) * k), ease.outQuad, critter);
  for (let i = 0; i < 3; i++) await critter.hop(26);
  critter.react("happy", 2500);
  chirp(who.look, who.name, { happy: true });
  floatHearts(fx, critter.x, critter.y - 120, { count: 6, spread: 50, scale: 3 });
  void critter.hop(40);
  await wait(700);
  for (const [i, b] of [house, again].entries()) {
    b.visible = true;
    b.scale.set(0);
    setTimeout(() => void tween(260, (k) => b.scale.set(ease.outBack(k)), ease.linear, b), i * 120);
  }
}

function layoutFinale() {
  if (!finale) return;
  const v = game.view;
  const { critter, house, again } = finale;
  if (portrait()) {
    critter.position.set(v.x + v.width - 110, counterTop - 100);
    const y = counterTop + 34 + (v.y + v.height - counterTop - 34) / 2;
    house.position.set(v.x + v.width / 2 - 90, y);
    again.position.set(v.x + v.width / 2 + 90, y);
  } else {
    const right = (cakeAt.x + 22 * P_DECO + v.x + v.width) / 2;
    critter.position.set(right, counterTop - 120);
    house.position.set(right - 80, v.y + 120);
    again.position.set(right + 80, v.y + 120);
  }
}

function restart() {
  if (!finale) return;
  tone({ freq: 523, slideTo: 784, duration: 0.12, type: "square", volume: 0.06 });
  finale.critter.destroy();
  finale.house.destroy();
  finale.again.destroy();
  finale = null;
  tray?.buttons.forEach((b) => b.destroy({ children: true }));
  tray = null;
  board?.destroy({ children: true, texture: true, textureSource: true });
  board = null;
  deco.visible = false;
  stage = "pick";
  pickLayer.visible = true;
  pickLayer.alpha = 1;
  tin.visible = true;
  hint.visible = true;
  oven.texture = ovenTex.open;
  tin.scale.set(P_OVEN);
  layout();
  refreshPick();
}

// --- Layout and frame loop

function layout() {
  const v = game.view;
  const tall = portrait();
  P_OVEN = tall ? 7 : 5;
  // As big as fits: beside the tray (landscape) or above it (portrait).
  const room = tall ? { w: v.width - 60, h: v.height - 170 - 3 * BTN - 60 } : { w: v.width - 4 * (BTN - 4) - 40, h: v.height - 110 - 60 };
  P_DECO = Math.max(6, Math.min(12, Math.floor(Math.min(room.w / 54, room.h / 50))));
  if (stage === "pick" || stage === "baking") counterTop = tall ? v.y + v.height * 0.7 : v.y + v.height - 150;
  else counterTop = tall ? v.y + 150 + 50 * P_DECO : v.y + v.height - 110;
  drawKitchen();
  layoutPick();
  layoutDeco();
}
game.onResize(layout);
refreshPick();

let time = 0;
app.ticker.add((ticker: Ticker) => {
  const dt = ticker.deltaMS / 1000;
  time += dt;
  finale?.critter.update(dt);
  if (stage === "pick") {
    // The arrow nudges towards the oven; the tin wiggles now and then.
    hint.x = hintX + Math.sin(time * 5) * 10;
    hint.alpha = 0.7 + Math.sin(time * 5) * 0.3;
    tin.rotation = time % 4 > 3.6 ? Math.sin(time * 40) * 0.05 : 0;
  }
});

// Positions on screen for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  const scr = (c: Container) => {
    const g = c.getGlobalPosition();
    return { x: Math.round(g.x), y: Math.round(g.y) };
  };
  (window as unknown as { bakery: unknown }).bakery = {
    get stage() {
      return stage;
    },
    shape: (s: Shape) => scr(shapeButtons.find((b) => b.s === s)!.btn),
    batter: (b: Batter) => scr(batterButtons.find((k) => k.b === b)!.btn),
    tin: () => {
      const g = tin.toGlobal({ x: 0, y: -tin.texture.height / 2 });
      return { x: Math.round(g.x), y: Math.round(g.y) };
    },
    oven: () => scr(oven),
    /** A canvas pixel of the cake, on screen. */
    grid: (x: number, y: number) => {
      if (!board) return null;
      const g = root.toGlobal(board.fromGrid(x, y));
      return { x: Math.round(g.x), y: Math.round(g.y) };
    },
    tray: () => tray?.buttons.map(scr) ?? [],
    undo: () => scr(undoBtn),
    tick: () => scr(tickBtn),
    get steps() {
      return board?.deco.steps.map((s) => s.kind) ?? [];
    },
    /** The toppings on the cake now (id, top-left canvas pixel). */
    get toppings() {
      return board?.deco.placed().map(({ id, x, y }) => ({ id, x, y })) ?? [];
    },
    finale: () => (finale ? { house: scr(finale.house), again: scr(finale.again) } : null),
  };
}
