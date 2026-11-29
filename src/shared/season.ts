/**
 * The real calendar, for games that follow it: the season (northern
 * hemisphere) and whether it's December (Christmas things come out).
 * `?season=winter` in the URL overrides it, handy for trying things out.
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
