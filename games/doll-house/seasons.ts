import { Graphics } from "pixi.js";
import { sparkleBurst } from "@shared/effects";
import { param } from "@shared/nav";
import { rand } from "@shared/random";
import { isChristmasTime } from "@shared/season";
import { tone } from "@shared/sound";
import { save } from "@shared/storage";
import { palette } from "@shared/theme";
import { IconButton } from "@shared/ui";
import { A, drawMoon, drawSnowman, drawSun, drawXmasTree, F, HOUSE_X, HOUSE_Y } from "./art";
import { pickWeather, type WeatherKind } from "./weather";
import { GAME_ID, GROUND_Y, SEASON, SNOWMAN_X, boing, critters, furnBack, fx, game, ground, place, rx, sky, state, tappable, tex, ui, weather, winter } from "./scene";
import type { XY } from "./scene";
import { FLOOR, drawLighting, lamps } from "./furniture";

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
export const dayNight = new IconButton(
  state.isNight ? sunTex : moonTex,
  () => {
    state.isNight = !state.isNight;
    save(`${GAME_ID}:night`, state.isNight);
    dayNight.setTexture(state.isNight ? sunTex : moonTex);
    // Lamps come on at night so it's never pitch black.
    if (state.isNight) for (const l of lamps) l.on = true;
    drawSky();
    drawGround();
    drawLighting();
    tone({ freq: state.isNight ? 392 : 784, slideTo: state.isNight ? 262 : 1047, duration: 0.25, type: "triangle", volume: 0.1 });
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
  const snowman = place(tex(drawSnowman()), SNOWMAN_X, GROUND_Y + 14, F * 1.3);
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

// The weather changes every few minutes (unless picked with ?weather=).
export let weatherTimer = rand(180, 360);
export let lightStep = 0;
export let lightTime = 0;
export function tickSeason(dt: number) {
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
