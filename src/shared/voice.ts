/**
 * Critter voices: every critter has a signature chirp, a tiny tune that is
 * always the same for that critter so kids learn to recognise it. It has one
 * note per syllable of the critter's name, in its species' range (a chick
 * squeaks high, a bear hums low); the melody, rhythm and timbre come from a
 * hash of its name, species and colour. Changing hats or eyes keeps the tune.
 */
import type { CritterLook, Species } from "./critter";
import { tone } from "./sound";

/** Base frequency per species in Hz; smaller critters are higher. */
const speciesBase: Record<Species, number> = {
  chick: 880,
  mouse: 830,
  bunny: 740,
  slime: 700,
  cat: 660,
  fox: 620,
  puppy: 587,
  frog: 523,
  pig: 494,
  bear: 415,
  owl: 554,
  unicorn: 698,
  penguin: 622,
  dragon: 392,
};

const speciesWave: Record<Species, OscillatorType> = {
  chick: "triangle",
  mouse: "triangle",
  bunny: "triangle",
  slime: "sine",
  cat: "triangle",
  fox: "square",
  puppy: "square",
  frog: "sine",
  pig: "square",
  bear: "sine",
  owl: "sine",
  unicorn: "triangle",
  penguin: "square",
  dragon: "square",
};

/** Pentatonic steps in semitones, so every tune sounds friendly. */
const SCALE = [0, 2, 4, 7, 9, 12];

export interface Note {
  freq: number;
  slideTo: number;
  /** Seconds. */
  duration: number;
  /** Seconds from the start of the tune. */
  at: number;
}

export interface Signature {
  notes: Note[];
  wave: OscillatorType;
  volume: number;
}

/** FNV-1a: a stable 32-bit hash. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Vowel groups in a name ("Pippa" → 2), between 2 and 4. */
function syllables(name: string): number {
  const groups = name.toLowerCase().match(/[aeiouyåäöé]+/g)?.length ?? 2;
  return Math.max(2, Math.min(4, groups));
}

const semis = (f: number, n: number) => f * Math.pow(2, n / 12);

/** The critter's own little tune. */
export function signature(look: CritterLook, name: string): Signature {
  let h = hash(`${look.species}:${look.color}:${name.trim().toLowerCase()}`);
  const bits = (n: number) => {
    const v = h % n;
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
    return v;
  };
  // Nudge the base up to ±2 semitones so same-species critters differ.
  const base = semis(speciesBase[look.species], bits(5) - 2);
  const wave = speciesWave[look.species];
  let step = bits(4);
  let at = 0;
  const notes: Note[] = [];
  const count = syllables(name);
  const endsUp = bits(2) === 0;
  for (let i = 0; i < count; i++) {
    if (i > 0) step = Math.max(0, Math.min(SCALE.length - 1, step + bits(5) - 2));
    const freq = semis(base, SCALE[step]);
    const duration = bits(3) === 0 ? 0.14 : 0.08;
    const last = i === count - 1;
    const slideTo = last ? freq * (endsUp ? 1.25 : 0.82) : freq * 1.06;
    notes.push({ freq, slideTo, duration, at });
    at += duration + 0.035;
  }
  return { notes, wave, volume: wave === "square" ? 0.06 : 0.13 };
}

export interface ChirpOptions {
  /** Extra happy: the tune ends with a little hop up (hatching, saving, wishes). */
  happy?: boolean;
}

/** The critter chirps its signature tune. */
export function chirp(look: CritterLook, name: string, opts: ChirpOptions = {}): void {
  const { notes, wave, volume } = signature(look, name);
  const all = [...notes];
  if (opts.happy) {
    const top = Math.max(...notes.map((n) => n.freq));
    const end = notes[notes.length - 1];
    all.push({ freq: top * 1.5, slideTo: top * 2, duration: 0.12, at: end.at + end.duration + 0.06 });
  }
  for (const n of all) setTimeout(() => tone({ freq: n.freq, slideTo: n.slideTo, duration: n.duration, type: wave, volume }), n.at * 1000);
}

/** Quick giggly chirps in the critter's range, not its signature (e.g. when tickled). */
export function babble(look: CritterLook, count = 2): void {
  const base = speciesBase[look.species];
  for (let i = 0; i < count; i++) {
    const f = base * (1 + ((i * 37) % 5) * 0.06);
    setTimeout(() => tone({ freq: f, slideTo: f * 1.25, duration: 0.07, type: "triangle", volume: 0.12 }), i * 95);
  }
}
