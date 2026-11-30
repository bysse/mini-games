import { Container, Sprite, Texture } from "pixi.js";
import { draggable } from "@shared/drag";
import { confettiRain, floatHearts, sparkleBurst } from "@shared/effects";
import { param } from "@shared/nav";
import { rand } from "@shared/random";
import { tone } from "@shared/sound";
import { chirp } from "@shared/voice";
import { load, save } from "@shared/storage";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { drawBasket, drawProduce, type PlantKind } from "../garden/art";
import { A, C, drawBlanket, drawVase, F, HOUSE_X } from "./art";
import { GAME_ID, GROUND_Y, critters, furnFront, fx, game, ground, hooks, place, state, tappable, tex, toWorld, ui, world } from "./scene";
import type { XY } from "./scene";
import { attach, table, tableItem } from "./furniture";
import { BLANKET_Y, PARTY_CX, zoomTo } from "./zoom";
import { endWish } from "./wishes";
import { CENTER_ABOVE_FEET, danceParty, targetPos } from "./critters";
import type { Critter } from "./critters";

// --- Picnic party: the garden harvest becomes a picnic on the lawn.

export const FOODS = ["carrot", "strawberry", "pumpkin"] as const satisfies readonly PlantKind[];
export const FLOWERS = ["tulip", "sunflower"] as const satisfies readonly PlantKind[];
/** The Garden's basket (shared storage key). */
export const BASKET_KEY = "garden:basket";
export const PARTY_MIN_FOOD = 3;
export type Basket = Partial<Record<PlantKind, number>>;
export const readBasket = (): Basket => {
  const b = load<Basket>(BASKET_KEY, {});
  return b && typeof b === "object" ? b : {};
};
export const countKinds = (b: Basket, kinds: readonly PlantKind[]) => kinds.reduce((n, k) => n + Math.max(0, b[k] ?? 0), 0);

export const partyBack = new Container(); // blanket and food, under the critters
world.addChildAt(partyBack, world.getChildIndex(ground) + 1);

// The picnic basket waits on the lawn when there's enough harvest.
export const picnic = new Container();
export const picnicBasket = new Sprite(tex(drawBasket()));
picnicBasket.anchor.set(0.5, 1);
export const peek = new Container();
picnic.addChild(peek, picnicBasket);
picnic.scale.set(F);
picnic.position.set(HOUSE_X + 200 * A - 62, GROUND_Y + 12); // by the corner, clear of the garden patch
furnFront.addChild(picnic);
tappable(picnic, () => startParty());

export function refreshPicnic() {
  const b = readBasket();
  picnic.visible = !state.picnic && countKinds(b, FOODS) >= PARTY_MIN_FOOD;
  peek.removeChildren().forEach((c) => c.destroy());
  const kinds = [...FOODS, ...FLOWERS].filter((k) => (b[k] ?? 0) > 0).slice(0, 3);
  kinds.forEach((k, i) => {
    const s = new Sprite(produceTex(k));
    s.anchor.set(0.5, 1);
    s.position.set((i - (kinds.length - 1) / 2) * 10, -13);
    peek.addChild(s);
  });
}
export const produceTexs = new Map<PlantKind, Texture>();
export function produceTex(k: PlantKind): Texture {
  let t = produceTexs.get(k);
  if (!t) produceTexs.set(k, (t = tex(drawProduce(k))));
  return t;
}

// Flowers from past picnics stand in a vase on the kitchen table.
export const VASE_KEY = `${GAME_ID}:vase`;
export let vaseFlowers = load<string[]>(VASE_KEY, []);
if (!Array.isArray(vaseFlowers)) vaseFlowers = [];
export const vase = place(tex(drawVase(vaseFlowers)), table.x + 34, table.y - 18 * F + 4, F);
attach(tableItem, vase);
export function refreshVase() {
  vase.visible = vaseFlowers.length > 0;
  if (vase.visible) vase.texture = tex(drawVase(vaseFlowers));
}
refreshVase();


export interface PartyFood {
  kind: PlantKind;
  sprite: Sprite;
  home: XY;
}
export let partyFoods: PartyFood[] = [];
export let partyBits: Container[] = [];
export const BLANKET_SCALE = F;
export const FOOD_SCALE = F;

export function partySpot(i: number, n: number): XY {
  // Half behind the blanket, half in front.
  const back = Math.ceil(n / 2);
  const row = i < back ? 0 : 1;
  const j = row ? i - back : i;
  const inRow = row ? n - back : back;
  const spread = Math.min(110, 680 / Math.max(1, inRow));
  const half = (40 * BLANKET_SCALE) / 2;
  // The front row stands clear of the blanket's edge so their heads don't hide the food.
  const feet = row === 0 ? BLANKET_Y - half + 6 : BLANKET_Y + half + 100;
  return { x: PARTY_CX + (j - (inRow - 1) / 2) * spread, y: feet - CENTER_ABOVE_FEET };
}

export function startParty() {
  const basket = readBasket();
  if (state.picnic || countKinds(basket, FOODS) < PARTY_MIN_FOOD) return;
  state.picnic = true;
  for (const c of critters) c.walk = null;
  endWish(false);
  refreshPicnic();
  zoomTo(null);

  // Lay out the blanket with the food in the middle and flowers at the corners.
  const blanket = new Sprite(tex(drawBlanket()));
  blanket.anchor.set(0.5);
  blanket.scale.set(BLANKET_SCALE);
  blanket.position.set(PARTY_CX, BLANKET_Y);
  partyBack.addChild(blanket);
  partyBits = [blanket];
  const foods = FOODS.flatMap((k) => Array<PlantKind>(Math.max(0, basket[k] ?? 0)).fill(k)).slice(0, 10);
  const perRow = Math.ceil(foods.length / 2);
  partyFoods = foods.map((kind, i) => {
    const row = i < perRow ? 0 : 1;
    const j = row ? i - perRow : i;
    const inRow = row ? foods.length - perRow : perRow;
    // Two rows far enough apart that the front food doesn't cover the back food.
    const home = { x: PARTY_CX + (j - (inRow - 1) / 2) * 52, y: BLANKET_Y - 22 + row * 48 };
    const s = new Sprite(produceTex(kind));
    s.anchor.set(0.5);
    s.scale.set(0);
    s.position.set(home.x, home.y);
    partyBack.addChild(s);
    setTimeout(() => void tween(250, (k) => s.scale.set(FOOD_SCALE * ease.outBack(k)), ease.linear, s), 300 + i * 70);
    const food = { kind, sprite: s, home };
    makeFoodDraggable(food);
    return food;
  });
  const flowers = FLOWERS.flatMap((k) => Array<PlantKind>(Math.min(2, Math.max(0, basket[k] ?? 0))).fill(k)).slice(0, 4);
  const corners: XY[] = [
    { x: PARTY_CX - 150, y: BLANKET_Y - 34 },
    { x: PARTY_CX + 150, y: BLANKET_Y - 34 },
    { x: PARTY_CX - 160, y: BLANKET_Y + 30 },
    { x: PARTY_CX + 160, y: BLANKET_Y + 30 },
  ];
  flowers.forEach((k, i) => {
    const s = new Sprite(produceTex(k));
    s.anchor.set(0.5);
    s.scale.set(F);
    s.position.set(corners[i].x, corners[i].y);
    partyBack.addChild(s);
    partyBits.push(s);
  });

  // Everyone hops out of the house and gathers round.
  critters.forEach((c, i) => {
    c.sleeping = false;
    c.sprite.calm();
    const to = partySpot(i, critters.length);
    const s = c.sprite;
    const x0 = s.x;
    const y0 = s.y;
    setTimeout(() => {
      s.zIndex = to.y;
      void tween(650, (k) => s.position.set(x0 + (to.x - x0) * k, y0 + (to.y - y0) * k - Math.sin(k * Math.PI) * 60), ease.linear, s).then(() => {
        s.react("happy", 600);
        void s.hop(16);
      });
    }, 200 + i * 90);
  });
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.12, type: "square", volume: 0.06 }), i * 110));
  setTimeout(danceParty, 700);
}

export function makeFoodDraggable(food: PartyFood) {
  const s = food.sprite;
  draggable(game, s, {
    onStart() {
      if (!state.picnic) return false;
      fx.addChild(s); // over the critters while carried
      s.scale.set(F * 1.4);
      tone({ freq: 500, slideTo: 800, duration: 0.06, type: "square", volume: 0.05 });
    },
    onMove(p) {
      const w = toWorld(p);
      s.position.set(w.x, w.y);
    },
    onEnd() {
      const c = critters
        .map((k) => ({ k, d: Math.hypot(k.sprite.x - s.x, k.sprite.y - s.y) }))
        .filter((x) => x.d < 26 * C)
        .sort((a, b) => a.d - b.d)[0]?.k;
      if (c && state.picnic) return feed(c, food);
      // Nobody there: back onto the blanket.
      partyBack.addChild(s);
      const x0 = s.x;
      const y0 = s.y;
      void tween(250, (k) => s.position.set(x0 + (food.home.x - x0) * k, y0 + (food.home.y - y0) * k), ease.outQuad, s);
      s.scale.set(FOOD_SCALE);
    },
  });
}

export function feed(c: Critter, food: PartyFood) {
  partyFoods = partyFoods.filter((f) => f !== food);
  food.sprite.destroy();
  const basket = readBasket();
  basket[food.kind] = Math.max(0, (basket[food.kind] ?? 0) - 1);
  save(BASKET_KEY, basket);
  c.sprite.react("munch", 900);
  void c.sprite.hop(24);
  floatHearts(fx, c.sprite.x, c.sprite.y - 40, { count: 4, spread: 20, scale: 1.8 });
  sparkleBurst(fx, c.sprite.x, c.sprite.y - 10, { count: 5, dist: 40, colors: [palette.peach, palette.lemon], scale: 2 });
  [300, 360, 420].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.06, type: "square", volume: 0.06 }), i * 120));
  setTimeout(() => chirp(c.owned.look, c.owned.name, { happy: true }), 450);
  if (!partyFoods.length) setTimeout(finale, 900);
}

export function finale() {
  if (!state.picnic) return;
  confettiRain(ui, game.view, 70);
  [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.13, type: "square", volume: 0.06 }), i * 120));
  state.dancing = 0;
  danceParty();
  // The flowers go home in the vase.
  const basket = readBasket();
  const picked = FLOWERS.flatMap((k) => Array<string>(Math.max(0, basket[k] ?? 0)).fill(k));
  if (picked.length) {
    vaseFlowers = [...vaseFlowers, ...picked].slice(-5);
    save(VASE_KEY, vaseFlowers);
    for (const k of FLOWERS) basket[k] = 0;
    save(BASKET_KEY, basket);
    refreshVase();
  }
  setTimeout(endParty, 3200);
}

export function endParty() {
  if (!state.picnic) return;
  state.picnic = false;
  for (const f of partyFoods) f.sprite.destroy();
  partyFoods = [];
  for (const b of partyBits) b.destroy();
  partyBits = [];
  // Everyone hops back to where they live.
  critters.forEach((c, i) => {
    const [tx, ty] = targetPos(c.place);
    const s = c.sprite;
    const x0 = s.x;
    const y0 = s.y;
    setTimeout(() => {
      void tween(600, (k) => s.position.set(x0 + (tx - x0) * k, y0 + (ty - y0) * k - Math.sin(k * Math.PI) * 60), ease.linear, s).then(() => {
        s.zIndex = ty;
        c.sleeping = c.place.spot === "bed";
        if (c.sleeping) s.react("blink", 0);
      });
    }, i * 60);
  });
  zoomTo(null);
  refreshPicnic();
}

refreshPicnic();

// Arriving from the Garden's basket: start the picnic straight away (once; a reload doesn't repeat it).
if (param("picnic")) {
  history.replaceState(null, "", location.pathname);
  setTimeout(() => startParty(), 700);
}
hooks.endParty = endParty;

export function tickPicnic(dt: number) {
  if (picnic.visible && Math.random() < dt * 0.8) sparkleBurst(fx, picnic.x + rand(-30, 30), picnic.y - rand(30, 70), { count: 1, dist: 10, scale: 2 });
}
