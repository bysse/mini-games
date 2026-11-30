/**
 * The course for one run, in world units along the path: puddles and snails
 * to hop over, mushrooms that bounce, berries to pick, and how far it is to
 * the house. Pure data, no Pixi, so it's easy to reason about the spacing.
 *
 * Spacing is generous on purpose: young kids tap early or late, so there is
 * always time to land, breathe, and see the next thing coming.
 */

/** Running speed, world units per second. */
export const SPEED = 340;
/** Gravity and jump speed: a hop about 210 high that lasts about 0.77 s. */
export const GRAVITY = 2800;
export const JUMP = 1080;
/** A mushroom bounce: twice as high, a bit longer in the air. */
export const BOUNCE = 1480;

export type Kind = "puddle" | "snail" | "mushroom";

export interface Hazard {
  kind: Kind;
  x: number;
}

export interface BerrySpot {
  x: number;
  /** Height of the berry's centre above the path. */
  y: number;
}

export interface Course {
  hazards: Hazard[];
  berries: BerrySpot[];
  /** Where the house door is; the run ends here. */
  length: number;
}

/** Height of a hop `dt` seconds after leaving the ground with speed `v`. */
export const heightAt = (v: number, dt: number) => Math.max(0, v * dt - (GRAVITY * dt * dt) / 2);
/** Seconds in the air for a hop with speed `v`. */
export const airTime = (v: number) => (2 * v) / GRAVITY;

/** Height of the critter's middle above its feet, where berries are aimed. */
export const BODY = 60;

/** The fewest world units between two things to hop over (~2.2 s of running). */
export const MIN_GAP = 760;
/** Room after a mushroom, so the big bounce always lands on clear ground. */
export const AFTER_BOUNCE = 1050;
/** How many puddles and snails in a run. */
export const HAZARDS = 10;
/** Mushrooms come after these hazards. */
const MUSHROOM_AFTER = [2, 5, 8];
/** Clear run-up before the first hazard and from the last one to the house. */
const LEAD_IN = 1100;
const RUN_OUT = 1100;

export function makeCourse(rnd: () => number = Math.random): Course {
  const hazards: Hazard[] = [];
  const berries: BerrySpot[] = [];
  const hopLen = airTime(JUMP) * SPEED;
  const bounceLen = airTime(BOUNCE) * SPEED;

  /** Berries along the arc of a hop that peaks above `x`. */
  const arc = (x: number, v: number, n: number, span: number) => {
    const t = airTime(v);
    for (let i = 0; i < n; i++) {
      const k = n === 1 ? 0.5 : 0.25 + (0.5 * i) / (n - 1);
      berries.push({ x: x + (k - 0.5) * span, y: BODY + heightAt(v, k * t) });
    }
  };
  /** A little row of berries on the ground. */
  const row = (x: number, n: number) => {
    for (let i = 0; i < n; i++) berries.push({ x: x + (i - (n - 1) / 2) * 70, y: BODY });
  };

  let x = LEAD_IN;
  let last: Kind | null = null;
  for (let i = 0; i < HAZARDS; i++) {
    // The first one is always a puddle, the easiest to see; then mostly
    // alternate so it stays varied.
    const kind: Kind = i === 0 ? "puddle" : last === "puddle" ? (rnd() < 0.7 ? "snail" : "puddle") : rnd() < 0.7 ? "puddle" : "snail";
    hazards.push({ kind, x });
    arc(x, JUMP, 3, hopLen);
    last = kind;
    // The first few are a bit further apart while the hop is being learned.
    let gap = MIN_GAP + rnd() * 240 + (i < 3 ? 240 : 0);
    if (MUSHROOM_AFTER.includes(i)) {
      const m = x + gap * 0.55;
      hazards.push({ kind: "mushroom", x: m });
      // The bounce peaks a little past the mushroom.
      arc(m + bounceLen / 2, BOUNCE, 5, bounceLen);
      gap = Math.max(gap, m - x + AFTER_BOUNCE);
    } else if (i < HAZARDS - 1) {
      row(x + gap * 0.5, 3);
    }
    if (i < HAZARDS - 1) x += gap;
  }
  row(x + RUN_OUT * 0.45, 3);
  return { hazards, berries, length: x + RUN_OUT };
}
