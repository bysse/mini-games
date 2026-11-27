/**
 * Minimal localisation. The language is picked on the overview page, saved
 * in storage, and read by every page at load.
 *
 * Each page declares its own strings with `strings({ en, sv })`; TypeScript
 * makes sure every language has the same keys.
 */
import { load, save } from "./storage";

export type Lang = "en" | "sv";

export const languages: { id: Lang; name: string }[] = [
  { id: "en", name: "ENGLISH" },
  { id: "sv", name: "SVENSKA" },
];

const isLang = (v: unknown): v is Lang => v === "en" || v === "sv";

/** Saved language, else the browser's (Swedish if it prefers Swedish), else English. */
export function getLang(): Lang {
  const saved = load<unknown>("lang", null);
  if (isLang(saved)) return saved;
  const prefs = navigator.languages?.length ? navigator.languages : [navigator.language];
  return prefs.some((l) => l?.toLowerCase().startsWith("sv")) ? "sv" : "en";
}

export function setLang(lang: Lang): void {
  save("lang", lang);
  document.documentElement.lang = lang;
}

/** Strings for the current language. `sv` must have the same shape as `en`. */
export function strings<T>(t: { en: T; sv: NoInfer<T> }): T {
  return t[getLang()];
}

/** A value with one entry per language, e.g. registry titles. */
export type Localized<T = string> = Record<Lang, T>;

/** Strings shared by all games. */
export const common = strings({
  en: {
    play: "PLAY",
    again: "AGAIN",
    menu: "MENU",
    best: "BEST",
    newBest: "NEW BEST!",
    back: "Back to all games",
  },
  sv: {
    play: "SPELA",
    again: "IGEN",
    menu: "MENY",
    best: "REKORD",
    newBest: "NYTT REKORD!",
    back: "Tillbaka till alla spel",
  },
});

document.documentElement.lang = getLang();
