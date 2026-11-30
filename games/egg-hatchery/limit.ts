/**
 * How many eggs the nests give: at most `EGGS` hatches in any rolling
 * `REST_MS`, remembered as hatch times so reloading doesn't refill them.
 * `?eggs=free` in the URL turns the limit off (for testing).
 */
import { load, save } from "@shared/storage";

export const EGGS = 3;
export const REST_MS = 5 * 60 * 1000;
export const HATCHES_KEY = "egg-hatchery:hatches";

const free = new URLSearchParams(location.search).get("eggs") === "free";

/**
 * Hatch times still inside the window, oldest first, at most `EGGS`. Times in
 * the future (a clock set back) count as now, and the clamped list is saved
 * so the rest doesn't start over on every visit until real time catches up.
 */
export function recentHatches(now = Date.now()): number[] {
  if (free) return [];
  const raw = load<unknown>(HATCHES_KEY, []);
  const list = Array.isArray(raw) ? raw.filter((t): t is number => typeof t === "number" && Number.isFinite(t)) : [];
  const recent = list
    .map((t) => Math.min(t, now))
    .filter((t) => now - t < REST_MS)
    .sort((a, b) => a - b)
    .slice(-EGGS);
  if (list.some((t) => t > now)) save(HATCHES_KEY, recent);
  return recent;
}

/** Nests resting right now (0 to `EGGS`). */
export const nestsResting = (now = Date.now()): number => recentHatches(now).length;

/** Eggs ready in the nests right now. */
export const eggsReady = (now = Date.now()): number => EGGS - nestsResting(now);

/** Remember a hatch. */
export function noteHatch(now = Date.now()): void {
  if (free) return;
  save(HATCHES_KEY, [...recentHatches(now), now].slice(-EGGS));
}

/** How far along a resting nest is (0–1), for one that was emptied at `t`. */
export const restProgress = (t: number, now = Date.now()): number => Math.max(0, Math.min(1, (now - t) / REST_MS));
