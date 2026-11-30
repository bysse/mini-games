import "@shared/base.css";
import { Container, FederatedPointerEvent, Graphics, Rectangle, Sprite, type Texture, Ticker } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection, type OwnedCritter } from "@shared/collection";
import { CritterSprite, critterTexture } from "@shared/critter-sprite";
import { confettiRain, floatHearts, heartTexture, sparkleBurst } from "@shared/effects";
import { strings } from "@shared/i18n";
import { critterParam } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import { rand } from "@shared/random";
import { tone } from "@shared/sound";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton } from "@shared/ui";
import { chirp } from "@shared/voice";
import { drawArrowIcon, drawHouseIcon } from "../doll-house/art";
import { CELL, cellCenter, drawDot, drawHeartSlot, drawMaze, drawPaw, mazeSize, PAD, WALL } from "./art";
import { type Cell, DX, DY, Maze } from "./maze";

const GAME_ID = "way-home";

const text = strings({
  en: { title: "Way Home" },
  sv: { title: "Hitta hem" },
});
document.title = text.title;

const game = await createGame({ width: 1024, height: 768 });
addBackButton();
const { root, app } = game;

// --- Layers. The board works in maze art pixels and is scaled to fit.
const bg = new Graphics();
const board = new Container();
const mazeSprite = new Sprite();
const trail = new Container();
const items = new Container();
const actors = new Container();
const fx = new Container();
const ui = new Container();
board.addChild(mazeSprite, trail, items, actors, fx);
root.addChild(bg, board, ui);

const tex = artTexture;

// --- Critters

const STARTER: OwnedCritter = {
  id: "starter",
  name: "Pinni",
  look: { species: "bunny", color: palette.pink, eyes: "sparkle", mouth: "smile", cheeks: true, accessory: "none", pattern: "none" },
  source: "made",
  born: 0,
};
const owned = getCollection().filter((c) => c && c.look);
const critters = owned.length ? owned : [STARTER];
const LAST_KEY = `${GAME_ID}:last`;
const wanted = critterParam() ?? load<string | null>(LAST_KEY, null);
let index = Math.max(0, critters.findIndex((c) => c.id === wanted));
const who = () => critters[index];

/** Critter size in art pixels: a bit wider than the path, like a top-down toy. */
const CRITTER_PX = (CELL * 1.15) / 48;
let critter = new CritterSprite(who().look, CRITTER_PX);
actors.addChild(critter);

// --- Levels: the maze grows, then stays big with a new layout each time.

const SIZES: [number, number][] = [
  [4, 3],
  [5, 3],
  [5, 4],
  [6, 4],
  [7, 5],
  [8, 5],
  [9, 6],
  [10, 7],
  // Harder: still about a fingertip per path on a tablet (18×12 ≈ 50 px squares).
  [11, 8],
  [12, 8],
  [13, 9],
  [14, 9],
  [15, 10],
  [16, 11],
  [18, 12],
];
const LEVEL_KEY = `${GAME_ID}:level`;
let level = Math.max(0, load<number>(LEVEL_KEY, 0) | 0);
/** The size being played: the next new level, or once all are cleared a random one from the harder half. */
let current = 0;
const pickLevel = () =>
  level < SIZES.length ? level : Math.floor(SIZES.length / 2) + Math.floor(Math.random() * (SIZES.length - Math.floor(SIZES.length / 2)));

/** Hearts fill about two thirds of a path. */
const HEART_SCALE = () => (CELL * 0.6) / heartTexture().width;

interface Heart {
  cell: Cell;
  sprite: Sprite;
  taken: boolean;
}

let maze = new Maze(1, 1);
let home: Cell = { x: 0, y: 0 };
const homeSprite = new Sprite(tex(drawHouseIcon()));
homeSprite.anchor.set(0.5, 0.75);
homeSprite.scale.set(CELL / 34);
items.addChild(homeSprite);
let hearts: Heart[] = [];
/** Critter position in cell units; cell centres are whole numbers. */
const pos = { x: 0, y: 0 };
let target: { x: number; y: number } | null = null;
let won = false;
let time = 0;
let mazeTex: Texture | null = null;

const artX = (cx: number) => cellCenter(cx);
const artY = (cy: number) => cellCenter(cy);

function startLevel() {
  current = pickLevel();
  const [a, b] = SIZES[current];
  // Long side along the long side of the screen.
  const portrait = game.view.height > game.view.width;
  const [cols, rows] = portrait ? [b, a] : [a, b];
  maze = new Maze(cols, rows);
  const start: Cell = { x: 0, y: 0 };
  home = maze.furthest(start);
  const old = mazeTex;
  mazeTex = tex(drawMaze(maze, Math.floor(Math.random() * 1e9)));
  mazeSprite.texture = mazeTex;
  old?.destroy(true);

  homeSprite.position.set(artX(home.x), artY(home.y));
  homeSprite.visible = true;

  // Hearts wait in dead ends off the way home, as treats for exploring.
  for (const h of hearts) h.sprite.destroy();
  const route = new Set(maze.route(start, home).map((c) => maze.index(c.x, c.y)));
  const spots = maze.deadEnds().filter((c) => !route.has(maze.index(c.x, c.y)));
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  // At most three treats, even in big mazes, so collecting them never drags on.
  hearts = spots.slice(0, 3).map((cell) => {
    const s = new Sprite(heartTexture());
    s.anchor.set(0.5);
    s.scale.set(HEART_SCALE());
    s.position.set(artX(cell.x), artY(cell.y));
    items.addChild(s);
    return { cell, sprite: s, taken: false };
  });
  drawHeartSlots();

  trail.removeChildren().forEach((c) => c.destroy());
  pos.x = start.x;
  pos.y = start.y;
  target = null;
  won = false;
  critter.scale.set(1);
  critter.alpha = 1;
  critter.calm();
  placeCritter();
  board.hitArea = new Rectangle(0, 0, mazeSize(maze).w, mazeSize(maze).h);
  nextBtn.visible = false;
  drawLevelDots();
  layout();
  void tween(300, (k) => (board.alpha = k), ease.outQuad, board);
}

function placeCritter() {
  critter.position.set(artX(pos.x), artY(pos.y) - CELL * 0.2);
  critter.zIndex = critter.y;
}

// --- Layout

function layout() {
  const v = game.view;
  bg.clear().rect(v.x, v.y, v.width, v.height).fill(0xbfe6ff);
  bg.rect(v.x, v.y + 120, v.width, v.height).fill(0x9edfa5);
  const { w, h } = mazeSize(maze);
  const top = v.y + 120;
  const s = Math.min((v.width - 40) / w, (v.height - 120 - 24) / h);
  board.scale.set(s);
  board.position.set(v.x + (v.width - w * s) / 2, top + (v.height - 120 - 24 - h * s) / 2 + 4);
  layoutUi();
}

// --- Top bar: hearts found, level dots, critter switch, next button.

const heartBar = new Container();
const dotBar = new Container();
ui.addChild(heartBar, dotBar);
const slotEmpty = tex(drawHeartSlot(false));
const slotFull = tex(drawHeartSlot(true));
const dotDone = tex(drawDot(palette.mint));
const dotNow = tex(drawDot(palette.lemon));
const dotTodo = tex(drawDot(palette.paper));

function drawHeartSlots() {
  heartBar.removeChildren().forEach((c) => c.destroy());
  hearts.forEach((h, i) => {
    const s = new Sprite(h.taken ? slotFull : slotEmpty);
    s.anchor.set(0.5);
    s.scale.set(5);
    s.x = (i - (hearts.length - 1) / 2) * 70;
    heartBar.addChild(s);
  });
}

function drawLevelDots() {
  dotBar.removeChildren().forEach((c) => c.destroy());
  const n = SIZES.length;
  const on = current;
  for (let i = 0; i < n; i++) {
    const s = new Sprite(i === on ? dotNow : i < level ? dotDone : dotTodo);
    s.anchor.set(0.5);
    s.scale.set(i === on ? 4 : 3);
    s.x = (i - (n - 1) / 2) * 26;
    dotBar.addChild(s);
  }
}

const switchBtn = new IconButton(critterTexture(who().look), () => switchCritter(), { size: 96, iconScale: 1.5, color: palette.lemon });
switchBtn.visible = critters.length > 1;
ui.addChild(switchBtn);

const nextBtn = new IconButton(tex(drawArrowIcon()), () => nextLevel(), { size: 150, iconScale: 5, color: palette.lemon });
nextBtn.visible = false;
ui.addChild(nextBtn);

function layoutUi() {
  const v = game.view;
  heartBar.position.set(v.x + v.width / 2, v.y + 44);
  dotBar.position.set(v.x + v.width / 2, v.y + 92);
  switchBtn.position.set(v.x + v.width - 70, v.y + 64);
  nextBtn.position.set(v.x + v.width / 2, v.y + v.height / 2);
}
game.onResize(() => layout());

function switchCritter() {
  if (won) return;
  index = (index + 1) % critters.length;
  save(LAST_KEY, who().id);
  const next = new CritterSprite(who().look, CRITTER_PX);
  actors.addChild(next);
  critter.destroy();
  critter = next;
  placeCritter();
  switchBtn.setTexture(critterTexture(who().look));
  void critter.hop(CELL * 0.4);
  chirp(who().look, who().name);
}

// --- Guiding: the critter walks along the paths towards the finger.

const SPEED = 7; // cells per second
const EPS = 1e-4;

/** Finger position in cell units. */
function toCell(e: FederatedPointerEvent) {
  const p = board.toLocal(e.global);
  const c0 = PAD + (CELL + WALL) / 2;
  return { x: (p.x - c0) / CELL, y: (p.y - c0) / CELL };
}

/**
 * Walk up to `budget` cells towards `t`, staying on the corridors. At a cell
 * centre it takes the open exit that points most towards the finger; between
 * two cells it slides along the corridor, and if the finger is off to the side
 * it heads for the end with an exit that way.
 */
function walk(t: { x: number; y: number }, budget: number): number {
  let moved = 0;
  for (let i = 0; i < 8 && budget - moved > EPS; i++) {
    const cx = Math.round(pos.x);
    const cy = Math.round(pos.y);
    const alignedY = Math.abs(pos.y - cy) < EPS;
    const alignedX = Math.abs(pos.x - cx) < EPS;
    const dx = t.x - pos.x;
    const dy = t.y - pos.y;
    let step = 0;
    if (alignedX && alignedY) {
      pos.x = cx;
      pos.y = cy;
      const len = Math.hypot(dx, dy);
      if (len < 0.05) break;
      let best = -1;
      let bestDot = 0.25;
      for (const d of maze.exits(cx, cy)) {
        const dot = (DX[d] * dx + DY[d] * dy) / len;
        if (dot > bestDot) {
          bestDot = dot;
          best = d;
        }
      }
      if (best < 0) break;
      const along = DX[best] !== 0 ? Math.abs(dx) : Math.abs(dy);
      step = Math.min(budget - moved, along, 1);
      pos.x += DX[best] * step;
      pos.y += DY[best] * step;
    } else {
      // Between two cells, along x (alignedY) or along y.
      const horiz = alignedY;
      const p = horiz ? pos.x : pos.y;
      const along = horiz ? t.x : t.y;
      const side = horiz ? dy : dx;
      const a = Math.floor(p);
      const b = a + 1;
      let goal = Math.max(a, Math.min(b, along));
      if (Math.abs(side) > 0.35 && Math.abs(goal - along) < 0.5) {
        // Finger is off to the side: go to whichever end can turn that way.
        const turn = horiz ? (side < 0 ? 0 : 2) : side < 0 ? 3 : 1;
        const fixed = horiz ? Math.round(pos.y) : Math.round(pos.x);
        const can = (end: number) => (horiz ? maze.isOpen(end, fixed, turn as 0 | 2) : maze.isOpen(fixed, end, turn as 1 | 3));
        const near = p - a < b - p ? a : b;
        const far = near === a ? b : a;
        goal = can(near) ? near : can(far) ? far : goal;
      }
      step = Math.min(budget - moved, Math.abs(goal - p));
      if (step < EPS) break;
      const dir = Math.sign(goal - p);
      if (horiz) pos.x += dir * step;
      else pos.y += dir * step;
      // Snap onto the centre when we arrive, so the next turn can be chosen.
      if (Math.abs((horiz ? pos.x : pos.y) - Math.round(horiz ? pos.x : pos.y)) < EPS) {
        if (horiz) pos.x = Math.round(pos.x);
        else pos.y = Math.round(pos.y);
      }
    }
    moved += step;
  }
  return moved;
}

let fingerId: number | null = null;
const startGuide = (e: FederatedPointerEvent) => {
  if (won || fingerId !== null) return;
  fingerId = e.pointerId;
  target = toCell(e);
  critter.react("happy", 0);
};
bg.eventMode = "static";
board.eventMode = "static";
bg.on("pointerdown", startGuide);
board.on("pointerdown", startGuide);
const stage = app.stage;
stage.eventMode = "static";
stage.hitArea = app.screen;
stage.on("globalpointermove", (e: FederatedPointerEvent) => {
  if (e.pointerId === fingerId && !won) target = toCell(e);
});
const endGuide = (e: FederatedPointerEvent) => {
  if (e.pointerId !== fingerId) return;
  fingerId = null;
  target = null;
  if (!won) critter.calm();
};
stage.on("pointerup", endGuide);
stage.on("pointerupoutside", endGuide);

// --- Trail, hearts, home

const pawTex = tex(drawPaw());
let pawDist = 0;
let pawSide = 1;
function dropPaw() {
  const s = new Sprite(pawTex);
  s.anchor.set(0.5);
  s.position.set(artX(pos.x) + pawSide * 1.5, artY(pos.y) + 2 + -pawSide * 1.5);
  s.alpha = 0.9;
  trail.addChild(s);
  pawSide = -pawSide;
  tone({ freq: pawSide > 0 ? 520 : 600, duration: 0.03, type: "sine", volume: 0.03 });
  void tween(6000, (k) => (s.alpha = 0.9 * (1 - k * k)), ease.linear, s).then(() => s.destroy());
}

function collect(h: Heart) {
  h.taken = true;
  const s = h.sprite;
  sparkleBurst(fx, s.x, s.y, { count: 8, dist: CELL * 0.8, scale: 0.5 });
  [880, 1175].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.08, type: "square", volume: 0.06 }), i * 80));
  critter.react("happy", 700);
  void critter.hop(CELL * 0.35);
  void tween(350, (k) => {
    s.scale.set(HEART_SCALE() * (1 + k));
    s.alpha = 1 - k;
    s.y = artY(h.cell.y) - k * CELL * 0.6;
  }, ease.outQuad, s).then(() => (s.visible = false));
  drawHeartSlots();
  const slot = heartBar.children[hearts.indexOf(h)];
  if (slot) {
    slot.scale.set(7);
    void tween(250, (k) => slot.scale.set(7 - 2 * k), ease.outQuad, slot);
  }
}

async function arrive() {
  won = true;
  target = null;
  fingerId = null;
  const c = critter;
  const look = who().look;
  c.react("happy", 0);
  chirp(look, who().name, { happy: true });
  await c.hop(CELL * 0.5);
  // Into the house.
  const x0 = c.x;
  const y0 = c.y;
  const door = { x: homeSprite.x + 2, y: homeSprite.y + 1 };
  await tween(450, (k) => {
    c.position.set(x0 + (door.x - x0) * k, y0 + (door.y - y0) * k);
    c.scale.set(1 - k * 0.8);
    c.alpha = 1 - k * k;
  }, ease.inQuad, c);
  const hs = homeSprite.scale.x;
  void tween(400, (k) => homeSprite.scale.set(hs * (1 + Math.sin(k * Math.PI) * 0.18)), ease.linear, homeSprite);
  floatHearts(fx, homeSprite.x, homeSprite.y - CELL * 0.8, { count: 5, spread: CELL * 0.6, scale: 0.6, rise: CELL * 2 });
  sparkleBurst(fx, homeSprite.x, homeSprite.y - CELL * 0.4, { count: 12, dist: CELL * 1.5, scale: 0.6 });
  confettiRain(ui, game.view, 50);
  [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.12, type: "square", volume: 0.06 }), i * 110));
  level += 1;
  save(LEVEL_KEY, level);
  drawLevelDots();
  setTimeout(() => {
    nextBtn.visible = true;
    nextBtn.scale.set(0);
    void tween(300, (k) => nextBtn.scale.set(k), ease.outBack, nextBtn);
  }, 900);
}

function nextLevel() {
  if (!won) return;
  tone({ freq: 660, slideTo: 1320, duration: 0.18, type: "square", volume: 0.07 });
  void tween(200, (k) => (board.alpha = 1 - k), ease.inQuad, board).then(startLevel);
}

// --- Start

save(LAST_KEY, who().id);
startLevel();

app.ticker.add((ticker: Ticker) => {
  const dt = Math.min(0.05, ticker.deltaMS / 1000);
  time += dt;
  critter.update(dt);
  if (!won && target) {
    const moved = walk(target, SPEED * dt);
    if (moved > 0) {
      placeCritter();
      pawDist += moved;
      if (pawDist > 0.45) {
        pawDist = 0;
        dropPaw();
      }
    }
    for (const h of hearts) if (!h.taken && Math.hypot(pos.x - h.cell.x, pos.y - h.cell.y) < 0.4) collect(h);
    if (Math.hypot(pos.x - home.x, pos.y - home.y) < 0.3) void arrive();
  }
  // Home bobs gently and twinkles now and then, so it's easy to spot.
  if (!won) {
    homeSprite.y = artY(home.y) + Math.sin(time * 3) * 0.6;
    if (Math.random() < dt * 0.6) sparkleBurst(fx, homeSprite.x + rand(-8, 8), homeSprite.y - rand(4, 14), { count: 1, dist: 3, scale: 0.4 });
  }
  for (const h of hearts) if (!h.taken) h.sprite.scale.set(HEART_SCALE() * (1 + Math.sin(time * 4 + h.cell.x) * 0.07));
});

// Positions on screen for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  const screen = (c: Cell) => {
    const g = board.toGlobal({ x: artX(c.x), y: artY(c.y) });
    return { x: Math.round(g.x), y: Math.round(g.y) };
  };
  (window as unknown as { wayHome: unknown }).wayHome = {
    route: () => maze.route({ x: 0, y: 0 }, home).map(screen),
    hearts: () => hearts.map((h) => ({ ...screen(h.cell), taken: h.taken })),
    get pos() {
      return { ...pos };
    },
    get won() {
      return won;
    },
    get level() {
      return level;
    },
    get size() {
      return { current, cols: maze.cols, rows: maze.rows };
    },
    next: () => nextBtn.visible && nextLevel(),
  };
}
