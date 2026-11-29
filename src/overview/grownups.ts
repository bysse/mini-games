/**
 * A panel for grown-ups behind a small gear on the overview: reset each
 * game's progress, or start over completely. Every reset needs a press and
 * hold, so a curious kid can't wipe anything with a tap.
 */
import { games } from "../games";
import { drawPackIcon } from "../../games/pack-and-go/art";
import { getLang, strings } from "../shared/i18n";
import { pixelCanvas } from "../shared/pixel-canvas";
import { critterCount, PROGRESS, type Progress, resetProgress, startOver } from "../shared/progress";

const HOLD_MS = 2000;
const HOLD_ALL_MS = 3000;

const gear = [
  "....kkkk....",
  "...kyyyyk...",
  ".kkkyyyykkk.",
  "kyyyyyyyyyyk",
  "kyyyykkyyyyk",
  ".kyyk..kyyk.",
  ".kyyk..kyyk.",
  "kyyyykkyyyyk",
  "kyyyyyyyyyyk",
  ".kkkyyyykkk.",
  "...kyyyyk...",
  "....kkkk....",
];

const text = () =>
  strings({
    en: {
      open: "For grown-ups",
      title: "FOR GROWN-UPS",
      hint: "Press and hold a button to reset.",
      hold: "HOLD TO RESET",
      none: "NOTHING YET",
      done: "DONE!",
      packTitle: "Pack & Go",
      over: "START OVER",
      overWhat: (n: number) => `${n} ${n === 1 ? "critter" : "critters"}, postcards, the Doll House and all progress`,
      overHold: "HOLD 3 S TO ERASE ALL",
      close: "CLOSE",
    },
    sv: {
      open: "För vuxna",
      title: "FÖR VUXNA",
      hint: "Håll in en knapp för att nollställa.",
      hold: "HÅLL FÖR ATT NOLLSTÄLLA",
      none: "INGET ÄN",
      done: "KLART!",
      packTitle: "Packa väskan",
      over: "BÖRJA OM",
      overWhat: (n: number) => `${n} djur, vykort, dockskåpet och allt annat`,
      overHold: "HÅLL 3 S FÖR ATT RADERA ALLT",
      close: "STÄNG",
    },
  });

/** A button that only fires after being held down for `ms`. */
function holdButton(label: string, ms: number, onDone: () => void, danger = false): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = danger ? "hold danger" : "hold";
  b.style.setProperty("--hold", `${ms}ms`);
  const fill = document.createElement("span");
  fill.className = "fill";
  const words = document.createElement("span");
  words.className = "words";
  words.textContent = label;
  b.append(fill, words);
  let timer = 0;
  const stop = () => {
    clearTimeout(timer);
    b.classList.remove("holding");
  };
  b.addEventListener("pointerdown", (e) => {
    if (b.disabled) return;
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    b.classList.add("holding");
    timer = window.setTimeout(() => {
      stop();
      onDone();
    }, ms);
  });
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, stop);
  b.addEventListener("contextmenu", (e) => e.preventDefault());
  return b;
}

function row(p: Progress, t: ReturnType<typeof text>, onReset: () => void): HTMLElement {
  const lang = getLang();
  const info = games.find((g) => g.id === p.id);
  const el = document.createElement("div");
  el.className = "reset-row";
  const icon = info ? (typeof info.icon === "function" ? info.icon() : pixelCanvas(info.icon, info.iconColors)) : drawPackIcon().toCanvas();
  icon.className = "reset-icon";
  const words = document.createElement("div");
  words.className = "reset-words";
  const name = document.createElement("strong");
  name.textContent = info?.title[lang] ?? t.packTitle;
  const what = document.createElement("span");
  const summary = p.summary(lang);
  what.textContent = summary ?? t.none;
  words.append(name, what);
  const btn = holdButton(t.hold, HOLD_MS, () => {
    resetProgress(p);
    what.textContent = t.done;
    btn.disabled = true;
    onReset();
  });
  btn.disabled = !summary;
  el.append(icon, words, btn);
  return el;
}

/** Adds the gear button; `onChange` re-renders the overview after a reset. */
export function addGrownupPanel(onChange: () => void): void {
  const open = document.createElement("button");
  open.type = "button";
  open.className = "gear";
  const icon = pixelCanvas(gear);
  icon.setAttribute("aria-hidden", "true");
  open.append(icon);
  document.body.append(open);

  const dialog = document.createElement("dialog");
  dialog.className = "grownups";
  document.body.append(dialog);

  const fill = () => {
    const t = text();
    open.setAttribute("aria-label", t.open);
    const title = document.createElement("h2");
    title.textContent = t.title;
    const hint = document.createElement("p");
    hint.className = "reset-hint";
    hint.textContent = t.hint;
    const list = document.createElement("div");
    list.className = "reset-list";
    list.append(...PROGRESS.map((p) => row(p, t, onChange)));

    const over = document.createElement("div");
    over.className = "reset-row over";
    const words = document.createElement("div");
    words.className = "reset-words";
    const name = document.createElement("strong");
    name.textContent = t.over;
    const what = document.createElement("span");
    what.textContent = t.overWhat(critterCount());
    words.append(name, what);
    over.append(
      words,
      holdButton(
        t.overHold,
        HOLD_ALL_MS,
        () => {
          startOver();
          location.reload();
        },
        true,
      ),
    );

    const close = document.createElement("button");
    close.type = "button";
    close.className = "lang close";
    close.textContent = t.close;
    close.addEventListener("click", () => dialog.close());
    const panel = document.createElement("div");
    panel.className = "panel";
    panel.append(title, hint, list, over, close);
    dialog.replaceChildren(panel);
  };

  open.addEventListener("click", () => {
    fill();
    dialog.showModal();
  });
  // Tapping the dimmed backdrop closes it too.
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
}
