/**
 * The house holds at most MAX_CRITTERS critters. When it's full the Egg
 * Hatchery closes and Face Maker can't save new ones. Once there are more than
 * VACATION_FROM, critters in the Doll House wish for a vacation. A critter that goes on vacation leaves the
 * collection for good and sends a postcard, which the Doll House shows.
 */
import { getCollection, removeCritter, type OwnedCritter } from "./collection";
import type { CritterLook } from "./critter";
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

export type Destination = "beach" | "snow" | "camping";

export interface Postcard {
  name: string;
  look: CritterLook;
  dest: Destination;
  /** ms since epoch. */
  sent: number;
}

const POSTCARDS_KEY = "postcards";

export function getPostcards(): Postcard[] {
  const list = load<Postcard[]>(POSTCARDS_KEY, []);
  return Array.isArray(list) ? list.filter((p) => p && p.look && p.name) : [];
}

/** The critter leaves the collection and a postcard from its trip arrives. */
export function sendOnVacation(critter: OwnedCritter, dest: Destination): void {
  removeCritter(critter.id);
  save(POSTCARDS_KEY, [...getPostcards(), { name: critter.name, look: critter.look, dest, sent: Date.now() }].slice(-12));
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
