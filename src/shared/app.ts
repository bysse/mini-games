import { Application, Container, Rectangle } from "pixi.js";
import { loadFonts, palette } from "./theme";

export interface GameOptions {
  /** Design width in logical units. The game is scaled to fit the screen. */
  width: number;
  /** Design height in logical units. */
  height: number;
  /** Background colour. */
  background?: number | string;
  /** Element to mount the canvas in. Defaults to #game, created if missing. */
  parent?: HTMLElement;
}

export interface Game {
  app: Application;
  /** Scaled root container. Put game content here and work in design units. */
  root: Container;
  width: number;
  height: number;
  /**
   * The visible area in design units. Larger than width x height when the
   * screen's aspect ratio differs from the design's, so backgrounds can bleed
   * to the edges instead of showing letterbox bars.
   */
  view: Rectangle;
  /** Register a callback that runs after every resize (and once immediately). */
  onResize(cb: (view: Rectangle) => void): void;
}

/**
 * Create a Pixi application with a fixed design resolution that is scaled to
 * fit the window and centred. Handles resize, orientation changes and high-DPI
 * screens.
 */
export async function createGame(opts: GameOptions): Promise<Game> {
  const parent = opts.parent ?? document.getElementById("game") ?? createParent();
  const app = new Application();
  await Promise.all([
    loadFonts(),
    app.init({
      background: opts.background ?? palette.cream,
      resizeTo: parent,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      // Crisp pixel look: no smoothing, snap sprites to whole pixels.
      antialias: false,
      roundPixels: true,
    }),
  ]);
  parent.appendChild(app.canvas);

  const root = new Container();
  app.stage.addChild(root);

  const view = new Rectangle(0, 0, opts.width, opts.height);
  const listeners: ((view: Rectangle) => void)[] = [];

  const layout = () => {
    const sw = app.screen.width;
    const sh = app.screen.height;
    const scale = Math.min(sw / opts.width, sh / opts.height);
    root.scale.set(scale);
    root.position.set((sw - opts.width * scale) / 2, (sh - opts.height * scale) / 2);
    view.x = -root.position.x / scale;
    view.y = -root.position.y / scale;
    view.width = sw / scale;
    view.height = sh / scale;
    for (const cb of listeners) cb(view);
  };

  app.renderer.on("resize", layout);
  layout();

  return {
    app,
    root,
    width: opts.width,
    height: opts.height,
    view,
    onResize(cb) {
      listeners.push(cb);
      cb(view);
    },
  };
}

function createParent(): HTMLElement {
  const el = document.createElement("div");
  el.id = "game";
  document.body.appendChild(el);
  return el;
}
