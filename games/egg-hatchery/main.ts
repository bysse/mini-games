import "@shared/base.css";
import { Container, Graphics, Rectangle, Sprite, Texture, Ticker } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { addCritter, getCollection, type OwnedCritter } from "@shared/collection";
import { houseFullCard, isHouseFull } from "@shared/vacation";
import { hasHatchOnly, hatchLook, randomName, type CritterLook } from "@shared/critter";
import { CritterSprite, critterTexture } from "@shared/critter-sprite";
import { draggable } from "@shared/drag";
import { strings } from "@shared/i18n";
import { artTexture } from "@shared/pixel";
import { dark, light } from "@shared/pixel-draw";
import { rand } from "@shared/random";
import { floatHearts, heartTexture, pixelBurst } from "@shared/effects";
import { tone } from "@shared/sound";
import { chirp } from "@shared/voice";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { button, IconButton, label, panel } from "@shared/ui";
import {
  CLOCK_FRAMES,
  drawArrow,
  drawClock,
  drawEgg,
  drawNestBack,
  drawNestFront,
  eggFor,
  shellHalves,
  type EggSpec,
} from "./art";
import { eggsReady, noteHatch, recentHatches, restProgress } from "./limit";

const text = strings({
  en: {
    title: "EGG HATCHERY",
    pick: "PICK AN EGG!",
    warm: "TAP AND RUB TO KEEP IT WARM",
    hello: (name: string) => `HI, I'M ${name}!`,
    rare: "RARE!",
    superRare: "SUPER RARE!",
    more: "MORE EGGS",
    album: "ALBUM",
    back: "BACK",
    empty: "NO FRIENDS YET.\nHATCH AN EGG!",
    friends: (n: number) => `${n} ${n === 1 ? "FRIEND" : "FRIENDS"}`,
  },
  sv: {
    title: "ÄGGKLÄCKERIET",
    pick: "VÄLJ ETT ÄGG!",
    warm: "PUTSA OCH KLAPPA SÅ DET BLIR VARMT",
    hello: (name: string) => `HEJ, JAG HETER ${name}!`,
    rare: "SÄLLSYNT!",
    superRare: "SUPERSÄLLSYNT!",
    more: "FLER ÄGG",
    album: "ALBUM",
    back: "TILLBAKA",
    empty: "INGA KOMPISAR ÄN.\nKLÄCK ETT ÄGG!",
    friends: (n: number) => `${n} ${n === 1 ? "KOMPIS" : "KOMPISAR"}`,
  },
});
document.title = text.title;

const game = await createGame({ width: 1024, height: 768 });
addBackButton();
const { root, app } = game;

const bg = new Graphics();
const scene = new Container();
const fx = new Container();
const hud = new Container();
const overlay = new Container();
root.addChild(bg, scene, fx, hud, overlay);

// --- Background: warm pastel room with a wallpaper of tiny hearts and a floor.
const wall = 0xffe9e0;
const floor = 0xf3cfa8;
game.onResize((v) => {
  bg.clear().rect(v.x, v.y, v.width, v.height).fill(wall);
  const step = 56;
  for (let y = Math.floor(v.y / step) * step; y < 560; y += step) {
    for (let x = Math.floor(v.x / step) * step; x < v.x + v.width; x += step) {
      const ox = (y / step) % 2 === 0 ? 0 : step / 2;
      bg.rect(x + ox, y + 20, 8, 4).rect(x + ox + 2, y + 24, 4, 3);
    }
  }
  bg.fill(light(palette.blush, 0.35));
  bg.rect(v.x, 560, v.width, v.y + v.height - 560).fill(floor);
  bg.rect(v.x, 560, v.width, 8).fill(dark(floor, 0.15));
  for (let x = Math.floor(v.x / 96) * 96; x < v.x + v.width; x += 96) bg.rect(x, 568, 6, v.y + v.height - 568).fill(dark(floor, 0.07));
});

// --- Textures
const nestBackTex = artTexture(drawNestBack());
const nestFrontTex = artTexture(drawNestFront());
const heartFull = heartTexture(palette.pink);
const heartEmpty = heartTexture(0xffffff);
const clockTex = Array.from({ length: CLOCK_FRAMES + 1 }, (_, i) => artTexture(drawClock(i / CLOCK_FRAMES)));

// --- An egg sitting in a nest. Container origin = egg bottom centre, units = art pixels.
class EggView extends Container {
  readonly egg = new Sprite();
  readonly look: CritterLook;
  readonly spec: EggSpec;
  private textures: Texture[];
  stage = 0;
  private wobbleAmp = 0;
  private wobbleT = 0;

  constructor(px: number) {
    super();
    const inside = hatchLook();
    this.look = inside.look;
    this.spec = eggFor(this.look.color, inside.special);
    this.textures = [0, 1, 2, 3].map((s) => artTexture(drawEgg(this.spec, s)));
    const back = new Sprite(nestBackTex);
    back.anchor.set(0.5);
    back.y = -2;
    this.egg.texture = this.textures[0];
    this.egg.anchor.set(0.5, 1);
    const front = new Sprite(nestFrontTex);
    front.anchor.set(0.5);
    front.y = -1;
    this.addChild(back, this.egg, front);
    this.scale.set(px);
    this.hitArea = new Rectangle(-30, -42, 60, 52);
  }

  setStage(s: number) {
    this.stage = s;
    this.egg.texture = this.textures[Math.min(3, s)];
  }

  wobble(strength: number) {
    this.wobbleAmp = Math.min(0.35, Math.max(this.wobbleAmp, strength));
  }

  update(dt: number) {
    this.wobbleT += dt * 18;
    this.wobbleAmp *= Math.pow(0.04, dt);
    this.egg.rotation = Math.sin(this.wobbleT) * this.wobbleAmp;
  }
}

// --- State
type State = "pick" | "warm" | "hatched" | "album";
let state: State = "pick";
let eggs: EggView[] = [];
let resting: Container[] = [];
let chosen: EggView | null = null;
let warmth = 0;
let hatchedName = "";
let lastRubSound = 0;
const updaters = new Set<(dt: number) => void>();

const heartRow = new Container();
const hearts = Array.from({ length: 5 }, (_, i) => {
  const s = new Sprite(heartEmpty);
  s.anchor.set(0.5);
  s.scale.set(2.6);
  s.x = (i - 2) * 64;
  heartRow.addChild(s);
  return s;
});
heartRow.position.set(512, 112);
hud.addChild(heartRow);

const hint = label("", { fontSize: 44 });
hint.position.set(512, 56);
hud.addChild(hint);

const glow = new Graphics();
scene.addChild(glow);

function clearScene() {
  for (const c of [...scene.children]) if (c !== glow) c.destroy({ children: true });
  overlay.removeChildren().forEach((c) => c.destroy({ children: true }));
  glow.clear();
  updaters.clear();
  eggs = [];
  resting = [];
  chosen = null;
}

function setHearts(w: number) {
  hearts.forEach((h, i) => (h.texture = w >= (i + 1) / 5 - 0.001 ? heartFull : heartEmpty));
}

// --- Screens

function showPick() {
  clearScene();
  state = "pick";
  hint.text = text.pick;
  heartRow.visible = false;
  albumButton.visible = true;
  // The house is full: no new eggs until someone goes on vacation.
  if (isHouseFull()) {
    hint.text = "";
    const card = houseFullCard();
    card.position.set(512, 420);
    overlay.addChild(card);
    return;
  }
  // Each hatch empties a nest for a while; it fills again by itself.
  const ready = eggsReady();
  const emptied = recentHatches();
  if (ready === 0) hint.text = "";
  SLOTS.forEach((x, i) => {
    if (i < ready) eggs.push(addEgg(x, i));
    else addRestingNest(x, emptied[i - ready]);
  });
}

const SLOTS = [212, 512, 812];
const NEST_Y = 540;

/** A new egg popping up in its nest at `x`; the `order`th egg of a row pops a little later, with a higher note. */
function addEgg(x: number, order: number): EggView {
  const e = new EggView(5);
  e.position.set(x, NEST_Y);
  e.eventMode = "static";
  e.cursor = "pointer";
  e.on("pointertap", () => choose(e));
  e.scale.set(0);
  scene.addChild(e);
  setTimeout(() => {
    if (e.destroyed) return;
    void tween(300, (t) => e.scale.set(5 * t), ease.outBack, e);
    tone({ freq: 400 + order * 120, duration: 0.08, type: "square", volume: 0.05 });
  }, order * 120);
  updaters.add((dt) => {
    e.update(dt);
    if (Math.random() < dt * 0.35) e.wobble(0.12);
    // Special eggs glint now and then.
    if (e.spec.special && !e.destroyed && Math.random() < dt * 1.2) burst(e.x + rand(-60, 60), e.y - rand(60, 190), [palette.lemon, palette.paper], 3, 30);
  });
  return e;
}

/** An empty nest resting since `since`, with a little clock that fills up; then an egg pops in. */
function addRestingNest(x: number, since: number) {
  const nest = new Container();
  const back = new Sprite(nestBackTex);
  back.anchor.set(0.5);
  back.y = -2;
  const front = new Sprite(nestFrontTex);
  front.anchor.set(0.5);
  front.y = -1;
  const clock = new Sprite(clockTex[0]);
  clock.anchor.set(0.5);
  clock.y = -26;
  nest.addChild(back, front, clock);
  nest.scale.set(5);
  nest.position.set(x, NEST_Y);
  nest.eventMode = "static";
  nest.cursor = "pointer";
  nest.hitArea = new Rectangle(-30, -42, 60, 52);
  let wiggle = 0;
  nest.on("pointertap", () => {
    if (state !== "pick") return;
    wiggle = 1;
    tone({ freq: 520, slideTo: 620, duration: 0.07, type: "triangle", volume: 0.05 });
  });
  scene.addChild(nest);
  resting.push(nest);
  let t = 0;
  const tick = (dt: number) => {
    if (nest.destroyed) return void updaters.delete(tick);
    t += dt;
    wiggle = Math.max(0, wiggle - dt * 2.5);
    clock.rotation = Math.sin(t * 20) * 0.25 * wiggle;
    clock.y = -26 + Math.sin(t * 2.2) * 1.2;
    const p = restProgress(since);
    clock.texture = clockTex[Math.floor(p * CLOCK_FRAMES)];
    if (p < 1 || state !== "pick") return;
    // Rested: swap the empty nest for a fresh egg.
    updaters.delete(tick);
    resting = resting.filter((r) => r !== nest);
    burst(x, NEST_Y - 130, [palette.mint, palette.lemon, palette.paper], 10, 90);
    nest.destroy({ children: true });
    eggs.push(addEgg(x, 0));
    hint.text = text.pick;
  };
  updaters.add(tick);
}

function choose(e: EggView) {
  if (state !== "pick") return;
  state = "warm";
  chosen = e;
  albumButton.visible = false;
  tone({ freq: 660, slideTo: 880, duration: 0.12, type: "square", volume: 0.06 });
  for (const other of eggs) {
    if (other === e) continue;
    other.eventMode = "none";
    void tween(250, (t) => (other.alpha = 1 - t), ease.linear, other).then(() => other.destroy({ children: true }));
  }
  eggs = [e];
  for (const r of resting) {
    r.eventMode = "none";
    void tween(250, (t) => (r.alpha = 1 - t), ease.linear, r).then(() => r.destroy({ children: true }));
  }
  resting = [];
  e.eventMode = "none";
  const sx = e.x;
  const sy = e.y;
  void tween(
    450,
    (t) => {
      e.position.set(sx + (512 - sx) * t, sy + (600 - sy) * t);
      e.scale.set(5 + 2 * t);
    },
    ease.outQuad,
    e,
  ).then(() => startWarming(e));
}

function startWarming(e: EggView) {
  warmth = 0;
  setHearts(0);
  heartRow.visible = true;
  hint.text = text.warm;
  hint.style.fontSize = 36;

  let downAt = 0;
  draggable(game, e, {
    onStart() {
      if (state !== "warm") return false;
      downAt = performance.now();
      warm(0.035);
      e.wobble(0.18);
      tone({ freq: rand(500, 700), duration: 0.06, type: "triangle", volume: 0.08 });
    },
    onMove(p, d) {
      if (state !== "warm") return;
      // Rubbing only counts over the egg.
      const local = e.toLocal(p, root);
      if (Math.abs(local.x) > 26 || local.y < -44 || local.y > 6) return;
      const dist = Math.hypot(d.x, d.y);
      warm(dist * 0.00011);
      e.wobble(Math.min(0.2, 0.05 + dist * 0.004));
      if (performance.now() - lastRubSound > 120) {
        lastRubSound = performance.now();
        tone({ freq: rand(300, 420), duration: 0.04, type: "sine", volume: 0.05 });
        if (Math.random() < 0.5) floatHeart(p.x, p.y);
      }
    },
    onEnd() {
      if (performance.now() - downAt < 250) floatHeart(e.x + rand(-60, 60), e.y - 200);
    },
  });
  updaters.add((dt) => {
    e.update(dt);
    // Glow grows with warmth.
    glow.clear();
    if (warmth > 0) glow.circle(e.x, e.y - 140, 140 + warmth * 90).fill({ color: palette.lemon, alpha: 0.18 + warmth * 0.25 });
    // A warm egg wiggles by itself, more as it gets close.
    if (Math.random() < dt * (warmth * 3)) e.wobble(0.1 + warmth * 0.15);
  });
}

function warm(amount: number) {
  if (state !== "warm" || !chosen) return;
  warmth = Math.min(1, warmth + amount);
  setHearts(warmth);
  const stage = warmth >= 0.9 ? 3 : warmth >= 0.6 ? 2 : warmth >= 0.3 ? 1 : 0;
  if (stage > chosen.stage) {
    chosen.setStage(stage);
    chosen.wobble(0.3);
    crackSound();
    burst(chosen.x, chosen.y - 150, [palette.paper, palette.lemon], 8);
  }
  if (warmth >= 1) void hatch(chosen);
}

function crackSound() {
  tone({ freq: 1200, slideTo: 300, duration: 0.09, type: "square", volume: 0.08 });
  setTimeout(() => tone({ freq: 900, slideTo: 250, duration: 0.07, type: "square", volume: 0.06 }), 70);
}

async function hatch(e: EggView) {
  state = "hatched";
  hint.text = "";
  heartRow.visible = false;
  e.eventMode = "none";
  const look = e.look;
  hatchedName = randomName().toUpperCase();

  // Big shake, then pop.
  e.wobble(0.35);
  crackSound();
  await new Promise((r) => setTimeout(r, 450));
  if (e.destroyed) return;

  const px = e.scale.x;
  const halves = shellHalves(e.spec);
  const top = new Sprite(artTexture(halves.top));
  const bottom = new Sprite(artTexture(halves.bottom));
  for (const s of [top, bottom]) {
    s.anchor.set(0.5, 1);
    s.scale.set(px);
    s.position.set(e.x, e.y);
  }
  e.egg.visible = false;
  // Keep the nest; put shell halves in the scene: bottom behind critter, top flying off.
  scene.addChild(bottom);
  const c = new CritterSprite(look, 6);
  c.position.set(e.x, e.y - 150);
  c.scale.set(0);
  scene.addChild(c);
  scene.addChild(top);
  updaters.add((dt) => c.update(dt));

  const flash = new Graphics().circle(e.x, e.y - 150, 220).fill({ color: 0xffffff, alpha: 0.9 });
  fx.addChild(flash);
  void tween(500, (t) => (flash.alpha = 1 - t), ease.linear, flash).then(() => flash.destroy());

  const tx = e.x;
  const ty = e.y;
  void tween(
    700,
    (t) => {
      top.position.set(tx + 160 * t, ty - 260 * t + 420 * t * t);
      top.rotation = t * 2.2;
      top.alpha = 1 - Math.max(0, t - 0.6) / 0.4;
    },
    ease.linear,
    top,
  ).then(() => top.destroy());
  void tween(600, (t) => (bottom.alpha = 1 - t), ease.inQuad, bottom).then(() => bottom.destroy());
  void tween(450, (t) => c.scale.set(t), ease.outBack, c);
  c.react("happy", 1500);
  burst(e.x, e.y - 150, [palette.pink, palette.lemon, palette.sky, palette.mint, palette.paper], 24);
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.14, type: "square", volume: 0.07 }), i * 100));

  addCritter({ name: hatchedName, look, source: "hatched" });
  noteHatch();

  setTimeout(() => {
    if (state !== "hatched") return;
    showHatchedUi(c, look, !!e.spec.special);
  }, 700);
}

function showHatchedUi(c: CritterSprite, look: CritterLook, special = false) {
  chirp(look, hatchedName, { happy: true });
  const name = label(text.hello(hatchedName), { fontSize: 52 });
  name.position.set(512, 90);
  overlay.addChild(name);
  // Hatch-only things get a cheer: super rare for special eggs and shiny ones.
  const superRare = special || !!look.shiny;
  if (superRare || hasHatchOnly(look)) {
    const rare = label(superRare ? text.superRare : text.rare, { fontSize: 40, fill: palette.pinkDark });
    rare.position.set(512, 150);
    overlay.addChild(rare);
    sparkleLoop(c);
  }
  c.eventMode = "static";
  c.cursor = "pointer";
  c.hitArea = new Rectangle(-140, -140, 280, 280);
  c.on("pointertap", () => {
    chirp(look, hatchedName);
    c.react("happy", 700);
    void c.hop();
    tone({ freq: rand(700, 900), slideTo: 1200, duration: 0.1, type: "square", volume: 0.06 });
    floatHeart(c.x + rand(-80, 80), c.y - 120);
  });

  const more = button(text.more, showPick, { width: 300, color: palette.mint, fontSize: 48 });
  more.position.set(330, 690);
  const album = button(text.album, showAlbum, { width: 300, color: palette.lavender, fontSize: 48 });
  album.position.set(694, 690);
  overlay.addChild(more, album);
}

function sparkleLoop(c: CritterSprite) {
  updaters.add(() => {
    if (Math.random() < 0.08) burst(c.x + rand(-150, 150), c.y + rand(-150, 120), [palette.lemon, palette.paper], 4, 40);
  });
}

// --- Album

let albumPage = 0;
const PER_PAGE = 8;

function showAlbum() {
  clearScene();
  state = "album";
  heartRow.visible = false;
  albumButton.visible = false;
  hint.style.fontSize = 44;
  renderAlbum();
}

function renderAlbum() {
  overlay.removeChildren().forEach((c) => c.destroy({ children: true }));
  const all = getCollection();
  hint.text = `${text.album} · ${text.friends(all.length)}`;
  const pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
  albumPage = Math.min(albumPage, pages - 1);

  const book = new Container();
  book.addChild(panel(920, 540, palette.paper));
  book.position.set(512, 385);
  overlay.addChild(book);

  if (all.length === 0) {
    const empty = label(text.empty, { fontSize: 44, lineHeight: 48 });
    book.addChild(empty);
  }

  all.slice(albumPage * PER_PAGE, albumPage * PER_PAGE + PER_PAGE).forEach((owned, i) => {
    book.addChild(albumCell(owned, i));
  });

  const close = button(text.back, showPick, { width: 280, color: palette.mint, fontSize: 48 });
  close.position.set(512, 720);
  overlay.addChild(close);

  if (pages > 1) {
    const arrowTex = artTexture(drawArrow());
    const prev = new IconButton(arrowTex, () => turnPage(-1), { size: 96, iconScale: 3 });
    prev.icon.scale.x = -3;
    prev.position.set(game.view.x + 70, 385);
    const next = new IconButton(arrowTex, () => turnPage(1), { size: 96, iconScale: 3 });
    next.position.set(game.view.x + game.view.width - 70, 385);
    prev.alpha = albumPage > 0 ? 1 : 0.3;
    next.alpha = albumPage < pages - 1 ? 1 : 0.3;
    overlay.addChild(prev, next);
  }
}

function turnPage(d: number) {
  const pages = Math.max(1, Math.ceil(getCollection().length / PER_PAGE));
  const p = Math.max(0, Math.min(pages - 1, albumPage + d));
  if (p === albumPage) return;
  albumPage = p;
  tone({ freq: 500, duration: 0.06, type: "square", volume: 0.05 });
  renderAlbum();
}

function albumCell(owned: OwnedCritter, i: number): Container {
  const cell = new Container();
  const col = i % 4;
  const row = Math.floor(i / 4);
  cell.position.set(-330 + col * 220, -120 + row * 245);
  const s = new Sprite(critterTexture(owned.look));
  s.anchor.set(0.5);
  s.scale.set(3.6);
  const name = label(owned.name.toUpperCase(), { fontSize: 36 });
  name.y = 110;
  cell.addChild(s, name);
  cell.eventMode = "static";
  cell.cursor = "pointer";
  cell.hitArea = new Rectangle(-100, -100, 200, 240);
  let busy = false;
  cell.on("pointertap", () => {
    chirp(owned.look, owned.name);
    if (busy) return;
    busy = true;
    s.texture = critterTexture(owned.look, "happy");
    tone({ freq: rand(600, 900), duration: 0.08, type: "square", volume: 0.06 });
    void tween(320, (t) => (s.y = -Math.sin(t * Math.PI) * 26), ease.linear, s).then(() => {
      if (s.destroyed) return;
      s.texture = critterTexture(owned.look);
      busy = false;
    });
  });
  return cell;
}

// --- Effects (shared look across games)

const burst = (x: number, y: number, colors: number[], n: number, dist = 140) => pixelBurst(fx, x, y, { colors, count: n, dist });
const floatHeart = (x: number, y: number) => floatHearts(fx, x, y, { scale: 2 });

// Album shortcut on the pick screen: a friendly face reads better than a book icon.
const albumFace: CritterLook = {
  species: "bear",
  color: palette.peach,
  eyes: "sparkle",
  mouth: "cat",
  cheeks: true,
  accessory: "none",
  pattern: "belly",
};
const albumButton = new IconButton(critterTexture(albumFace), showAlbum, { size: 112, iconScale: 1.9, color: palette.lavender });
hud.addChild(albumButton);
game.onResize((v) => albumButton.position.set(v.x + v.width - 76, v.y + 76));

app.ticker.add((ticker: Ticker) => {
  const dt = ticker.deltaMS / 1000;
  for (const u of [...updaters]) u(dt);
});

showPick();
