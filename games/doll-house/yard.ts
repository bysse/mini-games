/**
 * Yard play: now and then two critters out on the same side of the lawn toss
 * a ball back and forth; a critter alone out there bounces it on its head.
 * The game stops as soon as someone is picked up or wanders off.
 */
import { Sprite } from "pixi.js";
import { sparkleBurst } from "@shared/effects";
import { rand } from "@shared/random";
import { tone } from "@shared/sound";
import { ease, tween } from "@shared/tween";
import { C, drawBall, F, HOUSE_X } from "./art";
import { critters, dragging, fx, state, tex } from "./scene";
import { type Critter, isFree, YARD } from "./critters";

const ballTex = tex(drawBall());
/** Two critters this far apart (or closer) can play catch. */
const CATCH_DIST = 240;

let playing = false;
let timer = rand(15, 25);

const side = (c: Critter) => (c.place.fx < HOUSE_X ? "left" : "right");
const stillHere = (c: Critter) => !c.sprite.destroyed && !dragging(c) && !c.walk && !state.picnic && c.place.room === YARD;
const head = (c: Critter) => ({ x: c.sprite.x, y: c.sprite.y - 22 * C });

function makeBall(): Sprite {
  const b = new Sprite(ballTex);
  b.anchor.set(0.5);
  b.scale.set(F * 0.7);
  fx.addChild(b);
  return b;
}

/** The ball flies in an arc from one point to another. */
function arc(b: Sprite, from: { x: number; y: number }, to: { x: number; y: number }, height: number, ms: number) {
  return tween(
    ms,
    (k) => {
      b.position.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * height);
      b.rotation += 0.2;
    },
    ease.linear,
    b,
  );
}

/** Game over: the ball drops to the grass and fades away. */
async function dropBall(b: Sprite, players: Critter[]) {
  for (const c of players) c.playing = false;
  playing = false;
  const y0 = b.y;
  const ground = Math.max(...players.map((c) => c.sprite.y + 14 * C));
  await tween(350, (k) => (b.y = y0 + (ground - y0) * k), ease.inQuad, b);
  await tween(400, (k) => (b.alpha = 1 - k), ease.linear, b);
  b.destroy();
}

const boink = (f: number) => tone({ freq: f, slideTo: f * 1.4, duration: 0.07, type: "square", volume: 0.05 });

async function playCatch(a: Critter, b: Critter) {
  playing = true;
  a.playing = b.playing = true;
  const ball = makeBall();
  ball.position.copyFrom(head(a));
  let [thrower, catcher] = [a, b];
  for (let i = 0; i < 6; i++) {
    if (!stillHere(thrower) || !stillHere(catcher)) return dropBall(ball, [a, b]);
    const dir = Math.sign(catcher.sprite.x - thrower.sprite.x) || 1;
    thrower.sprite.react("happy", 500);
    thrower.sprite.lookToward(dir, 0.6);
    void thrower.sprite.hop(14);
    boink(523);
    await arc(ball, head(thrower), head(catcher), 90, 750);
    if (ball.destroyed) return;
    catcher.sprite.lookToward(-dir, 0.6);
    catcher.sprite.react("surprised", 300);
    void catcher.sprite.hop(10);
    boink(659);
    [thrower, catcher] = [catcher, thrower];
  }
  sparkleBurst(fx, ball.x, ball.y, { count: 6, dist: 40, scale: 2 });
  for (const c of [a, b]) c.sprite.react("happy", 800);
  return dropBall(ball, [a, b]);
}

async function playSolo(c: Critter) {
  playing = true;
  c.playing = true;
  const ball = makeBall();
  ball.position.copyFrom(head(c));
  for (let i = 0; i < 4; i++) {
    if (!stillHere(c)) return dropBall(ball, [c]);
    c.sprite.react("happy", 400);
    void c.sprite.hop(12);
    boink(587 + i * 60);
    const top = { x: c.sprite.x + rand(-6, 6), y: head(c).y };
    await arc(ball, head(c), top, 80, 650);
    if (ball.destroyed) return;
  }
  return dropBall(ball, [c]);
}

/** Start a game in the yard now and then (`now` skips the wait, for tests). */
export function tickYard(dt: number, now = false) {
  if (playing || state.picnic) return;
  if (!now && (timer -= dt) > 0) return;
  timer = rand(25, 45);
  const out = critters.filter((c) => c.place.room === YARD && isFree(c));
  for (const a of out) {
    const b = out.find((o) => o !== a && side(o) === side(a) && Math.abs(o.sprite.x - a.sprite.x) < CATCH_DIST);
    if (b) return void playCatch(a, b);
  }
  if (out.length) void playSolo(out[Math.floor(Math.random() * out.length)]);
}

export const yardBusy = () => playing;
