/**
 * The player's critters, shared by every game on this device: Egg Hatchery
 * adds hatched critters, Face Maker saves designed ones, Critter Spa (and
 * later the Doll House) pick from them.
 */
import type { CritterLook } from "./critter";
import { load, save } from "./storage";

export interface OwnedCritter {
  id: string;
  name: string;
  look: CritterLook;
  /** Where it came from. */
  source: "hatched" | "made";
  /** ms since epoch. */
  born: number;
  /** Last time it was pampered in the Critter Spa (ms since epoch). */
  pampered?: number;
  /** Last time it was made better in Critter Clinic (ms since epoch). */
  healed?: number;
}

const KEY = "collection";

export function getCollection(): OwnedCritter[] {
  const list = load<OwnedCritter[]>(KEY, []);
  return Array.isArray(list) ? list : [];
}

export function addCritter(c: Omit<OwnedCritter, "id" | "born">): OwnedCritter {
  const owned: OwnedCritter = { ...c, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, born: Date.now() };
  save(KEY, [...getCollection(), owned]);
  return owned;
}

export function updateCritter(id: string, patch: Partial<Omit<OwnedCritter, "id">>): void {
  save(
    KEY,
    getCollection().map((c) => (c.id === id ? { ...c, ...patch } : c)),
  );
}

export function removeCritter(id: string): void {
  save(
    KEY,
    getCollection().filter((c) => c.id !== id),
  );
}
