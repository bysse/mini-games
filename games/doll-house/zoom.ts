import { FederatedPointerEvent } from "pixi.js";
import { tone } from "@shared/sound";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton } from "@shared/ui";
import { A, drawArrowIcon, drawHouseIcon, HOUSE_H, HOUSE_X, HOUSE_Y, roomDesign } from "./art";
import { GROUND_Y, LAWN, ROOM_COUNT, game, hooks, house, roomAt, root, state, tex, toWorld, ui, world } from "./scene";
import { hidePortal } from "./portals";

// --- Zoom: tap a room to see it up close; arrows walk to neighbouring rooms.

export let zoomTweenId = 0;

export function zoomTarget(room: number | null): { s: number; x: number; y: number } {
  const v = game.view;
  if (room === null) {
    // Whole house plus a strip of lawn on each side, as big as the screen allows.
    const w = 200 * A + LAWN * 2;
    // ...and a little lawn below for critters playing in the yard.
    const h = HOUSE_H * A + 64;
    const s = Math.min((v.width - 40) / w, (v.height - 30) / h);
    const cx = v.x + v.width / 2;
    const cy = v.y + 20 + (v.height - 30) / 2;
    return { s, x: cx - (HOUSE_X + 100 * A) * s, y: cy - (HOUSE_Y + h / 2) * s };
  }
  const r = roomDesign(room);
  const s = Math.min((v.width - 150) / r.w, (v.height - 170) / r.h);
  const cx = v.x + v.width / 2;
  const cy = v.y + v.height / 2 + 26;
  return { s, x: cx - (r.x + r.w / 2) * s, y: cy - (r.y + r.h / 2) * s };
}

export function zoomTo(room: number | null, animate = true) {
  state.zoomRoom = state.picnic ? null : room;
  hidePortal();
  const t = state.picnic ? partyTarget() : zoomTarget(state.zoomRoom);
  const f = { s: world.scale.x, x: world.x, y: world.y };
  const id = ++zoomTweenId;
  if (animate) {
    tone({ freq: room === null ? 660 : 440, slideTo: room === null ? 440 : 660, duration: 0.15, type: "triangle", volume: 0.06 });
    void tween(
      420,
      (k) => {
        if (id !== zoomTweenId) return;
        world.scale.set(f.s + (t.s - f.s) * k);
        world.position.set(f.x + (t.x - f.x) * k, f.y + (t.y - f.y) * k);
      },
      ease.outQuad,
    );
  } else {
    world.scale.set(t.s);
    world.position.set(t.x, t.y);
  }
  updateZoomUi();
}

// Tapping a room's wallpaper or floor zooms into it.
house.eventMode = "static";
house.on("pointertap", (e: FederatedPointerEvent) => {
  const p = toWorld(root.toLocal(e.global));
  const room = roomAt(p);
  const r = roomDesign(room);
  const inside = p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  if (inside && room !== state.zoomRoom && !state.picnic) zoomTo(room);
});

export type Dir = "left" | "right" | "up" | "down";
export function neighbour(room: number, d: Dir): number | null {
  const col = room % 2;
  const floor = Math.floor(room / 2);
  if (d === "left") return col === 1 ? room - 1 : null;
  if (d === "right") return col === 0 ? room + 1 : null;
  if (d === "up") return floor > 0 ? room - 2 : null;
  return floor < ROOM_COUNT / 2 - 1 ? room + 2 : null;
}
export const arrowTex = tex(drawArrowIcon());
export const arrows = (["left", "right", "up", "down"] as Dir[]).map((d) => {
  const b = new IconButton(
    arrowTex,
    () => {
      if (state.zoomRoom === null) return;
      const n = neighbour(state.zoomRoom, d);
      if (n !== null) zoomTo(n);
    },
    { size: 96, iconScale: 3, color: palette.paper },
  );
  b.icon.rotation = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[d];
  ui.addChild(b);
  return { d, b };
});
// Back to the whole house; during a picnic it ends the party.
export const zoomOut = new IconButton(tex(drawHouseIcon()), () => (state.picnic ? hooks.endParty() : zoomTo(null)), { size: 104, iconScale: 2.4, color: palette.lemon });
ui.addChild(zoomOut);

export function updateZoomUi() {
  const v = game.view;
  zoomOut.visible = state.zoomRoom !== null || state.picnic;
  zoomOut.position.set(v.x + v.width - 74 - 124, v.y + 74);
  const midY = v.y + v.height / 2 + 26;
  for (const { d, b } of arrows) {
    b.visible = !state.picnic && state.zoomRoom !== null && neighbour(state.zoomRoom, d) !== null;
    if (d === "left") b.position.set(v.x + 60, midY);
    if (d === "right") b.position.set(v.x + v.width - 60, midY);
    if (d === "up") b.position.set(v.x + v.width / 2, v.y + 64);
    if (d === "down") b.position.set(v.x + v.width / 2, v.y + v.height - 60);
  }
}
game.onResize(() => zoomTo(state.zoomRoom, false));

/** Where the picnic happens: the lawn in front of the house. */
export const PARTY_CX = HOUSE_X + 100 * A;
export const BLANKET_Y = GROUND_Y + 150;
export function partyTarget(): { s: number; x: number; y: number } {
  const v = game.view;
  // A tall screen zooms in closer and centres on the blanket; a wide one also shows the house's ground floor.
  const portrait = v.height > v.width;
  const w = portrait ? 680 : 820;
  const h = 470;
  const s = Math.min(v.width / w, v.height / h);
  const focusY = portrait ? BLANKET_Y : GROUND_Y + 110;
  return { s, x: v.x + v.width / 2 - PARTY_CX * s, y: v.y + v.height / 2 + 30 - focusY * s };
}
