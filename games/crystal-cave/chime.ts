/**
 * Crystal sounds: bell-like chimes that ring out through a cave-sized reverb
 * (a convolver fed with fading noise, the same trick as the background music).
 */
import { audio } from "@shared/sound";

/** Pentatonic notes from the lowest crystal to the highest: G4 A4 C5 D5 E5 G5 A5 C6. */
export const NOTES = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];

let bus: GainNode | null = null;

function out(ac: AudioContext): GainNode {
  if (bus) return bus;
  bus = ac.createGain();
  bus.gain.value = 0.8;
  // A wide strum rings many notes at once: a gentle limiter keeps it from clipping.
  const limit = ac.createDynamicsCompressor();
  limit.threshold.value = -10;
  limit.ratio.value = 6;
  limit.connect(ac.destination);
  bus.connect(limit);
  const verb = ac.createConvolver();
  const sec = 3;
  const b = ac.createBuffer(2, ac.sampleRate * sec, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2.5;
  }
  verb.buffer = b;
  const wet = ac.createGain();
  wet.gain.value = 0.5;
  bus.connect(verb).connect(wet).connect(limit);
  return bus;
}

function partial(ac: AudioContext, freq: number, t: number, vol: number, decay: number, attack = 0.004, type: OscillatorType = "sine") {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  o.connect(g).connect(out(ac));
  o.start(t);
  o.stop(t + decay + 0.05);
}

/** A crystal ringing: a clear tone with bright, quickly fading overtones. */
export function chime(freq: number, volume = 0.12, delay = 0) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + delay;
  partial(ac, freq, t, volume, 1.8);
  partial(ac, freq * 2, t, volume * 0.35, 0.9);
  partial(ac, freq * 3.01, t, volume * 0.12, 0.4);
  partial(ac, freq * 4.2, t, volume * 0.05, 0.18, 0.002, "triangle");
}

/** The crystals humming a tune: softer, swelling in, a little wobbly. */
export function hum(freq: number, volume = 0.09) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  partial(ac, freq, t, volume, 1.4, 0.07);
  partial(ac, freq * 1.004, t, volume * 0.6, 1.2, 0.09);
  partial(ac, freq * 2, t, volume * 0.15, 0.6, 0.03);
}
