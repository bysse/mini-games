import "@shared/base.css";
import { Container, Graphics, Rectangle, Sprite } from "pixi.js";
import { createGame } from "@shared/app";
import { common, strings } from "@shared/i18n";
import { addBackButton } from "@shared/chrome";
import { critterTexture } from "@shared/critter-sprite";
import { heartTexture, pixelBurst } from "@shared/effects";
import { pick, shuffle } from "@shared/random";
import { tone } from "@shared/sound";
import { artTexture } from "@shared/pixel";
import { getHighScore, load, save, submitScore } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton, label, messageCard, panel, toast } from "@shared/ui";
import { critters, drawBoardIcon, type Critter } from "./art";

const GAME_ID = "critter-match";
/** Card art size in design units; cards are scaled down to fit bigger boards. */
const CARD = 150;
/** Board sizes, picked on the title screen. Columns × rows in landscape; swapped in portrait. */
const SIZES = [
  { pairs: 8, cols: 4, rows: 4 },
  { pairs: 12, cols: 6, rows: 4 },
  { pairs: 18, cols: 6, rows: 6 },
] as const;
type Size = (typeof SIZES)[number];
const SIZE_KEY = `${GAME_ID}:size`;
const savedPairs = load<number>(SIZE_KEY, 8);
let size: Size = SIZES.find((s) => s.pairs === savedPairs) ?? SIZES[0];
/** Best moves are kept per size; 8 pairs keeps the original key (and the overview badge). */
const scoreId = (s: Size) => (s.pairs === 8 ? GAME_ID : `${GAME_ID}-${s.pairs}`);
const FLIP_MS = 110;
const MISMATCH_MS = 750;

const text = strings({
  en: {
    title: "CRITTER\nMATCH",
    intro: "FIND ALL THE\nMATCHING PAIRS!",
    onePlayer: "1 PLAYER",
    twoPlayers: "2 PLAYERS",
    moves: "MOVES",
    allFound: "ALL PAIRS FOUND",
    yay: "YAY!",
    tie: "TIE!",
    players: ["PINK", "BLUE"],
    turn: (name: string) => `${name}'S TURN`,
    starts: (name: string) => `${name} STARTS!`,
    wins: (name: string) => `${name} WINS!`,
    pairs: (n: number) => `${n} ${n === 1 ? "PAIR" : "PAIRS"}`,
  },
  sv: {
    title: "DJUR-\nMEMORY",
    intro: "HITTA ALLA\nDJURPAREN!",
    onePlayer: "1 SPELARE",
    twoPlayers: "2 SPELARE",
    moves: "DRAG",
    allFound: "ALLA PAR HITTADE",
    yay: "HURRA!",
    tie: "OAVGJORT!",
    players: ["ROSA", "BLÅ"],
    turn: (name: string) => `${name}S TUR`,
    starts: (name: string) => `${name} BÖRJAR!`,
    wins: (name: string) => `${name} VANN!`,
    pairs: (n: number) => `${n} PAR`,
  },
});
document.title = text.title.replace("\n", " ").replace("- ", "");

/** Pass-and-play players, named by colour so kids can tell them apart without reading much. */
const PLAYERS = [
  { name: text.players[0], color: palette.pink },
  { name: text.players[1], color: palette.sky },
] as const;

const game = await createGame({ width: 1024, height: 768 });
addBackButton();

const { root } = game;
const bg = new Graphics();
const board = new Container();
const fx = new Container();
const hud = new Container();
const overlay = new Container();
root.addChild(bg, board, fx, hud, overlay);

// Background: cream with soft pixel polka dots, bled to the screen edges.
game.onResize((v) => {
  bg.clear().rect(v.x, v.y, v.width, v.height).fill(palette.cream);
  const step = 64;
  for (let y = Math.floor(v.y / step) * step; y < v.y + v.height; y += step) {
    for (let x = Math.floor(v.x / step) * step; x < v.x + v.width; x += step) {
      const off = (y / step) % 2 === 0 ? 0 : step / 2;
      bg.rect(x + off, y, 6, 6);
    }
  }
  bg.fill(palette.blush);
});

// --- HUD: moves counter (1P) or both players' pair counts (2P).

const movesText = label(`${text.moves} 0`, { fontSize: 48 });

class PlayerBadge {
  readonly view = new Container();
  private readonly text: ReturnType<typeof label>;

  constructor(readonly player: (typeof PLAYERS)[number]) {
    this.text = label("", { fontSize: 48 });
    this.view.addChild(panel(200, 64, player.color), this.text);
    this.set(0, false);
  }

  set(pairs: number, active: boolean) {
    this.text.text = `${this.player.name}  ${pairs}`;
    this.view.alpha = active ? 1 : 0.6;
    this.view.scale.set(active ? 1 : 0.85);
  }
}

const badges = PLAYERS.map((p) => new PlayerBadge(p));
hud.addChild(movesText, ...badges.map((b) => b.view));
game.onResize((v) => {
  movesText.position.set(v.x + v.width - 150, v.y + 44);
  // Badges sit either side of the board's top centre, clear of the back button.
  badges[0].view.position.set(game.width / 2 - 130, v.y + 48);
  badges[1].view.position.set(game.width / 2 + 130, v.y + 48);
});

// --- Cards

class Card {
  readonly view = new Container();
  private readonly back = new Container();
  private readonly front = new Container();
  faceUp = false;
  matched = false;

  /** The card's look, scaled to the board's card size; `view` itself flips and pops. */
  private readonly body = new Container();

  constructor(readonly critter: Critter, onTap: (card: Card) => void) {
    const heart = new Sprite(heartTexture(palette.paper));
    heart.anchor.set(0.5);
    heart.scale.set(3.6);
    const face = new Sprite(critterTexture(critter.look));
    face.anchor.set(0.5);
    face.scale.set(2.6); // 48 px art → 125 design units
    this.back.addChild(panel(CARD, CARD, palette.pink), heart);
    this.front.addChild(panel(CARD, CARD, palette[critter.bg]), face);
    this.front.visible = false;
    this.body.addChild(this.back, this.front);
    this.view.addChild(this.body);
    this.view.eventMode = "static";
    this.view.cursor = "pointer";
    this.view.on("pointerdown", () => onTap(this));
    this.resize(CARD);
  }

  /** Draw the card `px` design units wide. */
  resize(px: number) {
    const k = px / CARD;
    this.body.scale.set(k);
    this.view.hitArea = new Rectangle((-CARD / 2) * k, (-CARD / 2) * k, (CARD + 6) * k, (CARD + 6) * k);
  }

  async flip(up: boolean): Promise<void> {
    this.faceUp = up;
    await tween(FLIP_MS, (t) => (this.view.scale.x = 1 - t), ease.inQuad, this.view);
    this.front.visible = up;
    this.back.visible = !up;
    await tween(FLIP_MS, (t) => (this.view.scale.x = t), ease.outQuad, this.view);
  }

  /** Frame the card in the colour of the player who found the pair. */
  claim(player: (typeof PLAYERS)[number]) {
    const inset = 6; // inside the panel's ink outline
    const frame = new Graphics()
      .rect(-CARD / 2 + inset, -CARD / 2 + inset, CARD - inset * 2, CARD - inset * 2)
      .stroke({ width: 10, color: player.color, alignment: 1 });
    this.front.addChild(frame);
  }

  /** Happy hop when matched. */
  async cheer(): Promise<void> {
    const y = this.view.y;
    const h = 24 * this.body.scale.y;
    await tween(300, (t) => (this.view.y = y - Math.sin(t * Math.PI) * h), ease.linear, this.view);
    this.view.y = y;
  }
}

// --- Game state

let state: "title" | "play" | "won" = "title";
let players: 1 | 2 = 1;
let cards: Card[] = [];
let first: Card | null = null;
let busy = false;
let moves = 0;
let turn = 0; // index into PLAYERS
const pairs = [0, 0];

function updateHud() {
  movesText.text = `${text.moves} ${moves}`;
  movesText.visible = players === 1;
  badges.forEach((b, i) => {
    b.view.visible = players === 2;
    b.set(pairs[i], i === turn);
  });
}

/** Lay the cards out as big as fits the visible screen, below the HUD. */
function layout() {
  if (!cards.length) return;
  const v = game.view;
  const portrait = v.height > v.width;
  const cols = portrait ? size.rows : size.cols;
  const rows = portrait ? size.cols : size.rows;
  const top = v.y + 96; // clear of the moves counter and player badges
  const availW = v.width - 32;
  const availH = v.y + v.height - 16 - top;
  // Cards with a gap of 12% of a card between them.
  const card = Math.min(CARD, availW / (cols + (cols - 1) * 0.12), availH / (rows + (rows - 1) * 0.12));
  const gap = card * 0.12;
  const x0 = v.x + (v.width - (cols * card + (cols - 1) * gap)) / 2 + card / 2;
  const y0 = top + (availH - (rows * card + (rows - 1) * gap)) / 2 + card / 2;
  cards.forEach((c, i) => {
    c.resize(card);
    c.view.position.set(x0 + (i % cols) * (card + gap), y0 + Math.floor(i / cols) * (card + gap));
  });
}
game.onResize(() => layout());

function deal() {
  board.removeChildren().forEach((c) => c.destroy({ children: true }));
  const set = critters.slice(0, size.pairs);
  const deck = shuffle([...set, ...set]);
  cards = deck.map((c) => new Card(c, onTap));
  layout();
  cards.forEach((card, i) => {
    card.view.scale.set(0);
    board.addChild(card.view);
    setTimeout(() => {
      if (card.view.destroyed) return;
      void tween(220, (t) => card.view.scale.set(t), ease.outBack, card.view);
      tone({ freq: 300 + i * 25, duration: 0.05, type: "square", volume: 0.04 });
    }, i * (size.pairs > 8 ? 20 : 40));
  });
}

async function onTap(card: Card) {
  if (state !== "play" || busy || card.faceUp || card.matched) return;
  tone({ freq: 520, duration: 0.06, type: "square", volume: 0.06 });

  if (!first) {
    first = card;
    await card.flip(true);
    return;
  }

  const a = first;
  first = null;
  busy = true;
  moves += 1;
  updateHud();
  await card.flip(true);

  if (a.critter === card.critter) {
    // Match: the current player scores and keeps the turn.
    a.matched = card.matched = true;
    pairs[turn] += 1;
    if (players === 2) {
      a.claim(PLAYERS[turn]);
      card.claim(PLAYERS[turn]);
    }
    updateHud();
    tone({ freq: 660, slideTo: 990, duration: 0.15, type: "square", volume: 0.07 });
    sparkle(a.view.x, a.view.y, palette[a.critter.bg]);
    sparkle(card.view.x, card.view.y, palette[card.critter.bg]);
    busy = false;
    await Promise.all([a.cheer(), card.cheer()]);
    if (cards.every((c) => c.matched)) win();
  } else {
    tone({ freq: 260, slideTo: 180, duration: 0.18, type: "triangle", volume: 0.12 });
    await new Promise((r) => setTimeout(r, MISMATCH_MS));
    await Promise.all([a.flip(false), card.flip(false)]);
    if (players === 2) {
      turn = 1 - turn;
      updateHud();
      tone({ freq: turn === 0 ? 440 : 550, duration: 0.08, type: "square", volume: 0.05 });
      void toast(fx, text.turn(PLAYERS[turn].name), game.width / 2, game.height / 2 + 24, {
        color: PLAYERS[turn].color,
        ms: 450,
      });
    }
    busy = false;
  }
}

/** Little pixel sparkles around a matched card. */
function sparkle(x: number, y: number, color: number) {
  pixelBurst(fx, x, y, { colors: [color, palette.paper], count: 12, dist: 120 });
}

function win() {
  state = "won";
  [784, 988, 1175, 1568].forEach((f, i) =>
    setTimeout(() => tone({ freq: f, duration: 0.14, type: "square", volume: 0.07 }), i * 110),
  );

  let title: string;
  let body: string;
  if (players === 1) {
    const prev = getHighScore(scoreId(size));
    const record = submitScore(scoreId(size), moves, { lowerIsBetter: true });
    title = record ? common.newBest : text.yay;
    body = `${text.allFound}\n${text.moves} ${moves}\n${common.best} ${record ? moves : prev}`;
  } else {
    const [p1, p2] = pairs;
    title = p1 === p2 ? text.tie : text.wins(PLAYERS[p1 > p2 ? 0 : 1].name);
    body = `${PLAYERS[0].name}  ${text.pairs(p1)}\n${PLAYERS[1].name}  ${text.pairs(p2)}`;
  }

  setTimeout(() => {
    for (let i = 0; i < 6; i++) {
      const c = pick(cards);
      sparkle(c.view.x, c.view.y, palette[pick(critters).bg]);
    }
    showCard(title, body, [
      { label: common.again, onTap: () => startGame(players) },
      { label: common.menu, onTap: showTitle, color: palette.lemon },
    ]);
  }, 500);
}

function startGame(n: 1 | 2) {
  overlay.removeChildren().forEach((c) => c.destroy({ children: true }));
  sizePicker.visible = false;
  players = n;
  first = null;
  busy = false;
  moves = 0;
  turn = 0;
  pairs.fill(0);
  updateHud();
  deal();
  state = "play";
  if (players === 2) void toast(fx, text.starts(PLAYERS[0].name), game.width / 2, game.height / 2 + 24, { color: PLAYERS[0].color });
}

function showCard(title: string, body: string, actions: Parameters<typeof messageCard>[0]["actions"]) {
  overlay.removeChildren().forEach((c) => c.destroy({ children: true }));
  sizePicker.visible = false;
  const card = messageCard({ title, body, actions, height: 460 });
  card.position.set(game.width / 2, game.height / 2);
  overlay.addChild(card);
}

/** Title screen: a few critters peeking out behind the mode picker. */
function showTitle() {
  state = "title";
  board.removeChildren().forEach((c) => c.destroy({ children: true }));
  cards = [];
  players = 1;
  updateHud();
  movesText.visible = false;
  const peek = critters.slice(0, 4).map((c, i) => {
    const s = new Sprite(critterTexture(c.look));
    s.anchor.set(0.5);
    s.scale.set(3.6);
    s.position.set(game.width / 2 - 270 + i * 180, game.height / 2 - 200);
    board.addChild(s);
    return s;
  });
  void tween(
    400,
    (t) => peek.forEach((s, i) => (s.y = game.height / 2 - 200 - t * (50 + (i % 2) * 20))),
    ease.outBack,
    peek[0],
  );
  showCard(text.title, text.intro, [
    { label: text.onePlayer, onTap: () => startGame(1) },
    { label: text.twoPlayers, onTap: () => startGame(2), color: palette.sky },
  ]);
  sizePicker.visible = true;
}

// --- Board size picker: little boards under the title card, the chosen one lit.

const sizePicker = new Container();
const sizeButtons = SIZES.map((s, i) => {
  const b = new IconButton(artTexture(drawBoardIcon(s.cols, s.rows)), () => pickSize(s), { size: 112, iconScale: s.rows > 4 ? 2.4 : 3 });
  b.x = (i - 1) * 140;
  sizePicker.addChild(b);
  return b;
});
function pickSize(s: Size) {
  if (s !== size) tone({ freq: 440 + s.pairs * 20, duration: 0.06, type: "square", volume: 0.06 });
  size = s;
  save(SIZE_KEY, s.pairs);
  sizeButtons.forEach((b, i) => b.setSelected(SIZES[i] === s));
}
pickSize(size);
overlay.parent!.addChild(sizePicker);
game.onResize((v) => sizePicker.position.set(game.width / 2, Math.min(v.y + v.height - 76, game.height / 2 + 300)));

showTitle();

// Expose a little state for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  (window as unknown as { match: unknown }).match = {
    get state() {
      return { state, pairs: size.pairs, moves, matched: cards.filter((c) => c.matched).length };
    },
    /** Each card's critter and screen position. */
    cards: () =>
      cards.map((c) => {
        const g = c.view.getGlobalPosition();
        return { name: c.critter.name, x: Math.round(g.x), y: Math.round(g.y), matched: c.matched };
      }),
    start: (pairs: number, players: 1 | 2 = 1) => {
      pickSize(SIZES.find((s) => s.pairs === pairs) ?? SIZES[0]);
      startGame(players);
    },
  };
}
