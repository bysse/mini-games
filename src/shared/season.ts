/**
 * The real calendar and clock, for games that follow them: the season
 * (northern hemisphere), whether it's December (Christmas things come out),
 * whether it's night, and whose birthday it is. `?season=winter` and
 * `?time=night|day` in the URL override them, handy for trying things out.
 */
import { param } from "./nav";

export type Season = "winter" | "spring" | "summer" | "autumn";
const SEASONS: Season[] = ["winter", "spring", "summer", "autumn"];

export function season(d = new Date()): Season {
  const forced = param("season");
  if (forced === "christmas") return "winter";
  if (forced && (SEASONS as string[]).includes(forced)) return forced as Season;
  const m = d.getMonth(); // 0 = January
  if (m === 11 || m <= 1) return "winter";
  if (m <= 4) return "spring";
  if (m <= 7) return "summer";
  return "autumn";
}

/** December, or `?season=christmas`. */
export const isChristmasTime = (d = new Date()): boolean => param("season") === "christmas" || d.getMonth() === 11;

/** Night falls at this hour... */
export const SUNSET_HOUR = 19;
/** ...and the sun comes up at this one. */
export const SUNRISE_HOUR = 7;

/** `?time=night` or `?time=day` from the URL, if given. */
export function forcedTime(): "night" | "day" | null {
  const t = param("time");
  return t === "night" || t === "day" ? t : null;
}

/** Night by the clock (19:00–07:00), or as `?time=` says. */
export function isNightTime(d = new Date()): boolean {
  const forced = forcedTime();
  if (forced) return forced === "night";
  const h = d.getHours();
  return h >= SUNSET_HOUR || h < SUNRISE_HOUR;
}

/** When the clock next turns day into night or back (ms since epoch); never with `?time=`. */
export function nextSunChange(d = new Date()): number {
  if (forcedTime()) return Infinity;
  const next = new Date(d);
  next.setMinutes(0, 0, 0);
  const h = d.getHours();
  if (h >= SUNSET_HOUR) {
    next.setDate(next.getDate() + 1);
    next.setHours(SUNRISE_HOUR);
  } else next.setHours(h < SUNRISE_HOUR ? SUNRISE_HOUR : SUNSET_HOUR);
  return next.getTime();
}

const isLeapYear = (y: number) => new Date(y, 1, 29).getMonth() === 1;

/**
 * Is it the birthday of something born at `born` (ms since epoch, like a
 * collected critter's)? Same month and day, from the first year on (not the
 * day it was born). Leap-day birthdays fall on 28 February in other years.
 */
export function isBirthday(born: number, d = new Date()): boolean {
  const b = new Date(born);
  if (!Number.isFinite(b.getTime()) || d.getFullYear() <= b.getFullYear()) return false;
  const month = b.getMonth();
  const day = month === 1 && b.getDate() === 29 && !isLeapYear(d.getFullYear()) ? 28 : b.getDate();
  return d.getMonth() === month && d.getDate() === day;
}
