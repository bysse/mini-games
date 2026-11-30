/**
 * What each game remembers, for the grown-up reset panel on the overview:
 * a short summary of the progress and the saved keys a reset forgets.
 * Critters, postcards and the Doll House are only cleared by "start over".
 */
import { BROODERS_KEY, HATCHES_KEY, nestsResting } from "../../games/egg-hatchery/limit";
import { getCollection } from "./collection";
import type { Lang } from "./i18n";
import { keys, load, remove } from "./storage";

export interface Progress {
  /** Game folder; also picks the title and icon. */
  id: string;
  /** Saved keys a reset forgets. */
  keys: string[];
  /** Short description of the saved progress, or null when there's none. */
  summary: (lang: Lang) => string | null;
}

const num = (key: string) => {
  const v = load<number>(key, 0);
  return typeof v === "number" && v > 0 ? v : 0;
};
const say = (lang: Lang, en: string, sv: string) => (lang === "sv" ? sv : en);

export const PROGRESS: Progress[] = [
  {
    id: "way-home",
    keys: ["way-home:level"],
    summary: (l) => {
      const n = num("way-home:level");
      if (n >= 12) return say(l, "ALL 12 LEVELS", "ALLA 12 NIVÅER");
      return n ? say(l, `LEVEL ${n + 1}`, `NIVÅ ${n + 1}`) : null;
    },
  },
  {
    id: "critter-cafe",
    keys: ["critter-cafe:served"],
    summary: (l) => {
      const n = num("critter-cafe:served");
      return n ? say(l, `${n} SERVED`, `${n} SERVERADE`) : null;
    },
  },
  {
    id: "pack-and-go",
    keys: ["pack-and-go:trips"],
    summary: (l) => {
      const n = num("pack-and-go:trips");
      return n ? say(l, `${n} TRIPS`, `${n} RESOR`) : null;
    },
  },
  {
    id: "garden",
    keys: ["garden:plots", "garden:basket"],
    summary: (l) => {
      const plots = load<{ plant: string | null }[]>("garden:plots", []);
      const planted = Array.isArray(plots) ? plots.filter((p) => p?.plant).length : 0;
      const basket = load<Record<string, number>>("garden:basket", {});
      const picked = basket && typeof basket === "object" ? Object.values(basket).reduce((n, v) => n + (v > 0 ? v : 0), 0) : 0;
      if (!planted && !picked) return null;
      return say(l, `${planted} PLANTED, ${picked} PICKED`, `${planted} PLANTERADE, ${picked} SKÖRDADE`);
    },
  },
  {
    // Resting nests (recent hatch times); a reset fills them with eggs again.
    id: "egg-hatchery",
    keys: [HATCHES_KEY, BROODERS_KEY],
    summary: (l) => {
      const n = nestsResting();
      return n ? say(l, `${n} ${n === 1 ? "NEST" : "NESTS"} RESTING`, `${n} ${n === 1 ? "BO VILAR" : "BON VILAR"}`) : null;
    },
  },
  {
    id: "bubble-pop",
    keys: ["bubble-pop:highscore"],
    summary: (l) => {
      const n = num("bubble-pop:highscore");
      return n ? say(l, `BEST ${n}`, `REKORD ${n}`) : null;
    },
  },
  {
    id: "critter-match",
    keys: ["critter-match:highscore"],
    summary: (l) => {
      const n = num("critter-match:highscore");
      return n ? say(l, `BEST ${n} MOVES`, `REKORD ${n} DRAG`) : null;
    },
  },
];

export function resetProgress(p: Progress): void {
  for (const k of p.keys) remove(k);
}

/** How many critters live in the house (for the "start over" row). */
export const critterCount = () => getCollection().length;

/** Forget everything (critters, postcards, the Doll House, all progress) except the language choice. */
export function startOver(): void {
  for (const k of keys()) if (k !== "lang") remove(k);
}
