import { Container, Rectangle, Sprite } from "pixi.js";
import { tone } from "@shared/sound";
import { palette } from "@shared/theme";
import { drawEgg, drawNestBack, drawNestFront, eggFor } from "../egg-hatchery/art";
import { drawPatch } from "../garden/art";
import { A, BED_TOP, C, drawHouseTubBack, drawHouseTubFront, HOUSE_TUB_FOAM, HOUSE_TUB_H, HOUSE_TUB_W, drawBall, drawBed, drawBlocks, drawCake, drawCeilingLamp, drawFloorLamp, drawFridge, drawGate, drawNightLight, drawPlant, drawRadio, drawSlide, drawSofa, drawStove, drawTable, drawToyBox, drawVanity, F, HOUSE_X, roomDesign, ROOMS, SOFA_SEAT, standY } from "./art";
import { GROUND_Y, ROOM_COUNT, boing, furnBack, furnFront, glowMask, glows, night, place, rx, ry, state, tappable, tex } from "./scene";

/** Furniture in the six rooms, the lamps and the lighting. */
export interface Lamp {
  room: number;
  on: boolean;
  x: number;
  y: number;
}
export const lamps: Lamp[] = [];
export function lamp(room: number, sprite: Sprite, lightX: number, lightY: number) {
  lamps.push({ room, on: false, x: lightX, y: lightY });
  tappable(sprite, () => toggleLamp(room, sprite));
}

export const S = ROOMS.map((_, i) => standY(i));
export const FLOOR = (room: number) => S[room] + 4;

// 0 Bedroom: bed, floor lamp, vanity mirror.
export const bed = place(tex(drawBed()), rx(0, 0.28), FLOOR(0), F);
export const BED_STAND = FLOOR(0) - (22 - BED_TOP + 1) * F + 4;
export const bedLamp = place(tex(drawFloorLamp(palette.lemon)), rx(0, 0.6), FLOOR(0), F);
lamp(0, bedLamp, bedLamp.x, bedLamp.y - 34 * F);
export const vanity = place(tex(drawVanity()), rx(0, 0.84), FLOOR(0), F);

// 1 Nursery: nest with an egg, toy blocks, star night light.
export const nestLook = { ...eggFor(palette.lavender), pattern: "hearts" as const };
export const nestEgg = new Container();
export const nb = new Sprite(tex(drawNestBack()));
nb.anchor.set(0.5);
nb.y = -2;
export const egg = new Sprite(tex(drawEgg(nestLook)));
egg.anchor.set(0.5, 1);
export const nf = new Sprite(tex(drawNestFront()));
nf.anchor.set(0.5);
nf.y = -1;
nestEgg.addChild(nb, egg, nf);
// The egg is Egg Hatchery art at critter resolution, so it shows at the critters' pixel size.
nestEgg.scale.set(C);
nestEgg.position.set(rx(1, 0.3), FLOOR(1) - 8);
furnBack.addChild(nestEgg);
export const blocks = place(tex(drawBlocks()), rx(1, 0.82), FLOOR(1), F);
export const nightLight = place(tex(drawNightLight()), rx(1, 0.6), ry(1, 0.28), F, furnBack, 0.5);
lamp(1, nightLight, nightLight.x, nightLight.y);

// 2 Living room: floor lamp, sofa, radio.
export const livingLamp = place(tex(drawFloorLamp(palette.peach)), rx(2, 0.08), FLOOR(2), F);
lamp(2, livingLamp, livingLamp.x, livingLamp.y - 34 * F);
export const sofa = place(tex(drawSofa()), rx(2, 0.45), FLOOR(2), F);
export const SOFA_STAND = FLOOR(2) - (26 - SOFA_SEAT + 1) * F + 6;
export const radio = place(tex(drawRadio()), rx(2, 0.85), FLOOR(2), F);

// 3 Kitchen: fridge, stove with a pot, table with a cake, pendant lamp.
export const fridgeClosed = tex(drawFridge(false));
export const fridgeOpen = tex(drawFridge(true));
export const fridge = place(fridgeClosed, rx(3, 0.12), FLOOR(3), F);
export const stove = place(tex(drawStove()), rx(3, 0.36), FLOOR(3), F);
export const table = place(tex(drawTable()), rx(3, 0.74), FLOOR(3), F);
export const cake = place(tex(drawCake()), table.x, table.y - 18 * F + 4, F);
export const kitchenLamp = place(tex(drawCeilingLamp(palette.lemon)), rx(3, 0.72), roomDesign(3).y, F, furnBack, 0);
lamp(3, kitchenLamp, kitchenLamp.x, kitchenLamp.y + 17 * F);

// 4 Playroom: slide, ball, toy box (opens Bubble Pop and Critter Match), plant, lamp.
export const slide = place(tex(drawSlide()), rx(4, 0.3), FLOOR(4), F);
export const toyClosed = tex(drawToyBox(false));
export const toyOpen = tex(drawToyBox(true));
export const toyBox = place(toyClosed, rx(4, 0.765), FLOOR(4), F);
export const ball = place(tex(drawBall()), rx(4, 0.58), FLOOR(4), F);
export const plant = place(tex(drawPlant()), rx(4, 0.935), FLOOR(4), F);
export const playLamp = place(tex(drawCeilingLamp(palette.lavender)), rx(4, 0.62), roomDesign(4).y, F, furnBack, 0);
lamp(4, playLamp, playLamp.x, playLamp.y + 17 * F);

// 5 Bathroom: tub (the Spa's tub, drawn at doll-house size), ceiling lamp.
export const TUB_SCALE = F;
export const TUB_X = rx(5, 0.52);
export const tubFront = place(tex(drawHouseTubFront()), TUB_X, FLOOR(5), F, furnFront);
/** Top of the tub front art (its foam), below the 1 px outline margin. */
export const tubTop = FLOOR(5) - (HOUSE_TUB_FOAM + HOUSE_TUB_H + 1) * F;
export const tubBack = place(tex(drawHouseTubBack()), TUB_X, tubTop + 8 * F, F);
export const bathLamp = place(tex(drawCeilingLamp()), rx(5, 0.14), roomDesign(5).y, F, furnBack, 0);
lamp(5, bathLamp, bathLamp.x, bathLamp.y + 17 * F);
// Garden: a gate on the lawn left of the house leads to Way Home.
/** Lawn kept in view beside the house when zoomed out (gate on the left, garden on the right). */
export const gateClosed = tex(drawGate(false));
export const gateOpen = tex(drawGate(true));
export const gate = place(gateClosed, HOUSE_X - 34, GROUND_Y + 10, F);
// ...and a garden patch on the right leads to the Garden.
export const patch = place(tex(drawPatch()), HOUSE_X + 200 * A + 34, GROUND_Y + 10, F);

// The tub front is drawn in front of critters but must not steal their touches;
// the tub back (behind critters) takes taps for the whole tub instead.
tubFront.eventMode = "none";
tubBack.hitArea = new Rectangle(-HOUSE_TUB_W / 2, -7, HOUSE_TUB_W, 31);

// --- Lighting

export function drawLighting() {
  night.clear();
  glows.clear();
  glowMask.clear();
  for (let i = 0; i < ROOM_COUNT; i++) {
    const r = roomDesign(i);
    glowMask.rect(r.x, r.y, r.w, r.h);
    const l = lamps.find((x) => x.room === i);
    if (state.isNight) night.rect(r.x, r.y, r.w, r.h).fill({ color: 0x1b1640, alpha: l?.on ? 0.12 : 0.5 });
    if (l?.on) {
      glows.circle(l.x, l.y, state.isNight ? 95 : 50).fill({ color: palette.lemon, alpha: state.isNight ? 0.22 : 0.18 });
      glows.circle(l.x, l.y, state.isNight ? 42 : 24).fill({ color: 0xffffff, alpha: 0.25 });
    }
  }
  glowMask.fill(0xffffff);
}

export function toggleLamp(room: number, s: Sprite) {
  const l = lamps.find((x) => x.room === room)!;
  l.on = !l.on;
  boing(s);
  tone({ freq: l.on ? 880 : 440, duration: 0.06, type: "square", volume: 0.06 });
  drawLighting();
}

// The egg in the nest wobbles now and then.
export let eggWobble = 0;
export let eggT = 0;
export const wobbleEgg = (a: number) => (eggWobble = Math.max(eggWobble, a));
export function tickEgg(dt: number) {
  eggT += dt * 16;
  eggWobble *= Math.pow(0.05, dt);
  if (Math.random() < dt * 0.25) wobbleEgg(0.12);
  egg.rotation = Math.sin(eggT) * eggWobble;
}

tappable(blocks, () => {
  boing(blocks);
  [523, 659, 784].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.07, type: "square", volume: 0.05 }), i * 70));
});
tappable(plant, () => {
  boing(plant);
  tone({ freq: 300, slideTo: 500, duration: 0.12, type: "triangle", volume: 0.06 });
});
tappable(sofa, () => {
  boing(sofa);
  tone({ freq: 200, slideTo: 380, duration: 0.15, type: "sine", volume: 0.12 });
});
tappable(bed, () => boing(bed));
tappable(table, () => boing(table));
