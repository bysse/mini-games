/**
 * Gentle generated background music. Nothing is recorded: every few bars a new
 * little melody is made up over a simple chord loop, played twice, then
 * replaced, so it never gets stuck repeating. Five moods:
 *
 *   calm   a soft music-box tune for the day
 *   night  slower and lower, a lullaby
 *   dance  bouncy, with bass and drums
 *   march  a perky toy march, oom-pah
 *   waltz  a swaying one-two-three
 *
 * Audio only starts after the first touch (see sound.ts) and pauses while the
 * page is hidden.
 */
import { pick, rand } from "./random";
import { runningAudio } from "./sound";

export type Mood = "calm" | "night" | "dance" | "march" | "waltz";

interface Voice {
  bpm: number;
  /** Key root, MIDI note. */
  key: number;
  lead: OscillatorType;
  leadVol: number;
  /** Chance that a weak step gets a melody note. */
  busy: number;
  drums: boolean;
  /** How long a melody note rings, in eighth notes. */
  ring: number;
  /** Reverb level. */
  wet: number;
  /** Eighth notes per bar: 8 for four beats, 6 for a waltz's three. */
  steps: number;
}

const VOICES: Record<Mood, Voice> = {
  calm: { bpm: 84, key: 60, lead: "triangle", leadVol: 0.055, busy: 0.45, drums: false, ring: 2.5, wet: 0.25, steps: 8 },
  night: { bpm: 58, key: 57, lead: "triangle", leadVol: 0.06, busy: 0.25, drums: false, ring: 5, wet: 0.5, steps: 8 },
  dance: { bpm: 118, key: 62, lead: "square", leadVol: 0.022, busy: 0.6, drums: true, ring: 0.9, wet: 0.08, steps: 8 },
  march: { bpm: 104, key: 65, lead: "square", leadVol: 0.02, busy: 0.7, drums: false, ring: 0.7, wet: 0.12, steps: 8 },
  waltz: { bpm: 96, key: 67, lead: "sine", leadVol: 0.07, busy: 0.3, drums: false, ring: 3, wet: 0.35, steps: 6 },
};

/** Chord loops: [semitones from the key, minor?]. */
const LOOPS: [number, boolean][][] = [
  [[0, false], [9, true], [5, false], [7, false]],
  [[0, false], [5, false], [9, true], [7, false]],
  [[0, false], [7, false], [9, true], [5, false]],
  [[0, false], [5, false], [0, false], [7, false]],
];
const PENTA = [0, 2, 4, 7, 9];
const BARS = 4;

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

let mood: Mood | null = null;
let master: GainNode | null = null;
let wet: GainNode | null = null;
let noise: AudioBuffer | null = null;
let timer = 0;
let next = 0; // audio time of the next step
let step = 0;
let loop = LOOPS[0];
let tune: (number | null)[] = [];
let plays = 0;

/** A new melody over the chord loop: semitones from the key, or rests. */
function compose(v: Voice): (number | null)[] {
  const scale = [...PENTA.map((p) => p - 12), ...PENTA, ...PENTA.map((p) => p + 12)];
  let i = 5 + Math.floor(rand(0, 4));
  const out: (number | null)[] = [];
  const STEPS = v.steps;
  for (let s = 0; s < STEPS * BARS; s++) {
    const [root, minor] = loop[Math.floor(s / STEPS)];
    const inBar = s % STEPS;
    const strong = STEPS === 6 ? inBar === 0 : inBar % 4 === 0;
    if (s === STEPS * BARS - 1 || (!strong && Math.random() > v.busy)) {
      out.push(null);
      continue;
    }
    i = Math.max(2, Math.min(scale.length - 3, i + pick([-2, -1, -1, 0, 1, 1, 2])));
    let n = scale[i];
    if (strong) {
      // Land on a note of the chord.
      const tones = [0, minor ? 3 : 4, 7].flatMap((t) => [root + t - 12, root + t, root + t + 12]);
      n = tones.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));
      i = scale.reduce((best, x, j) => (Math.abs(x - n) < Math.abs(scale[best] - n) ? j : best), 0);
    }
    out.push(n);
  }
  out[STEPS * (BARS - 1)] = loop[BARS - 1][0] >= 7 ? 7 : 0; // a resting note before the loop comes round
  return out;
}

function note(ac: AudioContext, freq: number, t: number, dur: number, type: OscillatorType, vol: number, slideTo?: number) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function hat(ac: AudioContext, t: number) {
  if (!noise) {
    noise = ac.createBuffer(1, ac.sampleRate * 0.05, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ac.createBufferSource();
  const f = ac.createBiquadFilter();
  const g = ac.createGain();
  s.buffer = noise;
  f.type = "highpass";
  f.frequency.value = 7000;
  g.gain.setValueAtTime(0.025, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
  s.connect(f).connect(g).connect(master!);
  s.start(t);
}

/** A reverb impulse: stereo noise fading out over `sec` seconds. */
function impulse(ac: AudioContext, sec: number): AudioBuffer {
  const b = ac.createBuffer(2, ac.sampleRate * sec, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  }
  return b;
}

function playStep(ac: AudioContext, v: Voice, t: number) {
  const beat = 60 / v.bpm / 2;
  if (step === 0) {
    if (plays++ % 2 === 0) {
      if (plays > 2 && Math.random() < 0.3) loop = pick(LOOPS);
      tune = compose(v);
    }
  }
  const STEPS = v.steps;
  if (step >= STEPS * BARS) step = 0;
  const [root, minor] = loop[Math.floor(step / STEPS)];
  const inBar = step % STEPS;
  const k = v.key;
  const n = tune[step];
  if (n !== null) note(ac, midi(k + n), t, beat * v.ring, v.lead, v.leadVol);
  const chord = [0, minor ? 3 : 4, 7];
  if (mood === "dance") {
    note(ac, midi(k + root - 24 + (inBar % 2 ? 12 : 0)), t, beat * 0.8, "triangle", 0.09);
    if (inBar % 2 === 0) note(ac, 150, t, 0.12, "sine", 0.16, 45);
    else hat(ac, t);
  } else if (mood === "night") {
    // An octave higher than the day bass: tablet speakers can't play that low.
    if (inBar === 0) note(ac, midi(k + root - 12), t, beat * 8, "triangle", 0.05);
    if (inBar % 2 === 0) note(ac, midi(k + root + chord[(inBar / 2) % 3]), t, beat * 4, "triangle", 0.025);
  } else if (mood === "march") {
    // Oom on the beat, pah on the off-beat, and a tiny snare tap on two and four.
    if (inBar % 4 === 0) note(ac, midi(k + root - 24 + (inBar === 4 ? 7 : 0)), t, beat * 1.2, "triangle", 0.09);
    if (inBar % 4 === 2) for (const c of chord) note(ac, midi(k + root + c), t, beat * 0.6, "triangle", 0.018);
    if (inBar === 2 || inBar === 6) hat(ac, t);
  } else if (mood === "waltz") {
    // Bass on one, a soft chord on two and three.
    if (inBar === 0) note(ac, midi(k + root - 24), t, beat * 4, "triangle", 0.08);
    if (inBar === 2 || inBar === 4) for (const c of chord) note(ac, midi(k + root + c - 12), t, beat * 1.4, "sine", 0.02);
  } else {
    if (inBar === 0 || inBar === 4) note(ac, midi(k + root - 24), t, beat * 4, "triangle", 0.07);
    if (inBar % 2 === 1) note(ac, midi(k + root + chord[(inBar >> 1) % 3] + 12), t, beat * 1.5, "sine", 0.018);
  }
  step = (step + 1) % (STEPS * BARS);
}

function schedule() {
  const ac = runningAudio();
  if (!ac || !mood || document.hidden) return;
  if (!master) {
    master = ac.createGain();
    master.gain.value = 0.85;
    master.connect(ac.destination);
    // A soft room: the notes also go through a reverb made from fading noise.
    const verb = ac.createConvolver();
    verb.buffer = impulse(ac, 2.8);
    wet = ac.createGain();
    master.connect(verb).connect(wet).connect(ac.destination);
  }
  wet!.gain.value = VOICES[mood].wet;
  const v = VOICES[mood];
  if (next < ac.currentTime) next = ac.currentTime + 0.05;
  while (next < ac.currentTime + 0.25) {
    playStep(ac, v, next);
    next += 60 / v.bpm / 2;
  }
}

/** Start the music in a mood, or switch to it (from the start of a new tune). */
export function playMusic(m: Mood) {
  if (m === mood) return;
  mood = m;
  step = 0;
  plays = 0;
  loop = pick(LOOPS);
  if (!timer) timer = window.setInterval(schedule, 60);
}

export function stopMusic() {
  mood = null;
  clearInterval(timer);
  timer = 0;
}

export const musicMood = () => mood;
