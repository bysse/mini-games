import { Container, Graphics, Sprite, Ticker } from "pixi.js";
import { sparkleBurst } from "@shared/effects";
import { tone } from "@shared/sound";
import { chirp } from "@shared/voice";
import { ease, tween } from "@shared/tween";
import { POSTCARD_W, postcardCard } from "../pack-and-go/postcard";
import { fridgeCards, mailWaiting, openMail, type Postcard } from "@shared/vacation";
import { drawEnvelope, drawMailbox, drawPostcardMini, F, HOUSE_X } from "./art";
import { GROUND_Y, app, boing, furnBack, fx, game, place, tappable, tex, ui } from "./scene";
import { fridge } from "./furniture";
import { hidePortal } from "./portals";

// --- Postcards from critters on vacation, stuck to the fridge door.

export const postcardLayer = new Container();
furnBack.addChild(postcardLayer);
export function drawPostcards() {
  postcardLayer.removeChildren().forEach((c) => c.destroy());
  fridgeCards()
    .slice(-3)
    .forEach((pc, i) => {
      const s = new Sprite(tex(drawPostcardMini(pc.dest)));
      s.anchor.set(0.5);
      s.scale.set(F);
      s.position.set(fridge.x + (i - 1) * 9, fridge.y - 32 * F + i * 4 * F);
      s.rotation = (i - 1) * 0.15;
      tappable(s, () => showPostcard(pc));
      postcardLayer.addChild(s);
    });
}
drawPostcards();

export let postcardView: Container | null = null;
export function showPostcard(pc: Postcard) {
  postcardView?.destroy({ children: true });
  const v = game.view;
  const view = new Container();
  // Tap anywhere to put it back.
  const blocker = new Graphics().rect(v.x, v.y, v.width, v.height).fill({ color: 0x000000, alpha: 0.25 });
  blocker.eventMode = "static";
  const close = () => {
    if (postcardView === view) postcardView = null;
    view.destroy({ children: true });
  };
  blocker.on("pointertap", close);
  const { card, pic } = postcardCard(pc);
  const k = Math.min(1, (v.width - 40) / POSTCARD_W);
  card.position.set(v.x + v.width / 2, v.y + v.height / 2);
  card.eventMode = "static";
  card.on("pointertap", close);
  view.addChild(blocker, card);
  ui.addChild(view);
  postcardView = view;
  card.scale.set(0.6 * k);
  void tween(260, (t) => card.scale.set(k * (0.6 + 0.4 * ease.outBack(t))), ease.linear, card);
  const tick = (tk: Ticker) => (pic.destroyed ? app.ticker.remove(tick) : pic.update(tk.deltaMS / 1000));
  app.ticker.add(tick);
  chirp(pc.look, pc.name, { happy: true });
}

// --- Mailbox: a vacation postcard arrives a little while after the critter
// leaves. The flag pops up; tapping the mailbox takes the card out, shows it,
// and it goes up on the fridge.

export const MAILBOX_X = HOUSE_X - 122;
export const mailboxDown = tex(drawMailbox(false));
export const mailboxUp = tex(drawMailbox(true));
export const mailbox = place(mailboxDown, MAILBOX_X, GROUND_Y + 12, F);
export let mailUp = false;
export let mailTime = 0;

export function setMailFlag(up: boolean, announce: boolean) {
  if (up === mailUp) return;
  mailUp = up;
  mailbox.texture = up ? mailboxUp : mailboxDown;
  if (up && announce) {
    boing(mailbox);
    [880, 1175].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.14, type: "sine", volume: 0.09 }), i * 160));
    sparkleBurst(fx, mailbox.x, mailbox.y - mailbox.height * 0.7, { count: 8, dist: 50, scale: 2.4 });
  }
}

export function checkMail(announce: boolean) {
  setMailFlag(mailWaiting().length > 0, announce);
}

tappable(mailbox, () => {
  const card = mailWaiting()[0];
  boing(mailbox);
  if (!card) return tone({ freq: 300, slideTo: 260, duration: 0.08, type: "triangle", volume: 0.06 });
  openMail(card);
  checkMail(false);
  hidePortal();
  // An envelope hops out of the box, then the card opens big.
  const env = new Sprite(tex(drawEnvelope()));
  env.anchor.set(0.5);
  env.scale.set(F);
  const x0 = mailbox.x - 10;
  const y0 = mailbox.y - mailbox.height * 0.6;
  env.position.set(x0, y0);
  fx.addChild(env);
  tone({ freq: 523, slideTo: 1047, duration: 0.2, type: "triangle", volume: 0.08 });
  void tween(
    450,
    (k) => {
      env.position.set(x0 + 30 * k, y0 - Math.sin(k * Math.PI) * 70 - 20 * k);
      env.scale.set(F * (1 + k * 0.8));
      env.rotation = k * 0.4;
    },
    ease.linear,
    env,
  ).then(() => {
    env.destroy();
    drawPostcards();
    showPostcard(card);
  });
});
checkMail(false);
// Coming back with the browser's back button may show a cached page: catch up
// on cards opened or sent meanwhile (a card already open big stays as it is).
window.addEventListener("pageshow", (e) => {
  if (!e.persisted) return;
  drawPostcards();
  checkMail(false);
});

/** Check for new mail now and then; a raised flag wiggles to be noticed. */
export function tickMail(dt: number) {
  mailTime += dt;
  if (mailTime > 1) {
    mailTime = 0;
    checkMail(true);
  }
  const now = Date.now();
  mailbox.rotation = mailUp ? Math.sin(now / 160) * 0.04 * Math.max(0, Math.sin(now / 900)) : 0;
}
