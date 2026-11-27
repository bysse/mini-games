import { Container, Graphics, Sprite, Text, TextStyleOptions, Texture } from "pixi.js";
import { palette, pixelFont, pixelFontWeight } from "./theme";
import { ease, tween } from "./tween";

/** Centred text in the pixel font. */
export function label(text: string, style: TextStyleOptions = {}): Text {
  const t = new Text({
    text,
    style: {
      fontFamily: pixelFont,
      fontWeight: pixelFontWeight,
      fill: palette.ink,
      fontSize: 52,
      align: "center",
      padding: 4, // keeps Å's ring clear of the texture edge
      ...style,
    },
  });
  t.anchor.set(0.5);
  t.roundPixels = true;
  return t;
}

/**
 * Chunky retro panel: flat fill, thick ink outline with notched corners and a
 * hard drop shadow. Drawn centred on (0, 0).
 */
export function panel(width: number, height: number, fill: number = palette.paper, px = 6): Graphics {
  const g = new Graphics();
  const x = -width / 2;
  const y = -height / 2;
  // shadow
  notchedRect(g, x + px, y + px, width, height, px).fill(palette.ink);
  // outline
  notchedRect(g, x, y, width, height, px).fill(palette.ink);
  // body
  notchedRect(g, x + px, y + px, width - px * 2, height - px * 2, px).fill(fill);
  return g;
}

function notchedRect(g: Graphics, x: number, y: number, w: number, h: number, n: number): Graphics {
  return g.poly([x + n, y, x + w - n, y, x + w - n, y + n, x + w, y + n, x + w, y + h - n, x + w - n, y + h - n,
    x + w - n, y + h, x + n, y + h, x + n, y + h - n, x, y + h - n, x, y + n, x + n, y + n]);
}

export interface ButtonOptions {
  width?: number;
  height?: number;
  color?: number;
  fontSize?: number;
}

/**
 * Large retro touch button. Fires on pointertap and sinks into its shadow while
 * pressed. Sizes are in design units; keep them generous for fingers.
 */
export function button(text: string, onTap: () => void, opts: ButtonOptions = {}): Container {
  const { width = 360, height = 104, color = palette.pink, fontSize = 60 } = opts;
  const c = new Container();
  const face = new Container();
  const t = label(text, { fontSize, fill: palette.ink });
  if (t.width > width - 40) t.scale.set((width - 40) / t.width);
  face.addChild(panel(width, height, color), t);
  c.addChild(face);
  c.eventMode = "static";
  c.cursor = "pointer";
  const press = (down: boolean) => face.position.set(down ? 4 : 0, down ? 4 : 0);
  c.on("pointerdown", () => press(true));
  c.on("pointerup", () => press(false));
  c.on("pointerupoutside", () => press(false));
  c.on("pointertap", onTap);
  return c;
}

export interface CardAction {
  label: string;
  onTap: () => void;
  color?: number;
}

export interface MessageCardOptions {
  title: string;
  body: string;
  /** One or more buttons, laid out side by side along the bottom. */
  actions: CardAction[];
  width?: number;
  height?: number;
}

/**
 * Centred popup card with a title, body text and big buttons, e.g. for title
 * screens and game over. Pops in with a little bounce.
 */
export function messageCard({ title, body, actions, width = 600, height = 440 }: MessageCardOptions): Container {
  const card = new Container();
  const t = label(title, { fontSize: 88, fill: palette.pinkDark, lineHeight: 80 });
  const maxTitle = width - 64;
  if (t.width > maxTitle) t.scale.set(maxTitle / t.width);
  t.y = -height / 2 + 30 + t.height / 2;
  const b = label(body, { fontSize: 48, lineHeight: 46 });
  if (b.width > maxTitle) b.scale.set(maxTitle / b.width);
  b.y = (t.y + t.height / 2 + height / 2 - 160) / 2;
  card.addChild(panel(width, height, palette.paper), t, b);

  const gap = 24;
  const btnWidth = actions.length === 1 ? 360 : (width - 80 - gap * (actions.length - 1)) / actions.length;
  actions.forEach((a, i) => {
    const btn = button(a.label, a.onTap, {
      width: btnWidth,
      color: a.color,
      fontSize: actions.length === 1 ? 60 : 52,
    });
    btn.x = (i - (actions.length - 1) / 2) * (btnWidth + gap);
    btn.y = height / 2 - 100;
    card.addChild(btn);
  });

  card.scale.set(0.6);
  void tween(260, (k) => card.scale.set(0.6 + 0.4 * k), ease.outBack, card);
  return card;
}

/**
 * Short message that pops up, holds, and fades out on its own, e.g. "P2'S
 * TURN". Added to `parent` at (x, y); resolves when gone.
 */
export async function toast(
  parent: Container,
  text: string,
  x: number,
  y: number,
  { color = palette.lemon as number, ms = 700, fontSize = 60 }: { color?: number; ms?: number; fontSize?: number } = {},
): Promise<void> {
  const c = new Container();
  const t = label(text, { fontSize });
  c.addChild(panel(t.width + 64, t.height + 48, color), t);
  c.position.set(x, y);
  c.eventMode = "none";
  parent.addChild(c);
  await tween(180, (k) => c.scale.set(0.5 + 0.5 * k), ease.outBack, c);
  await new Promise((r) => setTimeout(r, ms));
  await tween(200, (k) => (c.alpha = 1 - k), ease.inQuad, c);
  c.destroy({ children: true });
}

export interface IconButtonOptions {
  size?: number;
  color?: number;
  /** Scale for the icon texture (pixel art is tiny). */
  iconScale?: number;
}

/**
 * Square retro button showing a picture instead of words, for kids who don't
 * read yet. Call `setSelected` to highlight the active choice.
 */
export class IconButton extends Container {
  private readonly face = new Container();
  private bg: Graphics;
  readonly icon: Sprite;
  private selected = false;

  constructor(
    texture: Texture,
    onTap: () => void,
    private readonly opts: IconButtonOptions = {},
  ) {
    super();
    const { size = 112, iconScale = 2 } = opts;
    this.bg = panel(size, size, opts.color ?? palette.paper);
    this.icon = new Sprite(texture);
    this.icon.anchor.set(0.5);
    this.icon.scale.set(iconScale);
    this.face.addChild(this.bg, this.icon);
    this.addChild(this.face);
    this.eventMode = "static";
    this.cursor = "pointer";
    const press = (down: boolean) => this.face.position.set(down ? 4 : 0, down ? 4 : 0);
    this.on("pointerdown", () => press(true));
    this.on("pointerup", () => press(false));
    this.on("pointerupoutside", () => press(false));
    this.on("pointertap", onTap);
  }

  setTexture(texture: Texture) {
    this.icon.texture = texture;
  }

  setSelected(on: boolean) {
    if (on === this.selected) return;
    this.selected = on;
    const size = this.opts.size ?? 112;
    const old = this.bg;
    this.bg = panel(size, size, on ? palette.lemon : (this.opts.color ?? palette.paper));
    this.face.addChildAt(this.bg, 0);
    old.destroy();
  }
}
