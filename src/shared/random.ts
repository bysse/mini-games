export const rand = (min: number, max: number): number => min + Math.random() * (max - min);

export const randInt = (min: number, maxInclusive: number): number =>
  Math.floor(rand(min, maxInclusive + 1));

export const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];

export function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
