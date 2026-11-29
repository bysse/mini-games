import "./style.css";
import { games } from "../games";
import { getLang, languages, setLang, strings, type Lang } from "../shared/i18n";
import { pixelCanvas } from "../shared/pixel-canvas";
import { getHighScore } from "../shared/storage";
import { css } from "../shared/theme";
import { flags } from "./flags";
import { addGrownupPanel } from "./grownups";

const grid = document.getElementById("games")!;
const heading = document.querySelector<HTMLElement>(".title h1")!;
const tagline = document.querySelector<HTMLElement>(".title p")!;
const langSwitch = document.getElementById("lang")!;

function render() {
  const lang = getLang();
  const text = strings({
    en: { heading: "MINI<br>GAMES", tagline: "pick a game ♥", best: "BEST", page: "Mini Games" },
    sv: { heading: "MINI<br>SPEL", tagline: "välj ett spel ♥", best: "REKORD", page: "Minispel" },
  });
  document.title = text.page;
  heading.innerHTML = text.heading;
  tagline.textContent = text.tagline;

  langSwitch.replaceChildren(
    ...languages.map((l) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "lang";
      b.setAttribute("aria-pressed", String(l.id === lang));
      const flag = pixelCanvas(flags[l.id].art, flags[l.id].colors);
      flag.className = "flag";
      flag.setAttribute("aria-hidden", "true");
      const name = document.createElement("span");
      name.textContent = l.name;
      b.append(flag, name);
      b.addEventListener("click", () => choose(l.id));
      return b;
    }),
  );

  grid.replaceChildren(
    ...games.map((g) => {
      const card = document.createElement("a");
      card.className = g.featured ? "card featured" : "card";
      card.href = `./games/${g.id}/`;
      card.style.setProperty("--card", css(g.color));

      const icon = typeof g.icon === "function" ? g.icon() : pixelCanvas(g.icon, g.iconColors);
      icon.className = "icon";
      icon.setAttribute("aria-hidden", "true");

      const title = document.createElement("h2");
      title.textContent = g.title[lang];

      const desc = document.createElement("p");
      desc.textContent = g.description[lang];

      if (g.featured) {
        const words = document.createElement("div");
        words.className = "text";
        words.append(title, desc);
        card.append(icon, words);
      } else {
        card.append(icon, title, desc);
      }

      const best = getHighScore(g.id);
      if (best > 0) {
        const badge = document.createElement("span");
        badge.className = "best";
        badge.textContent = `${g.bestLabel?.[lang] ?? text.best} ${best}`;
        card.append(badge);
      }
      return card;
    }),
  );
}

function choose(lang: Lang) {
  setLang(lang);
  render();
addGrownupPanel(render);
}

render();
addGrownupPanel(render);

// Offline support for the installed home-screen app. Registered from the overview
// (the app's start page) so the worker sits at the site root and covers every game.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
