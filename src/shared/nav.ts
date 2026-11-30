/**
 * Links between games. A game opened from another one (e.g. the Doll House
 * sending a critter to the Spa) gets `?from=<game id>` so its back button
 * returns there, and `?critter=<id>` to pick that critter (or
 * `?critter=<id>,<id>,…` for several, e.g. a group going on vacation).
 */

export function param(name: string): string | null {
  return new URLSearchParams(location.search).get(name);
}

const isId = (s: string | null): s is string => !!s && /^[a-z0-9-]+$/.test(s);

/** Critter id passed in the URL, if any. */
export const critterParam = (): string | null => param("critter");

/** All critter ids passed in the URL (none, one, or a comma-separated group), without repeats. */
export const critterParams = (): string[] => [...new Set((param("critter") ?? "").split(",").filter(Boolean))];

/** Relative link from one game page to another game. */
export function gameHref(gameId: string, opts: { critter?: string; critters?: string[]; from?: string } = {}): string {
  const q = new URLSearchParams();
  const ids = opts.critters?.length ? opts.critters.join(",") : opts.critter;
  if (ids) q.set("critter", ids);
  if (opts.from) q.set("from", opts.from);
  const qs = q.toString();
  return `../${gameId}/${qs ? `?${qs}` : ""}`;
}

/** Where the back button should go: the calling game, or the overview. */
export function backHref(): string {
  const from = param("from");
  return isId(from) ? `../${from}/` : "../../";
}
