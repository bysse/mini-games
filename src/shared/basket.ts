/**
 * The Garden's basket: how many of each harvest kind have been picked. The
 * Garden adds to it, the Bakery shows what's in it as toppings (without using
 * anything up), and the Doll House picnic eats the food that gets fed and
 * puts the flowers in its vase.
 *
 * Every helper reads storage fresh, so a page kept open (or restored by the
 * back gesture) never writes back an old copy.
 *
 * Pixi-free.
 */
import type { PlantKind } from "../../games/garden/art";
import { load, save } from "./storage";

/** Stored as `{ [kind]: count }`. */
export const BASKET_KEY = "garden:basket";

export type Basket = Partial<Record<PlantKind, number>>;

/** What's in the basket now; bad or missing counts read as none. */
export function readBasket(): Basket {
  const raw = load<unknown>(BASKET_KEY, {});
  const out: Basket = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) out[k as PlantKind] = Math.floor(v);
  }
  return out;
}

/** How many of these kinds there are together (all kinds when none given). */
export function countKinds(b: Basket, kinds?: readonly PlantKind[]): number {
  const counts = kinds ? kinds.map((k) => b[k] ?? 0) : Object.values(b);
  return counts.reduce((n, v) => n + (v ?? 0), 0);
}

/** The foods a picnic is made of. */
export const PICNIC_FOODS = ["carrot", "strawberry", "pumpkin"] as const satisfies readonly PlantKind[];

/** How many foods the basket needs before there can be a picnic. */
export const PICNIC_MIN = 3;

/** Whether there's enough food for a picnic (reads the basket fresh unless one is given). */
export function picnicReady(b: Basket = readBasket()): boolean {
  return countKinds(b, PICNIC_FOODS) >= PICNIC_MIN;
}

/** Put `n` of a kind in the basket. Returns the basket as it is now. */
export function addToBasket(kind: PlantKind, n = 1): Basket {
  const b = readBasket();
  b[kind] = (b[kind] ?? 0) + n;
  save(BASKET_KEY, b);
  return b;
}

/** Take up to `n` of a kind out. Returns how many there were to take. */
export function takeFromBasket(kind: PlantKind, n = 1): number {
  const b = readBasket();
  const taken = Math.min(n, b[kind] ?? 0);
  if (taken > 0) {
    b[kind] = (b[kind] ?? 0) - taken;
    save(BASKET_KEY, b);
  }
  return taken;
}

/** Take everything of these kinds out. Returns what was taken, one entry per item. */
export function takeAllFromBasket<K extends PlantKind>(kinds: readonly K[]): K[] {
  const b = readBasket();
  const taken = kinds.flatMap((k) => Array<K>(b[k] ?? 0).fill(k));
  if (taken.length) {
    for (const k of kinds) b[k] = 0;
    save(BASKET_KEY, b);
  }
  return taken;
}
