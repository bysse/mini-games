/**
 * How many eggs the nests give: at most `EGGS` hatches in any rolling
 * `REST_MS`, remembered as hatch times so reloading doesn't refill them.
 * A critter brooding a resting nest makes its clock run `BROOD_SPEED` times
 * faster; brooders are saved next to the hatch times, keyed by them.
 * `?eggs=free` in the URL turns the limit off (for testing).
 */
import { getCollection } from "@shared/collection";
import { load, save } from "@shared/storage";

export const EGGS = 3;
export const REST_MS = 5 * 60 * 1000;
export const BROOD_SPEED = 3;
export const HATCHES_KEY = "egg-hatchery:hatches";
export const BROODERS_KEY = "egg-hatchery:brooders";

/** A critter (`id`) sitting on the nest emptied at `t`, since `from`. */
export interface Brooder {
  t: number;
  from: number;
  id: string;
}

/** A resting nest: emptied at `t` (its saved hatch time), maybe with a brooder. */
export interface RestingNest {
  t: number;
  brooder?: Brooder;
}

const free = new URLSearchParams(location.search).get("eggs") === "free";

const num = (t: unknown): t is number => typeof t === "number" && Number.isFinite(t);

function loadHatches(): number[] {
  const raw = load<unknown>(HATCHES_KEY, []);
  return Array.isArray(raw) ? raw.filter(num) : [];
}

function loadBrooders(): Brooder[] {
  const raw = load<unknown>(BROODERS_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter((b): b is Brooder => !!b && typeof b === "object" && num(b.t) && num(b.from) && typeof b.id === "string");
}

/** When a nest emptied at `t` counts as emptied, with its brooding sped up since `from`. */
const effective = (t: number, now: number, from?: number): number => (from === undefined ? t : t - (BROOD_SPEED - 1) * Math.max(0, now - from));

/**
 * Nests resting right now, the one closest to its egg first, at most `EGGS`.
 * Times in the future (a clock set back) count as now, and the clamped list
 * is saved so the rest doesn't start over on every visit until real time
 * catches up. Brooders follow their nest's clamped time; ones whose nest has
 * filled again, or who have left the collection, are dropped.
 */
export function restingNests(now = Date.now()): RestingNest[] {
  if (free) return [];
  const list = loadHatches();
  const brooders = loadBrooders();
  const alive = new Set(getCollection().map((c) => c.id));
  const taken = new Set<Brooder>();
  const seen = new Set<string>();
  const nests: RestingNest[] = list.map((raw) => {
    const t = Math.min(raw, now);
    // One brooder per nest and one nest per critter.
    const b = brooders.find((b) => b.t === raw && !taken.has(b) && !seen.has(b.id) && alive.has(b.id));
    if (!b) return { t };
    taken.add(b);
    seen.add(b.id);
    return { t, brooder: { t, from: Math.min(Math.max(b.from, t), now), id: b.id } };
  });
  const recent = nests
    .map((n) => ({ n, e: effective(n.t, now, n.brooder?.from) }))
    .filter(({ e }) => now - e < REST_MS)
    .sort((a, b) => a.e - b.e)
    .slice(-EGGS)
    .map(({ n }) => n);
  if (list.some((t) => t > now)) save(HATCHES_KEY, recent.map((n) => n.t));
  const kept = recent.flatMap((n) => (n.brooder ? [n.brooder] : []));
  if (kept.length !== brooders.length || kept.some((b, i) => b.t !== brooders[i].t || b.from !== brooders[i].from)) save(BROODERS_KEY, kept);
  return recent;
}

/** Saved hatch times of the nests resting right now, the one closest to its egg first. */
export const recentHatches = (now = Date.now()): number[] => restingNests(now).map((n) => n.t);

/** Nests resting right now (0 to `EGGS`). */
export const nestsResting = (now = Date.now()): number => restingNests(now).length;

/** Eggs ready in the nests right now. */
export const eggsReady = (now = Date.now()): number => EGGS - nestsResting(now);

/** Remember a hatch. */
export function noteHatch(now = Date.now()): void {
  if (free) return;
  save(HATCHES_KEY, [...recentHatches(now), now].slice(-EGGS));
}

/** Critter `id` starts brooding the nest emptied at `t`. Returns the brooder, or null if that nest is gone or taken. */
export function startBrooding(t: number, id: string, now = Date.now()): Brooder | null {
  const nests = restingNests(now);
  const nest = nests.find((n) => n.t === t);
  if (!nest || nest.brooder || nests.some((n) => n.brooder?.id === id)) return null;
  const b: Brooder = { t, from: now, id };
  save(BROODERS_KEY, [...loadBrooders(), b]);
  return b;
}

/**
 * The brooder leaves the nest emptied at `t`. The time it saved is kept by
 * moving the nest's hatch time back. Returns the nest's new hatch time.
 */
export function stopBrooding(t: number, now = Date.now()): number {
  const nest = restingNests(now).find((n) => n.t === t);
  if (!nest?.brooder) return t;
  const moved = effective(t, now, nest.brooder.from);
  save(HATCHES_KEY, loadHatches().map((h) => (h === t ? moved : h)));
  save(BROODERS_KEY, loadBrooders().filter((b) => b.t !== t));
  return moved;
}

/** How far along a resting nest is (0–1), for one that was emptied at `t` and brooded since `from`. */
export const restProgress = (t: number, now = Date.now(), from?: number): number =>
  Math.max(0, Math.min(1, (now - effective(t, now, from)) / REST_MS));
