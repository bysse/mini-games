import { Container, Texture } from "pixi.js";
import { hasWings, type CritterLook } from "@shared/critter";
import { critterTexture } from "@shared/critter-sprite";
import { gameHref } from "@shared/nav";
import { rand } from "@shared/random";
import { tone } from "@shared/sound";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton } from "@shared/ui";
import { drawSpaIcon } from "../critter-spa/art";
import { drawEgg } from "../egg-hatchery/art";
import { drawBubble } from "../bubble-pop/art";
import { drawCafeIcon } from "../critter-cafe/art";
import { drawWayHomeCard } from "../way-home/art";
import { drawPatch } from "../garden/art";
import { drawBakeryIcon } from "../bakery/art";
import { drawWingsIcon } from "../sky-hop/art";
import { drawRainbowSlideIcon } from "../rainbow-slide/art";
import { drawPenguinSlideIcon } from "../penguin-slide/art";
import { drawStarrySkyIcon } from "../starry-sky/art";
import { drawOwlNightHuntIcon } from "../owl-night-hunt/art";
import { drawCrystalCaveIcon } from "../crystal-cave/art";
import { drawLanternNightIcon } from "../lantern-night/art";
import { C, drawCards, drawGoArrow, drawPuff, F, roomDesign } from "./art";
import { GAME_ID, boing, critters, floatSprite, fx, rx, tappable, tex, world } from "./scene";
import { TUB_X, cake, gate, table, gateClosed, gateOpen, itemOf, nestEgg, nestLook, patch, roomOf, stove, toyBox, toyClosed, toyOpen, tubBack, tubFront, vanity, wobbleEgg } from "./furniture";
import type { Critter } from "./critters";

// --- Portals to the other games (buttons live in the world but keep their screen size)

export const goArrow = tex(drawGoArrow());
export let portal: Container | null = null;
export let portalTime = 0;
export const defaultLook: CritterLook = {
  species: "bunny",
  color: palette.pink,
  eyes: "sparkle",
  mouth: "smile",
  cheeks: true,
  accessory: "none",
  pattern: "none",
};

export interface PortalTarget {
  icon: Texture;
  iconScale: number;
  href: string;
}

/** Big round button(s) over a piece of furniture; several targets sit side by side. */
export function showPortal(x: number, y: number, ...targets: PortalTarget[]) {
  hidePortal();
  const c = new Container();
  const gap = 160;
  targets.forEach(({ icon, iconScale, href }, i) => {
    const go = () => {
      tone({ freq: 660, slideTo: 1320, duration: 0.18, type: "square", volume: 0.07 });
      location.href = href;
    };
    const btn = new IconButton(icon, go, { size: 120, iconScale, color: palette.lemon });
    const arrow = new IconButton(goArrow, go, { size: 56, iconScale: 2, color: palette.pink });
    const bx = (i - (targets.length - 1) / 2) * gap;
    btn.x = bx;
    arrow.position.set(bx + 58, 40);
    c.addChild(btn, arrow);
  });
  c.position.set(x, y);
  c.scale.set(0);
  fx.addChild(c);
  tone({ freq: 520, slideTo: 780, duration: 0.1, type: "square", volume: 0.06 });
  portal = c;
  portalTime = 0;
}

export function hidePortal() {
  if (!portal) return;
  const p = portal;
  portal = null;
  const s0 = p.scale.x;
  void tween(150, (t) => p.scale.set(s0 * (1 - t)), ease.inQuad, p).then(() => p.destroy({ children: true }));
}

export const from = { from: GAME_ID };
export const lookOf = (c?: Critter) => c?.owned.look ?? critters[0]?.owned.look ?? defaultLook;
export const spaPortal = (c?: Critter) =>
  showPortal(TUB_X, roomDesign(5).y + 40, {
    icon: Texture.from(drawSpaIcon(lookOf(c))),
    iconScale: 2.4,
    href: gameHref("critter-spa", { ...from, critter: c?.owned.id }),
  });
export const mirrorPortal = (c?: Critter) =>
  showPortal(vanity.x - 20, roomDesign(roomOf(vanity)).y + 40, {
    icon: critterTexture({ ...lookOf(c), accessory: c ? c.owned.look.accessory : "crown" }),
    iconScale: 1.9,
    href: gameHref("face-maker", { ...from, critter: c?.owned.id }),
  });
export const nestPortal = () => showPortal(nestEgg.x, roomDesign(1).y + 40, { icon: tex(drawEgg(nestLook, 1)), iconScale: 2.2, href: gameHref("egg-hatchery", from) });
export const cafePortal = (c?: Critter) =>
  showPortal(stove.x, roomDesign(3).y + 40, { icon: tex(drawCafeIcon()), iconScale: 2.2, href: gameHref("critter-cafe", { ...from, critter: c?.owned.id }) });
export const bakeryPortal = () =>
  showPortal(cake.x, roomDesign(roomOf(table)).y + 40, { icon: tex(drawBakeryIcon()), iconScale: 1.9, href: gameHref("bakery", from) });
export let gateTimer = 0;
export const gatePortal = (c?: Critter) => {
  gate.texture = gateOpen;
  boing(gate);
  tone({ freq: 300, slideTo: 520, duration: 0.2, type: "triangle", volume: 0.08 });
  clearTimeout(gateTimer);
  gateTimer = window.setTimeout(() => {
    if (!gate.destroyed) gate.texture = gateClosed;
  }, 2500);
  showPortal(gate.x + 30, gate.y - gate.height - 50, {
    icon: tex(drawWayHomeCard()),
    iconScale: 1.8,
    href: gameHref("way-home", { ...from, critter: c?.owned.id }),
  });
};
export const gardenPortal = (c?: Critter) => {
  boing(patch);
  tone({ freq: 392, slideTo: 660, duration: 0.15, type: "triangle", volume: 0.08 });
  showPortal(patch.x - 30, patch.y - patch.height - 50, {
    icon: tex(drawPatch()),
    iconScale: 2.2,
    href: gameHref("garden", { ...from, critter: c?.owned.id }),
  });
};
export let toyTimer = 0;
export const toyPortal = () => {
  toyBox.texture = toyOpen;
  boing(toyBox);
  tone({ freq: 392, slideTo: 784, duration: 0.15, type: "triangle", volume: 0.08 });
  clearTimeout(toyTimer);
  toyTimer = window.setTimeout(() => {
    if (!toyBox.destroyed) toyBox.texture = toyClosed;
  }, 2500);
  showPortal(
    // Both buttons side by side over the toy box's room, a little left of the box.
    rx(itemOf(toyBox).room, Math.max(0.3, Math.min(0.7, itemOf(toyBox).fx - 0.145))),
    roomDesign(itemOf(toyBox).room).y + 40,
    { icon: tex(drawBubble(palette.sky)), iconScale: 2, href: gameHref("bubble-pop", from) },
    { icon: tex(drawCards()), iconScale: 3, href: gameHref("critter-match", from) },
  );
};

// --- Trait games: only critters with something special (wings, …) can play
// them. Tapping such a critter pops a button over it; adding a game is one
// entry here.

export interface TraitGame {
  /** Does this critter have the trait? */
  has: (look: CritterLook) => boolean;
  icon: (look: CritterLook) => Texture;
  iconScale: number;
  /** Game folder under games/. */
  game: string;
}

const wingsTex = tex(drawWingsIcon());
const rainbowTex = tex(drawRainbowSlideIcon());
const penguinTex = tex(drawPenguinSlideIcon());
const starryTex = tex(drawStarrySkyIcon());
const owlHuntTex = tex(drawOwlNightHuntIcon());
const crystalTex = tex(drawCrystalCaveIcon());
const lanternTex = tex(drawLanternNightIcon());
export const traitGames: TraitGame[] = [
  { has: hasWings, icon: () => wingsTex, iconScale: 3, game: "sky-hop" },
  { has: (look) => look.species === "unicorn", icon: () => rainbowTex, iconScale: 4, game: "rainbow-slide" },
  { has: (look) => look.species === "penguin", icon: () => penguinTex, iconScale: 4, game: "penguin-slide" },
  { has: (look) => look.pattern === "stars", icon: () => starryTex, iconScale: 4, game: "starry-sky" },
  { has: (look) => look.species === "owl", icon: () => owlHuntTex, iconScale: 3, game: "owl-night-hunt" },
  { has: (look) => look.shiny === true, icon: () => crystalTex, iconScale: 3, game: "crystal-cave" },
  { has: (look) => look.species === "dragon", icon: () => lanternTex, iconScale: 3, game: "lantern-night" },
];

/** Show the trait games a critter can play over its head; false if it has none. */
export function traitPortal(c: Critter): boolean {
  const look = c.owned.look;
  const open = traitGames.filter((t) => t.has(look));
  if (!open.length) return false;
  showPortal(
    c.sprite.x,
    c.sprite.y - 30 * C,
    ...open.map((t) => ({ icon: t.icon(look), iconScale: t.iconScale, href: gameHref(t.game, { ...from, critter: c.owned.id }) })),
  );
  return true;
}

tappable(tubBack, () => (boing(tubFront), spaPortal()));
tappable(vanity, () => (boing(vanity), mirrorPortal()));
tappable(nestEgg, () => (wobbleEgg(0.3), nestPortal()));
tappable(toyBox, toyPortal);
tappable(gate, () => gatePortal());
tappable(patch, () => gardenPortal());
export const puffTex = tex(drawPuff());
tappable(stove, () => {
  boing(stove);
  for (let i = 0; i < 5; i++) setTimeout(() => floatSprite(puffTex, stove.x + rand(-12, 12), stove.y - 34 * F, F), i * 120);
  [262, 330, 262].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.05, type: "sine", volume: 0.1 }), i * 90));
  cafePortal();
});

/** Keep the portal button the same size on screen at any zoom, pulsing gently. */
export function tickPortal(dt: number) {
  if (!portal) return;
  portalTime += dt;
  const grow = Math.min(1, portalTime / 0.25);
  const pulse = portalTime > 0.3 ? 1 + Math.max(0, Math.sin(portalTime * 6)) * 0.06 : 1;
  portal.scale.set((ease.outBack(grow) * pulse) / world.scale.x);
  if (portalTime > 7) hidePortal();
}
