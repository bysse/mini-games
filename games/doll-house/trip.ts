import { Container, Graphics, Sprite } from "pixi.js";
import type { OwnedCritter } from "@shared/collection";
import { critterTexture } from "@shared/critter-sprite";
import { gameHref } from "@shared/nav";
import { tone } from "@shared/sound";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton, panel } from "@shared/ui";
import { MAX_GROUP, vacationCandidates } from "@shared/vacation";
import { chirp } from "@shared/voice";
import { drawPackIcon } from "../pack-and-go/art";
import { game, tex, ui } from "./scene";
import { from, goArrow, hidePortal } from "./portals";
import type { Critter } from "./critters";

// --- Trip picker: tapping a vacation wish shows the critters who may go
// (the wishing one first, already packed). Tap others to bring them along,
// up to MAX_GROUP; a suitcase badge marks who's going. The big suitcase
// button opens Pack & Go for the whole group. No words, only faces.

const packTex = tex(drawPackIcon());
const BTN = 120;
const GAP = 16;

let picker: Container | null = null;
let pickerState: (() => ReturnType<typeof tripPickerState>) | null = null;
const onScreen = (c: Container) => {
  const g = c.getGlobalPosition();
  return { x: Math.round(g.x), y: Math.round(g.y) };
};

export function closeTripPicker() {
  if (!picker) return;
  const p = picker;
  picker = null;
  pickerState = null;
  p.destroy({ children: true });
}
game.onResize(() => closeTripPicker());

/**
 * Show the picker for a critter wishing for a vacation. False (and nothing
 * shown) when nobody else may come along, so the critter goes alone.
 */
export function showTripPicker(wisher: Critter): boolean {
  const others = vacationCandidates().filter((o) => o.id !== wisher.owned.id);
  if (!others.length) return false;
  closeTripPicker();
  hidePortal();
  const list: OwnedCritter[] = [wisher.owned, ...others];
  const going = new Set<string>([wisher.owned.id]);

  const v = game.view;
  const view = new Container();
  // Tap outside to change your mind.
  const blocker = new Graphics().rect(v.x, v.y, v.width, v.height).fill({ color: 0x000000, alpha: 0.25 });
  blocker.eventMode = "static";
  blocker.on("pointertap", closeTripPicker);
  view.addChild(blocker);

  const perRow = Math.max(3, Math.min(list.length, 7, Math.floor((v.width - 100 + GAP) / (BTN + GAP))));
  const rows = Math.ceil(list.length / perRow);
  const W = perRow * (BTN + GAP) - GAP + 70;
  const goH = 150;
  const H = rows * (BTN + GAP) - GAP + goH + 70;
  const card = new Container();
  const bg = panel(W, H, palette.paper);
  bg.eventMode = "static"; // taps between buttons don't close it
  card.addChild(bg);

  const buttons = list.map((o, i) => {
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, list.length - row * perRow);
    const col = i - row * perRow;
    const btn = new IconButton(critterTexture(o.look), () => toggle(o, btn, badge), { size: BTN, iconScale: 1.9, color: palette.paper });
    btn.position.set((col - (inRow - 1) / 2) * (BTN + GAP), -H / 2 + 35 + BTN / 2 + row * (BTN + GAP));
    // The suitcase badge on everyone who's going.
    const badge = new Sprite(packTex);
    badge.anchor.set(0.5);
    badge.scale.set(1.4);
    badge.position.set(BTN / 2 - 14, BTN / 2 - 16);
    btn.addChild(badge);
    card.addChild(btn);
    return { o, btn, badge };
  });

  const go = () => {
    tone({ freq: 660, slideTo: 1320, duration: 0.18, type: "square", volume: 0.07 });
    location.href = gameHref("pack-and-go", { ...from, critters: list.filter((o) => going.has(o.id)).map((o) => o.id) });
  };
  const goBtn = new IconButton(packTex, go, { size: 130, iconScale: 2.6, color: palette.lemon });
  goBtn.y = H / 2 - 35 - goH / 2 + 10;
  const arrow = new IconButton(goArrow, go, { size: 60, iconScale: 2, color: palette.pink });
  arrow.position.set(goBtn.x + 64, goBtn.y + 42);
  card.addChild(goBtn, arrow);

  function refresh() {
    const full = going.size >= MAX_GROUP;
    for (const { o, btn, badge } of buttons) {
      const on = going.has(o.id);
      btn.setSelected(on);
      btn.setTexture(critterTexture(o.look, on ? "happy" : "normal"));
      badge.visible = on;
      // Once the suitcase is full, the ones left behind fade a little.
      btn.alpha = on || !full ? 1 : 0.55;
    }
  }

  function toggle(o: OwnedCritter, btn: IconButton, badge: Sprite) {
    if (o.id === wisher.owned.id) {
      // The one who wished always goes.
      chirp(o.look, o.name, { happy: true });
      return wiggle(btn);
    }
    if (going.has(o.id)) {
      going.delete(o.id);
      tone({ freq: 520, slideTo: 330, duration: 0.08, type: "triangle", volume: 0.06 });
    } else if (going.size >= MAX_GROUP) {
      tone({ freq: 300, slideTo: 240, duration: 0.1, type: "triangle", volume: 0.06 });
      return wiggle(btn);
    } else {
      going.add(o.id);
      chirp(o.look, o.name, { happy: true });
      badge.scale.set(0);
      void tween(220, (k) => badge.scale.set(1.4 * ease.outBack(k)), ease.linear, badge);
    }
    refresh();
  }

  refresh();
  const k = Math.min(1, (v.width - 30) / W, (v.height - 30) / H);
  card.position.set(v.x + v.width / 2, v.y + v.height / 2);
  view.addChild(card);
  ui.addChild(view);
  picker = view;
  pickerState = () => ({
    critters: buttons.map(({ o, btn }) => ({ id: o.id, going: going.has(o.id), ...onScreen(btn) })),
    go: onScreen(goBtn),
  });
  card.scale.set(0.6 * k);
  void tween(260, (t) => card.scale.set(k * (0.6 + 0.4 * ease.outBack(t))), ease.linear, card);
  tone({ freq: 520, slideTo: 780, duration: 0.1, type: "square", volume: 0.06 });
  return true;
}

function wiggle(btn: IconButton) {
  // The face shakes its head (always ends upright, even when tapped again mid-shake).
  void tween(300, (t) => (btn.icon.rotation = Math.sin(t * Math.PI * 4) * 0.25 * (1 - t)), ease.linear, btn);
}

/** For browser tests: each critter button on screen with whether it's going, and the go button. */
export function tripPickerState(): { critters: { id: string; going: boolean; x: number; y: number }[]; go: { x: number; y: number } } | null {
  return pickerState?.() ?? null;
}
