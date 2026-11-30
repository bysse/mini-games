import "@shared/base.css";
import { Container, FederatedPointerEvent, Graphics, Sprite, type Texture, Ticker, TilingSprite } from "pixi.js";
import { createGame } from "@shared/app";
import { addBackButton } from "@shared/chrome";
import { getCollection, type OwnedCritter } from "@shared/collection";
import { CritterSprite, critterTexture } from "@shared/critter-sprite";
import { confettiRain, floatHearts, sparkleBurst, sparkleTexture } from "@shared/effects";
import { strings } from "@shared/i18n";
import { critterParam } from "@shared/nav";
import { artTexture } from "@shared/pixel";
import { light } from "@shared/pixel-draw";
import { pick, rand } from "@shared/random";
import { tone } from "@shared/sound";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton } from "@shared/ui";
import { chirp } from "@shared/voice";
import { type CloudFace, drawCloud, drawCloudSea, drawStar, drawTapHand } from "../sky-hop/art";
import { BANDS, drawStarSlot } from "./art";
import { HALF, type Pt, RainbowCanvas, STEP, Stroke } from "./rainbow";

const GAME_ID = "rainbow-slide";
const inOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));

const text = strings({
  en: { title: "Rainbow Slide" },
  sv: { title: "Regnbågsrutschen" },
});
document.title = text.title;

const SKY = 0xbfe6ff;
const game = await createGame({ width: 1024, height: 768, background: SKY });
addBackButton();
const { root, app } = game;
const tex = artTexture;

/** One art pixel, in design units: world things (rainbow, clouds, stars). */
const W = 4;
/** One critter art pixel. */
const C = 2.5;

// --- Layers: the unicorn sits behind its cloud so it looks snuggled in.
const bg = new Graphics();
const far = new Container();
const seaBack = new TilingSprite({ texture: tex(drawCloudSea(light(palette.sky, 0.55))), width: 100, height: 30 });
const sea = new TilingSprite({ texture: tex(drawCloudSea()), width: 100, height: 30 });
const starLayer = new Container();
const rainbowLayer = new Container();
const riderLayer = new Container();
const cloudLayer = new Container();
const fx = new Container();
const ui = new Container();
seaBack.tileScale.set(W);
sea.tileScale.set(W);
root.addChild(bg, far, seaBack, sea, starLayer, rainbowLayer, riderLayer, cloudLayer, fx, ui);

// --- Critters: only unicorns can slide down rainbows.

const STARTER: OwnedCritter = {
  id: "starter",
  name: "Stjärna",
  look: { species: "unicorn", color: 0xfaf6f0, eyes: "sparkle", mouth: "smile", cheeks: true, accessory: "none", pattern: "none" },
  source: "made",
  born: 0,
};
const unicorns = getCollection().filter((c) => c?.look?.species === "unicorn");
const critters = unicorns.length ? unicorns : [STARTER];
const LAST_KEY = `${GAME_ID}:last`;
const wanted = critterParam() ?? load<string | null>(LAST_KEY, null);
let index = Math.max(0, critters.findIndex((c) => c.id === wanted));
const who = () => critters[index];

const rider = new Container();
let unicorn = new CritterSprite(who().look, C);
rider.addChild(unicorn);
riderLayer.addChild(rider);

/** From the rainbow's top edge up to the unicorn's middle, so it sits on the top band. */
const RIDE = 46;
/** From the cloud's middle up to the unicorn's, sitting in it. */
const SIT = 70;
/** How far the unicorn tilts with the slope (more looks jagged in pixel art). */
const TILT = 0.3;

// --- The unicorn's cloud: it waits there, and it zooms over to catch the leap.

const CLOUD_W = 44;
const CLOUD_H = 22;
const cloudFaces = Object.fromEntries(
  (["happy", "surprised", "sleepy"] as CloudFace[]).map((f) => [f, tex(drawCloud(CLOUD_W, CLOUD_H, 11, f))]),
) as Record<"happy" | "surprised" | "sleepy", Texture>;
const cloud = new Sprite(cloudFaces.happy);
cloud.anchor.set(0.5);
cloud.scale.set(W);
cloudLayer.addChild(cloud);
const home = { x: 0, y: 0 };

// --- Background: soft sky bands and far-away clouds drifting slowly.

interface FarCloud {
  sprite: Sprite;
  x: number;
  yf: number;
  speed: number;
}
const farClouds: FarCloud[] = [];
for (let i = 0; i < 6; i++) {
  const s = new Sprite(tex(drawCloud(pick([30, 36, 44]), pick([14, 16, 18]), i * 97 + 3, "none", light(palette.sky, 0.75))));
  s.anchor.set(0.5);
  s.scale.set(W);
  far.addChild(s);
  farClouds.push({ sprite: s, x: i * 300 + rand(0, 150), yf: rand(0.05, 0.8), speed: rand(6, 14) });
}

const seaTop = () => game.view.y + game.view.height - 30 * W * 0.7;
/** Where stars may float and the cloud may go, in design units. */
function playArea() {
  const v = game.view;
  return { x0: v.x + 130, x1: v.x + v.width - 130, y0: v.y + 190, y1: seaTop() - 90 };
}

// --- Stars to collect: a handful per round, shown as slots at the top.

const STARS = 5;
const starTex = tex(drawStar());
const slotTex = tex(drawStarSlot());
interface Star {
  sprite: Sprite;
  /** Position as fractions of the play area, so it survives turning the tablet. */
  fx: number;
  fy: number;
  got: boolean;
}
let stars: Star[] = [];
let collected = 0;
const slots: { slot: Sprite; star: Sprite }[] = [];
const hud = new Container();
ui.addChild(hud);
for (let i = 0; i < STARS; i++) {
  const slot = new Sprite(slotTex);
  const star = new Sprite(starTex);
  for (const s of [slot, star]) {
    s.anchor.set(0.5);
    s.scale.set(W);
    s.x = (i - (STARS - 1) / 2) * 74;
    hud.addChild(s);
  }
  star.visible = false;
  slots.push({ slot, star });
}

const starPos = (s: Star): Pt => {
  const a = playArea();
  return { x: a.x0 + s.fx * (a.x1 - a.x0), y: a.y0 + s.fy * (a.y1 - a.y0) };
};

function newStars() {
  for (const s of stars) s.sprite.destroy();
  stars = [];
  collected = 0;
  for (const { star } of slots) star.visible = false;
  const a = playArea();
  const placed: Pt[] = [];
  for (let i = 0; i < STARS; i++) {
    let best: Star | null = null;
    let bestGap = -1;
    // Spread them out, away from the cloud, by keeping the try with the most room.
    for (let k = 0; k < 30; k++) {
      const s = { fx: rand(0, 1), fy: rand(0, 1) } as Star;
      const p = { x: a.x0 + s.fx * (a.x1 - a.x0), y: a.y0 + s.fy * (a.y1 - a.y0) };
      const gap = Math.min(Math.hypot(p.x - home.x, p.y - home.y) - 80, ...placed.map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
      if (gap > bestGap) {
        bestGap = gap;
        best = s;
      }
    }
    const sprite = new Sprite(starTex);
    sprite.anchor.set(0.5);
    sprite.scale.set(0);
    starLayer.addChild(sprite);
    const s = { ...best!, sprite, got: false };
    stars.push(s);
    placed.push(starPos(s));
    setTimeout(() => void tween(350, (k) => sprite.scale.set(W * k), ease.outBack, sprite), i * 90);
  }
  setTimeout(() => tone({ freq: 880, slideTo: 1320, duration: 0.15, type: "square", volume: 0.05 }), 200);
}

function collect(s: Star) {
  s.got = true;
  const slot = slots[collected];
  collected++;
  tone({ freq: [1047, 1175, 1319, 1568, 1760][Math.min(4, collected - 1)], duration: 0.09, type: "square", volume: 0.06 });
  setTimeout(() => tone({ freq: 2093, duration: 0.06, type: "square", volume: 0.03 }), 70);
  const sp = s.sprite;
  sparkleBurst(fx, sp.x, sp.y, { count: 8, dist: 70, scale: 3 });
  // Fly up into its slot at the top.
  const from = { x: sp.x, y: sp.y };
  const target = { x: hud.x + slot.star.x, y: hud.y + slot.star.y };
  starLayer.removeChild(sp);
  fx.addChild(sp);
  void tween(550, (k) => {
    sp.position.set(from.x + (target.x - from.x) * k, from.y + (target.y - from.y) * k - Math.sin(k * Math.PI) * 80);
    sp.scale.set(W * (1 + Math.sin(k * Math.PI) * 0.5));
  }, inOut, sp).then(() => {
    sp.visible = false;
    slot.star.visible = true;
    void tween(250, (k) => slot.star.scale.set(W * (1.5 - k * 0.5)), ease.outQuad, slot.star);
  });
}

// --- HUD: critter switch and the "draw here" hint.

const switchBtn = new IconButton(critterTexture(who().look), () => switchCritter(), { size: 96, iconScale: 1.5, color: palette.lemon });
switchBtn.visible = critters.length > 1;
ui.addChild(switchBtn);

const hintTrail = new Graphics();
const hand = new Sprite(tex(drawTapHand()));
hand.anchor.set(0.3, 0);
hand.scale.set(W);
ui.addChild(hintTrail, hand);

function layout() {
  const v = game.view;
  bg.clear();
  const bands = 6;
  for (let i = 0; i < bands; i++) {
    const c = light(0x8fcfff, (i / (bands - 1)) * 0.6);
    bg.rect(v.x, v.y + (v.height * i) / bands, v.width, v.height / bands + 1).fill(c);
  }
  for (const s of [sea, seaBack]) {
    s.width = v.width;
    s.x = v.x;
  }
  sea.y = seaTop();
  sea.height = v.y + v.height - sea.y + 4;
  seaBack.y = sea.y - 12 * W;
  seaBack.height = 30 * W;
  hud.position.set(v.x + v.width / 2, v.y + 62);
  switchBtn.position.set(v.x + v.width - 70, v.y + 64);
  // Keep the cloud on screen when the tablet turns.
  const a = playArea();
  home.x = Math.max(a.x0 - 20, Math.min(a.x1 + 20, home.x || a.x0 + 30));
  home.y = Math.max(a.y0, Math.min(seaTop() - 60, home.y || a.y0 + (a.y1 - a.y0) * 0.75));
  if (state === "idle" || state === "drawing" || state === "party") {
    cloud.position.set(home.x, home.y);
  }
}

// --- State

type State = "idle" | "drawing" | "hopping" | "sliding" | "leaping" | "party";
let state: State = "idle";
let time = 0;
let idleTime = 0;
let drawnEver = false;

let stroke: Stroke | null = null;
let canvas: RainbowCanvas | null = null;
let rainbowSprite: Sprite | null = null;
let stamped = 0;
let strokeSign = 1;
let pointerId = -1;
let noteAt = 0;
const MAX_LENGTH = 2600;
const MIN_LENGTH = 140;

function stampUpTo(n: number) {
  if (!stroke || !canvas) return;
  if (stroke.sign !== strokeSign) {
    // The stroke turned around: its top side flips, so paint it again.
    strokeSign = stroke.sign;
    canvas.clear();
    stamped = 0;
  }
  for (; stamped < n; stamped++) canvas.stamp(stroke.pts[stamped], stroke.normal(stamped));
  canvas.flush();
}

function fadeRainbow() {
  const s = rainbowSprite;
  const c = canvas;
  rainbowSprite = null;
  canvas = null;
  if (!s) return;
  void tween(300, (k) => (s.alpha = 1 - k), ease.outQuad, s).then(() => {
    s.destroy();
    c?.destroy();
  });
}

const PENTA = [523, 587, 659, 784, 880, 1047, 1175, 1319];
function startStroke(p: Pt) {
  fadeRainbow();
  const v = game.view;
  canvas = new RainbowCanvas(v.x - 40, v.y - 40, v.width + 80, v.height + 80, W);
  rainbowSprite = new Sprite(canvas.texture);
  rainbowSprite.position.set(canvas.ox, canvas.oy);
  rainbowSprite.scale.set(W);
  rainbowLayer.addChild(rainbowSprite);
  stroke = new Stroke(p);
  strokeSign = 1;
  stamped = 0;
  noteAt = 0;
  state = "drawing";
  drawnEver = true;
}

function extendStroke(p: Pt) {
  if (!stroke) return;
  stroke.moveTo(p, MAX_LENGTH);
  stampUpTo(Math.max(0, stroke.pts.length - 5));
  // A soft twinkle as the rainbow grows, higher up the sky.
  if (stroke.length - noteAt > 55) {
    noteAt = stroke.length;
    const last = stroke.pts[stroke.pts.length - 1];
    const a = playArea();
    const k = 1 - Math.max(0, Math.min(1, (last.y - a.y0) / (a.y1 - a.y0)));
    tone({ freq: PENTA[Math.round(k * (PENTA.length - 1))], duration: 0.07, type: "triangle", volume: 0.04 });
  }
}

function endStroke() {
  if (!stroke) return;
  stroke.finish(MAX_LENGTH);
  stampUpTo(stroke.pts.length);
  if (stroke.length < MIN_LENGTH) {
    fadeRainbow();
    stroke = null;
    state = "idle";
    return;
  }
  void ride();
}

// --- Riding: hop on, slide down, leap off into the cloud.

let along = 0;
let speed = 0;
let trailT = 0;
let twinkleT = 0;

/** Contact point and the rainbow's top-side normal at `d` design units along the stroke. */
function poseAt(d: number) {
  const s = stroke!;
  const f = Math.max(0, Math.min(s.pts.length - 1, d / STEP));
  const i = Math.min(s.pts.length - 2, Math.floor(f));
  const k = f - i;
  const a = s.pts[i];
  const b = s.pts[i + 1] ?? a;
  const p = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  const n = s.normal(Math.round(f));
  const t = s.tangent(Math.round(f));
  // Upright on the top edge, leaning a little with the slope.
  const at = { x: p.x + n.x * HALF * W, y: p.y + n.y * HALF * W - RIDE };
  return { p, n, t, at, rot: Math.max(-TILT, Math.min(TILT, Math.atan2(n.x, -n.y))) };
}

async function ride() {
  state = "hopping";
  unicorn.react("happy", 0);
  chirp(who().look, who().name, { happy: true });
  const start = poseAt(0);
  const x0 = rider.x;
  const y0 = rider.y;
  const top = Math.min(y0, start.at.y) - 90;
  tone({ freq: 440, slideTo: 880, duration: 0.15, type: "triangle", volume: 0.06 });
  await tween(480, (k) => {
    rider.x = x0 + (start.at.x - x0) * k;
    // Up over the top of a parabola from y0 to the start.
    const lin = y0 + (start.at.y - y0) * k;
    rider.y = lin - Math.sin(k * Math.PI) * Math.max(40, Math.min(y0, start.at.y) - top);
    rider.rotation = start.rot * k;
  }, inOut, rider);
  along = 0;
  speed = 300;
  state = "sliding";
  tone({ freq: 660, slideTo: 990, duration: 0.25, type: "sine", volume: 0.05 });
}

function slide(dt: number) {
  const s = stroke!;
  const pose = poseAt(along);
  // Faster going downhill, never stopping going uphill.
  speed = Math.max(240, Math.min(950, speed + pose.t.y * 900 * dt - (speed > 500 ? 60 * dt : 0)));
  along += speed * dt;
  const now = poseAt(along);
  rider.position.set(now.at.x, now.at.y);
  rider.rotation += (now.rot - rider.rotation) * Math.min(1, dt * 14);
  checkStars(now.p);

  // Glitter falling off behind.
  trailT -= dt;
  if (trailT < 0) {
    trailT = 0.045;
    sparkle(now.p.x + now.n.x * HALF * W, now.p.y + now.n.y * HALF * W);
  }
  twinkleT -= dt;
  if (twinkleT < 0) {
    twinkleT = 0.16;
    tone({ freq: pick(PENTA) * 2, duration: 0.05, type: "triangle", volume: 0.025 });
  }
  if (along >= s.length) void leap(now);
}

function sparkle(x: number, y: number) {
  const p = new Sprite(sparkleTexture(pick(BANDS)));
  p.anchor.set(0.5);
  p.scale.set(3);
  p.position.set(x + rand(-12, 12), y + rand(-12, 12));
  fx.addChild(p);
  const y0 = p.y;
  void tween(rand(450, 700), (k) => {
    p.y = y0 + 40 * k;
    p.alpha = 1 - k;
    p.rotation = k * 2;
  }, ease.outQuad, p).then(() => p.destroy());
}

function checkStars(contact: Pt) {
  for (const s of stars) {
    if (s.got) continue;
    const p = s.sprite.position;
    // The unicorn sweeps everything between the rainbow and the top of its head.
    if (Math.hypot(p.x - rider.x, p.y - rider.y) < 90 || Math.hypot(p.x - contact.x, p.y - contact.y) < 70) collect(s);
  }
}

const puffTex = tex(drawCloud(12, 8, 5));
const GRAV = 1500;
async function leap(end: ReturnType<typeof poseAt>) {
  state = "leaping";
  const a = playArea();
  // Leave the rainbow along its direction with a little pop upward.
  const vx = end.t.x * speed * 0.85;
  const vy0 = end.t.y * speed * 0.85 - 260;
  const x0 = rider.x;
  const y0 = rider.y;
  const cy = Math.max(a.y0 + 40, Math.min(seaTop() - 60, end.p.y + 170));
  const yT = cy - SIT;
  const disc = vy0 * vy0 + 2 * GRAV * (yT - y0);
  let T = disc > 0 ? (-vy0 + Math.sqrt(disc)) / GRAV : 0.8;
  T = Math.max(0.65, Math.min(1.4, T || 0.8));
  const xT = Math.max(a.x0 - 20, Math.min(a.x1 + 20, x0 + vx * T));
  const vy = (yT - y0 - 0.5 * GRAV * T * T) / T;
  const spin = speed > 620 ? (vx >= 0 ? 1 : -1) * Math.PI * 2 : 0;
  const r0 = rider.rotation;
  unicorn.react("happy", 0);
  tone({ freq: 520, slideTo: 1240, duration: 0.3, type: "triangle", volume: 0.07 });

  // The cloud rushes over to catch.
  cloud.texture = cloudFaces.surprised;
  const c0 = { x: cloud.x, y: cloud.y };
  void tween(T * 850, (k) => cloud.position.set(c0.x + (xT - c0.x) * k, c0.y + (cy - c0.y) * k), ease.outQuad, cloud);

  await tween(T * 1000, (k) => {
    const t = k * T;
    rider.position.set(x0 + (xT - x0) * k, y0 + vy * t + 0.5 * GRAV * t * t);
    rider.rotation = r0 * (1 - k) + spin * inOut(k);
    if (Math.random() < 0.4) sparkle(rider.x, rider.y + 30);
    checkStars({ x: rider.x, y: rider.y + 40 });
  }, ease.linear, rider);
  rider.rotation = 0;
  home.x = xT;
  home.y = cy;
  cloud.position.set(xT, cy);
  land();
}

function land() {
  cloud.texture = cloudFaces.happy;
  tone({ freq: 300, slideTo: 150, duration: 0.18, type: "triangle", volume: 0.08 });
  setTimeout(() => tone({ freq: 523, slideTo: 784, duration: 0.12, type: "sine", volume: 0.06 }), 160);
  // Squish like a pillow and puff.
  void tween(600, (k) => {
    const w = Math.sin(k * Math.PI * 3) * (1 - k) * 0.2;
    cloud.scale.set(W * (1 + w), W * (1 - w));
  }, ease.linear, cloud);
  for (let i = 0; i < 7; i++) {
    const p = new Sprite(puffTex);
    p.anchor.set(0.5);
    p.scale.set(W * rand(0.5, 0.8));
    const px = cloud.x;
    const py = cloud.y;
    p.position.set(px, py);
    fx.addChild(p);
    const ang = Math.PI + (i / 6) * Math.PI + rand(-0.2, 0.2);
    const d = rand(90, 140);
    const s0 = p.scale.x;
    void tween(600, (k) => {
      p.position.set(px + Math.cos(ang) * d * k, py + Math.sin(ang) * d * k * 0.5);
      p.alpha = 1 - k * k;
      p.scale.set(s0 * (1 + k * 0.5));
    }, ease.outQuad, p).then(() => p.destroy());
  }
  void unicorn.hop(24);
  floatHearts(fx, rider.x, rider.y - 50, { count: 3, spread: 40, scale: 2.5, rise: 120 });
  if (collected >= STARS) party();
  else {
    state = "idle";
    idleTime = 0;
    setTimeout(() => state === "idle" && unicorn.calm(), 900);
  }
}

function party() {
  state = "party";
  chirp(who().look, who().name, { happy: true });
  confettiRain(ui, game.view, 70);
  sparkleBurst(fx, rider.x, rider.y - 30, { count: 14, dist: 200, scale: 4, colors: [...BANDS] });
  [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.12, type: "square", volume: 0.06 }), 250 + i * 110));
  slots.forEach(({ star }, i) => {
    setTimeout(() => void tween(400, (k) => (star.y = -Math.sin(k * Math.PI) * 26), ease.linear, star), 200 + i * 80);
  });
  setTimeout(() => void unicorn.hop(40), 500);
  setTimeout(() => void unicorn.hop(40), 1000);
  setTimeout(() => {
    unicorn.calm();
    newStars();
    state = "idle";
    idleTime = 0;
  }, 2800);
}

function switchCritter() {
  if (state !== "idle") return;
  index = (index + 1) % critters.length;
  save(LAST_KEY, who().id);
  const next = new CritterSprite(who().look, C);
  rider.addChild(next);
  unicorn.destroy({ children: true });
  unicorn = next;
  switchBtn.setTexture(critterTexture(who().look));
  void unicorn.hop(30);
  chirp(who().look, who().name);
}

// --- Input: draw anywhere (except the buttons) with one finger.

const stage = app.stage;
stage.eventMode = "static";
stage.hitArea = app.screen;
const inUi = (t: unknown) => {
  for (let n = t as Container | null; n; n = n.parent) if (n === switchBtn) return true;
  return false;
};
const local = (e: FederatedPointerEvent): Pt => root.toLocal(e.global);
stage.on("pointerdown", (e: FederatedPointerEvent) => {
  if (state !== "idle" || inUi(e.target)) return;
  pointerId = e.pointerId;
  startStroke(local(e));
});
stage.on("globalpointermove", (e: FederatedPointerEvent) => {
  if (state === "drawing" && e.pointerId === pointerId) extendStroke(local(e));
});
const up = (e: FederatedPointerEvent) => {
  if (state === "drawing" && e.pointerId === pointerId) endStroke();
};
stage.on("pointerup", up);
stage.on("pointerupoutside", up);
// Pixi doesn't pass the browser's pointercancel on: if the system takes the
// touch away mid-draw, finish the stroke so the game never stays stuck.
window.addEventListener("pointercancel", (e) => {
  if (state === "drawing" && e.pointerId === pointerId) endStroke();
});

// --- Start

game.onResize(() => layout());
save(LAST_KEY, who().id);
newStars();
chirp(who().look, who().name);

app.ticker.add((ticker: Ticker) => {
  const dt = Math.min(0.05, ticker.deltaMS / 1000);
  time += dt;
  unicorn.update(dt);

  if (state === "sliding") slide(dt);
  if (state === "idle" || state === "drawing" || state === "party") {
    // Sitting in its cloud, bobbing along.
    const bob = Math.sin(time * 1.6) * 6;
    cloud.position.set(home.x, home.y + bob);
    rider.position.set(home.x, home.y + bob - SIT);
    rider.rotation = 0;
  }

  for (const s of stars) {
    if (s.got) continue;
    const p = starPos(s);
    s.sprite.position.set(p.x, p.y + Math.sin(time * 3 + s.fx * 9) * 6);
    s.sprite.rotation = Math.sin(time * 2 + s.fy * 7) * 0.12;
  }

  const v = game.view;
  sea.tilePosition.x = -time * 10;
  seaBack.tilePosition.x = time * 6;
  for (const f of farClouds) {
    const span = v.width + 400;
    let sx = (f.x + time * f.speed) % span;
    if (sx < 0) sx += span;
    f.sprite.position.set(v.x - 200 + sx, v.y + 120 + f.yf * (seaTop() - v.y - 240));
  }

  // Hint: a finger drawing an arc from the unicorn, until the first rainbow and when nothing happens for a while.
  if (state === "idle") idleTime += dt;
  const hinting = state === "idle" && idleTime > (drawnEver ? 8 : 1.2);
  hand.visible = hinting;
  hintTrail.clear();
  if (hinting) {
    const cyc = ((idleTime - 1.2) % 2.4) / 1.8;
    const k = Math.min(1, cyc);
    const a = playArea();
    const dir = home.x < (a.x0 + a.x1) / 2 ? 1 : -1;
    const sx = home.x + dir * 60;
    const sy = home.y - 150;
    const len = Math.min(560, (a.x1 - a.x0) * 0.6);
    const at = (t: number) => ({ x: sx + dir * len * t, y: sy - Math.sin(t * Math.PI) * 160 + t * 60 });
    for (let t = 0; t < k; t += 0.04) {
      const q = at(t);
      hintTrail.rect(q.x - 5, q.y - 5, 10, 10).fill({ color: 0xffffff, alpha: cyc > 1 ? 0.5 : 0.9 });
    }
    const q = at(k);
    hand.position.set(q.x, q.y);
    hand.alpha = cyc > 1 ? 0.5 : 1;
  }
});

// Positions and helpers for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  (window as unknown as { rainbowSlide: unknown }).rainbowSlide = {
    get state() {
      return state;
    },
    get collected() {
      return collected;
    },
    get rider() {
      return { x: rider.x, y: rider.y };
    },
    get cloud() {
      return { x: cloud.x, y: cloud.y };
    },
    stars: () => stars.filter((s) => !s.got).map((s) => starPos(s)),
    /** Design units to page (CSS) pixels, for driving the mouse. */
    toPage: (x: number, y: number) => {
      const g = root.toGlobal({ x, y });
      const r = app.canvas.getBoundingClientRect();
      return { x: r.left + g.x, y: r.top + g.y };
    },
    view: () => ({ x: game.view.x, y: game.view.y, w: game.view.width, h: game.view.height }),
    critters: () => critters.map((c) => c.id),
  };
}
