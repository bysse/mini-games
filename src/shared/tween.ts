import { Ticker } from "pixi.js";

export type Easing = (t: number) => number;

export const ease = {
  linear: (t: number) => t,
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  inQuad: (t: number) => t * t,
  outBack: (t: number) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  },
} satisfies Record<string, Easing>;

/**
 * Run `update(t)` with eased t from 0 to 1 over `ms` milliseconds on the shared
 * Pixi ticker. Resolves when finished. Pass the animated display object as
 * `owner` and the tween stops early (and resolves) if it gets destroyed.
 */
export function tween(
  ms: number,
  update: (t: number) => void,
  easing: Easing = ease.outQuad,
  owner?: { destroyed: boolean },
): Promise<void> {
  return new Promise((resolve) => {
    let elapsed = 0;
    const step = (ticker: Ticker) => {
      if (owner?.destroyed) {
        Ticker.shared.remove(step);
        resolve();
        return;
      }
      elapsed += ticker.deltaMS;
      const t = Math.min(elapsed / ms, 1);
      update(easing(t));
      if (t >= 1) {
        Ticker.shared.remove(step);
        resolve();
      }
    };
    Ticker.shared.add(step);
  });
}
