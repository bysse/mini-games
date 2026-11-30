import { pixelBurst, sparkleBurst } from "@shared/effects";
import { biteTableCake, tableCakeArt, tableCakeBites } from "@shared/table-cake";
import { tone } from "@shared/sound";
import { palette } from "@shared/theme";
import { F } from "./art";
import { fx, tex } from "./scene";
import { cake } from "./furniture";

/**
 * The kitchen-table cake: the plain one, or the last cake made in the Bakery,
 * looking just as it was decorated, until the critters have eaten it up.
 */

export const bakedCakeOnTable = () => tableCakeBites() !== null;

/** The plain cake's picture is kept; Bakery cake pictures are freed when replaced. */
const plainTex = cake.texture;

export function refreshCake() {
  const art = tableCakeArt();
  const old = cake.texture;
  cake.texture = art ? tex(art) : plainTex;
  if (old !== plainTex && old !== cake.texture) old.destroy(true);
}
refreshCake();
// Coming back from the Bakery with the browser's back button may show a cached page.
window.addEventListener("pageshow", refreshCake);

/** A critter takes a bite of a Bakery cake (the plain cake never runs out). */
export function biteCake() {
  if (!bakedCakeOnTable()) return;
  const left = biteTableCake();
  const top = cake.y - cake.height * 0.6;
  pixelBurst(fx, cake.x + cake.width * 0.3, top, { count: 6, dist: 26, scale: F * 1.2, colors: [palette.peach, palette.lemon, palette.pink] });
  tone({ freq: 340, slideTo: 240, duration: 0.06, type: "square", volume: 0.05 });
  refreshCake();
  if (left === 0) {
    // All gone: the plain cake is back.
    sparkleBurst(fx, cake.x, cake.y - cake.height / 2, { count: 8, dist: 40, scale: 1.8 });
    [784, 988, 1175].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.08, type: "square", volume: 0.05 }), 200 + i * 90));
  }
}
