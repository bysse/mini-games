/**
 * Links between games. A game opened from another one (e.g. the Doll House
 * sending a critter to the Spa) gets `?from=<game id>` so its back button
 * returns there, and `?critter=<id>` to pick that critter.
 */

export function param(name: string): string | null {
  return new URLSearchParams(location.search).get(name);
}

const isId = (s: string | null): s is string => !!s && /^[a-z0-9-]+$/.test(s);

/** Critter id passed in the URL, if any. */
export const critterParam = (): string | null => param("critter");

/** Relative link from one game page to another game. */
export function gameHref(gameId: string, opts: { critter?: string; from?: string } = {}): string {
  const q = new URLSearchParams();
  if (opts.critter) q.set("critter", opts.critter);
  if (opts.from) q.set("from", opts.from);
  const qs = q.toString();
  return `../${gameId}/${qs ? `?${qs}` : ""}`;
}

/** Where the back button should go: the calling game, or the overview. */
export function backHref(): string {
  const from = param("from");
  return isId(from) ? `../${from}/` : "../../";
}
