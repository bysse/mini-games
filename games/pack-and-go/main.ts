import "@shared/base.css";
import { Container, Graphics, Sprite, type Texture, Ticker } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection } from "@shared/collection";
import { CritterSprite } from "@shared/critter-sprite";
import { draggable } from "@shared/drag";
import { confettiRain, floatHearts, sparkleBurst } from "@shared/effects";
import { strings } from "@shared/i18n";
import { backHref, critterParams, gameHref } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import { pick } from "@shared/random";
import { tone } from "@shared/sound";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton, label, messageCard, panel } from "@shared/ui";
import { type Destination, MAX_GROUP, sendGroupOnVacation } from "@shared/vacation";
import { babble, chirp } from "@shared/voice";
import { drawEnvelope, drawHouseIcon, drawMailbox, drawThought, THOUGHT_CENTER } from "../doll-house/art";
import { CELL, type Cell, CLOTH_COLORS, drawDestination, drawGarment, type Garment } from "./art";
import { footprint, makePuzzle, type Placement, turned } from "./puzzle";

const GAME_ID = "pack-and-go";

const text = strings({
  en: {
    title: "Pack & Go",
    nobody: "NO TRIPS YET",
    nobodyWhy: "WITH MORE THAN 12 CRITTERS,\nTHEY WISH FOR A VACATION",
    home: "TO THE HOUSE",
    bye: (names: string) => `BYE ${names}!`,
  },
  sv: {
    title: "Packa väskan",
    nobody: "INGA RESOR ÄN",
    nobodyWhy: "MED FLER ÄN 12 DJUR VILL\nDE ÅKA PÅ SEMESTER",
    home: "TILL HUSET",
    bye: (names: string) => `HEJ DÅ ${names}!`,
  },
});
document.title = text.title;

const game = await createGame({ width: 1024, height: 768 });
addBackButton();
const { root, app } = game;

const bg = new Graphics();
const critterLayer = new Container();
const caseBody = new Graphics();
const hintLayer = new Graphics();
const pieceLayer = new Container();
const lid = new Graphics();
const fx = new Container();
const ui = new Container();
root.addChild(bg, critterLayer, caseBody, hintLayer, pieceLayer, lid, fx, ui);

const texCache = new Map<string, Texture>();
const cached = (key: string, make: () => Parameters<typeof artTexture>[0]) => {
  let t = texCache.get(key);
  if (!t) texCache.set(key, (t = artTexture(make())));
  return t;
};

// --- Who's going: the critter sent by the Doll House's vacation wish, and
// any friends picked to come along (up to MAX_GROUP, one suitcase for all).

const owned = getCollection().filter((c) => c && c.look);
const travellers = critterParams()
  .map((id) => owned.find((c) => c.id === id))
  .filter((c) => !!c)
  .slice(0, MAX_GROUP);
/** The one who wished for the trip: it thinks of the destination. */
const traveller = travellers[0];
const anyTraveller = () => pick(travellers);

// --- Puzzle size grows with the number of trips taken; once every size has
// been packed, each trip picks one of them at random. A group needs a bigger
// suitcase: one size up for each friend, never past the biggest.

const TRIPS_KEY = `${GAME_ID}:trips`;
const trips = Math.max(0, load<number>(TRIPS_KEY, 0) | 0);
const SIZES: [number, number][] = [
  [3, 2],
  [4, 2],
  [4, 3],
  [5, 3],
  [5, 4],
  [6, 4],
  [6, 5],
  [7, 5],
];
const baseSize = trips < SIZES.length ? trips : Math.floor(Math.random() * SIZES.length);
const [COLS, ROWS] = SIZES[Math.min(SIZES.length - 1, baseSize + Math.max(0, travellers.length - 1))];
/** The first trips are gentler: clothes already lie the right way round, and help comes sooner. */
const EASY = trips < 3;
const HINT_AFTER = EASY ? 4 : 9;
const dest: Destination = pick(["beach", "snow", "camping"] as Destination[]);

// --- Pieces

interface Piece {
  g: Garment;
  rot: number;
  cells: Cell[];
  view: Container;
  sprite: Sprite;
  placed: { col: number; row: number } | null;
  solution: Placement;
  wobble: number;
}
let pieces: Piece[] = [];
/** occ[row][col]: which piece fills that spot in the suitcase. */
const occ: (Piece | null)[][] = Array.from({ length: ROWS }, () => Array<Piece | null>(COLS).fill(null));
let busy = false;
let idle = 0;
let dragging: Piece | null = null;

// --- Layout

let cellPx = 70;
let gridX = 0;
let gridY = 0;
let tray = { x: 0, y: 0, w: 0, h: 0 };
let critterPos = { x: 150, y: 200 };

function layout() {
  const v = game.view;
  const portrait = v.height > v.width;
  if (portrait) {
    critterPos = { x: v.x + 170, y: v.y + 210 };
    const areaW = v.width - 80;
    const areaH = v.height * 0.36;
    cellPx = Math.floor(Math.min(areaW / COLS, areaH / ROWS, 140));
    gridX = v.x + (v.width - COLS * cellPx) / 2;
    gridY = v.y + 360;
    const trayTop = gridY + ROWS * cellPx + 60;
    tray = { x: v.x + 50, y: trayTop, w: v.width - 100, h: v.y + v.height - trayTop - 40 };
  } else {
    critterPos = { x: v.x + 140, y: v.y + 240 };
    const left = v.x + v.width * 0.44;
    const areaW = v.x + v.width - 40 - left;
    const areaH = v.height - 150;
    cellPx = Math.floor(Math.min(areaW / COLS, areaH / ROWS, 140));
    gridX = left + (areaW - COLS * cellPx) / 2;
    gridY = v.y + 110 + (areaH - ROWS * cellPx) / 2;
    tray = { x: v.x + 40, y: v.y + 360, w: left - 80 - v.x, h: v.height - 400 };
  }
  drawScene();
  layoutCritters(portrait ? v.width - 340 : v.width * 0.44 - 80, !portrait);
  for (const p of pieces) if (p.placed) placeView(p, false);
  layoutTray(false);
}

function drawScene() {
  const v = game.view;
  bg.clear();
  bg.rect(v.x, v.y, v.width, v.height).fill(0xffeedd);
  for (let x = Math.floor(v.x / 64) * 64; x < v.x + v.width; x += 64) bg.rect(x, v.y, 24, v.height).fill(0xffe5d0);
  // A rug for the clothes to lie on (rolled away once everything is packed).
  if (!busy) bg.roundRect(tray.x - 18, tray.y - 18, tray.w + 36, tray.h + 36, 18).fill(palette.lavender).stroke({ color: palette.ink, width: 5 });
  if (!busy) bg.roundRect(tray.x - 8, tray.y - 8, tray.w + 16, tray.h + 16, 12).stroke({ color: 0xe2d6ff, width: 4 });

  const pad = cellPx * 0.3;
  const W = COLS * cellPx;
  const H = ROWS * cellPx;
  caseBody.clear();
  caseBody.roundRect(gridX - pad, gridY - pad, W + pad * 2, H + pad * 2, pad).fill(palette.pinkDark).stroke({ color: palette.ink, width: 6 });
  caseBody.rect(gridX, gridY, W, H).fill(0xfff4e6);
  for (let c = 1; c < COLS; c++) caseBody.rect(gridX + c * cellPx - 1, gridY, 2, H).fill(0xf1e2d0);
  for (let r = 1; r < ROWS; r++) caseBody.rect(gridX, gridY + r * cellPx - 1, W, 2).fill(0xf1e2d0);
  // Handle and clasps.
  caseBody.roundRect(gridX + W / 2 - 50, gridY - pad - 34, 100, 30, 10).stroke({ color: palette.ink, width: 8 });
  for (const x of [gridX + W * 0.25, gridX + W * 0.75]) caseBody.rect(x - 12, gridY - pad - 8, 24, 12).fill(palette.lemon).stroke({ color: palette.ink, width: 3 });
}

/** Put a piece's footprint top-left at (x, y), at s design units per art pixel. */
function setView(p: Piece, x: number, y: number, s: number) {
  p.view.position.set(x, y);
  p.view.scale.set(s);
}

/** The garment art turns about its centre; keep it covering the footprint. */
function syncSprite(p: Piece) {
  const { w, h } = footprint(p.cells);
  p.sprite.rotation = (p.rot * Math.PI) / 2;
  p.sprite.position.set((w * CELL) / 2, (h * CELL) / 2);
}

function placeView(p: Piece, animate: boolean) {
  const x = gridX + p.placed!.col * cellPx;
  const y = gridY + p.placed!.row * cellPx;
  const s = cellPx / CELL;
  if (!animate) return setView(p, x, y, s);
  const f = { x: p.view.x, y: p.view.y, s: p.view.scale.x };
  void tween(140, (k) => setView(p, f.x + (x - f.x) * k, f.y + (y - f.y) * k, f.s + (s - f.s) * k), ease.outQuad, p.view);
}

/** Lay the loose clothes out on the rug in rows, as big as fits. */
function layoutTray(animate = true) {
  // Tallest first packs the rows tighter, so the clothes can be bigger.
  const loose = pieces.filter((p) => !p.placed && p !== dragging).sort((a, b) => footprint(b.cells).h - footprint(a.cells).h);
  const gap = 18;
  const tryScale = (k: number) => {
    const px = cellPx * k;
    let x = 0;
    let y = 0;
    let rowH = 0;
    const spots: { p: Piece; x: number; y: number }[] = [];
    for (const p of loose) {
      const { w, h } = footprint(p.cells);
      if (x > 0 && x + w * px > tray.w) {
        x = 0;
        y += rowH + gap;
        rowH = 0;
      }
      spots.push({ p, x, y });
      x += w * px + gap;
      rowH = Math.max(rowH, h * px);
    }
    return y + rowH <= tray.h ? spots : null;
  };
  let k = 0.85;
  let spots = tryScale(k);
  while (!spots && k > 0.3) spots = tryScale((k -= 0.05));
  for (const { p, x, y } of spots ?? []) {
    const tx = tray.x + x;
    const ty = tray.y + y;
    const s = (cellPx * k) / CELL;
    if (!animate) setView(p, tx, ty, s);
    else {
      const f = { x: p.view.x, y: p.view.y, s: p.view.scale.x };
      void tween(220, (t) => setView(p, f.x + (tx - f.x) * t, f.y + (ty - f.y) * t, f.s + (s - f.s) * t), ease.outQuad, p.view);
    }
  }
}

// --- Fitting clothes in

const fits = (p: Piece, cells: Cell[], col: number, row: number) =>
  cells.every(([x, y]) => {
    const c = col + x;
    const r = row + y;
    return c >= 0 && c < COLS && r >= 0 && r < ROWS && (!occ[r][c] || occ[r][c] === p);
  });

function setOcc(p: Piece, on: boolean) {
  if (!p.placed) return;
  for (const [x, y] of p.cells) occ[p.placed.row + y][p.placed.col + x] = on ? p : null;
}

const allPacked = () => occ.every((row) => row.every(Boolean));

function place(p: Piece, col: number, row: number) {
  p.placed = { col, row };
  setOcc(p, true);
  placeView(p, true);
  tone({ freq: 330, slideTo: 220, duration: 0.08, type: "sine", volume: 0.12 });
  const { w, h } = footprint(p.cells);
  sparkleBurst(fx, gridX + (col + w / 2) * cellPx, gridY + (row + h / 2) * cellPx, { count: 4, dist: 40, scale: 2 });
  hintLayer.clear();
  idle = 0;
  if (allPacked()) void finish();
  else if (Math.random() < 0.4) babble(anyTraveller().look, 1);
}

function unplace(p: Piece) {
  setOcc(p, false);
  p.placed = null;
}

function rotate(p: Piece) {
  const cells = turned(p.g.cells, p.rot + 1);
  const was = p.placed;
  if (was) unplace(p);
  p.rot = (p.rot + 1) % 4;
  p.cells = cells;
  syncSprite(p);
  tone({ freq: 520, slideTo: 780, duration: 0.07, type: "triangle", volume: 0.06 });
  // Turn in place if there's room in the suitcase, otherwise it hops back onto the rug.
  if (was && fits(p, cells, was.col, was.row)) {
    p.placed = was;
    setOcc(p, true);
    placeView(p, false);
    if (allPacked()) void finish();
  } else layoutTray();
}

function makeDraggable(p: Piece) {
  let grab = { fx: 0, fy: 0 };
  let moved = 0;
  draggable(game, p.view, {
    onStart(pt) {
      if (busy) return false;
      const { w, h } = footprint(p.cells);
      const s = p.view.scale.x;
      // Where on the piece the finger is, so it stays under the finger as it grows.
      grab = { fx: (pt.x - p.view.x) / (w * CELL * s), fy: (pt.y - p.view.y) / (h * CELL * s) };
      moved = 0;
      pieceLayer.addChild(p.view); // on top
      p.wobble = 0;
      idle = 0;
    },
    onMove(pt, d) {
      moved += Math.hypot(d.x, d.y);
      if (moved < 10) return;
      if (!dragging) {
        dragging = p;
        if (p.placed) unplace(p);
        tone({ freq: 500, slideTo: 700, duration: 0.05, type: "square", volume: 0.04 });
      }
      const { w, h } = footprint(p.cells);
      const s = cellPx / CELL;
      setView(p, pt.x - grab.fx * w * CELL * s, pt.y - grab.fy * h * CELL * s, s);
    },
    onEnd() {
      const wasDragging = dragging === p;
      dragging = null;
      if (!wasDragging) return rotate(p);
      const col = Math.round((p.view.x - gridX) / cellPx);
      const row = Math.round((p.view.y - gridY) / cellPx);
      if (fits(p, p.cells, col, row)) place(p, col, row);
      else {
        tone({ freq: 300, slideTo: 240, duration: 0.08, type: "triangle", volume: 0.05 });
        layoutTray();
      }
    },
  });
}

// --- Traveller and wish bubble

const bubble = new Container();
const cloud = new Sprite(cached("thought", drawThought));
cloud.anchor.set(0, 1);
const destIcon = new Sprite(cached(`dest:${dest}`, () => drawDestination(dest)));
destIcon.anchor.set(0.5);
destIcon.position.set(THOUGHT_CENTER[0], THOUGHT_CENTER[1] - 28);
destIcon.scale.set(0.75);
bubble.addChild(cloud, destIcon);
bubble.scale.set(0);
ui.addChild(bubble);
let group: CritterSprite[] = [];
/** One alone is big; a group stands smaller, side by side. */
const critterPx = [4, 4, 3.2, 2.6, 2.4][travellers.length] ?? 2.4;

/**
 * The travellers in a row from critterPos, fitting `areaW`, with the wish
 * bubble over them. Smaller critters stand on the same ground as one big one
 * (`onGround`, in landscape) or stay centred (portrait, where the suitcase is
 * right below).
 */
function layoutCritters(areaW: number, onGround: boolean) {
  const n = group.length;
  if (!n) return;
  const size = 48 * critterPx;
  const step = n > 1 ? Math.min(size * 0.95, (areaW - size) / (n - 1)) : 0;
  const x0 = n > 1 ? critterPos.x - 100 + size / 2 : critterPos.x;
  const y = critterPos.y + (onGround ? (192 - size) / 2 : 0);
  group.forEach((c, i) => c.position.set(x0 + i * step, y + (i % 2 ? 12 : 0)));
  const mid = x0 + ((n - 1) * step) / 2;
  bubble.position.set(n > 1 ? mid - 20 : critterPos.x + 40, y - 70 + (n > 1 ? 30 : 0));
}

// --- Finish: zip it up and off they go.

async function finish() {
  if (busy) return;
  busy = true;
  hintLayer.clear();
  // Saved first, so the trip counts even if the page is closed mid-goodbye.
  sendGroupOnVacation(travellers, dest);
  save(TRIPS_KEY, trips + 1);
  const pad = cellPx * 0.3;
  const x = gridX - pad;
  const y = gridY - pad;
  const w = COLS * cellPx + pad * 2;
  const h = ROWS * cellPx + pad * 2;
  await wait(250);
  tone({ freq: 300, slideTo: 1400, duration: 0.6, type: "sawtooth", volume: 0.04 });
  await tween(500, (k) => {
    lid.clear();
    lid.roundRect(x, y, w, h * k, pad).fill(palette.pinkDark).stroke({ color: palette.ink, width: 6 });
    lid.rect(x + 20, y + h * k - 14, (w - 40) * k, 6).fill(palette.lemon);
  }, ease.outQuad, lid);
  lid.roundRect(x + w / 2 - 50, y + h / 2 - 30, 100, 60, 12).fill(palette.lemon).stroke({ color: palette.ink, width: 5 });
  for (const p of pieces) p.view.visible = false;
  drawScene();
  confettiRain(fx, game.view, 60);
  [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.12, type: "square", volume: 0.06 }), i * 110));
  group.forEach((c, i) => {
    c.react("happy", 0);
    setTimeout(() => chirp(travellers[i].look, travellers[i].name, { happy: true }), i * 250);
    floatHearts(fx, c.x, c.y - 60, { count: 6, spread: 40, scale: 3 });
  });
  void tween(200, (k) => bubble.scale.set(5 * (1 - k)), ease.inQuad, bubble);
  await Promise.all(group.map((c) => c.hop(50)));
  // Hop over to the suitcase (a group climbs on top of it), then roll away together.
  const size = 48 * critterPx;
  const n = group.length;
  await Promise.all(
    group.map((c, i) => {
      const cx0 = c.x;
      const cy0 = c.y;
      const tx = n > 1 ? gridX + (COLS * cellPx * (i + 0.5)) / n : gridX - pad - 60;
      const tyi = n > 1 ? gridY - pad - size * 0.42 : gridY + ROWS * cellPx - 40;
      return wait(i * 120).then(() =>
        tween(500, (k) => c.position.set(cx0 + (tx - cx0) * k, cy0 + (tyi - cy0) * k - Math.sin(k * Math.PI) * 120), ease.linear, c),
      );
    }),
  );
  const v = game.view;
  const dx = v.x + v.width + 400 - Math.min(gridX - pad, ...group.map((c) => c.x - size / 2));
  const parts: Container[] = [...group, caseBody, lid];
  const starts = parts.map((pp) => pp.x);
  void tween(1700, (k) => parts.forEach((pp, i) => (pp.x = starts[i] + dx * k)), ease.inQuad, caseBody);
  for (let i = 0; i < 4; i++) await Promise.all(group.map((c) => c.hop(28)));
  await wait(400);
  showGoodbye();
}

/** Goodbye: the critters at their destination, a hint that postcards are on their way, and a button home. */
function showGoodbye() {
  const card = new Container();
  const W = 560;
  const H = 400;
  card.addChild(panel(W, H, palette.paper));
  const scene = new Sprite(cached(`dest:${dest}`, () => drawDestination(dest)));
  scene.anchor.set(0.5);
  scene.scale.set(8);
  scene.position.set(-110, -30);
  // The whole group on holiday together, in a little row in front of the view.
  const n = travellers.length;
  const picPx = [3.4, 3.4, 2.8, 2.3, 2][n] ?? 2;
  const pics = travellers.map((t, i) => {
    const pic = new CritterSprite(t.look, picPx);
    const step = 48 * picPx * 0.8;
    pic.position.set(-30 + (i - (n - 1) / 2) * step, 30 + (n > 1 ? 30 + (i % 2) * 14 : 0));
    pic.react("happy", 0);
    return pic;
  });
  // The mailbox with its flag up: a postcard will come to the Doll House.
  const box = new Sprite(cached("mailbox", () => drawMailbox(true)));
  box.anchor.set(0.5, 1);
  box.scale.set(4);
  box.position.set(150, 60);
  const env = new Sprite(cached("envelope", drawEnvelope));
  env.anchor.set(0.5);
  env.scale.set(4);
  env.position.set(150, -100);
  const names = travellers.map((t) => t.name.toUpperCase());
  const bye = label(text.bye(names.length > 1 ? `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}` : names[0]), {
    fontSize: 52,
    fill: palette.pinkDark,
  });
  if (bye.width > W - 60) bye.scale.set((W - 60) / bye.width);
  bye.y = H / 2 - 60;
  card.addChild(scene, ...pics, box, env, bye);
  const v = game.view;
  const k = Math.min(1, (v.width - 40) / (W + 20));
  card.position.set(v.x + v.width / 2, v.y + v.height / 2 - 40);
  card.scale.set(0.6 * k);
  ui.addChild(card);
  void tween(300, (q) => card.scale.set(k * (0.6 + 0.4 * ease.outBack(q))), ease.linear, card);
  let time = 0;
  app.ticker.add((tk) => {
    for (const pic of pics) pic.update(tk.deltaMS / 1000);
    time += tk.deltaMS / 1000;
    env.y = -100 + Math.sin(time * 3) * 10;
    env.rotation = Math.sin(time * 2) * 0.15;
  });
  const home = new IconButton(cached("house", drawHouseIcon), () => (location.href = backHref()), { size: 120, iconScale: 2.6, color: palette.lemon });
  home.position.set(card.x, card.y + (H / 2) * k + 90);
  ui.addChild(home);
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// --- Start

function start() {
  const solution = makePuzzle(COLS, ROWS);
  let lastColor = -1;
  pieces = solution
    .map((sol) => {
      let ci = Math.floor(Math.random() * CLOTH_COLORS.length);
      if (ci === lastColor) ci = (ci + 1) % CLOTH_COLORS.length;
      lastColor = ci;
      const view = new Container();
      const sprite = new Sprite(cached(`${sol.garment.id}:${ci}`, () => drawGarment(sol.garment, CLOTH_COLORS[ci])));
      sprite.anchor.set(0.5);
      view.addChild(sprite);
      pieceLayer.addChild(view);
      // Clothes lie on the rug at a random turn, so turning them is part of the puzzle (not at first).
      const rot = EASY ? sol.rot : Math.floor(Math.random() * 4);
      const p: Piece = { g: sol.garment, rot, cells: turned(sol.garment.cells, rot), view, sprite, placed: null, solution: sol, wobble: 0 };
      syncSprite(p);
      makeDraggable(p);
      return p;
    })
    .sort(() => Math.random() - 0.5);
  group = travellers.map((t) => new CritterSprite(t.look, critterPx));
  critterLayer.addChild(...group);
  layout();
  for (const p of pieces) {
    const s = p.view.scale.x;
    p.view.scale.set(0);
    void tween(260, (k) => p.view.scale.set(s * ease.outBack(k)), ease.linear, p.view);
  }
  travellers.forEach((t, i) => setTimeout(() => chirp(t.look, t.name), i * 300));
  void tween(320, (k) => bubble.scale.set(5 * ease.outBack(k)), ease.linear, bubble);
}

game.onResize(() => layout());

if (traveller) start();
else {
  // Opened without a traveller: explain where trips come from.
  layout();
  const card = messageCard({
    title: text.nobody,
    body: text.nobodyWhy,
    actions: [
      {
        label: text.home,
        onTap: () => {
          location.href = gameHref("doll-house");
        },
        color: palette.lemon,
      },
    ],
    width: 700,
    height: 420,
  });
  const v = game.view;
  card.position.set(v.x + v.width / 2, v.y + v.height / 2);
  ui.addChild(card);
}

// --- Loop: the idle hint and gentle life.

let time = 0;
app.ticker.add((ticker: Ticker) => {
  const dt = ticker.deltaMS / 1000;
  time += dt;
  for (const c of group) c.update(dt);
  if (!traveller || busy) return;
  idle += dt;
  // Stuck for a while: show where one loose piece goes, and wiggle it.
  if (idle > HINT_AFTER) {
    idle = HINT_AFTER - 5;
    const free = pieces.find((p) => !p.placed && p.solution.cells.every(([x, y]) => !occ[p.solution.row + y][p.solution.col + x]));
    if (free) {
      hintLayer.clear();
      for (const [x, y] of free.solution.cells) {
        hintLayer
          .roundRect(gridX + (free.solution.col + x) * cellPx + 6, gridY + (free.solution.row + y) * cellPx + 6, cellPx - 12, cellPx - 12, 10)
          .fill({ color: palette.mint, alpha: 0.5 });
      }
      free.wobble = 1;
      babble(anyTraveller().look, 2);
    }
  }
  for (const p of pieces) {
    p.wobble *= Math.pow(0.08, dt);
    p.sprite.rotation = (p.rot * Math.PI) / 2 + Math.sin(time * 16) * 0.12 * p.wobble;
  }
  hintLayer.alpha = 0.6 + Math.sin(time * 4) * 0.4;
});

// Positions on screen for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  const screen = (x: number, y: number) => {
    const g = root.toGlobal({ x, y });
    return { x: Math.round(g.x), y: Math.round(g.y) };
  };
  (window as unknown as { pack: unknown }).pack = {
    get state() {
      return {
        busy,
        travellers: travellers.map((t) => t.id),
        cols: COLS,
        rows: ROWS,
        dest,
        filled: occ.flat().filter(Boolean).length,
        pieces: pieces.map((p) => ({
          id: p.g.id,
          rot: p.rot,
          cells: p.cells,
          placed: p.placed,
          sol: { rot: p.solution.rot, col: p.solution.col, row: p.solution.row },
        })),
      };
    },
    /** Screen point at the centre of a piece's first footprint cell (always a filled cell). */
    piece: (i: number) => {
      const p = pieces[i];
      const s = p.view.scale.x;
      const [x, y] = p.cells[0];
      return screen(p.view.x + (x + 0.5) * CELL * s, p.view.y + (y + 0.5) * CELL * s);
    },
    /** Screen point of a suitcase cell's centre. */
    cell: (col: number, row: number) => screen(gridX + (col + 0.5) * cellPx, gridY + (row + 0.5) * cellPx),
  };
}
