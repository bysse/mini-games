import { Graphics } from "pixi.js";
import { sparkleBurst } from "@shared/effects";
import { param } from "@shared/nav";
import { rand } from "@shared/random";
import { isChristmasTime, isNightTime, nextSunChange } from "@shared/season";
import { tone } from "@shared/sound";
import { save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton } from "@shared/ui";
import { A, drawMoon, drawSnowman, drawSun, drawXmasTree, F, HOUSE_X, HOUSE_Y } from "./art";
import { pickWeather, type WeatherKind } from "./weather";
import { GROUND_Y, NIGHT_KEY, SEASON, SNOWMAN_X, boing, critters, dragging, furnBack, fx, game, ground, hooks, place, rx, sky, startHold, state, tappable, tex, ui, weather, winter } from "./scene";
import type { NightHold, XY } from "./scene";
import { FLOOR, addLateObstacle, bed, drawLighting, lamps } from "./furniture";
import { drop, isFree, tapCritter, type Critter } from "./critters";

// --- Day / night, sky, grass and weather
export const skyStars = Array.from({ length: 40 }, () => [Math.random(), Math.random() * 0.8, Math.random()] as const);
export const WEATHERS: WeatherKind[] = ["clear", "rain", "snow", "leaves"];
export const forcedWeather = WEATHERS.find((w) => w === param("weather"));
weather.set(forcedWeather ?? pickWeather(SEASON), true);
export let skyWeather = weather.kind;

export function drawSky() {
  const v = game.view;
  sky.clear();
  const grey = skyWeather === "rain";
  const daySky = grey ? 0xa9c3d6 : skyWeather === "snow" ? 0xd3e2f0 : 0xbfe6ff;
  sky.rect(v.x, v.y, v.width, v.height).fill(state.isNight ? (grey ? 0x24233f : 0x2b2a5a) : daySky);
  if (state.isNight) {
    for (const [fx0, fy0, s] of skyStars) {
      sky.rect(Math.round(v.x + fx0 * v.width), Math.round(v.y + fy0 * v.height * 0.8), s > 0.7 ? 8 : 4, s > 0.7 ? 8 : 4);
    }
    sky.fill(palette.lemon);
    sky.circle(v.x + v.width - 90, v.y + 200, 30).fill(0xfff6c8);
    sky.circle(v.x + v.width - 78, v.y + 190, 27).fill(0x2b2a5a);
  } else {
    if (!grey) sky.circle(v.x + 80, v.y + 190, 36).fill(skyWeather === "snow" ? 0xfff3c0 : palette.lemon);
    const cloud = (x: number, y: number) => sky.rect(x, y, 96, 24).rect(x + 16, y - 16, 48, 16).rect(x + 48, y - 28, 32, 12);
    cloud(v.x + v.width - 150, v.y + 300);
    cloud(v.x + 20, v.y + 380);
    cloud(v.x + v.width - 130, v.y + 560);
    if (grey) cloud(v.x + v.width / 2 - 60, v.y + 120);
    sky.fill(grey ? 0xe2e8ef : 0xffffff);
  }
}
game.onResize(drawSky);

export function drawGround() {
  ground.clear();
  // Snow lies on the lawn all winter; autumn grass is a little golden.
  const [grass, edge] = winter
    ? state.isNight ? [0x8f9cc0, 0x7a88ad] : [0xf3f7ff, 0xd5e1f2]
    : SEASON === "autumn"
      ? state.isNight ? [0x5a7a5e, 0x48664c] : [0xb8dc94, 0x9cc87a]
      : state.isNight ? [0x4f7a6a, 0x3f6458] : [0x9edfa5, 0x7cc98a];
  ground.rect(-2000, GROUND_Y, 5000, 2000).fill(grass);
  ground.rect(-2000, GROUND_Y, 5000, 8).fill(edge);
  for (let x = -640; x < 1700; x += 64) {
    if (x > HOUSE_X - 40 && x < HOUSE_X + 700) continue;
    if (winter) {
      ground.rect(x + 18, GROUND_Y + 22, 12, 4).fill(state.isNight ? 0x7a88ad : 0xdfe8f6); // little drifts
      continue;
    }
    if (SEASON === "autumn") {
      ground.rect(x + 20, GROUND_Y + 20, 8, 4).fill(x % 128 ? 0xe07a5f : 0xf2a65a); // fallen leaves
      continue;
    }
    ground.rect(x + 20, GROUND_Y + 16, 8, 8).fill(x % 128 ? palette.pink : palette.lemon);
    ground.rect(x + 22, GROUND_Y + 24, 4, 10).fill(0x5fbf8f);
  }
}

// --- Day/night button

export const sunTex = tex(drawSun());
export const moonTex = tex(drawMoon());
/** Turn night on or off: sky, grass, lamps and the button's icon. */
function setNight(night: boolean) {
  state.isNight = night;
  dayNight.setTexture(night ? sunTex : moonTex);
  // Lamps come on at night so it's never pitch black.
  if (night) for (const l of lamps) l.on = true;
  drawSky();
  drawGround();
  drawLighting();
  tone({ freq: night ? 392 : 784, slideTo: night ? 262 : 1047, duration: 0.25, type: "triangle", volume: 0.1 });
}

/** Until when (ms since epoch) a tap on the button overrides the clock. */
let heldUntil = startHold?.until ?? 0;

export const dayNight = new IconButton(
  state.isNight ? sunTex : moonTex,
  () => {
    setNight(!state.isNight);
    heldUntil = nextSunChange();
    save<NightHold>(NIGHT_KEY, { night: state.isNight, until: heldUntil });
    if (state.isNight) for (const c of critters) if (!c.sleeping) c.sprite.react("blink", 600);
  },
  { size: 104, iconScale: 3, color: palette.sky },
);
ui.addChild(dayNight);
game.onResize((v) => dayNight.position.set(v.x + v.width - 74, v.y + 74));
if (state.isNight) for (const l of lamps) l.on = true;

// --- Seasons: a snowman on the lawn in winter; in December a tree in the
// nursery and twinkling lights along the roof.

if (winter) {
  const snowman = place(tex(drawSnowman()), SNOWMAN_X, GROUND_Y + 14, F);
  tappable(snowman, () => {
    boing(snowman);
    sparkleBurst(fx, snowman.x, snowman.y - snowman.height * 0.6, { count: 6, dist: 40, colors: [0xffffff, palette.sky], scale: 2.2 });
    tone({ freq: 1047, slideTo: 1568, duration: 0.12, type: "sine", volume: 0.07 });
  });
}

export const roofLights = new Graphics();
roofLights.eventMode = "none";
export const lightSpots: XY[] = [];
if (isChristmasTime()) {
  const tree = place(tex(drawXmasTree()), rx(1, 0.62), FLOOR(1), F);
  // Something carried into the nursery before December may stand where the tree goes.
  addLateObstacle(tree, 1);
  tappable(tree, () => {
    boing(tree);
    sparkleBurst(fx, tree.x, tree.y - tree.height * 0.6, { count: 8, dist: 45, scale: 2.2 });
    [1319, 1568, 2093].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.1, type: "sine", volume: 0.06 }), i * 90));
  });
  // Bulbs just inside the roof's two slopes (house pixels: (2,39) → (100,2) → (198,39)).
  for (const [a, b] of [[[4, 39], [100, 4]], [[100, 4], [196, 39]]] as const) {
    for (let i = 1; i < 12; i++) {
      const k = i / 12;
      lightSpots.push({ x: HOUSE_X + (a[0] + (b[0] - a[0]) * k) * A, y: HOUSE_Y + (a[1] + (b[1] - a[1]) * k + 2) * A });
    }
  }
  furnBack.addChild(roofLights);
}
export const BULBS = [palette.pink, palette.lemon, palette.sky, palette.mint];
export function drawRoofLights(step: number) {
  roofLights.clear();
  lightSpots.forEach((p, i) => {
    const c = BULBS[(i + step) % BULBS.length];
    if (state.isNight) roofLights.circle(p.x, p.y, 9).fill({ color: c, alpha: 0.35 });
    roofLights.circle(p.x, p.y, 4.5).fill(c);
  });
}
drawRoofLights(0);

// --- The clock: at sunset and sunrise (19:00 and 07:00) night falls or the
// day begins by itself, unless a tap on the button still holds.

/** A sleepy yawn: eyes shut, a slow stretch and a little sigh. */
export function yawn(c: Critter) {
  const s = c.sprite;
  s.react("blink", 1400);
  void tween(1000, (t) => s.scale.set(1 - Math.sin(t * Math.PI) * 0.04, 1 + Math.sin(t * Math.PI) * 0.08), ease.linear, s).then(() => s.scale.set(1));
  tone({ freq: rand(330, 440), slideTo: 196, duration: 0.5, type: "sine", volume: 0.05 });
}

/** Night falls while playing: awake critters yawn and a couple of them go to bed. */
export function nightfall() {
  const awake = critters.filter((c) => !c.sleeping && !dragging(c));
  awake.forEach((c, i) => setTimeout(() => !c.sprite.destroyed && !c.sleeping && !dragging(c) && yawn(c), 300 + i * 250));
  if (state.picnic) return;
  // The bed fits two, side by side.
  const slots = [-0.2, 0.2].filter((k) => !critters.some((c) => c.place.spot === "bed" && Math.sign(c.sprite.x - bed.x) === Math.sign(k)));
  const sleepy = critters.filter(isFree).sort(() => Math.random() - 0.5);
  slots.slice(0, 2).forEach((k, i) => {
    const c = sleepy[i];
    if (!c) return;
    const s = c.sprite;
    setTimeout(() => {
      if (s.destroyed || !isFree(c) || state.picnic) return;
      // Off upstairs: fade out here, and in again on the bed.
      void tween(300, (t) => (s.alpha = 1 - t), ease.linear, s).then(() => {
        drop(c, { x: bed.x + bed.width * k, y: bed.y - bed.height * 0.5 });
        setTimeout(() => !s.destroyed && void tween(300, (t) => (s.alpha = t), ease.linear, s), 450);
      });
    }, 2000 + i * 900);
  });
}

/** The sun comes up while playing: sleepers wake up with a stretch and a hop (birds sing, see visitors.ts). */
export function sunrise() {
  critters.forEach((c, i) => {
    if (!c.sleeping || dragging(c)) return;
    setTimeout(() => {
      if (c.sprite.destroyed || !c.sleeping) return;
      // Out of bed, the way a tap wakes it, so it isn't back asleep after a reload.
      tapCritter(c);
      c.sprite.react("happy", 900);
    }, 1200 + i * 300);
  });
  hooks.sunrise();
}

let clockTime = 0;
/** Every few seconds: has the clock passed sunset or sunrise (and no button tap still holds)? */
function tickClock(dt: number) {
  if ((clockTime += dt) < 5) return;
  clockTime = 0;
  if (Date.now() < heldUntil) return;
  if (heldUntil) {
    heldUntil = 0;
    save(NIGHT_KEY, null);
  }
  const night = isNightTime();
  if (night === state.isNight) return;
  setNight(night);
  if (night) nightfall();
  else sunrise();
}

// The weather changes every few minutes (unless picked with ?weather=).
export let weatherTimer = rand(180, 360);
export let lightStep = 0;
export let lightTime = 0;
export function tickSeason(dt: number) {
  tickClock(dt);
  weather.update(dt);
  if (weather.kind !== skyWeather) {
    skyWeather = weather.kind;
    drawSky();
  }
  if (!forcedWeather && (weatherTimer -= dt) <= 0) {
    weatherTimer = rand(180, 360);
    weather.set(pickWeather(SEASON, weather.kind));
  }
  if (lightSpots.length && (lightTime += dt) > 0.6) {
    lightTime = 0;
    drawRoofLights(++lightStep);
  }
}
