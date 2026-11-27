/**
 * Critter voices: a short synthesized babble chirp followed by the tablet's
 * own text-to-speech saying the name (Web Speech API, works offline on most
 * tablets). Each critter gets its own pitch and speed from its look, so a
 * chick squeaks and a bear sounds a bit deeper.
 *
 * Mobile browsers only allow speech after a user gesture, so the speech
 * engine is unlocked on the first touch, like the audio in sound.ts.
 */
import type { CritterLook, Species } from "./critter";
import { getLang, strings } from "./i18n";
import { tone } from "./sound";

const synth: SpeechSynthesis | null = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;

/** Base pitch for the speech engine (0–2, 1 = normal); smaller critters are higher. */
const speciesPitch: Record<Species, number> = {
  chick: 1.9,
  mouse: 1.85,
  bunny: 1.7,
  slime: 1.65,
  cat: 1.6,
  fox: 1.5,
  puppy: 1.5,
  frog: 1.3,
  pig: 1.3,
  bear: 1.15,
};

export interface Voice {
  /** Speech pitch, 0–2. */
  pitch: number;
  /** Speech rate, around 1. */
  rate: number;
  /** Babble base frequency in Hz. */
  chirp: number;
}

/** Small stable number in [-1, 1] from a colour, so same-species critters still differ a little. */
function wiggle(color: number): number {
  let h = color ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 12;
  return ((h >>> 0) % 2001) / 1000 - 1;
}

export function voiceFor(look: CritterLook): Voice {
  const w = wiggle(look.color);
  const pitch = Math.max(0.6, Math.min(2, speciesPitch[look.species] + w * 0.12));
  return {
    pitch,
    rate: 1 + (pitch - 1.4) * 0.15 + w * 0.04,
    chirp: 260 + pitch * 240,
  };
}

/** A few rising chirps in the critter's pitch, like it is about to speak. */
export function babble(look: CritterLook, syllables = 2): void {
  const v = voiceFor(look);
  for (let i = 0; i < syllables; i++) {
    const f = v.chirp * (1 + ((i * 37) % 5) * 0.06);
    setTimeout(() => tone({ freq: f, slideTo: f * 1.25, duration: 0.07, type: "triangle", volume: 0.12 }), i * 95);
  }
}

// --- Speech

let voices: SpeechSynthesisVoice[] = [];
function refreshVoices() {
  voices = synth?.getVoices() ?? [];
}
if (synth) {
  refreshVoices();
  synth.addEventListener?.("voiceschanged", refreshVoices);
}

/** Best installed voice for a language (prefers local/offline voices). */
function voiceForLang(lang: "en" | "sv"): SpeechSynthesisVoice | null {
  const matching = voices.filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith(lang));
  return matching.find((v) => v.localService) ?? matching[0] ?? null;
}

// Unlock speech on the first touch (iOS needs a speak() inside a gesture).
if (synth) {
  window.addEventListener(
    "pointerdown",
    () => {
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0;
      synth.speak(u);
    },
    { once: true, capture: true },
  );
}

const lines = strings({
  en: { hello: (name: string) => `Hi, I'm ${name}!` },
  sv: { hello: (name: string) => `Hej, jag heter ${name}!` },
});

/** "PINNI" → "Pinni": speech engines tend to spell out all-caps words. */
const speakable = (name: string) => name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();

function speak(text: string, look: CritterLook) {
  if (!synth) return;
  const lang = getLang();
  const v = voiceFor(look);
  const u = new SpeechSynthesisUtterance(text);
  const tts = voiceForLang(lang);
  if (tts) u.voice = tts;
  u.lang = tts?.lang ?? (lang === "sv" ? "sv-SE" : "en-US");
  u.pitch = v.pitch;
  u.rate = v.rate;
  u.volume = 1;
  // Don't queue up names when kids tap quickly; the newest one wins.
  synth.cancel();
  synth.speak(u);
}

export interface SayOptions {
  /** "Hi, I'm Pinni!" instead of just the name. */
  greeting?: boolean;
  /** Skip the babble chirp. */
  quiet?: boolean;
}

/** The critter says its name in its own voice. */
export function sayName(look: CritterLook, name: string, opts: SayOptions = {}): void {
  if (!opts.quiet) babble(look);
  const n = speakable(name);
  const text = opts.greeting ? lines.hello(n) : n;
  setTimeout(() => speak(text, look), opts.quiet ? 0 : 200);
}
