/**
 * News for the Doll House: other games leave a note when something happens to
 * a critter (made better in Critter Clinic, pampered in Critter Spa), and the
 * house reads and clears the notes when it opens or comes back into view, so
 * the critter can be happy about it there.
 */
import { load, remove, save } from "./storage";

export type NewsKind = "healed" | "pampered";
export interface News {
  kind: NewsKind;
  /** The critter's id in the collection. */
  critter: string;
  /** ms since epoch. */
  at: number;
}

const KEY = "house-news";
/** Older notes are stale: the moment has passed. */
const FRESH_FOR = 30 * 60 * 1000;
/** Kept at most, newest last. */
const MAX = 20;

function read(): News[] {
  const list = load<News[]>(KEY, []);
  return Array.isArray(list) ? list.filter((n) => n && typeof n.critter === "string" && typeof n.at === "number") : [];
}

/** Leave a note for the Doll House. */
export function tellHouse(kind: NewsKind, critter: string): void {
  save(KEY, [...read(), { kind, critter, at: Date.now() }].slice(-MAX));
}

/** The fresh notes, oldest first, once: reading clears them. */
export function takeNews(): News[] {
  const now = Date.now();
  const fresh = read().filter((n) => now - n.at < FRESH_FOR);
  remove(KEY);
  return fresh;
}
