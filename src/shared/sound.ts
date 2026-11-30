/**
 * Tiny Web Audio helper for synthesized sound effects. Mobile browsers only
 * allow audio after a user gesture, so the context is created lazily and
 * resumed on the first pointer event.
 */
let ctx: AudioContext | null = null;
let muted = false;

export function audio(): AudioContext | null {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

// Unlock audio on the first touch/click.
window.addEventListener("pointerdown", () => audio(), { once: true, capture: true });

export function setMuted(value: boolean): void {
  muted = value;
}

export interface ToneOptions {
  freq: number;
  /** Seconds. */
  duration?: number;
  type?: OscillatorType;
  volume?: number;
  /** Frequency to slide to over the duration. */
  slideTo?: number;
}

export function tone({ freq, duration = 0.12, type = "sine", volume = 0.2, slideTo }: ToneOptions): void {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(now);
  osc.stop(now + duration);
}

/** The audio context if it is already unlocked and playing, without trying to start it. */
export function runningAudio(): AudioContext | null {
  return ctx && ctx.state === "running" ? ctx : null;
}
