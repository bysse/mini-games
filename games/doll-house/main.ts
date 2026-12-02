/**
 * The Doll House: the collection's home. This file starts everything and runs
 * the frame loop; the parts live beside it, each importing only the ones
 * listed before it:
 *
 *   scene      the game, layers, house, shared helpers and state
 *   furniture  the rooms' furniture, lamps and lighting
 *   portals    buttons that open the other games
 *   cake       the Bakery's cake on the kitchen table, bite by bite
 *   zoom       zooming into rooms, the arrows and the house button
 *   wishes     a critter now and then dreams of something
 *   critters   placing, dragging, dropping, friends, wandering, the radio
 *   picnic     the garden harvest becomes a picnic on the lawn
 *   mail       postcards on the fridge and the mailbox
 *   seasons    sky, grass, weather, day/night and seasonal decorations
 *   yard       ball games for critters out on the lawn
 *   visitors   a bird, a mouse or a butterfly drops by
 *   props      curtains, fridge snacks and bath bubbles to tap
 *   arrange    hold furniture until it wiggles, then carry it somewhere else
 */
import "@shared/base.css";
import { Container, Sprite, Ticker } from "pixi.js";
import { getCollection, type OwnedCritter } from "@shared/collection";
import { musicMood } from "@shared/music";
import { palette } from "@shared/theme";
import { toast } from "@shared/ui";
import { roomDesign, THOUGHT_CENTER } from "./art";
import { app, critters, state, text, ui, world } from "./scene";
import { ball, bathLamp, bed, bedLamp, cake, drawLighting, fridge, gate, items, kitchenLamp, livingLamp, nestEgg, nightLight, patch, plant, playLamp, radio, slide, sofa, stove, table, tickEgg, toyBox, tubBack, vanity } from "./furniture";
import { nestPortal, portal, portalTime, tickPortal } from "./portals";
import { updateZoomUi, zoomTo } from "./zoom";
import { makeWish, thoughtTex, tickWish, wish } from "./wishes";
import { tripPickerState } from "./trip";
import type { WishKind } from "./wishes";
import { addCritterToHouse, comeBack, places, savePlaces, startIdle, startStroll, type IdleKind, tickCritters, tickRadio, tickDance, tickFriends, tickWander, validPlace } from "./critters";
import { partyFoods, picnic, startParty, tickPicnic, vaseFlowers } from "./picnic";
import { mailUp, mailbox, postcardLayer, tickMail } from "./mail";
import { drawGround, tickSeason } from "./seasons";
import { tickYard, yardBusy } from "./yard";
import { tickVisitors, visit, type VisitorKind } from "./visitors";
import { bubbles, curtains, fridgeIsOpen, snacks, spawnBubble, tickProps } from "./props";
import { tickArrange } from "./arrange";

// --- Start

const owned = getCollection().filter((c) => c && c.look);
// Critters with a saved place first, so new ones find the free spots around them.
const placed = (o: OwnedCritter) => validPlace(places[o.id]);
[...owned.filter(placed), ...owned.filter((o) => !placed(o))].forEach(addCritterToHouse);
savePlaces();
drawGround();
drawLighting();
updateZoomUi();

if (owned.length === 0) {
  setTimeout(() => {
    void toast(ui, text.empty, 512, 660, { color: palette.lemon, ms: 3200, fontSize: 44 });
    nestPortal();
  }, 600);
}

app.ticker.add((ticker: Ticker) => {
  const dt = ticker.deltaMS / 1000;
  tickCritters(dt);
  if (!state.picnic) {
    tickFriends(dt);
    tickWish(dt);
    tickWander(dt);
    tickYard(dt);
  }
  tickVisitors(dt);
  tickSeason(dt);
  tickMail(dt);
  tickPicnic(dt);
  tickEgg(dt);
  tickPortal(dt);
  tickDance(dt);
  tickRadio(dt);
  tickProps(dt);
  tickArrange(dt);
});

// Positions on screen for automated browser tests (dev server only).
if (import.meta.env.DEV) {
  const screen = (x: number, y: number) => {
    const g = world.toGlobal({ x, y });
    return { x: Math.round(g.x), y: Math.round(g.y) };
  };
  const things: Record<string, Sprite | Container> = { bed, sofa, vanity, slide, ball, fridge, stove, tub: tubBack, radio, nest: nestEgg, toyBox, cake, table, gate, patch, plant, bedLamp, livingLamp, nightLight, kitchenLamp, playLamp, bathLamp };
  (window as unknown as { dollHouse: unknown }).dollHouse = {
    critter: (id: string) => {
      const c = critters.find((k) => k.owned.id === id)!;
      return screen(c.sprite.x, c.sprite.y);
    },
    thing: (name: string) => {
      const s = things[name];
      const b = s.getLocalBounds();
      return screen(s.x + (b.x + b.width / 2) * s.scale.x, s.y + (b.y + b.height / 2) * s.scale.y);
    },
    room: (i: number) => {
      const r = roomDesign(i);
      return screen(r.x + r.w * 0.5, r.y + r.h * 0.35);
    },
    get zoom() {
      return state.zoomRoom;
    },
    /** Where each movable piece of furniture is: its room and position across it. */
    furniture: () => Object.fromEntries(items.map((it) => [it.id, { room: it.room, fx: Math.round(it.fx * 1000) / 1000 }])),
    wish: (id?: string, kind?: WishKind) => makeWish({ c: critters.find((k) => k.owned.id === id), kind }),
    party: () => startParty(),
    get partyOn() {
      return state.picnic;
    },
    foods: () => partyFoods.map((f) => ({ kind: f.kind, ...screen(f.sprite.x, f.sprite.y) })),
    picnic: () => (picnic.visible ? screen(picnic.x, picnic.y - 30) : null),
    postcards: () => postcardLayer.children.map((c) => screen(c.x, c.y)),
    stroll: (id: string) => {
      const c = critters.find((k) => k.owned.id === id)!;
      startStroll(c);
      return c.walk ? { to: c.walk.to, buddy: c.walk.buddy?.owned.id ?? null } : null;
    },
    /** Send a critter to bounce the ball, nap on the sofa or look in the mirror (false if it can't from where it is). */
    idle: (id: string, kind: IdleKind) => startIdle(critters.find((k) => k.owned.id === id)!, kind),
    /** What a critter is busy with: walking over to an activity counts too. */
    idleOf: (id: string) => {
      const c = critters.find((k) => k.owned.id === id)!;
      return c.idle?.kind ?? (c.walk?.idle ? `to-${c.walk.idle}` : null);
    },
    get music() {
      return musicMood();
    },
    yardPlay: () => (tickYard(0, true), yardBusy()),
    visit: (k: VisitorKind) => void visit(k),
    get yardBusy() {
      return yardBusy();
    },
    place: (id: string) => critters.find((k) => k.owned.id === id)!.place,
    mailbox: () => ({ ...screen(mailbox.x, mailbox.y - mailbox.height / 2), up: mailUp }),
    get vase() {
      return [...vaseFlowers];
    },
    curtains: () => curtains.map((c) => ({ room: c.room, closed: c.closed, ...screen(c.sprite.x + (c.sprite.width / 2), c.sprite.y + c.sprite.height / 2) })),
    get fridgeOpen() {
      return fridgeIsOpen();
    },
    snacks: () => snacks.map((s) => ({ kind: s.kind, eaten: s.eaten, visible: s.sprite.visible && s.sprite.parent?.visible === true, ...screen(s.sprite.x, s.sprite.y - 3 * s.sprite.scale.y) })),
    bubbles: () => bubbles.map((b) => screen(b.sprite.x, b.sprite.y)),
    bubble: () => (spawnBubble(), bubbles.length),
    zoomTo: (room: number | null) => zoomTo(room, false),
    get tripPicker() {
      return tripPickerState();
    },
    /** What the house does when the browser shows it again from its cache (after a back gesture). */
    comeBack: () => comeBack(),
    get wishing() {
      if (!wish) return null;
      const b = wish.bubble;
      return { id: wish.c.owned.id, kind: wish.kind, ...screen(b.x + THOUGHT_CENTER[0] * b.scale.x, b.y + (THOUGHT_CENTER[1] - thoughtTex.height) * b.scale.y) };
    },
    /** The open portal's main button on screen (null when none, or while it is still growing in). */
    get portal() {
      const btn = portal?.children[0];
      if (!btn || portalTime < 0.4) return null;
      const g = btn.getGlobalPosition();
      return { x: Math.round(g.x), y: Math.round(g.y) };
    },
  };
}
