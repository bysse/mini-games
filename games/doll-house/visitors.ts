/**
 * Visitors: now and then a little guest drops by. A bird lands on the roof
 * (by day), a mouse peeks out of its hole in the kitchen, and in spring and
 * summer a butterfly flutters over the lawn. Tap one and it scurries or flies
 * off; left alone it leaves by itself after a while. At sunrise birds sing
 * and one comes by.
 */
import { Sprite, type Texture } from "pixi.js";
import { floatHearts, sparkleBurst } from "@shared/effects";
import { rand } from "@shared/random";
import { tone } from "@shared/sound";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { A, C, drawBird, drawButterfly, drawMouse, drawMouseHole, F, HOUSE_X, HOUSE_Y } from "./art";
import { critters, floatSprite, furnBack, furnFront, fx, GROUND_Y, hooks, HOUSE_R, noteTex, place, rx, SEASON, state, tappable, tex, weather } from "./scene";
import { FLOOR, stove, table, tableItem } from "./furniture";

export type VisitorKind = "bird" | "mouse" | "butterfly";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let busy = false;
let timer = rand(8, 15);

const birdTex = [tex(drawBird(false)), tex(drawBird(true))];
const mouseTex = tex(drawMouse());
const WING_COLORS = [palette.pink, palette.lemon, palette.lavender, palette.sky];

// The mouse's hole stays in the kitchen wall, in the gap between the stove and the
// table's front leg (4 art pixels in from the table's edge), behind all furniture.
// It stays there if the table is moved: measured from where the table first stood.
const HOLE_X = (stove.x + stove.width / 2 + rx(tableItem.home.room, tableItem.home.fx) - table.width / 2 + 4 * F) / 2;
furnBack.addChildAt(place(tex(drawMouseHole()), HOLE_X, FLOOR(3), F), 0);

function sprite(t: Texture, scale: number, layer = furnBack): Sprite {
  const s = new Sprite(t);
  s.anchor.set(0.5, 1);
  s.scale.set(scale);
  layer.addChild(s);
  return s;
}

/** Swap between textures every `ms` while `alive()` holds. */
function animate(s: Sprite, frames: Texture[], ms: number, alive: () => boolean) {
  let i = 0;
  const id = window.setInterval(() => {
    if (s.destroyed || !alive()) return clearInterval(id);
    s.texture = frames[(i = (i + 1) % frames.length)];
  }, ms);
}

const tweet = () => [1568, 1976, 1760].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.05, type: "sine", volume: 0.05 }), i * 70));

/** A point on the roof slope, `x` in house pixels (the roof runs (2,39) → (100,2) → (198,39)). */
function roofAt(x: number) {
  const y = x < 100 ? 39 - ((x - 2) * 37) / 98 : 2 + ((x - 100) * 37) / 98;
  return { x: HOUSE_X + x * A, y: HOUSE_Y + y * A + 2 };
}

async function bird() {
  const spot = roofAt(Math.random() < 0.5 ? rand(28, 78) : rand(122, 172));
  const fromLeft = spot.x < HOUSE_X + 100 * A;
  const start = { x: fromLeft ? HOUSE_X - 420 : HOUSE_R + 420, y: HOUSE_Y - 60 };
  const B = F;
  const s = sprite(birdTex[1], B);
  s.scale.x = fromLeft ? B : -B;
  let flying = true;
  let leaving = false;
  animate(s, birdTex, 110, () => flying);
  const fly = (from: { x: number; y: number }, to: { x: number; y: number }, ms: number) =>
    tween(ms, (k) => s.position.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 60), ease.outQuad, s);
  const leave = async () => {
    if (leaving || s.destroyed) return;
    leaving = true;
    flying = true;
    animate(s, birdTex, 80, () => flying);
    tweet();
    floatSprite(noteTex, s.x, s.y - 30, F);
    const dir = Math.random() < 0.5 ? -1 : 1;
    s.scale.x = dir * B;
    await fly({ x: s.x, y: s.y }, { x: s.x + dir * 600, y: s.y - 300 }, 1100);
    s.destroy();
  };
  tappable(s, () => void leave());
  s.position.set(start.x, start.y);
  await fly(start, spot, 1700);
  if (s.destroyed || leaving) return;
  flying = false;
  s.texture = birdTex[0];
  tweet();
  // Hop about and peck for a while.
  for (let i = 0; i < 6 && !leaving && !s.destroyed; i++) {
    await wait(rand(1200, 2400));
    if (leaving || s.destroyed) return;
    if (Math.random() < 0.5) {
      s.scale.x = -s.scale.x;
      tweet();
    } else {
      const y0 = s.y;
      await tween(240, (k) => (s.y = y0 + Math.sin(k * Math.PI) * 4), ease.linear, s);
    }
  }
  await leave();
}

async function mouse() {
  const s = sprite(mouseTex, F);
  const home = { x: HOLE_X, y: FLOOR(3) - 2 };
  s.position.set(home.x, home.y);
  s.alpha = 0;
  let scared = false;
  const kitchen = () => critters.filter((c) => c.place.room === 3 && !c.sleeping);
  const goHome = async (fast: boolean) => {
    s.scale.x = -Math.abs(s.scale.x);
    const x0 = s.x;
    await tween(fast ? 260 : 700, (k) => (s.x = x0 + (home.x - x0) * k), ease.inQuad, s);
    await tween(150, (k) => (s.alpha = 1 - k), ease.linear, s);
    s.destroy();
  };
  tappable(s, () => {
    if (scared || s.destroyed) return;
    scared = true;
    tone({ freq: 2093, slideTo: 2637, duration: 0.06, type: "square", volume: 0.04 });
    for (const c of kitchen()) c.sprite.react("surprised", 600);
    void goHome(true);
  });
  await tween(200, (k) => (s.alpha = k), ease.linear, s);
  // Out for a sniff towards the table (cake crumbs!), and back.
  for (let i = 0; i < 3 && !scared && !s.destroyed; i++) {
    const to = home.x + rand(30, 110);
    s.scale.x = to > s.x ? Math.abs(s.scale.x) : -Math.abs(s.scale.x);
    const x0 = s.x;
    await tween(Math.abs(to - x0) * 8 + 200, (k) => (s.x = x0 + (to - x0) * k), ease.outQuad, s);
    if (scared || s.destroyed) return;
    for (const c of kitchen()) c.sprite.lookToward(Math.sign(s.x - c.sprite.x), 1.5);
    const y0 = s.y;
    for (let j = 0; j < 3; j++) await tween(140, (k) => (s.y = y0 - Math.sin(k * Math.PI) * 3), ease.linear, s);
    await wait(rand(600, 1400));
  }
  if (!scared && !s.destroyed) await goHome(false);
}

async function butterfly() {
  const color = WING_COLORS[Math.floor(Math.random() * WING_COLORS.length)];
  const frames = [tex(drawButterfly(color, true)), tex(drawButterfly(color, false))];
  const s = sprite(frames[0], F, furnFront);
  s.anchor.set(0.5);
  let flying = true;
  let leaving = false;
  animate(s, frames, 120, () => flying);
  const lawn = () => {
    const left = Math.random() < 0.5;
    return { x: left ? HOUSE_X - rand(20, 150) : HOUSE_R + rand(20, 150), y: GROUND_Y - rand(20, 140) };
  };
  const flutter = (to: { x: number; y: number }, ms: number) => {
    const from = { x: s.x, y: s.y };
    return tween(
      ms,
      (k) => s.position.set(from.x + (to.x - from.x) * k + Math.sin(k * 9) * 8, from.y + (to.y - from.y) * k + Math.sin(k * 14) * 10),
      ease.linear,
      s,
    );
  };
  tappable(s, () => {
    if (leaving) return;
    leaving = true;
    sparkleBurst(fx, s.x, s.y, { count: 5, dist: 30, colors: [color, 0xffffff], scale: 1.8 });
    tone({ freq: 1319, slideTo: 2093, duration: 0.15, type: "sine", volume: 0.05 });
    void flutter({ x: s.x + rand(-200, 200), y: s.y - 500 }, 1400).then(() => s.destroy());
  });
  const start = lawn();
  s.position.set(start.x + (start.x < HOUSE_X ? -400 : 400), start.y - 200);
  for (let i = 0; i < 5 && !leaving && !s.destroyed; i++) {
    const to = lawn();
    await flutter(to, Math.hypot(to.x - s.x, to.y - s.y) * 9 + 500);
    if (leaving || s.destroyed) return;
    // A rest with slow wing beats; nearby critters are delighted.
    flying = false;
    for (const c of critters) {
      if (Math.abs(c.sprite.x - s.x) < 160 && Math.abs(c.sprite.y - s.y) < 160 && !c.sleeping) {
        c.sprite.react("happy", 800);
        floatHearts(fx, c.sprite.x, c.sprite.y - 24 * C, { count: 1, scale: 1.4 });
      }
    }
    for (let j = 0; j < 4 && !leaving && !s.destroyed; j++) {
      s.texture = frames[j % 2];
      await wait(400);
    }
    flying = true;
    animate(s, frames, 120, () => flying);
  }
  if (!leaving && !s.destroyed) {
    leaving = true;
    await flutter({ x: s.x + rand(-300, 300), y: s.y - 500 }, 1600);
    s.destroy();
  }
}

/** Who may visit right now. */
function allowed(): VisitorKind[] {
  const out: VisitorKind[] = ["mouse"];
  if (!state.isNight && weather.kind !== "rain") out.push("bird");
  if (!state.isNight && weather.kind === "clear" && (SEASON === "spring" || SEASON === "summer")) out.push("butterfly");
  return out;
}

export async function visit(kind?: VisitorKind) {
  if (busy) return;
  const k = kind ?? allowed()[Math.floor(Math.random() * allowed().length)];
  busy = true;
  try {
    await { bird, mouse, butterfly }[k]();
  } finally {
    busy = false;
  }
}

/** Morning birdsong: a few rising and falling tweets, then (unless it rains) a bird drops by. */
hooks.sunrise = () => {
  const song = [1568, 1976, 2349, 1976, 2637, 2349, 1760, 2093];
  song.forEach((f, i) => setTimeout(() => tone({ freq: f, slideTo: f * (i % 2 ? 0.85 : 1.15), duration: 0.07, type: "sine", volume: 0.05 }), 400 + i * 140 + (i >= 4 ? 300 : 0)));
  if (weather.kind === "rain" || state.picnic) return;
  timer = rand(30, 60);
  setTimeout(() => void visit("bird"), 1800);
};

export function tickVisitors(dt: number) {
  if (busy || state.picnic) return;
  if ((timer -= dt) > 0) return;
  timer = rand(30, 60);
  void visit();
}
