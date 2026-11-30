/**
 * The cake waiting on the Doll House kitchen table. The Bakery saves the
 * finished bake here as small pixel art (already at the table's size), and
 * the Doll House shows it, takes bites out of it and clears it once it's
 * eaten, so the plain table cake comes back.
 *
 * Pixi-free.
 */
import { EMPTY, PixelArt } from "./pixel-draw";
import { palette } from "./theme";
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

/**
 * The table cake as it looks now, shrunk to fit a `maxW` × `maxH` icon (outline
 * not counted), e.g. for a wish bubble. Null for the plain cake.
 */
export function tableCakeIcon(maxW: number, maxH: number): PixelArt | null {
  const art = tableCakeArt();
  return art ? fitArt(art, maxW, maxH) : null;
}

/**
 * Shrink art (by any factor, never grow it) to fit `maxW` × `maxH`: each new
 * pixel takes the most common colour under it, the old outline is dropped
 * and a fresh one drawn round the result.
 */
export function fitArt(art: PixelArt, maxW: number, maxH: number): PixelArt {
  const ink = palette.ink;
  let x0 = art.w;
  let x1 = -1;
  let y0 = art.h;
  let y1 = -1;
  for (let y = 0; y < art.h; y++)
    for (let x = 0; x < art.w; x++) {
      const c = art.px[y * art.w + x];
      if (c === EMPTY || c === ink) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  if (x1 < 0) return new PixelArt(1, 1, 1);
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  const k = Math.max(1, bw / maxW, bh / maxH);
  const w = Math.max(1, Math.round(bw / k));
  const h = Math.max(1, Math.round(bh / k));
  const out = new PixelArt(w, h, 1);
  const N = 4; // samples per side of each new pixel
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const count = new Map<number, number>();
      let filled = 0;
      for (let b = 0; b < N; b++)
        for (let a = 0; a < N; a++) {
          const x = x0 + Math.floor(((i + (a + 0.5) / N) * bw) / w);
          const y = y0 + Math.floor(((j + (b + 0.5) / N) * bh) / h);
          const c = art.px[y * art.w + x];
          if (c === EMPTY) continue;
          filled++;
          // Ink inside the cake (lines, eyes) still counts, but loses to real colours on a tie.
          count.set(c, (count.get(c) ?? 0) + (c === ink ? 0.9 : 1));
        }
      if (filled * 2 < N * N) continue;
      let best = EMPTY;
      let bestN = 0;
      for (const [c, n] of count) if (n > bestN) [best, bestN] = [c, n];
      out.set(i, j, best);
    }
  return out.outline();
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
  // A bite can cut a piece off (a candle flame, a sprinkle): keep only the cake itself.
  return largestPiece(out).outline();
}

/**
 * The biggest connected piece, without its old outline (the outline is what
 * would still join a cut-off piece to the rest), ready to be outlined again.
 */
function largestPiece(a: PixelArt): PixelArt {
  const { w, h } = a;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? EMPTY : a.px[y * w + x]);
  const ink = palette.ink;
  // Drop the outline: ink touching the outside.
  const keep = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = at(x, y);
      if (c === EMPTY) continue;
      const edge = at(x - 1, y) === EMPTY || at(x + 1, y) === EMPTY || at(x, y - 1) === EMPTY || at(x, y + 1) === EMPTY;
      keep[y * w + x] = c === ink && edge ? 0 : 1;
    }
  // Label pieces (4-connected) and find the biggest.
  const piece = new Int32Array(w * h).fill(-1);
  let best = -1;
  let bestSize = 0;
  for (let i = 0, n = 0; i < w * h; i++) {
    if (!keep[i] || piece[i] >= 0) continue;
    const stack = [i];
    piece[i] = n;
    let size = 0;
    while (stack.length) {
      const j = stack.pop()!;
      size++;
      const x = j % w;
      const y = (j - x) / w;
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const k = ny * w + nx;
        if (keep[k] && piece[k] < 0) {
          piece[k] = n;
          stack.push(k);
        }
      }
    }
    if (size > bestSize) [best, bestSize] = [n, size];
    n++;
  }
  const out = new PixelArt(w, h);
  for (let i = 0; i < w * h; i++) if (piece[i] === best) out.px[i] = a.px[i];
  return out;
}
