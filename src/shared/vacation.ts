/**
 * The house holds at most MAX_CRITTERS critters. When it's full the Egg
 * Hatchery closes and Face Maker can't save new ones. Once there are more than
 * VACATION_FROM, the oldest critters in the Doll House wish for a vacation
 * (common ones more often than rare ones), and up to MAX_GROUP of them can go
 * together. A critter that goes on vacation leaves the collection for good and
 * sends a postcard, which the Doll House shows.
 */
import { getCollection, removeCritter, type OwnedCritter } from "./collection";
import { type CritterLook, rarity } from "./critter";
import { strings } from "./i18n";
import { gameHref } from "./nav";
import { load, save } from "./storage";
import { palette } from "./theme";
import { type CardAction, messageCard } from "./ui";
import type { Container } from "pixi.js";

export const MAX_CRITTERS = 24;
/** Above this many critters, every Doll House wish is a vacation, so the house slims down again. */
export const VACATION_FROM = 12;

export const isHouseFull = (): boolean => getCollection().length >= MAX_CRITTERS;
export const wantsVacations = (): boolean => getCollection().length > VACATION_FROM;

/** Most critters that go on one trip together. */
export const MAX_GROUP = 4;

/**
 * Who may go on vacation: with N critters over VACATION_FROM, the N + 2
 * oldest, so the newest ones always stay. Oldest first; none while the house
 * isn't crowded.
 */
export function vacationCandidates(list: OwnedCritter[] = getCollection()): OwnedCritter[] {
  const over = list.length - VACATION_FROM;
  if (over <= 0) return [];
  return list
    .map((c, i) => ({ c, i }))
    .sort((a, b) => (a.c.born ?? 0) - (b.c.born ?? 0) || a.i - b.i)
    .slice(0, over + 2)
    .map((x) => x.c);
}

/** How likely a critter is to wish for a vacation: common ones 3× as often as rare ones, super-rare ones about a tenth as often as common. */
export function vacationWeight(look: CritterLook): number {
  return { common: 1, rare: 1 / 3, superRare: 1 / 10 }[rarity(look)];
}

export type Destination = "beach" | "snow" | "camping";

export interface Postcard {
  name: string;
  look: CritterLook;
  dest: Destination;
  /** ms since epoch. */
  sent: number;
  /** When it lands in the Doll House mailbox (ms since epoch). Older cards have none: already delivered. */
  arrives?: number;
  /** False while it waits in the mailbox; older cards have none: already on the fridge. */
  opened?: boolean;
}

/** How long a postcard takes to arrive after the critter leaves. */
export const POST_DELAY_MS = 2 * 60 * 1000;

const POSTCARDS_KEY = "postcards";

export function getPostcards(): Postcard[] {
  const list = load<Postcard[]>(POSTCARDS_KEY, []);
  return Array.isArray(list) ? list.filter((p) => p && p.look && p.name) : [];
}

/** The critter leaves the collection and a postcard from its trip arrives. */
export function sendOnVacation(critter: OwnedCritter, dest: Destination, sent = Date.now()): Postcard {
  removeCritter(critter.id);
  const card: Postcard = { name: critter.name, look: critter.look, dest, sent, arrives: sent + POST_DELAY_MS, opened: false };
  // Keep the newest dozen, but never drop mail that hasn't been opened yet.
  const all = [...getPostcards(), card];
  const keep = all.filter((p, i) => p.opened === false || i >= all.length - 12);
  save(POSTCARDS_KEY, keep);
  return card;
}

/** A group leaves together; each critter sends its own postcard (a moment apart, so each card is its own). */
export function sendGroupOnVacation(group: OwnedCritter[], dest: Destination): Postcard[] {
  const now = Date.now();
  return group.map((c, i) => sendOnVacation(c, dest, now + i));
}

/** Cards that have been opened and live on the fridge. */
export const fridgeCards = (): Postcard[] => getPostcards().filter((p) => p.opened !== false);

/** Unopened cards that have arrived in the mailbox by `now`. */
export const mailWaiting = (now = Date.now()): Postcard[] => getPostcards().filter((p) => p.opened === false && (p.arrives ?? 0) <= now);

/** When the next unopened card arrives, or null if none is on its way. */
export function nextMailAt(): number | null {
  const t = getPostcards()
    .filter((p) => p.opened === false)
    .map((p) => p.arrives ?? 0);
  return t.length ? Math.min(...t) : null;
}

/** Take a card out of the mailbox; it goes on the fridge. */
export function openMail(card: Postcard): void {
  save(
    POSTCARDS_KEY,
    getPostcards().map((p) => (p.sent === card.sent && p.name === card.name ? { ...p, opened: true } : p)),
  );
}

const text = strings({
  en: { full: "HOUSE FULL!", why: "SOME CRITTERS WANT\nA VACATION FIRST", home: "TO THE HOUSE", back: "BACK" },
  sv: { full: "HUSET ÄR FULLT!", why: "NÅGRA DJUR VILL\nPÅ SEMESTER FÖRST", home: "TILL HUSET", back: "TILLBAKA" },
});

/**
 * Card explaining that no more critters fit, with a button to the Doll House
 * (where the vacation wishes are). Add it to a layer and centre it.
 */
export function houseFullCard(onClose?: () => void): Container {
  const actions: CardAction[] = [
    {
      label: text.home,
      onTap: () => {
        location.href = gameHref("doll-house");
      },
      color: palette.lemon,
    },
  ];
  if (onClose) actions.unshift({ label: text.back, onTap: onClose, color: palette.paper });
  return messageCard({ title: text.full, body: text.why, actions, width: 640, height: 420 });
}
