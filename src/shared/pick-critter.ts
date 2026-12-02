/**
 * Choosing the critter a game plays with: the one sent with `?critter=`, else
 * the one this game played with last time, else the first (or a random one)
 * of the critters that may play. A game that only lets some critters in
 * (owls, dragons, shiny ones…) passes `only`; with none of those, its own
 * starter critter comes along so the game always works.
 */
import { getCollection, type OwnedCritter } from "./collection";
import { critterParam } from "./nav";
import { load, save } from "./storage";

export interface PickOptions {
  /** The game's own critter, used when no critter in the collection may play. */
  starter: OwnedCritter;
  /** Which critters may play; every critter with a look when left out. */
  only?: (c: OwnedCritter) => boolean;
  /** Game id: when no critter is sent, take the one remembered with `rememberCritter()`. */
  remember?: string;
  /** When no critter is sent or remembered: the first one (default) or any of them. */
  otherwise?: "first" | "random";
}

export interface CritterPick {
  /** The critters that may play, never empty: the starter alone when none may. */
  critters: OwnedCritter[];
  /** The chosen one in `critters`; games that switch critters step it along. */
  index: number;
}

/** The critters that may play, or just the starter when none may. */
export function critterChoices(starter: OwnedCritter, only?: (c: OwnedCritter) => boolean): OwnedCritter[] {
  const list = getCollection().filter((c) => c?.look && (!only || only(c)));
  return list.length ? list : [starter];
}

export function pickCritter({ starter, only, remember, otherwise = "first" }: PickOptions): CritterPick {
  const critters = critterChoices(starter, only);
  const wanted = critterParam() ?? (remember ? load<string | null>(lastKey(remember), null) : null);
  const found = critters.findIndex((c) => c.id === wanted);
  const index = found >= 0 ? found : otherwise === "random" ? Math.floor(Math.random() * critters.length) : 0;
  return { critters, index };
}

/** Remember the critter a game played with, for the next `pickCritter({ remember })`. */
export function rememberCritter(gameId: string, critter: OwnedCritter): void {
  save(lastKey(gameId), critter.id);
}

const lastKey = (gameId: string) => `${gameId}:last`;
