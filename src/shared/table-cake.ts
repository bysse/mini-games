/**
 * The cake waiting on the Doll House kitchen table. The Bakery saves the
 * finished bake here as small pixel art (already at the table's size), and
 * the Doll House shows it, takes bites out of it and clears it once it's
 * eaten, so the plain table cake comes back.
 *
 * Pixi-free.
 */
import { EMPTY, PixelArt } from "./pixel-draw";
import { load, remove, save } from "./storage";

export const TABLE_CAKE_KEY = "bakery:table-cake";
/** Bites until it's all gone. */
export const CAKE_BITES = 3;

interface Stored {
  w: number;
  h: number;
  /** Row by row, -1 for transparent. */
  px: number[];
  bites: number;
}

function read(): Stored | null {
  const s = load<Stored | null>(TABLE_CAKE_KEY, null);
  if (!s || !Number.isInteger(s.w) || !Number.isInteger(s.h) || !Array.isArray(s.px) || s.px.length !== s.w * s.h) return null;
  if (s.w < 1 || s.h < 1 || s.w > 64 || s.h > 64) return null;
  return { ...s, bites: Number.isInteger(s.bites) ? Math.max(0, s.bites) : 0 };
}

/** Put a freshly made cake on the table (replacing any there). */
export function saveTableCake(art: PixelArt): void {
  save<Stored>(TABLE_CAKE_KEY, { w: art.w, h: art.h, px: Array.from(art.px), bites: 0 });
}

/** Bites taken so far, or null when there's no cake from the Bakery on the table. */
export function tableCakeBites(): number | null {
  return read()?.bites ?? null;
}

/** The table cake as it looks now (bites taken out), or null for the plain one. */
export function tableCakeArt(): PixelArt | null {
  const s = read();
  if (!s || s.bites >= CAKE_BITES) return null;
  const a = new PixelArt(s.w, s.h);
  a.px.set(s.px.map((c) => (Number.isInteger(c) ? c : EMPTY)));
  return s.bites ? bitten(a, s.bites) : a;
}

/** One bite. Returns the bites left (0: it's gone and the plain cake is back). */
export function biteTableCake(): number {
  const s = read();
  if (!s) return 0;
  s.bites += 1;
  if (s.bites >= CAKE_BITES) {
    remove(TABLE_CAKE_KEY);
    return 0;
  }
  save(TABLE_CAKE_KEY, s);
  return CAKE_BITES - s.bites;
}

/** Round bite marks out of the right-hand side, top first, outlined again. */
function bitten(a: PixelArt, bites: number): PixelArt {
  // The cake's box (the art may have empty rows above, e.g. room for candles).
  let x0 = a.w;
  let x1 = -1;
  let y0 = a.h;
  let y1 = -1;
  for (let y = 0; y < a.h; y++)
    for (let x = 0; x < a.w; x++)
      if (a.get(x, y) !== EMPTY) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  if (x1 < 0) return a;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const r = Math.max(2.5, Math.min(w, h) * 0.3);
  // Bites march in from the right, a little lower each time.
  const spots: [number, number][] = [
    [x1 + 1, y0 + h * 0.45],
    [x1 - r * 0.9, y0 + h * 0.3],
    [x1 - r * 1.8, y0 + h * 0.55],
  ];
  const out = a.filter((x, y) => {
    for (const [cx, cy] of spots.slice(0, bites)) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < r) return false;
    return true;
  });
  // Ink along the new edge.
  return out.outline();
}
