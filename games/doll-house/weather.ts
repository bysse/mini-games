/**
 * Weather over the Doll House: rain, snow or falling leaves, picked from the
 * real season and changing every few minutes. Particles are drawn in screen
 * space behind the house (they show around it and through its windows) and
 * never take touches.
 */
import { Graphics } from "pixi.js";
import { rand } from "@shared/random";
import type { Season } from "@shared/season";

export type WeatherKind = "clear" | "rain" | "snow" | "leaves";

const CHANCES: Record<Season, [WeatherKind, number][]> = {
  winter: [["snow", 0.6], ["clear", 0.4]],
  spring: [["rain", 0.3], ["clear", 0.7]],
  summer: [["rain", 0.15], ["clear", 0.85]],
  autumn: [["leaves", 0.45], ["rain", 0.3], ["clear", 0.25]],
};

export function pickWeather(s: Season, not?: WeatherKind): WeatherKind {
  const options = CHANCES[s].filter(([k]) => k !== not);
  const total = options.reduce((n, [, w]) => n + w, 0);
  let r = Math.random() * total;
  for (const [k, w] of options) if ((r -= w) <= 0) return k;
  return options[0][0];
}

interface Bit {
  x: number; // 0..1 across the view
  y: number; // 0..1 down the view
  speed: number;
  phase: number;
  size: number;
  color: number;
}

const LEAF_COLORS = [0xf2a65a, 0xe07a5f, 0xf6d06b, 0xd98c4a];
const COUNT: Record<WeatherKind, number> = { clear: 0, rain: 110, snow: 130, leaves: 30 };

interface View {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class Weather {
  readonly layer = new Graphics();
  kind: WeatherKind = "clear";
  /** 0..1, fades in and out when the weather changes. */
  private amount = 0;
  private next: WeatherKind | null = null;
  private bits: Bit[] = [];
  private time = 0;

  constructor(private readonly view: () => View) {
    this.layer.eventMode = "none";
  }

  /** Change the weather, fading the old out first unless `now`. */
  set(kind: WeatherKind, now = false) {
    if (now) {
      this.kind = kind;
      this.next = null;
      this.amount = 1;
      this.spawn();
    } else if (kind !== this.kind) this.next = kind;
  }

  private spawn() {
    const k = this.kind;
    this.bits = Array.from({ length: COUNT[k] }, () => ({
      x: Math.random(),
      y: Math.random(),
      speed: k === "rain" ? rand(1.1, 1.6) : k === "snow" ? rand(0.07, 0.14) : rand(0.06, 0.1),
      phase: Math.random() * Math.PI * 2,
      size: k === "snow" ? [4, 4, 6, 8][Math.floor(Math.random() * 4)] : k === "leaves" ? (Math.random() < 0.5 ? 2 : 3) : 1,
      color: LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)],
    }));
  }

  update(dt: number) {
    this.time += dt;
    if (this.next) {
      this.amount = Math.max(0, this.amount - dt / 2.5);
      if (this.amount === 0) {
        this.kind = this.next;
        this.next = null;
        this.spawn();
      }
    } else this.amount = Math.min(1, this.amount + dt / 3);

    const g = this.layer;
    g.clear();
    if (this.kind === "clear" || this.amount === 0) return;
    const v = this.view();
    const shown = Math.floor(this.bits.length * this.amount);
    for (let i = 0; i < this.bits.length; i++) {
      const b = this.bits[i];
      b.y += b.speed * dt;
      if (this.kind !== "rain") b.x += Math.sin(this.time * 1.3 + b.phase) * dt * (this.kind === "leaves" ? 0.06 : 0.02);
      if (this.kind === "leaves") b.x += dt * 0.03;
      if (b.y > 1.02) {
        b.y = -0.02;
        b.x = Math.random();
      }
      b.x = ((b.x % 1) + 1) % 1;
      if (i >= shown) continue;
      const x = Math.round(v.x + b.x * v.width);
      const y = Math.round(v.y + b.y * v.height);
      if (this.kind === "rain") g.rect(x, y, 3, 16).fill({ color: 0x6fa8dc, alpha: 0.75 });
      else if (this.kind === "snow") g.rect(x, y, b.size, b.size).fill(0xffffff);
      else {
        // A little pixel leaf that flips as it tumbles.
        const flip = Math.sin(this.time * 3 + b.phase) > 0;
        const u = b.size * 2;
        if (flip) g.rect(x - u * 2.5, y - u, u * 5, u * 2).rect(x - u, y - u * 2, u * 2, u * 4);
        else g.rect(x - u * 1.5, y - u * 1.5, u * 3, u * 3);
        g.fill(b.color);
      }
    }
  }
}
