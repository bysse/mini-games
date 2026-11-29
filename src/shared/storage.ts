/**
 * Namespaced localStorage that never throws (private mode, blocked storage)
 * and falls back to in-memory values.
 */
const PREFIX = "mini-games:";
const memory = new Map<string, string>();

function read(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return memory.get(key) ?? null;
  }
}

function write(key: string, value: string): void {
  memory.set(key, value);
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    /* memory fallback already set */
  }
}

export function load<T>(key: string, fallback: T): T {
  const raw = read(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function save<T>(key: string, value: T): void {
  write(key, JSON.stringify(value));
}

export function getHighScore(gameId: string): number {
  return load(`${gameId}:highscore`, 0);
}

/**
 * Store the score if it beats the previous best. Returns true when it's a new
 * record. Use `lowerIsBetter` for things like moves or time.
 */
export function submitScore(gameId: string, score: number, { lowerIsBetter = false } = {}): boolean {
  if (!lowerIsBetter && score <= 0) return false; // nothing to celebrate
  const prev = load<number | null>(`${gameId}:highscore`, null);
  const better = prev === null || (lowerIsBetter ? score < prev : score > prev);
  if (!better) return false;
  save(`${gameId}:highscore`, score);
  return true;
}

/** Forget one saved value. */
export function remove(key: string): void {
  memory.delete(key);
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* nothing stored */
  }
}

/** All saved keys of this site (without the prefix). */
export function keys(): string[] {
  const out = new Set(memory.keys());
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) out.add(k.slice(PREFIX.length));
    }
  } catch {
    /* memory only */
  }
  return [...out];
}
