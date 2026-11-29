/**
 * Packing puzzles: the suitcase is tiled completely with garments (always
 * solvable), using a randomized backtracking search over the garment shapes
 * and their rotations.
 */
import { type Cell, GARMENTS, type Garment } from "./art";

export interface Placement {
  garment: Garment;
  /** Quarter turns clockwise from the drawn orientation. */
  rot: number;
  /** Footprint after rotating, normalized to (0,0). */
  cells: Cell[];
  col: number;
  row: number;
}

/** Turn a footprint a quarter clockwise (screen coordinates, y down) and normalize it. */
export function rotateCells(cells: Cell[]): Cell[] {
  const r = cells.map(([x, y]) => [-y, x] as Cell);
  const mx = Math.min(...r.map((c) => c[0]));
  const my = Math.min(...r.map((c) => c[1]));
  return r.map(([x, y]) => [x - mx, y - my] as Cell);
}

export function turned(cells: Cell[], rot: number): Cell[] {
  let c = cells;
  for (let i = 0; i < ((rot % 4) + 4) % 4; i++) c = rotateCells(c);
  return c;
}

export const footprint = (cells: Cell[]) => ({ w: Math.max(...cells.map((c) => c[0])) + 1, h: Math.max(...cells.map((c) => c[1])) + 1 });

const key = (cells: Cell[]) => cells.map(([x, y]) => `${x},${y}`).sort().join(";");

/** Distinct orientations of a garment. */
function orientations(g: Garment): { rot: number; cells: Cell[] }[] {
  const seen = new Set<string>();
  const out: { rot: number; cells: Cell[] }[] = [];
  for (let rot = 0; rot < 4; rot++) {
    const cells = turned(g.cells, rot);
    if (seen.has(key(cells))) continue;
    seen.add(key(cells));
    out.push({ rot, cells });
  }
  return out;
}

/** Weighted random order (each item's chance to come early grows with its weight). */
function weightedOrder<T>(items: T[], weight: (t: T) => number): T[] {
  return items
    .map((t) => ({ t, k: Math.pow(Math.random(), 1 / Math.max(0.01, weight(t))) }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.t);
}

function shuffled<T>(items: T[]): T[] {
  return [...items].sort(() => Math.random() - 0.5);
}

/** Fill a cols×rows suitcase with garments. Retries until it finds a tiling. */
export function makePuzzle(cols: number, rows: number): Placement[] {
  for (let attempt = 0; attempt < 50; attempt++) {
    const p = tryTiling(cols, rows, attempt > 20);
    if (p) return p;
  }
  throw new Error(`no packing puzzle for ${cols}x${rows}`);
}

function tryTiling(cols: number, rows: number, relaxed: boolean): Placement[] | null {
  const filled = Array.from({ length: rows }, () => Array<boolean>(cols).fill(false));
  const out: Placement[] = [];
  let steps = 0;
  let caps = 0;
  let shoes = 0;
  // Small pieces are fillers: keep them few so the puzzle is about the clothes.
  const maxCaps = relaxed ? 3 : 1;
  const maxShoes = relaxed ? 6 : Math.max(1, Math.floor((cols * rows) / 12));

  const firstEmpty = (): Cell | null => {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!filled[r][c]) return [c, r];
    return null;
  };
  const fits = (cells: Cell[], col: number, row: number) =>
    cells.every(([x, y]) => col + x >= 0 && col + x < cols && row + y >= 0 && row + y < rows && !filled[row + y][col + x]);
  const mark = (cells: Cell[], col: number, row: number, v: boolean) => cells.forEach(([x, y]) => (filled[row + y][col + x] = v));

  const solve = (): boolean => {
    if (++steps > 30000) return false;
    const e = firstEmpty();
    if (!e) return true;
    for (const g of weightedOrder(GARMENTS, (g) => g.weight)) {
      if (g.id === "cap" && caps >= maxCaps) continue;
      if (g.id === "shoes" && shoes >= maxShoes) continue;
      for (const o of shuffled(orientations(g))) {
        // The empty cell is the first in reading order, so the piece's own first cell goes there.
        const first = [...o.cells].sort((a, b) => a[1] - b[1] || a[0] - b[0])[0];
        const col = e[0] - first[0];
        const row = e[1] - first[1];
        if (!fits(o.cells, col, row)) continue;
        mark(o.cells, col, row, true);
        out.push({ garment: g, rot: o.rot, cells: o.cells, col, row });
        if (g.id === "cap") caps++;
        if (g.id === "shoes") shoes++;
        if (solve()) return true;
        out.pop();
        if (g.id === "cap") caps--;
        if (g.id === "shoes") shoes--;
        mark(o.cells, col, row, false);
      }
    }
    return false;
  };
  return solve() ? out : null;
}
