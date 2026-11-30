import "@shared/base.css";
import { Circle, Container, Graphics, Rectangle, Sprite, Texture } from "pixi.js";
import { createGame } from "@shared/app";
import { strings } from "@shared/i18n";
import { addBackButton } from "@shared/chrome";
import { addCritter, getCollection, updateCritter } from "@shared/collection";
import { houseFullCard, isHouseFull } from "@shared/vacation";
import { critterParam } from "@shared/nav";
import {
  ACCESSORIES,
  COLORS,
  isHatchOnly,
  EYES,
  MOUTHS,
  PATTERNS,
  SPECIES,
  randomLook,
  randomName,
  type CritterLook,
} from "@shared/critter";
import { CritterSprite, critterTexture } from "@shared/critter-sprite";
import { artTexture } from "@shared/pixel";
import type { PixelArt } from "@shared/pixel-draw";
import { rand } from "@shared/random";
import { tone } from "@shared/sound";
import { babble, chirp } from "@shared/voice";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton, label, panel, toast } from "@shared/ui";
import { diceArt, tabIcons } from "./art";
import { confettiRain, floatHearts, heartTexture, sparkleBurst } from "@shared/effects";

const text = strings({
  en: {
    title: "Face Maker",
    save: "SAVE",
    saved: (name: string) => `HI, ${name}!`,
  },
  sv: {
    title: "Ansiktsfabriken",
    save: "SPARA",
    saved: (name: string) => `HEJ ${name}!`,
  },
});
document.title = text.title;

// --- Layout (design units, 1024×768)

const TAB = 108;
const TAB_GAP = 16;
const TAB_Y = 76;
const STAGE = { x: 256, y: 448, w: 464, h: 592 };
const PREVIEW = { x: 256, y: 400, pixel: 7 };
const OPT = 108;
const OPT_GAP = 12;
const OPT_COLS = 4;
const GRID = { x: 762, y: 346, w: 4 * OPT + 3 * OPT_GAP + 40, h: 3 * OPT + 2 * OPT_GAP + 40 };
const BUTTONS_Y = 652;

// --- Categories: each one lists its options and how to apply one to a look.

interface Category {
  id: keyof typeof tabIcons;
  key: keyof CritterLook;
  options: readonly unknown[];
}

const cat = <K extends keyof CritterLook>(id: keyof typeof tabIcons, key: K, options: readonly CritterLook[K][]): Category => ({
  id,
  key,
  options,
});

const apply = (look: CritterLook, c: Category, value: unknown): CritterLook => ({ ...look, [c.key]: value });

// --- State

// Opened for an existing critter (e.g. from the Doll House mirror): edit it in place.
const editing = getCollection().find((c) => c.id === critterParam()) ?? null;

/**
 * Face Maker offers only the everyday options. Hatch-only traits (rare species,
 * colours, patterns, accessories) stay special: a hatched critter being edited
 * keeps its own as an extra choice, so it can switch away and back.
 */
const own = <K extends "species" | "color" | "accessory" | "pattern">(key: K, options: readonly CritterLook[K][]): readonly CritterLook[K][] => {
  const v = editing?.look[key];
  return v !== undefined && isHatchOnly(key, v) && !options.includes(v) ? [...options, v] : options;
};

const categories: Category[] = [
  cat("species", "species", own("species", SPECIES)),
  cat("color", "color", own("color", COLORS)),
  cat("eyes", "eyes", EYES),
  cat("mouth", "mouth", MOUTHS),
  cat("cheeks", "cheeks", [true, false]),
  cat("accessory", "accessory", own("accessory", ACCESSORIES)),
  cat("pattern", "pattern", own("pattern", PATTERNS)),
];
let look: CritterLook = editing ? { ...editing.look } : { ...randomLook(), shiny: false };
let name = editing?.name ?? randomName();
let current: Category = categories[0];

// --- Scene

const game = await createGame({ width: 1024, height: 768 });
addBackButton();

const { root } = game;
const bg = new Graphics();
const stage = new Container();
const ui = new Container();
const fx = new Container();
root.addChild(bg, stage, ui, fx);

// Background: cream with soft pixel polka dots, bled to the screen edges.
game.onResize((v) => {
  bg.clear().rect(v.x, v.y, v.width, v.height).fill(palette.cream);
  const step = 56;
  for (let y = Math.floor(v.y / step) * step; y < v.y + v.height; y += step) {
    for (let x = Math.floor(v.x / step) * step; x < v.x + v.width; x += step) {
      const off = (y / step) % 2 === 0 ? 0 : step / 2;
      bg.rect(x + off, y, 6, 6);
    }
  }
  bg.fill(palette.blush);
});

const texCache = new Map<string, Texture>();
const tex = (key: string, draw: () => PixelArt): Texture => {
  let t = texCache.get(key);
  if (!t) texCache.set(key, (t = artTexture(draw())));
  return t;
};

// Stage: a soft spotlight panel behind the critter.
const stagePanel = panel(STAGE.w, STAGE.h, palette.paper);
stagePanel.position.set(STAGE.x, STAGE.y);
const spot = new Graphics()
  .ellipse(0, 0, 150, 22)
  .fill({ color: palette.lavender, alpha: 0.45 });
spot.position.set(PREVIEW.x, PREVIEW.y + 136);
stage.addChild(stagePanel, spot);

const preview = new CritterSprite(look, PREVIEW.pixel);
preview.position.set(PREVIEW.x, PREVIEW.y);
preview.eventMode = "static";
preview.cursor = "pointer";
preview.hitArea = new Circle(0, 0, 160);
preview.on("pointertap", tickle);
stage.addChild(preview);
game.app.ticker.add((t) => {
  preview.update(t.deltaMS / 1000);
  // The floor shadow shrinks while the critter hops.
  spot.scale.set(1 + Math.min(0, preview.sprite.y) / 160);
});

// Name tag under the critter; tap for a new name.
const nameTag = new Container();
const nameFace = new Container();
const nameText = label("", { fontSize: 56 });
const reroll = new Sprite(tex("dice", diceArt));
reroll.anchor.set(0.5);
reroll.scale.set(2.4);
nameTag.addChild(nameFace);
nameTag.position.set(STAGE.x, BUTTONS_Y + 30);
nameTag.eventMode = "static";
nameTag.cursor = "pointer";
nameTag.on("pointertap", newName);
stage.addChild(nameTag);

function drawName() {
  nameFace.removeChildren().forEach((c) => c !== nameText && c !== reroll && c.destroy());
  nameText.text = name.toUpperCase();
  const w = Math.max(260, nameText.width + 130);
  nameFace.addChild(panel(w, 96, palette.lemon), nameText, reroll);
  nameText.x = -26;
  reroll.x = w / 2 - 50;
  nameTag.hitArea = new Rectangle(-w / 2, -48, w, 100);
}
drawName();

function newName() {
  let n = randomName();
  while (n === name) n = randomName();
  name = n;
  drawName();
  chirp(look, name);
  void tween(220, (t) => nameTag.scale.set(0.8 + 0.2 * t), ease.outBack, nameTag);
  void tween(300, (t) => (reroll.rotation = t * Math.PI * 2), ease.outQuad, reroll);
}

// --- Category tabs

const tabs = categories.map((c, i) => {
  const b = new IconButton(tex(`tab-${c.id}`, tabIcons[c.id]), () => selectCategory(c), {
    size: TAB,
    iconScale: 4,
    color: palette.paper,
  });
  const rowW = categories.length * TAB + (categories.length - 1) * TAB_GAP;
  b.position.set(556 - rowW / 2 + TAB / 2 + i * (TAB + TAB_GAP), TAB_Y);
  ui.addChild(b);
  return b;
});

// --- Option grid

const gridPanel = panel(GRID.w, GRID.h, palette.sky);
gridPanel.position.set(GRID.x, GRID.y);
const grid = new Container();
grid.position.set(GRID.x, GRID.y);
ui.addChild(gridPanel, grid);
let options: { button: IconButton; value: unknown }[] = [];

function buildGrid(animate: boolean) {
  grid.removeChildren().forEach((c) => c.destroy({ children: true }));
  const n = current.options.length;
  const rows = Math.ceil(n / OPT_COLS);
  options = current.options.map((value, i) => {
    const button = new IconButton(critterTexture(apply(look, current, value)), () => choose(value), {
      size: OPT,
      iconScale: 2,
    });
    const row = Math.floor(i / OPT_COLS);
    const inRow = Math.min(OPT_COLS, n - row * OPT_COLS);
    const col = i % OPT_COLS;
    button.position.set(
      (col - (inRow - 1) / 2) * (OPT + OPT_GAP),
      (row - (rows - 1) / 2) * (OPT + OPT_GAP),
    );
    grid.addChild(button);
    if (animate) {
      button.scale.set(0);
      setTimeout(() => {
        if (!button.destroyed) void tween(200, (t) => button.scale.set(t), ease.outBack, button);
      }, i * 25);
    }
    return { button, value };
  });
  refreshGrid();
}

/** Re-render the thumbnails for the current look and highlight the chosen one. */
function refreshGrid() {
  const key = current.key;
  for (const o of options) {
    o.button.setTexture(critterTexture(apply(look, current, o.value)));
    o.button.setSelected(look[key] === o.value);
  }
}

function selectCategory(c: Category) {
  if (c === current) return;
  current = c;
  tabs.forEach((t, i) => t.setSelected(categories[i] === c));
  tone({ freq: 440 + categories.indexOf(c) * 40, duration: 0.06, type: "square", volume: 0.05 });
  buildGrid(true);
}

function setLook(next: CritterLook) {
  look = next;
  preview.setLook(look);
  refreshGrid();
}

function choose(value: unknown) {
  const key = current.key;
  const same = look[key] === value;
  setLook(apply(look, current, value));
  preview.react("happy", 600);
  void preview.hop(same ? 14 : 26);
  tone({ freq: 620 + rand(-40, 120), slideTo: 900, duration: 0.09, type: "square", volume: 0.06 });
  if (!same) burst(PREVIEW.x, PREVIEW.y - 60, 6, palette.lemon);
}

// --- Reactions

function tickle() {
  preview.react("happy", 900);
  void preview.hop(36);
  babble(look, 4); // giggles in its own voice
  hearts(PREVIEW.x, PREVIEW.y - 40, 4);
  burst(PREVIEW.x, PREVIEW.y - 20, 5, palette.pink);
}

/** Hearts that float up and fade. */
const hearts = (x: number, y: number, n: number) => floatHearts(fx, x, y, { count: n, spread: 150 });

/** Sparkles bursting outwards. */
const burst = (x: number, y: number, n: number, color: number) => sparkleBurst(fx, x, y, { count: n, colors: [color] });

// --- Dice and save

const dice = new IconButton(tex("dice", diceArt), roll, { size: 120, iconScale: 4, color: palette.mint });
dice.position.set(600, BUTTONS_Y);
ui.addChild(dice);

let rolling = false;
async function roll() {
  if (rolling) return;
  rolling = true;
  void tween(400, (t) => (dice.icon.rotation = t * Math.PI * 2), ease.outQuad, dice);
  // Flicker through a few looks while wobbling, then land on the final one.
  const flicks = 5;
  const wobble = tween(
    flicks * 70 + 200,
    (t) => (preview.rotation = Math.sin(t * Math.PI * 6) * 0.18 * (1 - t)),
    ease.linear,
    preview,
  );
  for (let i = 0; i < flicks; i++) {
    preview.setLook({ ...randomLook(), shiny: false });
    tone({ freq: 400 + i * 90, duration: 0.05, type: "square", volume: 0.05 });
    await new Promise((r) => setTimeout(r, 70));
  }
  setLook({ ...randomLook(), shiny: false });
  await wobble;
  preview.rotation = 0;
  preview.react("happy", 700);
  void preview.hop(30);
  tone({ freq: 660, slideTo: 1320, duration: 0.14, type: "square", volume: 0.06 });
  burst(PREVIEW.x, PREVIEW.y - 40, 8, palette.lemon);
  rolling = false;
}

const saveBtn = new Container();
{
  const face = new Container();
  const w = 300;
  const h = 120;
  const heart = new Sprite(heartTexture(palette.pinkDark));
  heart.anchor.set(0.5);
  heart.scale.set(4);
  heart.x = -w / 2 + 62;
  const t = label(text.save, { fontSize: 64 });
  t.x = 40;
  face.addChild(panel(w, h, palette.pink), heart, t);
  saveBtn.addChild(face);
  saveBtn.position.set(840, BUTTONS_Y);
  saveBtn.eventMode = "static";
  saveBtn.cursor = "pointer";
  const press = (down: boolean) => face.position.set(down ? 4 : 0, down ? 4 : 0);
  saveBtn.on("pointerdown", () => press(true));
  saveBtn.on("pointerup", () => press(false));
  saveBtn.on("pointerupoutside", () => press(false));
  saveBtn.on("pointertap", save);
  // Gentle heartbeat so the button invites a tap.
  let time = 0;
  game.app.ticker.add((tk) => {
    time += tk.deltaMS / 1000;
    const beat = Math.max(0, Math.sin(time * 4)) ** 8;
    heart.scale.set(4 + beat * 0.6);
  });
}
ui.addChild(saveBtn);

let saving = false;
let fullCard: Container | null = null;
function save() {
  if (saving || fullCard) return;
  // A new critter doesn't fit when the house is full (editing an existing one is fine).
  if (!editing && isHouseFull()) {
    const card = houseFullCard(() => {
      card.destroy({ children: true });
      fullCard = null;
    });
    card.position.set(512, 384);
    ui.addChild(card);
    fullCard = card;
    tone({ freq: 440, slideTo: 330, duration: 0.15, type: "triangle", volume: 0.07 });
    return;
  }
  saving = true;
  const savedName = name;
  if (editing) updateCritter(editing.id, { name: savedName, look: { ...look } });
  else addCritter({ name: savedName, look: { ...look, shiny: false }, source: "made" });
  [784, 988, 1175, 1568].forEach((f, i) =>
    setTimeout(() => tone({ freq: f, duration: 0.14, type: "square", volume: 0.07 }), i * 110),
  );
  preview.react("happy", 1400);
  void preview.hop(44);
  setTimeout(() => void preview.hop(30), 420);
  hearts(PREVIEW.x, PREVIEW.y - 40, 8);
  burst(PREVIEW.x, PREVIEW.y - 40, 10, palette.lemon);
  confettiRain(fx, game.view);
  chirp(look, savedName, { happy: true });
  void toast(fx, text.saved(savedName.toUpperCase()), PREVIEW.x, PREVIEW.y - 220, { color: palette.lemon, ms: 1100 }).then(() => {
    // Next critter gets a fresh name (an edited critter keeps its own).
    if (!editing) {
      name = randomName();
      drawName();
    }
    saving = false;
  });
}

// --- Start

tabs[0].setSelected(true);
buildGrid(false);
