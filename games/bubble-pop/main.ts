import "@shared/base.css";
import { Circle, Container, Graphics, Sprite, Ticker } from "pixi.js";
import { createGame } from "@shared/app";
import { common, strings } from "@shared/i18n";
import { addBackButton } from "@shared/chrome";
import { artTexture } from "@shared/pixel";
import { heartTexture, pixelBurst, sparkleBurst } from "@shared/effects";
import { pick, rand } from "@shared/random";
import { tone } from "@shared/sound";
import { getHighScore, submitScore } from "@shared/storage";
import { palette } from "@shared/theme";
import { tween } from "@shared/tween";
import { label, messageCard } from "@shared/ui";
import { drawBubble } from "./art";

const GAME_ID = "bubble-pop";

const text = strings({
  en: {
    title: "BUBBLE POP",
    intro: "TAP THE BUBBLES\nBEFORE THEY\nFLOAT AWAY!",
    gameOver: "GAME OVER",
    score: "SCORE",
  },
  sv: {
    title: "BUBBELPOP",
    intro: "TRYCK PÅ\nBUBBLORNA INNAN\nDE FLYGER IVÄG!",
    gameOver: "OJ DÅ!",
    score: "POÄNG",
  },
});
document.title = text.title;
const LIVES = 3;
const PX = 6; // design units per art pixel

const fills = [palette.pink, palette.sky, palette.mint, palette.lemon, palette.lavender, palette.peach];
const skins = fills.map((f) => ({
  normal: artTexture(drawBubble(f)),
  happy: artTexture(drawBubble(f, true)),
  color: f,
}));

const game = await createGame({ width: 1024, height: 768 });
addBackButton();

const { root, app } = game;
const bg = new Graphics();
const field = new Container();
const fx = new Container();
const hud = new Container();
const overlay = new Container();
root.addChild(bg, field, fx, hud, overlay);

// Background: cream with a scattering of pixel sparkles, bled to the screen edges.
game.onResize((v) => {
  bg.clear().rect(v.x, v.y, v.width, v.height).fill(palette.cream);
  for (let i = 0; i < 40; i++) {
    const x = Math.round(rand(v.x, v.x + v.width) / PX) * PX;
    const y = Math.round(rand(v.y, v.y + v.height) / PX) * PX;
    const c = pick([palette.blush, palette.sky, palette.lavender]);
    bg.rect(x, y - PX, PX, PX * 3).rect(x - PX, y, PX * 3, PX).fill(c);
  }
});

// HUD
const scoreText = label("0", { fontSize: 72 });
const heartFull = heartTexture(palette.pink);
const heartLost = heartTexture(0xe6dcec);
const hearts: Sprite[] = Array.from({ length: LIVES }, () => {
  const h = new Sprite(heartFull);
  h.anchor.set(0.5);
  h.scale.set(2.6);
  return h;
});
hearts.forEach((h) => hud.addChild(h));
hud.addChild(scoreText);
game.onResize((v) => {
  scoreText.position.set(v.x + v.width - 120, v.y + 48);
  hearts.forEach((h, i) => h.position.set(v.x + v.width / 2 + (i - 1) * 64, v.y + 50));
});

interface Bubble {
  sprite: Sprite;
  skin: (typeof skins)[number];
  speed: number;
  phase: number;
  baseX: number;
}

let state: "title" | "play" | "over" = "title";
let bubbles: Bubble[] = [];
let score = 0;
let lives = LIVES;
let spawnTimer = 0;
let elapsed = 0;

function setLives(n: number) {
  lives = n;
  hearts.forEach((h, i) => (h.texture = i < lives ? heartFull : heartLost));
}

function spawn() {
  const v = game.view;
  const skin = pick(skins);
  const sprite = new Sprite(skin.normal);
  sprite.anchor.set(0.5);
  const size = pick([2.6, 3, 3.4]); // 40 px art → 104–136 design units
  sprite.scale.set(size);
  sprite.eventMode = "static";
  sprite.cursor = "pointer";
  sprite.hitArea = new Circle(0, 0, 23); // a little larger than the art, for fingers
  const b: Bubble = {
    sprite,
    skin,
    speed: rand(90, 140) + elapsed * 3,
    phase: rand(0, Math.PI * 2),
    baseX: rand(v.x + 80, v.x + v.width - 80),
  };
  sprite.position.set(b.baseX, v.y + v.height + 60);
  sprite.on("pointerdown", () => pop(b));
  field.addChild(sprite);
  bubbles.push(b);
}

function removeBubble(b: Bubble) {
  bubbles = bubbles.filter((o) => o !== b);
}

function pop(b: Bubble) {
  if (state !== "play") return;
  removeBubble(b);
  const s = b.sprite;
  s.eventMode = "none";
  s.texture = b.skin.happy;
  score += 1;
  scoreText.text = String(score);
  tone({ freq: rand(600, 900), slideTo: 1400, duration: 0.1, type: "square", volume: 0.08 });
  pixelBurst(fx, s.x, s.y, { colors: [b.skin.color, 0xffffff, palette.ink], count: 12, dist: 110, scale: 7 });
  sparkleBurst(fx, s.x, s.y, { count: 4, dist: 80, scale: 3 });
  const start = s.scale.x;
  void tween(180, (t) => {
    s.scale.set(start * (1 + t * 0.4));
    s.alpha = 1 - t;
  }).then(() => s.destroy());
}

function miss(b: Bubble) {
  removeBubble(b);
  b.sprite.destroy();
  setLives(lives - 1);
  tone({ freq: 300, slideTo: 120, duration: 0.25, type: "triangle", volume: 0.15 });
  if (lives <= 0) gameOver();
}

function clearField() {
  for (const b of bubbles) b.sprite.destroy();
  bubbles = [];
}

function startGame() {
  overlay.removeChildren().forEach((c) => c.destroy({ children: true }));
  clearField();
  score = 0;
  elapsed = 0;
  spawnTimer = 0;
  scoreText.text = "0";
  setLives(LIVES);
  state = "play";
}

function gameOver() {
  state = "over";
  const best = getHighScore(GAME_ID);
  const record = submitScore(GAME_ID, score);
  showCard(
    record ? common.newBest : text.gameOver,
    `${text.score} ${score}\n\n${common.best} ${Math.max(best, score)}`,
    common.again,
  );
}

function showCard(title: string, body: string, action: string) {
  overlay.removeChildren().forEach((c) => c.destroy({ children: true }));
  const card = messageCard({ title, body, actions: [{ label: action, onTap: startGame }] });
  card.position.set(game.width / 2, game.height / 2);
  overlay.addChild(card);
}

app.ticker.add((ticker: Ticker) => {
  const dt = ticker.deltaMS / 1000;
  if (state === "play") {
    elapsed += dt;
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawn();
      spawnTimer = Math.max(0.35, 1.1 - elapsed * 0.015);
    }
  }
  const top = game.view.y - 80;
  for (const b of [...bubbles]) {
    b.phase += dt * 2;
    b.sprite.y -= b.speed * dt;
    b.sprite.x = b.baseX + Math.sin(b.phase) * 24;
    if (b.sprite.y < top) {
      if (state === "play") miss(b);
      else {
        removeBubble(b);
        b.sprite.destroy();
      }
    }
  }
});

setLives(LIVES);
showCard(text.title, text.intro, common.play);
