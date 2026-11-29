import { Container, Sprite, Texture } from "pixi.js";
import { drawCritter, lookKey, SIZE, type CritterLook, type Expression } from "./critter";
import { artTexture } from "./pixel";
import { ease, tween } from "./tween";

const cache = new Map<string, Texture>();

/** Cached texture for a critter look + expression. */
export function critterTexture(look: CritterLook, expression: Expression = "normal"): Texture {
  const key = lookKey(look, expression);
  let tex = cache.get(key);
  if (!tex) {
    tex = artTexture(drawCritter(look, expression));
    cache.set(key, tex);
  }
  return tex;
}

/**
 * A critter on screen with simple life: idle blinking, a gentle breathing
 * squash, and helpers for reactions. Anchored at the centre; `pixel` is the
 * size of one art pixel in design units (48 art px × 6 = 288).
 */
export class CritterSprite extends Container {
  readonly sprite: Sprite;
  /**
   * Things drawn on the critter (bubbles, drops, mud, extra accessories), in
   * art pixels from its centre. It follows the breathing squash and hops, so
   * they stay glued to the fur. (Pixi sprites can't hold children.)
   */
  readonly overlay = new Container();
  private expression: Expression = "normal";
  private override: { expr: Expression; until: number } | null = null;
  private time = Math.random() * 10;
  private nextBlink = 2 + Math.random() * 3;
  private bouncing = false;
  /** Leaning toward something it's looking at: -1 (left) … 1 (right). */
  private lean = 0;
  private leanTarget = 0;
  private leanUntil = 0;

  constructor(
    private look: CritterLook,
    readonly pixel = 6,
  ) {
    super();
    this.sprite = new Sprite(critterTexture(look));
    this.sprite.anchor.set(0.5, 0.5);
    this.sprite.scale.set(pixel);
    this.addChild(this.sprite, this.overlay);
    this.syncOverlay();
  }

  get size(): number {
    return SIZE * this.pixel;
  }

  setLook(look: CritterLook) {
    this.look = look;
    this.refresh();
  }

  getLook(): CritterLook {
    return this.look;
  }

  /** Show an expression for `ms` milliseconds (or until changed if ms is 0). */
  react(expr: Expression, ms = 600) {
    this.override = { expr, until: ms ? this.time + ms / 1000 : Infinity };
    this.refresh();
  }

  /** Back to the normal face. */
  calm() {
    this.override = null;
    this.refresh();
  }

  /**
   * Lean toward something to the left (dir < 0) or right (dir > 0) for a
   * moment, as if looking at it, then straighten up again.
   */
  lookToward(dir: number, seconds = 1.2) {
    this.leanTarget = Math.max(-1, Math.min(1, dir));
    this.leanUntil = this.time + seconds;
  }

  /** Happy hop. */
  async hop(height = 30): Promise<void> {
    if (this.bouncing) return;
    this.bouncing = true;
    await tween(
      360,
      (t) => {
        this.sprite.y = -Math.sin(t * Math.PI) * height;
        const squash = 1 + Math.sin(t * Math.PI * 2) * 0.06;
        this.sprite.scale.set(this.pixel / squash, this.pixel * squash);
        this.syncOverlay();
      },
      ease.linear,
      this,
    );
    this.sprite.y = 0;
    this.bouncing = false;
    this.syncOverlay();
  }

  /** Call every frame with seconds elapsed. */
  update(dt: number) {
    this.time += dt;
    if (this.override && this.time > this.override.until) {
      this.override = null;
      this.refresh();
    }
    if (!this.override) {
      this.nextBlink -= dt;
      const blinking = this.nextBlink < 0.14;
      const want: Expression = blinking ? "blink" : "normal";
      if (this.nextBlink < 0) this.nextBlink = 2 + Math.random() * 3.5;
      if (want !== this.expression) {
        this.expression = want;
        this.sprite.texture = critterTexture(this.look, want);
      }
    }
    if (this.time > this.leanUntil) this.leanTarget = 0;
    if (this.lean !== 0 || this.leanTarget !== 0) {
      this.lean += (this.leanTarget - this.lean) * Math.min(1, dt * 7);
      if (Math.abs(this.lean) < 0.002 && this.leanTarget === 0) this.lean = 0;
      this.sprite.x = this.lean * this.pixel * 2.5;
      this.sprite.rotation = this.lean * 0.13;
    }
    if (!this.bouncing) {
      const b = Math.sin(this.time * 2.2) * 0.025;
      this.sprite.scale.set(this.pixel * (1 + b), this.pixel * (1 - b));
      this.syncOverlay();
    }
  }

  private syncOverlay() {
    this.overlay.position.copyFrom(this.sprite.position);
    this.overlay.scale.copyFrom(this.sprite.scale);
    this.overlay.rotation = this.sprite.rotation;
  }

  private refresh() {
    this.expression = this.override?.expr ?? "normal";
    this.sprite.texture = critterTexture(this.look, this.expression);
  }
}
