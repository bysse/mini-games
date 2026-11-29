/**
 * Perfect mazes (exactly one route between any two cells) carved with a
 * randomized depth-first search, plus the helpers the game needs: open
 * directions, distances, dead ends.
 */

export type Dir = 0 | 1 | 2 | 3; // up, right, down, left
export const DIRS: readonly Dir[] = [0, 1, 2, 3];
export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;
const OPPOSITE: readonly Dir[] = [2, 3, 0, 1];

export interface Cell {
  x: number;
  y: number;
}

export class Maze {
  /** Per cell, a bit per open direction (1 << dir). */
  private readonly open: Uint8Array;

  constructor(
    readonly cols: number,
    readonly rows: number,
    random: () => number = Math.random,
  ) {
    this.open = new Uint8Array(cols * rows);
    const seen = new Uint8Array(cols * rows);
    const stack: Cell[] = [{ x: 0, y: 0 }];
    seen[0] = 1;
    while (stack.length) {
      const c = stack[stack.length - 1];
      const next = DIRS.filter((d) => this.inside(c.x + DX[d], c.y + DY[d]) && !seen[this.index(c.x + DX[d], c.y + DY[d])]);
      if (!next.length) {
        stack.pop();
        continue;
      }
      const d = next[Math.floor(random() * next.length)];
      const n = { x: c.x + DX[d], y: c.y + DY[d] };
      this.open[this.index(c.x, c.y)] |= 1 << d;
      this.open[this.index(n.x, n.y)] |= 1 << OPPOSITE[d];
      seen[this.index(n.x, n.y)] = 1;
      stack.push(n);
    }
  }

  index(x: number, y: number): number {
    return y * this.cols + x;
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.cols && y < this.rows;
  }

  isOpen(x: number, y: number, d: Dir): boolean {
    return this.inside(x, y) && (this.open[this.index(x, y)] & (1 << d)) !== 0;
  }

  exits(x: number, y: number): Dir[] {
    return DIRS.filter((d) => this.isOpen(x, y, d));
  }

  /** Steps from `from` to every cell (breadth-first). */
  distances(from: Cell): Int32Array {
    const dist = new Int32Array(this.cols * this.rows).fill(-1);
    dist[this.index(from.x, from.y)] = 0;
    const queue: Cell[] = [from];
    for (let i = 0; i < queue.length; i++) {
      const c = queue[i];
      const here = dist[this.index(c.x, c.y)];
      for (const d of this.exits(c.x, c.y)) {
        const n = { x: c.x + DX[d], y: c.y + DY[d] };
        if (dist[this.index(n.x, n.y)] >= 0) continue;
        dist[this.index(n.x, n.y)] = here + 1;
        queue.push(n);
      }
    }
    return dist;
  }

  /** The cell furthest from `from`. */
  furthest(from: Cell): Cell {
    const dist = this.distances(from);
    let best = 0;
    for (let i = 1; i < dist.length; i++) if (dist[i] > dist[best]) best = i;
    return { x: best % this.cols, y: Math.floor(best / this.cols) };
  }

  /** Cells on the only route from `a` to `b`. */
  route(a: Cell, b: Cell): Cell[] {
    const dist = this.distances(a);
    const out: Cell[] = [b];
    let c = b;
    while (c.x !== a.x || c.y !== a.y) {
      const here = dist[this.index(c.x, c.y)];
      const d = this.exits(c.x, c.y).find((d) => dist[this.index(c.x + DX[d], c.y + DY[d])] === here - 1)!;
      c = { x: c.x + DX[d], y: c.y + DY[d] };
      out.push(c);
    }
    return out.reverse();
  }

  deadEnds(): Cell[] {
    const out: Cell[] = [];
    for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) if (this.exits(x, y).length === 1) out.push({ x, y });
    return out;
  }
}
