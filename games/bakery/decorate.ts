/**
 * Decorating, like a little drawing app on a pixel grid: pipe icing with a
 * finger, shake a jar to scatter sprinkles, drag toppings on (and later
 * around, or off again), undo the last thing. Nothing here knows it's a cake: give it a plain base (fill only, no
 * outline) and the tools, and it works for anything flat to decorate (a pizza
 * would pass dough, sauce colours, cheese jars and its own toppings).
 *
 * Everything done is kept as a list of steps and the picture is redrawn from
 * them, so undo is just dropping the last step.
 */
import { Container, Point, Rectangle, Sprite, Texture } from "pixi.js";
import type { Game } from "@shared/app";
import { draggable } from "@shared/drag";
import { sparkleBurst } from "@shared/effects";
import { artTexture } from "@shared/pixel";
import { dark, EMPTY, light, PixelArt } from "@shared/pixel-draw";
import { pick, rand } from "@shared/random";
import { tone } from "@shared/sound";
import { palette } from "@shared/theme";
import { ease, tween } from "@shared/tween";
import { IconButton } from "@shared/ui";

export interface JarTool {
  id: string;
  colors: number[];
  bits: "jimmies" | "pearls";
  icon: PixelArt;
}

export interface Tools {
  /** Colours to pipe with. */
  icings: number[];
  /** Piping-bag picture for an icing colour. */
  bagIcon: (color: number) => PixelArt;
  jars: JarTool[];
  /** Things to put on, drawn at the board's pixel size. */
  toppings: { id: string; art: PixelArt }[];
}

export type Step =
  | { kind: "icing"; color: number; pts: number[] }
  | { kind: "sprinkles"; bits: number[] }
  /** x, y: the topping's top-left corner on the canvas. */
  | { kind: "topping"; id: string; x: number; y: number }
  /**
   * A placed topping picked up again: `of` is the index of its "topping"
   * step, `to` its new top-left corner, or null if it was taken off.
   */
  | { kind: "move"; of: number; to: { x: number; y: number } | null };

/** A topping as it is now: `of` is the index of the step that put it on. */
export interface Placed {
  of: number;
  id: string;
  x: number;
  y: number;
}

/** Icing brush radius, in grid pixels. */
const BRUSH = 1.8;
/** Sprinkle shapes in `bits`: x, y, colour, shape. */
const ACROSS = 0;
const DOWN = 1;
const PEARL = 2;

/** The picture: a base plus the steps on it. Pixi-free. */
export class Decoration {
  readonly steps: Step[] = [];
  /** Where icing and sprinkles stick. */
  private readonly mask: Uint8Array;
  private readonly outlined: PixelArt;
  readonly w: number;
  readonly h: number;

  constructor(
    base: PixelArt,
    private readonly toppingArt: Map<string, PixelArt>,
  ) {
    this.w = base.w;
    this.h = base.h;
    this.mask = Uint8Array.from(base.px, (c) => (c === EMPTY ? 0 : 1));
    this.outlined = base.map((c) => c).outline();
  }

  /** Is canvas pixel (x, y) on the base? */
  onBase(x: number, y: number): boolean {
    x = Math.floor(x);
    y = Math.floor(y);
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.mask[y * this.w + x] === 1;
  }

  /** Nearest base pixel within `r`, for drops that miss by a little. */
  nearBase(x: number, y: number, r: number): [number, number] | null {
    let best: [number, number] | null = null;
    let bestD = r * r;
    for (let j = Math.floor(y - r); j <= y + r; j++)
      for (let i = Math.floor(x - r); i <= x + r; i++) {
        const d = (i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2;
        if (d <= bestD && this.onBase(i, j)) {
          best = [i, j];
          bestD = d;
        }
      }
    return best;
  }

  /** A random base pixel, preferring the upper part (the top of a cake). */
  randomSpot(): [number, number] {
    const spots: [number, number][] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.mask[y * this.w + x]) spots.push([x, y]);
    if (!spots.length) return [this.w / 2, this.h / 2];
    const top = Math.min(...spots.map((s) => s[1]));
    const bottom = Math.max(...spots.map((s) => s[1]));
    const upper = spots.filter((s) => s[1] <= top + (bottom - top) * 0.6);
    return pick(upper.length ? upper : spots);
  }

  topping(id: string): PixelArt {
    return this.toppingArt.get(id)!;
  }

  /** The toppings on now, in drawing order (the last one put or moved, last). */
  placed(): Placed[] {
    const on = new Map<number, Placed>();
    this.steps.forEach((s, i) => {
      if (s.kind === "topping") on.set(i, { of: i, id: s.id, x: s.x, y: s.y });
      else if (s.kind === "move") {
        const p = on.get(s.of);
        if (!p) return;
        on.delete(s.of);
        if (s.to) on.set(s.of, { ...p, ...s.to });
      }
    });
    return [...on.values()];
  }

  /**
   * The topmost topping drawn at (or within `slack` of) canvas pixel (x, y),
   * so a finger doesn't have to hit it exactly.
   */
  toppingAt(x: number, y: number, slack = 2): Placed | null {
    const all = this.placed();
    for (let k = all.length - 1; k >= 0; k--) {
      const p = all[k];
      const t = this.topping(p.id);
      for (let j = Math.floor(y - slack); j <= y + slack; j++)
        for (let i = Math.floor(x - slack); i <= x + slack; i++) {
          if ((i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 > slack * slack) continue;
          const tx = i - p.x;
          const ty = j - p.y;
          if (tx >= 0 && ty >= 0 && tx < t.w && ty < t.h && t.px[ty * t.w + tx] !== EMPTY) return p;
        }
    }
    return null;
  }

  /**
   * Top-left corner for a topping centred on canvas pixel (cx, cy), kept
   * inside the canvas.
   */
  corner(id: string, cx: number, cy: number): { x: number; y: number } {
    const t = this.topping(id);
    return {
      x: Math.round(Math.max(0, Math.min(this.w - t.w, cx - t.w / 2))),
      y: Math.round(Math.max(0, Math.min(this.h - t.h, cy - t.h / 2))),
    };
  }

  /** Would a topping centred on (cx, cy) stand on the base (or near enough)? */
  standsOn(id: string, cx: number, cy: number): boolean {
    // Its bottom middle should be on the base, or close.
    return this.nearBase(cx, cy + this.topping(id).h / 2 - 2, 5) !== null;
  }

  /**
   * Draw the whole picture, in canvas pixels (margin included). `without`
   * leaves out the topping put on by that step (it's being carried).
   */
  render(without = -1): PixelArt {
    const { w, h, mask } = this;
    const n = w * h;
    const col = new Int32Array(n).fill(EMPTY);
    // 0 bare, 1 icing, 2 sprinkle: icing gets a shadow where it ends.
    const kind = new Uint8Array(n);
    const put = (x: number, y: number, c: number, k: number) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const i = y * w + x;
      if (!mask[i]) return;
      col[i] = c;
      kind[i] = k;
    };
    const out = this.outlined.map((c) => c);
    for (const s of this.steps) {
      if (s.kind === "icing") {
        const p = s.pts;
        for (let i = 0; i < p.length; i += 2) {
          const x0 = i ? p[i - 2] : p[i];
          const y0 = i ? p[i - 1] : p[i + 1];
          const steps = Math.max(1, Math.ceil(Math.hypot(p[i] - x0, p[i + 1] - y0) / 0.5));
          for (let k = 1; k <= steps; k++) {
            const cx = x0 + ((p[i] - x0) * k) / steps;
            const cy = y0 + ((p[i + 1] - y0) * k) / steps;
            for (let y = Math.floor(cy - BRUSH); y <= cy + BRUSH; y++)
              for (let x = Math.floor(cx - BRUSH); x <= cx + BRUSH; x++)
                if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= BRUSH * BRUSH) put(x, y, s.color, 1);
          }
        }
      } else if (s.kind === "sprinkles") {
        const b = s.bits;
        for (let i = 0; i < b.length; i += 4) {
          const [x, y, c, shape] = [b[i], b[i + 1], b[i + 2], b[i + 3]];
          put(x, y, c, 2);
          if (shape === ACROSS) put(x + 1, y, c, 2);
          else if (shape === DOWN) put(x, y + 1, c, 2);
          else if (shape === PEARL) put(x + 1, y, c, 2), put(x, y + 1, c, 2), put(x + 1, y + 1, c, 2);
        }
      }
    }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (col[i] === EMPTY) continue;
        let c = col[i];
        if (kind[i] === 1) {
          // Piped icing is round: a shadow along its lower edge, a shine on top.
          if (y + 1 >= h || kind[i + w] === 0) c = dark(c, 0.2);
          else if (y > 0 && kind[i - w] === 0 && mask[i - w]) c = light(c, 0.45);
          else if (y === 0 || !mask[i - w]) c = light(c, 0.45);
        }
        out.px[i] = c;
      }
    // Toppings always sit on top, in the order they were put on.
    // (A step's x, y is where the topping's canvas corner goes, both in canvas pixels.)
    for (const p of this.placed()) {
      if (p.of === without) continue;
      const t = this.topping(p.id);
      out.stamp(t, p.x + t.margin - out.margin, p.y + t.margin - out.margin);
    }
    return out;
  }
}

/**
 * The picture at a smaller size (1/k), outlined again: for showing it
 * somewhere small, like a table in the Doll House. Colour wins over outline
 * ink, and blocks mostly empty stay empty.
 */
export function shrink(art: PixelArt, k = 2): PixelArt {
  // Crop to what's drawn first, so the result is tight.
  let x0 = art.w;
  let y0 = art.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < art.h; y++)
    for (let x = 0; x < art.w; x++)
      if (art.px[y * art.w + x] !== EMPTY && art.px[y * art.w + x] !== palette.ink) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  if (x1 < 0) return new PixelArt(1, 1, 1);
  // Bottom-aligned blocks, so the base line stays crisp.
  const sw = Math.ceil((x1 - x0 + 1) / k);
  const sh = Math.ceil((y1 - y0 + 1) / k);
  const ox = x0 - Math.floor((sw * k - (x1 - x0 + 1)) / 2);
  const oy = y1 + 1 - sh * k;
  const out = new PixelArt(sw, sh, 1);
  for (let j = 0; j < sh; j++)
    for (let i = 0; i < sw; i++) {
      const count = new Map<number, number>();
      let filled = 0;
      for (let y = oy + j * k; y < oy + (j + 1) * k; y++)
        for (let x = ox + i * k; x < ox + (i + 1) * k; x++) {
          if (x < 0 || y < 0 || x >= art.w || y >= art.h) continue;
          const c = art.px[y * art.w + x];
          if (c === EMPTY || c === palette.ink) continue;
          filled++;
          count.set(c, (count.get(c) ?? 0) + 1);
        }
      if (filled * 2 < k * k) continue;
      let best = EMPTY;
      let bestN = 0;
      for (const [c, cnt] of count) if (cnt > bestN) [best, bestN] = [c, cnt];
      out.set(i, j, best);
    }
  return out.outline();
}

/**
 * The decoration on screen, `pixel` design units per grid pixel, anchored at
 * its bottom centre. Pipes icing where a finger draws on it; a finger on a
 * topping picks it up instead, to put it somewhere else or drag it off.
 */
export class Board extends Container {
  readonly sprite: Sprite;
  private readonly canvas: HTMLCanvasElement;
  private readonly texture: Texture;
  /** Icing colour the finger pipes with. */
  icing: number;
  /** Turn drawing off (e.g. while something flies in). */
  enabled = true;
  /** Called after every change (a step added, grown or undone). */
  onChange: () => void = () => {};
  /** Where a picked-up topping is drawn (a layer above everything is best). */
  layer: Container = this;
  /** Where a topping taken off the board flies back to, if anywhere. */
  homeOf: (id: string) => Container | null = () => null;
  /** The step of the topping being carried (left out of the picture). */
  private carrying = -1;

  constructor(
    private readonly game: Game,
    readonly deco: Decoration,
    public pixel: number,
    icing: number,
  ) {
    super();
    this.icing = icing;
    this.canvas = document.createElement("canvas");
    this.canvas.width = deco.w;
    this.canvas.height = deco.h;
    this.texture = Texture.from(this.canvas);
    this.texture.source.scaleMode = "nearest";
    this.sprite = new Sprite(this.texture);
    this.sprite.anchor.set(0.5, 1);
    this.addChild(this.sprite);
    this.setPixel(pixel);
    this.redraw();
    this.pipe();
  }

  /** Change the size on screen (e.g. the screen turned). */
  setPixel(pixel: number) {
    const { w, h } = this.deco;
    this.pixel = pixel;
    this.sprite.scale.set(pixel);
    this.hitArea = new Rectangle(-w * pixel * 0.5 - 20, -h * pixel - 20, w * pixel + 40, h * pixel + 40);
  }

  /** Root (design) point → canvas pixel. */
  toGrid(p: { x: number; y: number }): [number, number] {
    const l = this.toLocal(p, this.game.root);
    return [l.x / this.pixel + this.deco.w / 2, l.y / this.pixel + this.deco.h];
  }

  /** Canvas pixel → point in `space` (default: root). */
  fromGrid(x: number, y: number, space: Container = this.game.root): Point {
    return space.toLocal(new Point((x - this.deco.w / 2) * this.pixel, (y - this.deco.h) * this.pixel), this);
  }

  redraw() {
    const art = this.deco.render(this.carrying);
    const ctx = this.canvas.getContext("2d")!;
    ctx.clearRect(0, 0, art.w, art.h);
    ctx.drawImage(art.toCanvas(), 0, 0);
    this.texture.source.update();
  }

  add(step: Step) {
    this.deco.steps.push(step);
    this.changed();
  }

  changed() {
    this.redraw();
    this.onChange();
  }

  undo(): boolean {
    const s = this.deco.steps.pop();
    if (!s) return false;
    this.changed();
    return true;
  }

  private pipe() {
    let step: (Step & { kind: "icing" }) | null = null;
    let last = 0;
    let carry: Carry | null = null;
    draggable(this.game, this, {
      onStart: (p) => {
        if (!this.enabled) return false;
        const [x, y] = this.toGrid(p);
        const top = this.deco.toppingAt(x, y);
        if (top) {
          carry = this.pickUp(top, p);
          return;
        }
        // Only a touch on (or right next to) the base starts piping.
        if (!this.deco.nearBase(x, y, 3)) return false;
        step = { kind: "icing", color: this.icing, pts: [x, y] };
        this.add(step);
        tone({ freq: 300, slideTo: 420, duration: 0.08, type: "sine", volume: 0.06 });
      },
      onMove: (p) => {
        if (carry) return this.carryTo(carry, p);
        if (!step || !this.deco.steps.includes(step)) return;
        const [x, y] = this.toGrid(p);
        const lx = step.pts[step.pts.length - 2];
        const ly = step.pts[step.pts.length - 1];
        if (Math.hypot(x - lx, y - ly) < 0.4) return;
        step.pts.push(x, y);
        this.changed();
        // A soft squishy sound now and then while piping.
        const now = performance.now();
        if (now - last > 110) {
          last = now;
          tone({ freq: rand(260, 340), duration: 0.05, type: "sine", volume: 0.035 });
        }
      },
      onEnd: () => {
        step = null;
        if (carry) this.putDown(carry);
        carry = null;
      },
    });
  }

  // --- Moving toppings

  /** Lift a placed topping off the picture; it follows the finger from here. */
  private pickUp(top: Placed, p: Point): Carry {
    const art = this.deco.topping(top.id);
    const tex = artTexture(art);
    const at = this.fromGrid(top.x + art.w / 2, top.y + art.h / 2, this.layer);
    const finger = this.layer.toLocal(p, this.game.root);
    const shadow = new Sprite(tex);
    shadow.anchor.set(0.5);
    shadow.scale.set(this.pixel);
    shadow.tint = 0x000000;
    shadow.alpha = 0.22;
    shadow.position.copyFrom(at);
    const sprite = new Sprite(tex);
    sprite.anchor.set(0.5);
    sprite.scale.set(this.pixel);
    sprite.position.copyFrom(at);
    this.layer.addChild(shadow, sprite);
    const c: Carry = {
      top,
      step: this.deco.steps[top.of],
      sprite,
      shadow,
      grab: { x: at.x - finger.x, y: at.y - finger.y },
      lift: 0,
      moved: false,
    };
    this.carrying = top.of;
    this.redraw();
    tone({ freq: 600, slideTo: 800, duration: 0.06, type: "square", volume: 0.04 });
    // Up it comes, a little bigger, its shadow left on the cake.
    const P = this.pixel;
    void tween(120, (k) => {
      c.lift = k * P * 3;
      sprite.scale.set(P * (1 + 0.15 * k));
      sprite.position.set(shadow.x, shadow.y - c.lift);
    }, ease.outQuad, sprite);
    return c;
  }

  private carryTo(c: Carry, p: Point) {
    const finger = this.layer.toLocal(p, this.game.root);
    const x = finger.x + c.grab.x;
    const y = finger.y + c.grab.y;
    if (Math.hypot(x - c.shadow.x, y - c.shadow.y) > 0.5) c.moved = true;
    c.shadow.position.set(x, y);
    c.sprite.position.set(x, y - c.lift);
    // The shadow only shows where the topping would land.
    const [gx, gy] = this.carriedAt(c);
    c.shadow.visible = this.deco.standsOn(c.top.id, gx, gy);
  }

  /** Canvas pixel under the carried topping's middle (where it would land). */
  private carriedAt(c: Carry): [number, number] {
    return this.toGrid(this.game.root.toLocal(this.layer.toGlobal(c.shadow.position)));
  }

  /** Let go: it lands where it is, or goes back to the tray if off the board. */
  private putDown(c: Carry) {
    const { sprite, shadow, top } = c;
    const done = () => {
      sprite.texture.destroy(true);
      sprite.destroy();
      shadow.destroy();
    };
    this.carrying = -1;
    // Undone from under the finger: just let it go.
    if (this.deco.steps[top.of] !== c.step || !this.deco.placed().some((p) => p.of === top.of)) {
      done();
      this.redraw();
      return;
    }
    const [gx, gy] = this.carriedAt(c);
    if (!this.deco.standsOn(top.id, gx, gy)) {
      this.add({ kind: "move", of: top.of, to: null });
      shadow.visible = false;
      tone({ freq: 500, slideTo: 300, duration: 0.12, type: "triangle", volume: 0.06 });
      const home = this.homeOf(top.id);
      const from = { x: sprite.x, y: sprite.y };
      const to = home ? this.layer.toLocal(home.getGlobalPosition()) : { x: from.x, y: from.y + 300 };
      const s0 = sprite.scale.x;
      void tween(home ? 280 : 400, (k) => {
        sprite.position.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k - (home ? Math.sin(k * Math.PI) * 60 : 0));
        sprite.scale.set(s0 * (1 - 0.4 * k));
        sprite.alpha = 1 - k * 0.7;
      }, ease.outQuad, sprite).then(done);
      return;
    }
    const to = this.deco.corner(top.id, gx, gy);
    if (!c.moved || (to.x === top.x && to.y === top.y)) {
      // Picked up and put back: no step.
      done();
      this.redraw();
      tone({ freq: 220, slideTo: 160, duration: 0.07, type: "sine", volume: 0.1 });
      return;
    }
    done();
    this.add({ kind: "move", of: top.of, to });
    tone({ freq: 220, slideTo: 160, duration: 0.07, type: "sine", volume: 0.14 });
    const art = this.deco.topping(top.id);
    const at = this.fromGrid(to.x + art.w / 2, to.y + art.h / 2, this.layer);
    sparkleBurst(this.layer, at.x, at.y, { count: 4, dist: 30, scale: 2, colors: [palette.lemon, 0xffffff] });
  }
}

/** A topping being carried around the board by a finger. */
interface Carry {
  top: Placed;
  /** Its "topping" step, to notice it being undone meanwhile. */
  step: Step;
  sprite: Sprite;
  /** Where it would land, under it on the cake. */
  shadow: Sprite;
  /** Topping middle minus finger, so it doesn't jump to the finger. */
  grab: { x: number; y: number };
  /** How far up it's lifted, in layer units. */
  lift: number;
  moved: boolean;
}

/**
 * Tray buttons for the tools: piping bags (pick an icing colour), jars (drag
 * over the board and shake; tap to shake by itself) and toppings (drag on;
 * tap to drop one somewhere nice). Lay the buttons out yourself.
 */
export class Tray {
  readonly buttons: IconButton[] = [];
  private readonly bags: { color: number; btn: IconButton }[] = [];
  /** A jar or topping is in the air (blocks others). */
  private busy = false;

  constructor(
    private readonly game: Game,
    private readonly board: Board,
    tools: Tools,
    /** Layer above everything, for things being carried and effects. */
    private readonly fx: Container,
    readonly size = 104,
  ) {
    for (const color of tools.icings) {
      const t = artTexture(tools.bagIcon(color));
      const btn = new IconButton(t, () => this.selectIcing(color), { size, iconScale: fit(t, size), color: 0xfff7fb });
      this.bags.push({ color, btn });
      this.buttons.push(btn);
    }
    for (const jar of tools.jars) {
      const t = artTexture(jar.icon);
      const btn = new IconButton(t, () => {}, { size, iconScale: fit(t, size), color: 0xeaf7ff });
      this.carry(btn, t, () => fit(t, size), (p) => this.shake(jar, p), () => void this.autoShake(jar, btn), () => (this.endShake(), false));
      this.buttons.push(btn);
    }
    for (const top of tools.toppings) {
      const t = artTexture(top.art);
      const btn = new IconButton(t, () => {}, { size, iconScale: Math.min(fit(t, size), board.pixel * 1.1), color: 0xfff6dc });
      this.carry(btn, t, () => board.pixel, undefined, (from) => this.placeAt(top.id, t, from), (at) => this.drop(top.id, at));
      this.buttons.push(btn);
    }
    this.selectIcing(tools.icings[0], true);
    board.layer = fx;
    const ids = tools.toppings.map((t) => t.id);
    const firstTopping = this.buttons.length - ids.length;
    board.homeOf = (id) => this.buttons[firstTopping + ids.indexOf(id)] ?? null;
  }

  get icing() {
    return this.board.icing;
  }

  selectIcing(color: number, quiet = false) {
    this.board.icing = color;
    for (const b of this.bags) b.btn.setSelected(b.color === color);
    if (quiet) return;
    tone({ freq: 520, slideTo: 700, duration: 0.07, type: "square", volume: 0.05 });
    const b = this.bags.find((k) => k.color === color)?.btn;
    if (b) void tween(240, (k) => b.scale.set(1 + Math.sin(k * Math.PI) * 0.12), ease.linear, b);
  }

  bagButton(color: number) {
    return this.bags.find((b) => b.color === color)?.btn ?? null;
  }

  /**
   * Make a tray button carry its picture around while dragged. `whileMoving`
   * runs on every move (jar shaking); a short tap calls `onTap`; letting go
   * after a drag calls `onDrop` (or the picture just goes back).
   */
  private carry(
    btn: IconButton,
    t: Texture,
    scale: () => number,
    whileMoving?: (sprite: Sprite) => void,
    onTap?: (from: Point) => void,
    onDrop?: (sprite: Sprite) => boolean,
  ) {
    let held: Sprite | null = null;
    let moved = 0;
    const lift = 50;
    draggable(this.game, btn, {
      onStart: (p) => {
        if (this.busy || !this.board.enabled) return false;
        moved = 0;
        held = new Sprite(t);
        held.anchor.set(0.5);
        held.scale.set(scale());
        const at = this.fx.toLocal(p, this.game.root);
        held.position.set(at.x, at.y - lift);
        held.visible = false;
        this.fx.addChild(held);
      },
      onMove: (p, d) => {
        if (!held) return;
        moved += Math.hypot(d.x, d.y);
        if (moved > 10 && !held.visible) {
          held.visible = true;
          btn.icon.alpha = 0.35;
          tone({ freq: 600, slideTo: 800, duration: 0.06, type: "square", volume: 0.04 });
        }
        const at = this.fx.toLocal(p, this.game.root);
        held.position.set(at.x, at.y - lift);
        if (held.visible) whileMoving?.(held);
      },
      onEnd: () => {
        const s = held;
        held = null;
        btn.icon.alpha = 1;
        if (!s) return;
        if (!s.visible) {
          s.destroy();
          onTap?.(this.fx.toLocal(btn.getGlobalPosition()));
          return;
        }
        if (onDrop?.(s)) {
          s.destroy();
          return;
        }
        // Back to the tray.
        const from = { x: s.x, y: s.y };
        const to = this.fx.toLocal(btn.getGlobalPosition());
        void tween(250, (k) => {
          s.position.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k);
          s.alpha = 1 - k * 0.6;
          s.rotation *= 0.8;
        }, ease.outQuad, s).then(() => s.destroy());
      },
    });
  }

  // --- Sprinkles

  private shakeStep: (Step & { kind: "sprinkles" }) | null = null;
  private lastShake = { x: 0, y: 0, d: 0 };

  /** The jar held over the board: upside down, and moving it sprinkles. */
  private shake(jar: JarTool, s: Sprite) {
    const over = this.overBoard(s.x, s.y);
    s.rotation = over ? Math.PI : 0;
    if (!over) return;
    const d = Math.hypot(s.x - this.lastShake.x, s.y - this.lastShake.y);
    this.lastShake.x = s.x;
    this.lastShake.y = s.y;
    this.lastShake.d += Math.min(d, 60);
    while (this.lastShake.d > 14) {
      this.lastShake.d -= 14;
      this.sprinkle(jar, s);
    }
  }

  private overBoard(x: number, y: number) {
    const p = this.fx.toGlobal({ x, y });
    const [gx, gy] = this.board.toGrid(this.game.root.toLocal(p));
    return gx > -4 && gx < this.board.deco.w + 4 && gy > -16 && gy < this.board.deco.h;
  }

  /** One sprinkle falls from the jar's mouth and sticks where it lands (or falls off). */
  private sprinkle(jar: JarTool, s: Sprite) {
    const P = this.board.pixel;
    // The lid points down when the jar is upside down.
    const mouth = { x: s.x + rand(-10, 10), y: s.y + (s.height / 2) * 0.8 };
    const [mx, my] = this.board.toGrid(this.game.root.toLocal(this.fx.toGlobal(mouth)));
    const gx = Math.floor(mx + rand(-3, 3));
    const gy = Math.floor(my + rand(3, 12));
    const color = pick(jar.colors);
    const shape = jar.bits === "pearls" ? PEARL : Math.random() < 0.5 ? ACROSS : DOWN;
    const bit = new Sprite(Texture.WHITE);
    bit.tint = color;
    bit.width = P * (shape === DOWN ? 1 : 2);
    bit.height = P * (shape === ACROSS ? 1 : 2);
    bit.position.set(mouth.x, mouth.y);
    this.fx.addChild(bit);
    const land = this.board.fromGrid(gx, gy, this.fx);
    const sticks = this.board.deco.onBase(gx, gy);
    if (!this.shakeStep || !this.board.deco.steps.includes(this.shakeStep)) {
      this.shakeStep = { kind: "sprinkles", bits: [] };
      this.board.add(this.shakeStep);
    }
    const step = this.shakeStep;
    void tween(
      sticks ? 180 : 420,
      (k) => {
        bit.x = mouth.x + (land.x - mouth.x) * k;
        bit.y = mouth.y + ((sticks ? land.y : land.y + 200) - mouth.y) * k;
        if (!sticks) bit.alpha = 1 - k;
      },
      ease.inQuad,
      bit,
    ).then(() => {
      bit.destroy();
      if (!sticks || !this.board.deco.steps.includes(step)) return;
      step.bits.push(gx, gy, color, shape);
      this.board.changed();
      if (Math.random() < 0.4) tone({ freq: rand(1400, 2000), duration: 0.025, type: "square", volume: 0.025 });
    });
  }

  /** Let go of a jar: the next shake is a new step (undone on its own). */
  private endShake() {
    this.shakeStep = null;
  }

  /** Tapped jar: it hops over the board and shakes itself. */
  private async autoShake(jar: JarTool, btn: IconButton) {
    if (this.busy) return;
    this.busy = true;
    this.endShake();
    const t = btn.icon.texture;
    const s = new Sprite(t);
    s.anchor.set(0.5);
    s.scale.set(btn.icon.scale.x);
    const from = this.fx.toLocal(btn.getGlobalPosition());
    s.position.set(from.x, from.y);
    this.fx.addChild(s);
    btn.icon.alpha = 0.35;
    const [cx, cy] = this.board.deco.randomSpot();
    const over = this.board.fromGrid(cx, cy - 10, this.fx);
    await tween(300, (k) => {
      s.position.set(from.x + (over.x - from.x) * k, from.y + (over.y - from.y) * k - Math.sin(k * Math.PI) * 60);
      s.rotation = Math.PI * k;
    }, ease.outQuad, s);
    this.lastShake = { x: s.x, y: s.y, d: 0 };
    const w = 8 * this.board.pixel;
    await tween(1100, (k) => {
      s.x = over.x + Math.sin(k * Math.PI * 6) * w;
      this.shake(jar, s);
    }, ease.linear, s);
    await tween(280, (k) => {
      s.position.set(over.x + (from.x - over.x) * k, over.y + (from.y - over.y) * k);
      s.rotation = Math.PI * (1 - k);
    }, ease.inQuad, s);
    s.destroy();
    btn.icon.alpha = 1;
    this.endShake();
    this.busy = false;
  }

  // --- Toppings

  /** Topping let go: stick it where it is if that's on the board. */
  private drop(id: string, s: Sprite): boolean {
    this.endShake();
    const [gx, gy] = this.board.toGrid(this.game.root.toLocal(this.fx.toGlobal({ x: s.x, y: s.y })));
    if (!this.board.deco.standsOn(id, gx, gy)) return false;
    this.stick(id, gx, gy);
    return true;
  }

  /** Tapped topping: it hops from the tray onto a nice spot. */
  private placeAt(id: string, t: Texture, from: Point) {
    if (this.busy) return;
    this.busy = true;
    const [x, y] = this.board.deco.randomSpot();
    const art = this.board.deco.topping(id);
    const cy = y - art.h / 2 + 2;
    const s = new Sprite(t);
    s.anchor.set(0.5);
    s.scale.set(this.board.pixel);
    s.position.set(from.x, from.y);
    this.fx.addChild(s);
    const to = this.board.fromGrid(x, cy, this.fx);
    tone({ freq: 500, slideTo: 800, duration: 0.08, type: "square", volume: 0.05 });
    void tween(320, (k) => s.position.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 120), ease.linear, s).then(() => {
      s.destroy();
      this.stick(id, x, cy);
      this.busy = false;
    });
  }

  /** Add the topping step centred on grid (cx, cy), kept inside the canvas. */
  private stick(id: string, cx: number, cy: number) {
    const art = this.board.deco.topping(id);
    const { x, y } = this.board.deco.corner(id, cx, cy);
    this.board.add({ kind: "topping", id, x, y });
    tone({ freq: 220, slideTo: 160, duration: 0.07, type: "sine", volume: 0.14 });
    const at = this.board.fromGrid(x + art.w / 2, y + art.h / 2, this.fx);
    sparkleBurst(this.fx, at.x, at.y, { count: 5, dist: 40, scale: 2.2, colors: [palette.lemon, 0xffffff] });
  }
}

const fit = (t: Texture, size: number) => Math.min(4, (size * 0.72) / Math.max(t.width, t.height));
