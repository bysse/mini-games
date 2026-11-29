import "@shared/base.css";
import { Container, Graphics, Sprite, type Texture, Ticker } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection } from "@shared/collection";
import { type CritterLook, randomLook, randomName } from "@shared/critter";
import { CritterSprite } from "@shared/critter-sprite";
import { confettiRain, floatHearts, sparkleBurst } from "@shared/effects";
import { strings } from "@shared/i18n";
import { critterParam } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import { pick, shuffle } from "@shared/random";
import { tone } from "@shared/sound";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton } from "@shared/ui";
import { babble, chirp } from "@shared/voice";
import { drawThought, THOUGHT_CENTER } from "../doll-house/art";
import { byId, drawJar, drawPlate, type Food, type Ingredient, INGREDIENTS } from "./art";

const GAME_ID = "critter-cafe";

const text = strings({
  en: { title: "Critter Café" },
  sv: { title: "Djurkaféet" },
});
document.title = text.title;

const game = await createGame({ width: 1024, height: 768 });
addBackButton();
const { root, app } = game;

// --- Layers: wall, the customer (behind the counter), counter, food, bubble, shelf, effects.
const wall = new Graphics();
const customerLayer = new Container();
const counter = new Graphics();
const foodLayer = new Container();
const bubbleLayer = new Container();
const shelf = new Container();
const fx = new Container();
root.addChild(wall, customerLayer, counter, foodLayer, bubbleLayer, shelf, fx);

const tex = (art: Parameters<typeof artTexture>[0]) => artTexture(art);
const ingredientTex = new Map<string, Texture>(INGREDIENTS.map((i) => [i.id, tex(i.draw())]));

/** Design units per food art pixel on the plate. */
const P = 4.2;
const CRITTER_PX = 5;

// --- Customers: the player's critters, shuffled; one sent from the Doll House comes first.

interface Customer {
  name: string;
  look: CritterLook;
}
const owned = getCollection().filter((c) => c && c.look);
const sentId = critterParam();
let queue: Customer[] = [];
function nextCustomer(): Customer {
  if (!queue.length) {
    queue = owned.length
      ? shuffle([...owned]).map((c) => ({ name: c.name, look: c.look }))
      : Array.from({ length: 6 }, () => ({ name: randomName(), look: randomLook() }));
  }
  return queue.shift()!;
}
const sent = owned.find((c) => c.id === sentId);
if (sent) queue = [{ name: sent.name, look: sent.look }];

// --- Orders

const SERVED_KEY = `${GAME_ID}:served`;
let served = Math.max(0, load<number>(SERVED_KEY, 0) | 0);
const COINS_FULL = 10;
let coins = served % COINS_FULL;
let lastFood: Food | null = null;

const ofFood = (food: Food, role: Ingredient["role"]) => INGREDIENTS.filter((i) => i.food === food && i.role === role).map((i) => i.id);

/** Pick `k` items, never the same one twice in a row. */
function noRepeats(items: string[], k: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < k; i++) out.push(pick(items.filter((x) => x !== out[out.length - 1])));
  return out;
}

function makeOrder(): { food: Food; layers: string[] } {
  const food = pick((["sandwich", "cake", "icecream"] as Food[]).filter((f) => f !== lastFood));
  lastFood = food;
  // Starts with one filling, one more every three orders, up to four.
  const k = Math.min(food === "icecream" ? 3 : 4, 1 + Math.floor(served / 3));
  const base = pick(ofFood(food, "base"));
  const top = pick(ofFood(food, "top"));
  const middles = ofFood(food, "middle");
  let fill: string[];
  if (food === "sandwich") fill = shuffle([...middles]).slice(0, k);
  else if (food === "cake") fill = noRepeats([...middles, ...ofFood("cake", "base")], k);
  else fill = noRepeats(middles, k);
  // A cake filling right on top of an identical sponge would look like one layer.
  if (food === "cake" && fill[0] === base) fill[0] = pick(middles);
  return { food, layers: [base, ...fill, top] };
}

// --- Scene layout

let counterTop = 520;
let plateX = 640;
let critterX = 250;
let jarX = 930;

function drawScene() {
  const v = game.view;
  // On a tall (portrait) screen the counter moves up so the scene isn't all wall.
  counterTop = v.y + v.height - Math.max(250, v.height * 0.36);
  plateX = v.x + v.width * 0.64;
  critterX = v.x + v.width * 0.24;
  jarX = v.x + v.width - 90;

  wall.clear();
  wall.rect(v.x, v.y, v.width, v.height).fill(0xffeedd);
  for (let x = Math.floor(v.x / 64) * 64; x < v.x + v.width; x += 64) wall.rect(x, v.y, 24, counterTop - v.y).fill(0xffe2cc);
  // Bunting along the top.
  for (let x = Math.floor(v.x / 80) * 80, i = 0; x < v.x + v.width; x += 80, i++) {
    wall.poly([x, v.y + 6, x + 64, v.y + 6, x + 32, v.y + 50]).fill([palette.pink, palette.lemon, palette.mint, palette.sky, palette.lavender][i % 5]);
  }
  wall.rect(v.x, v.y, v.width, 8).fill(palette.ink);

  counter.clear();
  counter.rect(v.x, counterTop, v.width, 28).fill(0xd9a873);
  counter.rect(v.x, counterTop, v.width, 6).fill(0xe8c49a);
  counter.rect(v.x, counterTop + 28, v.width, 6).fill(palette.ink);
  counter.rect(v.x, counterTop + 34, v.width, v.y + v.height - counterTop - 34).fill(palette.pink);
  for (let x = Math.floor(v.x / 48) * 48; x < v.x + v.width; x += 48) counter.rect(x, counterTop + 34, 20, v.y + v.height - counterTop - 34).fill(0xff9fc4);

  plate.position.set(plateX, counterTop + 10);
  jar.position.set(jarX, counterTop + 8);
  if (customer) customer.sprite.position.set(critterX, standY());
  layoutStack();
  layoutBubble();
  layoutShelf();
}

const standY = () => counterTop - 70;

// --- Plate, stack and jar

const plate = new Container();
const plateSprite = new Sprite(tex(drawPlate()));
plateSprite.anchor.set(0.5, 0.5);
plateSprite.scale.set(P);
const stackBox = new Container();
plate.addChild(plateSprite, stackBox);
foodLayer.addChild(plate);
let stack: Sprite[] = [];
let stackRise = 0;

const jar = new Sprite(tex(drawJar(coins / COINS_FULL)));
jar.anchor.set(0.5, 1);
jar.scale.set(4);
foodLayer.addChild(jar);

function layoutStack() {
  stackBox.position.set(0, -2 * P);
}

/** Where the next layer's bottom goes, in plate coordinates. */
const stackTopY = () => -stackRise * P;

// --- Customer and the order bubble

interface Visit {
  who: Customer;
  sprite: CritterSprite;
  food: Food;
  layers: string[];
}
let customer: Visit | null = null;
let busy = true;
let idle = 0;

const bubble = new Container();
const cloud = new Sprite(tex(drawThought()));
cloud.anchor.set(0, 1);
const preview = new Container();
bubble.addChild(cloud, preview);
const BUBBLE_SCALE = 8;
bubble.scale.set(0);
bubbleLayer.addChild(bubble);
let previewSprites: Sprite[] = [];

function layoutBubble() {
  bubble.position.set(critterX + 40, standY() - 70);
}

function buildPreview(layers: string[]) {
  preview.removeChildren().forEach((c) => c.destroy());
  previewSprites = [];
  let y = 0;
  for (const id of layers) {
    const s = new Sprite(ingredientTex.get(id)!);
    s.anchor.set(0.5, 1);
    s.y = y + (byId(id).sink ?? 0);
    preview.addChild(s);
    previewSprites.push(s);
    y -= byId(id).rise;
  }
  // Layers stack in drawing order, bottom first, so later (higher) ones cover lower ones.
  const top = Math.min(...previewSprites.map((s) => s.y - s.texture.height));
  const height = -top;
  const k = Math.min(0.55, 20 / height, 24 / 44);
  preview.scale.set(k);
  // Centre the stack in the cloud (in cloud art pixels).
  preview.position.set(THOUGHT_CENTER[0], THOUGHT_CENTER[1] - 28 + (height * k) / 2);
}

async function welcome() {
  busy = true;
  const who = nextCustomer();
  const order = makeOrder();
  const sprite = new CritterSprite(who.look, CRITTER_PX);
  customerLayer.addChild(sprite);
  customer = { who, sprite, ...order };
  const v = game.view;
  const x0 = v.x - 150;
  sprite.position.set(x0, standY());
  // Hop hop hop to the counter.
  void tween(900, (k) => (sprite.x = x0 + (critterX - x0) * k), ease.outQuad, sprite);
  for (let i = 0; i < 3; i++) await sprite.hop(26);
  chirp(who.look, who.name);
  buildPreview(order.layers);
  layoutBubble();
  void tween(320, (k) => bubble.scale.set(BUBBLE_SCALE * ease.outBack(k)), ease.linear, bubble);
  tone({ freq: 660, slideTo: 990, duration: 0.12, type: "sine", volume: 0.07 });
  showShelf(order.food);
  busy = false;
  idle = 0;
}

// --- Shelf: the current food's ingredients as big picture buttons.

let shelfButtons: { id: string; btn: IconButton }[] = [];
const BTN = 112;

function showShelf(food: Food) {
  shelf.removeChildren().forEach((c) => c.destroy({ children: true }));
  const items = INGREDIENTS.filter((i) => i.food === food);
  shelfButtons = items.map((i) => {
    const t = ingredientTex.get(i.id)!;
    const btn = new IconButton(t, () => addLayer(i.id, btn), { size: BTN, iconScale: Math.min(3.6, 98 / Math.max(t.width, t.height * 1.3)), color: 0xdff1ff });
    shelf.addChild(btn);
    return { id: i.id, btn };
  });
  layoutShelf();
  shelfButtons.forEach(({ btn }, i) => {
    btn.scale.set(0);
    setTimeout(() => void tween(220, (k) => btn.scale.set(ease.outBack(k)), ease.linear, btn), i * 40);
  });
}

function layoutShelf() {
  const v = game.view;
  const n = shelfButtons.length;
  const gap = Math.min(BTN + 14, (v.width - 40) / Math.max(1, n));
  const y = counterTop + 34 + (v.y + v.height - counterTop - 34) / 2;
  shelfButtons.forEach(({ btn }, i) => btn.position.set(v.x + v.width / 2 + (i - (n - 1) / 2) * gap, y));
}

// --- Building

function addLayer(id: string, btn: IconButton) {
  if (busy || !customer) return;
  const want = customer.layers[stack.length];
  const right = id === want;
  busy = true;
  const s = new Sprite(ingredientTex.get(id)!);
  s.anchor.set(0.5, 1);
  s.scale.set(P);
  // Fly from the button to the top of the stack.
  const from = stackBox.toLocal(btn.getGlobalPosition());
  const to = { x: 0, y: stackTopY() + (byId(id).sink ?? 0) * P };
  s.position.set(from.x, from.y);
  stackBox.addChild(s);
  tone({ freq: 500, slideTo: 800, duration: 0.08, type: "square", volume: 0.05 });
  void tween(
    300,
    (k) => s.position.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 120),
    ease.linear,
    s,
  ).then(() => (right ? place(s, id) : reject(s)));
}

function place(s: Sprite, id: string) {
  stack.push(s);
  stackRise += byId(id).rise;
  idle = 0;
  tone({ freq: 220, slideTo: 160, duration: 0.07, type: "sine", volume: 0.14 });
  // A little squash as it lands.
  void tween(180, (k) => s.scale.set(P * (1 + Math.sin(k * Math.PI) * 0.12), P * (1 - Math.sin(k * Math.PI) * 0.12)), ease.linear, s).then(() =>
    s.scale.set(P),
  );
  const g = s.getGlobalPosition();
  const at = fx.toLocal(g);
  sparkleBurst(fx, at.x, at.y - 10, { count: 4, dist: 40, scale: 2 });
  const done = previewSprites[stack.length - 1];
  if (done) {
    done.scale.set(1);
    sparkleBurst(fx, ...xy(fx.toLocal(done.getGlobalPosition())), { count: 3, dist: 20, scale: 1.6 });
  }
  if (customer && stack.length === customer.layers.length) void serve();
  else busy = false;
}

const xy = (p: { x: number; y: number }): [number, number] => [p.x, p.y];

function reject(s: Sprite) {
  // Wobble on top, the critter looks puzzled, and it slides back off. No penalty.
  customer?.sprite.react("surprised", 700);
  [440, 330].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.1, type: "triangle", volume: 0.07 }), i * 120));
  const x0 = s.x;
  const y0 = s.y;
  void tween(420, (k) => (s.rotation = Math.sin(k * Math.PI * 4) * 0.12 * (1 - k)), ease.linear, s)
    .then(() =>
      tween(
        380,
        (k) => {
          s.position.set(x0 + k * 160, y0 + k * k * 120);
          s.rotation = k * 0.8;
          s.alpha = 1 - k;
        },
        ease.inQuad,
        s,
      ),
    )
    .then(() => {
      s.destroy();
      busy = false;
    });
}

async function serve() {
  busy = true;
  const c = customer!;
  [523, 659, 784].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.1, type: "square", volume: 0.06 }), i * 90));
  await wait(350);
  void tween(220, (k) => bubble.scale.set(BUBBLE_SCALE * (1 - k)), ease.inQuad, bubble);
  // Slide the plate over to the customer.
  const px = plate.x;
  const tx = critterX + 120;
  await tween(450, (k) => (plate.x = px + (tx - px) * k), ease.outQuad, plate);
  // Nom nom: three bites, the stack shrinks away.
  for (let i = 0; i < 3; i++) {
    c.sprite.react("munch", 300);
    tone({ freq: 300 + i * 60, duration: 0.06, type: "square", volume: 0.06 });
    stackBox.scale.set(1 - (i + 1) * 0.3);
    sparkleBurst(fx, tx + 20, counterTop - 40, { count: 3, dist: 30, colors: [palette.peach, palette.lemon], scale: 2 });
    await wait(260);
  }
  stackBox.scale.set(1);
  stackBox.removeChildren().forEach((s) => s.destroy());
  stack = [];
  stackRise = 0;
  c.sprite.react("happy", 1400);
  void c.sprite.hop(40);
  chirp(c.who.look, c.who.name, { happy: true });
  floatHearts(fx, critterX, standY() - 100, { count: 6, spread: 50, scale: 3 });
  served += 1;
  save(SERVED_KEY, served);
  await dropCoin();
  // Plate back, customer waves off to the right.
  void tween(400, (k) => (plate.x = tx + (plateX - tx) * k), ease.outQuad, plate);
  await wait(500);
  const v = game.view;
  const x0 = c.sprite.x;
  const x1 = v.x + v.width + 150;
  void tween(1000, (k) => (c.sprite.x = x0 + (x1 - x0) * k), ease.inQuad, c.sprite);
  for (let i = 0; i < 3; i++) await c.sprite.hop(22);
  c.sprite.destroy();
  customer = null;
  await wait(250);
  void welcome();
}

async function dropCoin() {
  const coin = new Graphics().circle(0, 0, 14).fill(0xffcf3f).circle(0, 0, 14).stroke({ color: palette.ink, width: 4 }).rect(-3, -7, 6, 14).fill(0xffe68a);
  const x0 = critterX + 60;
  const y0 = standY() - 60;
  coin.position.set(x0, y0);
  fx.addChild(coin);
  tone({ freq: 1320, duration: 0.06, type: "square", volume: 0.05 });
  const tx = jarX;
  const ty = counterTop - 80;
  await tween(550, (k) => coin.position.set(x0 + (tx - x0) * k, y0 + (ty - y0) * k - Math.sin(k * Math.PI) * 160), ease.linear, coin);
  coin.destroy();
  coins += 1;
  tone({ freq: 1568, duration: 0.08, type: "square", volume: 0.05 });
  jar.texture = tex(drawJar(coins / COINS_FULL));
  const s = jar.scale.x;
  void tween(250, (k) => jar.scale.set(s * (1 + Math.sin(k * Math.PI) * 0.15)), ease.linear, jar);
  if (coins >= COINS_FULL) {
    confettiRain(fx, game.view, 60);
    [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.14, type: "square", volume: 0.06 }), i * 110));
    await wait(900);
    coins = 0;
    jar.texture = tex(drawJar(0));
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// --- Start

game.onResize(drawScene);
void welcome();

let time = 0;
app.ticker.add((ticker: Ticker) => {
  const dt = ticker.deltaMS / 1000;
  time += dt;
  customer?.sprite.update(dt);
  // The next layer in the bubble pulses.
  const next = previewSprites[stack.length];
  previewSprites.forEach((s) => s !== next && s.scale.x !== 1 && s.scale.set(1));
  if (next && !busy) next.scale.set(1 + Math.max(0, Math.sin(time * 6)) * 0.18);
  // Stuck for a while: the right shelf button wiggles.
  if (!busy && customer) {
    idle += dt;
    if (idle > 6) {
      idle = 3.5;
      const want = customer.layers[stack.length];
      const b = shelfButtons.find((s) => s.id === want)?.btn;
      if (b) {
        void tween(500, (k) => (b.rotation = Math.sin(k * Math.PI * 4) * 0.12 * (1 - k)), ease.linear, b);
        babble(customer.who.look, 1);
      }
    }
  }
});

// Positions on screen for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  const screen = (c: Container) => {
    const g = c.getGlobalPosition();
    return { x: Math.round(g.x), y: Math.round(g.y) };
  };
  (window as unknown as { cafe: unknown }).cafe = {
    get order() {
      return customer ? { food: customer.food, layers: customer.layers, built: stack.length } : null;
    },
    get busy() {
      return busy;
    },
    get served() {
      return served;
    },
    button: (id: string) => {
      const b = shelfButtons.find((s) => s.id === id);
      return b ? screen(b.btn) : null;
    },
  };
}
