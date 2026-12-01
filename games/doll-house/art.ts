/**
 * Procedural pixel art for the Doll House. The house is one big PixelArt
 * (drawn at A design units per pixel); furniture are separate sprites so they
 * can be tapped. Window panes are left transparent so the day/night sky shows
 * through.
 */
import { dark, light, mix, onlyOn, PixelArt } from "@shared/pixel-draw";
import { palette } from "@shared/theme";

const ink = palette.ink;
const white = 0xffffff;
const wood = 0xd9a873;
const roofColor = 0xe0628f;

/** Design units per house pixel, and where the house sits in the 1024×768 design. */
export const A = 3.4;
export const HOUSE_W = 200;
export const HOUSE_H = 214;
export const HOUSE_X = Math.round((1024 - HOUSE_W * A) / 2);
export const HOUSE_Y = 22;
/** Furniture and critter pixel sizes, relative to the house pixel. */
export const F = A * 0.8;
export const C = A * 0.56;

export interface RoomRect {
  /** Art-pixel rectangle of the room interior. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Three floors, two rooms each: index = floor * 2 + column. */
export const ROOM_NAMES = ["bedroom", "nursery", "living", "kitchen", "playroom", "bathroom"] as const;
export const ROOMS: RoomRect[] = [0, 1, 2].flatMap((floor) =>
  [12, 103].map((x) => ({ x, y: 42 + floor * 58, w: 86, h: 52 })),
);

/** Room rectangle in design (world) units. */
export const roomDesign = (i: number) => {
  const r = ROOMS[i];
  return { x: HOUSE_X + r.x * A, y: HOUSE_Y + r.y * A, w: r.w * A, h: r.h * A };
};

/** Design y of the floor line critters stand on, per room. */
export const standY = (i: number) => {
  const r = ROOMS[i];
  return HOUSE_Y + (r.y + r.h - 4) * A;
};

/** House windows: pane rectangle in house pixels, curtain colour and the room it's in. */
export const WINDOWS = [
  { x: 22, y: 50, w: 16, h: 14, color: palette.lavender, room: 0 }, // bedroom
  { x: 64, y: 108, w: 14, h: 12, color: palette.peach, room: 2 }, // living room
  { x: 160, y: 108, w: 14, h: 12, color: palette.mint, room: 3 }, // kitchen
  { x: 40, y: 166, w: 14, h: 12, color: palette.pink, room: 4 }, // playroom
  { x: 168, y: 166, w: 12, h: 12, color: palette.mint, room: 5 }, // bathroom
];

/** Each curtain's width when drawn closed (the two meet in the middle). */
export const curtainClosed = (w: number) => Math.ceil((w + 6) / 2);

/**
 * Curtains and rod for a window with a w×h pane, at house pixel size. The art's
 * (0, 0) is 4 px left of and above the pane. `panel` is each curtain's width:
 * 3 when open (bunched at the sides), curtainClosed(w) when closed.
 */
export function drawCurtains(w: number, h: number, color: number, panel: number): PixelArt {
  const W = w + 8;
  const H = h + 7;
  const a = new PixelArt(W, H, 1);
  const fold = dark(color, 0.12);
  const hem = dark(color, 0.22);
  const drawPanel = (x0: number, inner: number) => {
    a.rect(x0, 1, panel, H - 1, color);
    // Soft folds every other pixel, a light edge on the inside and a hem.
    for (let i = 1; i < panel; i += 2) a.rect(x0 + i, 2, 1, H - 4, fold);
    a.rect(inner, 2, 1, H - 4, light(color, 0.35));
    a.rect(x0, H - 2, panel, 1, hem);
    // A tie-back while bunched open.
    if (panel <= 4) a.rect(x0, Math.floor(H * 0.55), panel, 1, palette.lemon);
  };
  drawPanel(1, panel);
  drawPanel(W - 1 - panel, W - 1 - panel);
  a.rect(0, 0, W, 2, dark(color, 0.3));
  a.rect(0, 0, 1, 2, palette.lemon).rect(W - 1, 0, 1, 2, palette.lemon); // rod ends
  a.outline();
  return a;
}

type Paper = { base: number; accent: number; kind: "stripes" | "dots" | "diamonds" | "kitchen" | "stars" | "tiles" };

export function drawHouse(): PixelArt {
  const a = new PixelArt(HOUSE_W, HOUSE_H);
  const wall = 0xfff1e0;

  // Silhouette: chimney, roof, walls.
  a.rect(146, 6, 14, 24, palette.peach);
  a.rect(144, 4, 18, 4, dark(palette.peach, 0.1));
  a.poly([[2, 39], [100, 2], [198, 39]], roofColor);
  a.rect(6, 38, 188, HOUSE_H - 39, wall);
  a.outline();

  // Roof shingles and a round attic window.
  for (let y = 10; y < 39; y += 5) {
    for (let x = 0; x < HOUSE_W; x += 8) a.rect(x + ((y / 5) % 2) * 4, y, 1, 3, dark(roofColor, 0.18), onlyOn(roofColor));
    a.rect(0, y + 3, HOUSE_W, 1, dark(roofColor, 0.12), onlyOn(roofColor));
  }
  a.circle(100, 24, 7.5, ink);
  a.circle(100, 24, 6.5, palette.lemon);
  a.rect(99, 18, 2, 13, ink).rect(94, 23, 13, 2, ink);
  a.rect(146, 9, 14, 1, dark(palette.peach, 0.2)).rect(146, 15, 14, 1, dark(palette.peach, 0.2)).rect(146, 21, 14, 1, dark(palette.peach, 0.2));

  const papers: Paper[] = [
    { base: light(palette.pink, 0.65), accent: light(palette.pink, 0.4), kind: "stripes" },
    { base: light(palette.lemon, 0.55), accent: light(palette.peach, 0.3), kind: "dots" },
    { base: light(palette.mint, 0.55), accent: light(palette.mint, 0.25), kind: "diamonds" },
    { base: light(palette.peach, 0.6), accent: 0xffffff, kind: "kitchen" },
    { base: light(palette.lavender, 0.55), accent: light(palette.lemon, 0.2), kind: "stars" },
    { base: light(palette.sky, 0.6), accent: light(palette.sky, 0.25), kind: "tiles" },
  ];
  ROOMS.forEach((r, i) => {
    const p = papers[i];
    a.rect(r.x - 1, r.y - 1, r.w + 2, r.h + 2, ink);
    a.rect(r.x, r.y, r.w, r.h, p.base);
    const on = onlyOn(p.base);
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        const lx = x - r.x;
        const ly = y - r.y;
        const hit =
          (p.kind === "stripes" && lx % 8 < 2) ||
          (p.kind === "dots" && ((lx % 8 === 3 && ly % 8 === 3) || (lx % 8 === 7 && ly % 8 === 7))) ||
          (p.kind === "diamonds" && Math.floor(ly / 10) % 2 === 0 && ((lx + ly) % 10 === 0 || (lx - ly + 100) % 10 === 0)) ||
          (p.kind === "kitchen" && ly > r.h * 0.42 && (Math.floor(lx / 4) + Math.floor(ly / 4)) % 2 === 0) ||
          (p.kind === "stars" && lx % 12 === 5 && ly % 12 === 5) ||
          (p.kind === "tiles" && (lx % 7 === 0 || ly % 7 === 0));
        if (hit) a.set(x, y, p.accent, on);
      }
    }
    if (p.kind === "stars") {
      for (let y = r.y + 5; y < r.y + r.h - 8; y += 12) {
        for (let x = r.x + 5; x < r.x + r.w; x += 12) a.set(x - 1, y, p.accent, on).set(x + 1, y, p.accent, on).set(x, y - 1, p.accent, on).set(x, y + 1, p.accent, on);
      }
    }
    // Floor
    const fy = r.y + r.h - 6;
    if (i === 5 || i === 3) {
      const tile = i === 5 ? light(palette.pink, 0.4) : light(palette.sky, 0.35);
      for (let y = fy; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) a.set(x, y, (Math.floor(x / 3) + Math.floor(y / 3)) % 2 ? white : tile);
    } else {
      a.rect(r.x, fy, r.w, 6, wood);
      for (let x = r.x + ((i * 5) % 12); x < r.x + r.w; x += 12) a.rect(x, fy + 1, 1, 5, dark(wood, 0.18));
      a.rect(r.x, fy + 3, r.w, 1, dark(wood, 0.12));
    }
    a.rect(r.x, fy - 1, r.w, 1, dark(p.base, 0.2));
  });

  // Windows with transparent panes so the day/night sky shows through.
  // Their curtains are separate sprites (drawCurtains) so they can open and close.
  for (const { x, y, w, h } of WINDOWS) {
    a.rect(x - 2, y - 2, w + 4, h + 4, ink);
    a.rect(x - 1, y - 1, w + 2, h + 2, white);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) a.clear(x + i, y + j);
    a.rect(x + Math.floor(w / 2), y, 1, h, white).rect(x, y + Math.floor(h / 2), w, 1, white);
  }

  // Rug in the living room.
  a.ellipse(52, 149, 24, 2.4, palette.lavender);
  a.ellipse(52, 149, 20, 1.3, light(palette.lavender, 0.4));
  a.rect(6, HOUSE_H - 3, 188, 2, dark(0xfff1e0, 0.15));
  return a;
}

// --- Furniture (bottom-centred sprites)

export function drawBed(): PixelArt {
  const a = new PixelArt(50, 22, 1);
  a.roundRect(0, 2, 7, 20, 2, palette.pink); // headboard
  a.rect(44, 9, 6, 13, palette.pink); // footboard
  a.rect(5, 12, 40, 6, white); // mattress
  a.rect(16, 10, 30, 8, palette.lavender); // blanket
  a.ellipse(11, 11, 5, 3, white); // pillow
  a.rect(2, 19, 3, 3, wood).rect(45, 19, 3, 3, wood);
  a.outline();
  // Little hearts on the blanket.
  for (const x of [22, 30, 38]) a.grid(x - 1, 12, ["p.p", "ppp", ".p."], { p: light(palette.pink, 0.2) });
  a.rect(16, 10, 30, 1, light(palette.lavender, 0.4));
  a.rect(1, 3, 1, 6, light(palette.pink, 0.5));
  return a;
}
/** Where a critter lies on the bed, in art pixels from the bed's bottom-centre. */
export const BED_TOP = 11;

export function drawVanity(): PixelArt {
  const a = new PixelArt(26, 42, 1);
  a.ellipse(13, 11, 10, 11, palette.lemon);
  a.rect(1, 23, 24, 6, palette.pink);
  a.rect(3, 29, 3, 13, palette.pink).rect(20, 29, 3, 13, palette.pink);
  a.outline();
  a.ellipse(13, 11, 7.5, 8.5, light(palette.sky, 0.55));
  a.line(8, 9, 11, 5, white).line(9, 12, 13, 7, white);
  a.rect(11, 25, 4, 2, palette.lemon);
  a.set(5, 2, white).set(4, 3, white).set(6, 3, white).set(5, 4, white); // twinkle
  return a;
}

export function drawFloorLamp(shade: number): PixelArt {
  const a = new PixelArt(16, 40, 1);
  a.poly([[3, 1], [13, 1], [16, 11], [0, 11]], shade);
  a.rect(7, 11, 2, 25, wood);
  a.ellipse(8, 37.5, 6, 2.5, dark(wood, 0.2));
  a.outline();
  a.rect(4, 2, 1, 8, light(shade, 0.5));
  return a;
}
/** Where the bulb is, in art pixels from the bottom-centre. */
export const FLOOR_LAMP_BULB: [number, number] = [0, -34];

export function drawNightLight(): PixelArt {
  const a = new PixelArt(17, 17);
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 8 : 3.6;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push([8.5 + Math.cos(ang) * r, 9 + Math.sin(ang) * r]);
  }
  a.poly(pts, palette.lemon);
  a.outline();
  a.grid(6, 8, ["k...k", ".....", "..k.."], { k: ink });
  return a;
}

export function drawCeilingLamp(shade: number = palette.mint): PixelArt {
  const a = new PixelArt(16, 22);
  a.rect(7, 0, 2, 12, ink);
  a.ellipse(8, 16, 7.5, 5.5, shade);
  // Flat bottom edge on the shade.
  const cut = a.filter((_x, y) => y <= 17);
  cut.outline();
  cut.rect(3, 13, 2, 2, light(shade, 0.5));
  return cut;
}

export function drawSofa(): PixelArt {
  const a = new PixelArt(54, 26, 1);
  const c = palette.mint;
  a.roundRect(5, 1, 44, 14, 3, c); // back
  a.rect(2, 13, 50, 8, c); // seat
  a.roundRect(0, 8, 9, 15, 3, c); // arms
  a.roundRect(45, 8, 9, 15, 3, c);
  a.rect(4, 22, 3, 4, wood).rect(47, 22, 3, 4, wood);
  a.outline();
  a.rect(9, 13, 36, 1, dark(c, 0.15));
  a.rect(26, 3, 1, 10, dark(c, 0.15));
  a.ellipse(16, 8, 5, 3.5, palette.pink); // cushion
  a.rect(6, 3, 1, 4, light(c, 0.5));
  return a;
}
export const SOFA_SEAT = 13;

export function drawRadio(): PixelArt {
  const a = new PixelArt(24, 32, 1);
  // side table
  a.rect(2, 16, 20, 3, wood);
  a.rect(4, 19, 2, 13, wood).rect(18, 19, 2, 13, wood);
  // radio
  a.roundRect(2, 4, 20, 12, 2, 0xff9e80);
  a.line(16, 4, 21, 0, ink);
  a.outline();
  a.circle(8, 10, 3.6, dark(0xff9e80, 0.35));
  for (const [x, y] of [[7, 9], [9, 9], [8, 11], [6, 11], [10, 11]]) a.set(x, y, dark(0xff9e80, 0.55));
  a.rect(14, 7, 6, 2, palette.lemon);
  a.circle(16, 12, 1.5, palette.paper);
  return a;
}

export function drawBlocks(): PixelArt {
  const a = new PixelArt(26, 22, 1);
  a.rect(1, 11, 11, 11, palette.pink);
  a.rect(13, 11, 11, 11, palette.sky);
  a.rect(7, 0, 11, 11, palette.mint);
  a.outline();
  a.rect(1, 11, 11, 1, light(palette.pink, 0.5));
  // little symbols: heart, star-ish plus, circle
  a.circle(5.2, 16, 1.6, palette.paper).circle(8, 16, 1.6, palette.paper).poly([[3.4, 16.6], [9.8, 16.6], [6.6, 20]], palette.paper);
  a.rect(18, 13, 1, 7, palette.paper).rect(15, 16, 7, 1, palette.paper);
  a.circle(12.5, 5.5, 3, palette.paper);
  a.circle(12.5, 5.5, 1.6, palette.mint);
  return a;
}

export function drawPlant(): PixelArt {
  const a = new PixelArt(14, 24, 1);
  a.ellipse(4.5, 8, 3.2, 6.5, palette.mint);
  a.ellipse(9.5, 7.5, 3.2, 6.5, palette.mint);
  a.ellipse(7, 5, 2.8, 5.5, mix(palette.mint, 0x5fbf8f, 0.4));
  a.poly([[2, 13], [12, 13], [10.5, 23.5], [3.5, 23.5]], 0xff9e80);
  a.outline();
  a.rect(2, 13, 10, 2, dark(0xff9e80, 0.15));
  a.rect(4, 4, 1, 3, light(palette.mint, 0.4), onlyOn(palette.mint));
  return a;
}

// --- UI icons

export function drawSun(): PixelArt {
  const a = new PixelArt(26, 26, 1);
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    a.line(13 + Math.cos(ang) * 8, 13 + Math.sin(ang) * 8, 13 + Math.cos(ang) * 12, 13 + Math.sin(ang) * 12, palette.lemon);
  }
  a.circle(13, 13, 7, palette.lemon);
  a.outline();
  a.grid(9, 11, ["k...k", ".....", ".kkk."], { k: ink });
  return a;
}

export function drawMoon(): PixelArt {
  const a = new PixelArt(26, 26);
  a.circle(13, 13, 10, palette.lemon);
  // Bite out a crescent.
  const moon = a.filter((x, y) => (x + 0.5 - 18) ** 2 + (y + 0.5 - 9) ** 2 > 64);
  moon.outline();
  moon.grid(6, 13, ["kk.", "...", ".k."], { k: ink });
  return moon;
}

/** Big round "go" door shown above furniture that leads to another game. */
export function drawGoArrow(): PixelArt {
  const a = new PixelArt(16, 16);
  a.poly([[3, 2], [14, 8], [3, 14]], palette.paper);
  a.outline();
  return a;
}

export function drawNote(): PixelArt {
  const a = new PixelArt(10, 12, 1);
  a.ellipse(3, 9, 3, 2.2, palette.lavender);
  a.rect(5, 1, 1, 8, palette.lavender);
  a.rect(5, 1, 4, 2, palette.lavender);
  a.outline();
  return a;
}

export function drawZ(): PixelArt {
  const a = new PixelArt(9, 9);
  a.rect(1, 1, 7, 2, palette.sky).rect(1, 6, 7, 2, palette.sky);
  a.line(6, 3, 2, 6, palette.sky).line(7, 3, 3, 6, palette.sky);
  a.outline();
  return a;
}

/** Small house for the overview card, 34×32. */
export function drawHouseIcon(): PixelArt {
  const a = new PixelArt(34, 32);
  a.poly([[1, 14], [17, 1], [33, 14]], roofColor);
  a.rect(4, 13, 26, 18, 0xfff1e0);
  a.outline();
  a.rect(7, 16, 8, 7, light(palette.sky, 0.3));
  a.rect(10, 16, 1, 7, white).rect(7, 19, 8, 1, white);
  a.roundRect(19, 19, 8, 12, 2, palette.lavender);
  a.set(25, 25, palette.lemon);
  // heart on the roof
  a.circle(15.5, 8, 1.5, palette.pink).circle(18.5, 8, 1.5, palette.pink).poly([[13.8, 8.4], [20.2, 8.4], [17, 11.5]], palette.pink);
  return a;
}

// --- Kitchen

/** Where snacks sit in the open fridge: centre x and bottom y in fridge art pixels. */
export const FRIDGE_SHELVES: [number, number][] = [
  [6.5, 22],
  [15.5, 22],
  [6.5, 30],
  [15.5, 30],
];

export function drawFridge(open = false): PixelArt {
  const a = new PixelArt(22, 38, 1);
  const c = 0xf4f7ff;
  a.roundRect(1, 0, 20, 38, 3, c);
  a.outline();
  a.rect(1, 13, 20, 1, ink);
  a.rect(17, 5, 2, 5, palette.sky).rect(17, 17, 2, 7, palette.sky);
  a.rect(4, 2, 1, 9, 0xffffff);
  if (open) {
    // Door swung open: shelves (the snacks on them are sprites, see props.ts) and a veggie drawer.
    a.rect(2, 14, 18, 23, light(palette.sky, 0.6));
    a.rect(2, 14, 18, 1, light(palette.sky, 0.85));
    a.rect(2, 22, 18, 1, dark(palette.sky, 0.2)).rect(2, 30, 18, 1, dark(palette.sky, 0.2));
    a.rect(4, 32, 14, 4, palette.mint).rect(4, 32, 14, 1, dark(palette.mint, 0.2)).rect(9, 34, 4, 1, dark(palette.mint, 0.3));
  } else {
    a.grid(8, 24, ["k...k", ".....", ".kkk."], { k: ink });
    a.ellipse(5, 28, 1.6, 1, palette.blush).ellipse(16, 28, 1.6, 1, palette.blush);
  }
  return a;
}

export function drawStove(): PixelArt {
  const a = new PixelArt(24, 34, 1);
  const c = palette.pink;
  // pot
  a.roundRect(5, 0, 14, 9, 2, palette.sky);
  a.rect(3, 2, 2, 2, palette.sky).rect(19, 2, 2, 2, palette.sky);
  // stove
  a.rect(0, 10, 24, 24, c);
  a.outline();
  a.rect(0, 10, 24, 2, dark(c, 0.2));
  a.roundRect(4, 17, 16, 12, 2, dark(c, 0.3));
  a.roundRect(6, 19, 12, 8, 1, 0xffd2a6);
  a.rect(6, 13, 3, 2, ink).rect(15, 13, 3, 2, ink);
  a.rect(7, 1, 3, 1, light(palette.sky, 0.5));
  return a;
}

export function drawTable(): PixelArt {
  const a = new PixelArt(34, 18, 1);
  a.rect(0, 0, 34, 4, palette.lemon);
  a.rect(3, 4, 3, 14, wood).rect(28, 4, 3, 14, wood);
  a.outline();
  for (let x = 0; x < 34; x += 4) a.rect(x, 0, 2, 2, 0xffffff, onlyOn(palette.lemon));
  return a;
}

export function drawCake(): PixelArt {
  const a = new PixelArt(14, 14, 1);
  a.rect(1, 6, 12, 8, palette.pink);
  a.rect(1, 6, 12, 3, 0xffffff);
  a.rect(6, 1, 2, 5, palette.sky);
  a.outline();
  a.set(6, 0, 0xffb347).set(7, 0, 0xffb347);
  a.set(3, 9, 0xffffff).set(9, 10, 0xffffff);
  return a;
}

// --- Playroom

export function drawSlide(): PixelArt {
  const a = new PixelArt(44, 34, 1);
  // ladder
  a.rect(2, 4, 3, 30, palette.sky).rect(10, 4, 3, 30, palette.sky);
  for (let y = 8; y < 32; y += 6) a.rect(2, y, 11, 2, palette.sky);
  // platform and chute
  a.rect(1, 2, 14, 4, palette.lemon);
  a.poly([[13, 2], [18, 2], [43, 29], [43, 33], [38, 33], [13, 7]], palette.pink);
  a.outline();
  a.line(16, 4, 40, 30, light(palette.pink, 0.5));
  return a;
}
/** Slide start (top) and end (bottom) in art pixels from the slide's bottom-centre (below its 1 px outline margin). */
export const SLIDE_TOP: [number, number] = [-14, -33];
export const SLIDE_END: [number, number] = [20, -3];

/** The playroom ball; `small` is the one critters toss in the yard. */
export function drawBall(small = false): PixelArt {
  const n = small ? 10 : 14;
  const a = new PixelArt(n, n, 1);
  a.circle(n / 2, n / 2, n / 2 - 0.5, palette.pink);
  a.outline();
  a.rect(0, n / 2 - 1, n, 2, 0xffffff, onlyOn(palette.pink));
  a.circle(n / 2, n / 2, small ? 1.4 : 2, palette.lemon);
  a.set(small ? 3 : 4, small ? 2 : 3, 0xffffff).set(small ? 4 : 5, small ? 2 : 3, 0xffffff);
  return a;
}

export function drawPuff(): PixelArt {
  const a = new PixelArt(10, 8);
  a.circle(3, 4.5, 2.6, 0xffffff).circle(6.5, 3.5, 3, 0xffffff);
  return a;
}

/** Arrow pointing right, 20×20, for walking between rooms when zoomed in. */
export function drawArrowIcon(): PixelArt {
  const a = new PixelArt(20, 20);
  a.poly([[4, 2], [17, 10], [4, 18]], palette.pink);
  a.outline();
  return a;
}

/** Toy box for the playroom, 26×22; open shows a bubble wand and cards peeking out. */
export function drawToyBox(open = false): PixelArt {
  const a = new PixelArt(26, 22, 1);
  const body = palette.peach;
  const lid = palette.pink;
  if (open) {
    a.rect(2, 0, 22, 3, lid); // lid tipped back
    a.circle(8, 7.5, 4.5, light(palette.sky, 0.3)); // bubble
    a.poly([[14, 3], [21, 2], [22, 11], [15, 12]], palette.lemon); // card
  }
  a.rect(1, 9, 24, 13, body);
  if (!open) a.roundRect(0, 5, 26, 5, 1, lid);
  a.outline();
  a.rect(1, 9, 24, 1, dark(body, 0.2));
  if (open) {
    a.set(6, 5, white).set(6, 6, white);
    a.grid(16, 5, ["p.p", "ppp", ".p."], { p: palette.pink });
  } else {
    a.rect(2, 6, 1, 2, light(lid, 0.5));
    a.rect(11, 9, 4, 3, palette.lemon); // latch
  }
  // Star on the front.
  a.grid(10, 14, ["..s..", "sssss", ".sss.", "s...s"], { s: palette.lemon });
  a.rect(2, 11, 1, 8, light(body, 0.5));
  return a;
}

/** Two memory cards, the Critter Match portal icon, 26×26. */
export function drawCards(): PixelArt {
  const a = new PixelArt(26, 26);
  a.poly([[2, 6], [13, 3], [17, 20], [6, 23]], palette.lavender);
  a.poly([[10, 4], [22, 6], [20, 24], [8, 22]], palette.paper);
  a.outline();
  a.grid(4, 11, ["k.k", "kkk", ".k."], { k: light(palette.lavender, 0.5) });
  a.grid(12, 11, [".pp.pp.", "ppppppp", "ppppppp", ".ppppp.", "..ppp..", "...p..."], { p: palette.pink });
  return a;
}

/** Thought bubble for a critter's wish, 32×28; the tail points down-left. */
export function drawThought(): PixelArt {
  const a = new PixelArt(35, 31, 1);
  a.ellipse(20, 12.5, 14.8, 11.5, white);
  a.circle(7, 25, 2.8, white);
  a.circle(2.7, 28.8, 1.8, white);
  a.outline();
  a.rect(10, 5, 3, 1, light(palette.sky, 0.5)).rect(9, 6, 1, 2, light(palette.sky, 0.5));
  return a;
}
/** Centre of the thought bubble's cloud, in art pixels. */
export const THOUGHT_CENTER: [number, number] = [21, 13.5]; // canvas pixels, margin included

// --- Garden

/** Garden gate with a leafy arch, 30×34; open swings the pickets aside. */
export function drawGate(open = false): PixelArt {
  const a = new PixelArt(30, 34, 1);
  const leaf = 0x7fd39b;
  // Arch of leaves over two posts.
  a.ellipse(15, 10, 14.5, 9.5, leaf);
  const arch = a.filter((x, y) => y < 10 || x < 4 || x > 25);
  arch.rect(1, 8, 4, 26, wood).rect(25, 8, 4, 26, wood);
  if (open) {
    // Gate swung inwards: a narrow sliver beside the left post.
    arch.rect(5, 14, 3, 18, white);
  } else {
    for (let x = 6; x < 25; x += 4) arch.rect(x, 13, 3, 19, white);
    arch.rect(5, 17, 20, 2, white).rect(5, 27, 20, 2, white);
  }
  arch.outline();
  // Inner arch hole.
  for (let y = 4; y < 12; y++) for (let x = 5; x < 25; x++) if ((x - 15) ** 2 / 100 + (y - 12) ** 2 / 64 < 1) arch.clear(x, y);
  for (const [x, y, c] of [[4, 5, palette.pink], [10, 1, palette.lemon], [20, 1, palette.pink], [26, 5, palette.lemon], [2, 10, 0xffffff], [27, 11, palette.pink]] as const) {
    arch.set(x, y, c).set(x + 1, y, c).set(x, y + 1, c).set(x + 1, y + 1, c);
  }
  arch.rect(2, 9, 1, 24, light(wood, 0.4)).rect(26, 9, 1, 24, light(wood, 0.4));
  return arch;
}

/** Checked picnic blanket, 100×36, seen from the front at a slant. */
export function drawBlanket(): PixelArt {
  const a = new PixelArt(110, 40, 1);
  a.poly([[11, 0], [99, 0], [109, 37], [1, 37]], palette.pink);
  a.outline();
  const on = onlyOn(palette.pink);
  for (let y = 0; y < 38; y++) {
    for (let x = 0; x < 110; x++) {
      // Checks narrow towards the back to fake perspective.
      const k = 0.75 + (y / 37) * 0.25;
      const cx = Math.floor(((x - 55) / k + 55) / 9);
      const cy = Math.floor(y / 6.6);
      if ((cx + cy) % 2 === 0) a.set(x, y, white, on);
    }
  }
  for (let x = 3; x < 108; x += 4) a.rect(x, 38, 2, 2, light(palette.pink, 0.2));
  return a;
}

/** Vase with picked flowers ("tulip" or "sunflower"), up to 5, 22×26. */
export function drawVase(flowers: readonly string[]): PixelArt {
  const a = new PixelArt(22, 26);
  const shown = flowers.slice(-5);
  const spots: [number, number][] = [[11, 3], [5, 6], [17, 6], [8, 1], [14, 1]];
  shown.forEach((_, i) => {
    const [x, y] = spots[i];
    a.line(x, y + 2, 11, 16, 0x6fcf6a);
  });
  a.roundRect(5, 14, 12, 12, 3, palette.sky);
  a.rect(7, 12, 8, 3, palette.sky);
  shown.forEach((f, i) => {
    const [x, y] = spots[i];
    if (f === "sunflower") a.circle(x, y, 2.6, palette.lemon);
    else a.poly([[x - 2, y - 2], [x, y - 1], [x + 2, y - 2], [x + 2, y + 1], [x, y + 2.5], [x - 2, y + 1]], palette.pink);
  });
  a.outline();
  shown.forEach((f, i) => {
    const [x, y] = spots[i];
    if (f === "sunflower") a.set(x, y, 0x9a6a3a);
  });
  a.rect(7, 16, 1, 6, light(palette.sky, 0.5));
  a.set(10, 20, palette.ink).set(13, 20, palette.ink).set(9, 21, palette.blush).set(14, 21, palette.blush);
  return a;
}

/** Tiny postcard for the fridge door, 12×9: a picture strip of the trip and a stamp. */
export function drawPostcardMini(dest: "beach" | "snow" | "camping"): PixelArt {
  const a = new PixelArt(12, 9, 1);
  a.rect(0, 0, 12, 9, white);
  a.outline();
  const [sky, ground] = { beach: [palette.sky, 0xf2c46a], snow: [light(palette.sky, 0.4), white], camping: [light(palette.mint, 0.3), 0x6fbf7a] }[dest];
  a.rect(1, 1, 7, 4, sky).rect(1, 5, 7, 3, ground);
  a.rect(9, 1, 2, 2, palette.pink);
  a.rect(9, 5, 2, 1, palette.inkSoft).rect(9, 7, 2, 1, palette.inkSoft);
  return a;
}

/** Mailbox on a post, 24×32, side view: a rounded box with a flag that's up when mail has come. */
export function drawMailbox(flagUp: boolean): PixelArt {
  const a = new PixelArt(31, 42, 1);
  const box = palette.sky;
  a.rect(12, 21, 5, 21, wood); // post
  a.rect(2, 8, 23, 14, box); // box
  a.ellipse(13.5, 9, 11.5, 5.5, box); // round top
  a.outline();
  a.rect(13, 22, 1, 19, light(wood, 0.4));
  a.rect(4, 7, 18, 2, light(box, 0.4), onlyOn(box)); // shine
  a.rect(1, 8, 4, 14, dark(box, 0.25)); // door at the front
  a.rect(1, 8, 1, 14, dark(box, 0.4));
  a.rect(8, 15, 7, 4, white, onlyOn(box)); // label
  a.grid(10, 16, ["p.p", ".p."], { p: palette.pink }); // with a tiny heart
  // Flag on the far side.
  const flag = palette.pinkDark;
  if (flagUp) {
    a.rect(25, 2, 3, 17, ink).rect(27, 2, 4, 7, ink);
    a.rect(26, 3, 1, 15, flag).rect(27, 3, 3, 5, flag);
  } else {
    a.rect(23, 14, 8, 5, ink);
    a.rect(24, 15, 6, 3, flag);
  }
  return a;
}

/** An envelope, 14×10, for mail flying out of the mailbox. */
export function drawEnvelope(): PixelArt {
  const a = new PixelArt(14, 10, 1);
  a.rect(0, 0, 14, 10, 0xfff0c8);
  a.outline();
  a.line(1, 1, 7, 6, palette.inkSoft).line(12, 1, 7, 6, palette.inkSoft);
  a.rect(9, 6, 3, 2, palette.pink);
  return a;
}

/** Snowman for the winter lawn, 20×28. */
export function drawSnowman(): PixelArt {
  const a = new PixelArt(26, 36, 1);
  a.circle(13, 26, 9.5, white).circle(13, 12.5, 7, white);
  a.rect(9, 0, 8, 6, ink).rect(6, 5, 14, 2, ink); // hat
  a.outline();
  a.rect(10, 1, 6, 3, dark(ink, 0)).rect(10, 3, 6, 1, palette.pinkDark); // band
  a.set(10, 11, ink).set(16, 11, ink); // eyes
  a.rect(13, 13, 4, 1, 0xff9a3c).set(13, 14, dark(0xff9a3c, 0.2)); // carrot
  a.set(11, 16, ink).set(12, 17, ink).set(13, 17, ink).set(14, 17, ink).set(15, 16, ink); // smile
  a.set(9, 14, palette.blush).set(17, 14, palette.blush);
  a.rect(6, 18, 14, 3, palette.pink); // scarf
  a.rect(15, 20, 3, 6, palette.pink).rect(15, 23, 3, 1, palette.pinkDark);
  a.set(13, 25, ink).set(13, 29, ink); // buttons
  a.rect(6, 9, 1, 2, light(palette.sky, 0.5)).rect(6, 24, 1, 3, light(palette.sky, 0.5));
  return a;
}

/** Little Christmas tree for the nursery, 18×28, with baubles and a star. */
export function drawXmasTree(): PixelArt {
  const a = new PixelArt(18, 28, 1);
  const green = 0x4fae7a;
  a.poly([[9, 3], [2, 12], [16, 12]], green).poly([[9, 7], [1, 18], [17, 18]], green).poly([[9, 11], [0, 23], [18, 23]], green);
  a.rect(7, 23, 4, 4, 0x9a6a3a);
  a.outline();
  a.rect(5, 24, 8, 4, palette.pinkDark).rect(5, 24, 8, 1, dark(palette.pinkDark, 0.2)); // pot
  for (const [x, y, c] of [[7, 10, palette.pink], [11, 13, palette.lemon], [6, 16, palette.sky], [12, 18, palette.pink], [8, 20, palette.lemon], [4, 21, palette.lavender], [14, 21, palette.sky]] as const) a.set(x, y, c).set(x + 1, y, c);
  a.rect(8, 0, 2, 3, palette.lemon).set(7, 1, palette.lemon).set(10, 1, palette.lemon);
  return a;
}

/** A little bird, 12×10, facing right; `flap` raises its wing. */
export function drawBird(flap = false): PixelArt {
  const a = new PixelArt(20, 16, 1);
  const body = palette.sky;
  a.ellipse(8.5, 9, 7, 4.8, body); // body
  a.circle(13.5, 5.5, 4, body); // head
  a.poly([[0, 4.5], [5, 7], [3, 10.5]], body); // tail
  a.poly([[17, 4.5], [19.8, 6], [17, 7.5]], 0xff9a3c); // beak
  a.rect(7, 13, 1, 3, 0xff9a3c).rect(10, 13, 1, 3, 0xff9a3c); // legs
  if (flap) a.ellipse(7.5, 3.5, 3.5, 3, light(body, 0.35)); // wing up
  a.outline();
  a.ellipse(10, 11, 4, 2, light(body, 0.55), onlyOn(body)); // belly
  if (!flap) a.ellipse(7, 8.5, 3.5, 2, light(body, 0.35), onlyOn(body)); // wing folded
  a.rect(14, 4, 1, 2, ink); // eye
  a.set(13, 7, palette.blush).set(14, 7, palette.blush);
  a.set(12, 3, white);
  return a;
}

/** A mouse, 14×9, facing right. */
export function drawMouse(): PixelArt {
  const a = new PixelArt(20, 13, 1);
  const fur = 0xd8c3b0;
  a.ellipse(8, 8, 6.8, 4.5, fur); // body
  a.circle(14, 7.5, 3.6, fur); // head
  a.poly([[19.6, 8.5], [16.5, 6], [16.5, 10]], fur); // snout
  a.circle(12.5, 3.2, 2.6, fur); // ear
  a.outline();
  a.circle(12.5, 3.2, 1.3, palette.pink); // inner ear
  a.set(15, 7, ink); // eye
  a.set(19, 8, palette.pink); // nose
  a.set(14, 9, palette.blush);
  a.ellipse(7, 10, 4, 1.5, light(fur, 0.35), onlyOn(fur)); // belly
  a.line(0, 3, 0, 6, palette.pink).set(1, 7, palette.pink); // tail
  a.rect(5, 12, 2, 1, palette.pink).rect(11, 12, 2, 1, palette.pink); // feet
  return a;
}

/** A mouse hole in the skirting board, 10×8. */
export function drawMouseHole(): PixelArt {
  const a = new PixelArt(10, 8, 1);
  a.ellipse(4.5, 7, 4.5, 6, 0x3b2f48);
  a.outline(dark(wood, 0.3));
  return a;
}

/** A butterfly, 11×8; `open` spreads its wings. */
export function drawButterfly(color: number, open = true): PixelArt {
  const a = new PixelArt(19, 15, 1);
  if (open) {
    a.ellipse(4.5, 5, 4.5, 4.5, color).ellipse(14.5, 5, 4.5, 4.5, color); // upper wings
    a.ellipse(5.5, 11, 3.5, 3, color).ellipse(13.5, 11, 3.5, 3, color); // lower wings
  } else {
    a.ellipse(6.5, 7, 2.5, 6, color).ellipse(12.5, 7, 2.5, 6, color);
  }
  a.rect(9, 3, 1, 11, ink); // body
  a.outline();
  a.line(9, 3, 7, 0, ink).line(9, 3, 11, 0, ink); // antennae
  if (open) {
    a.circle(4.5, 5, 1.8, light(color, 0.55), onlyOn(color)).circle(14.5, 5, 1.8, light(color, 0.55), onlyOn(color));
    a.set(3, 3, white).set(13, 3, white);
  } else a.rect(6, 4, 1, 4, light(color, 0.45), onlyOn(color)).rect(12, 4, 1, 4, light(color, 0.45), onlyOn(color));
  return a;
}

// --- Wish icons, drawn small for the thought bubble (shown at the bubble's own pixel size)

export function drawWishIcon(kind: "bath" | "sleep" | "slide" | "dance" | "vacation" | "sick"): PixelArt {
  const a = new PixelArt(18, 15, 1);
  if (kind === "sick") {
    // A thermometer, tilted, with a warm red bulb.
    const red = 0xff5a72;
    a.poly([[12, 0], [15, 2], [7, 11], [5, 9]], white);
    a.circle(5, 11.5, 3, red);
    a.outline();
    a.line(6, 10, 12, 3, red);
    a.set(4, 11, light(red, 0.5));
    for (const [x, y] of [[13, 4], [11, 6], [9, 8]] as const) a.set(x, y, ink);
  } else if (kind === "bath") {
    const foam = 0xf6fbff;
    a.circle(5, 4.5, 2.6, foam).circle(9, 3, 3, foam).circle(13, 4.5, 2.6, foam); // bubbles
    a.rect(1, 6, 16, 5, palette.paper).ellipse(9, 10, 8, 3.5, palette.paper); // tub
    a.rect(3, 13, 2, 2, palette.lemon).rect(13, 13, 2, 2, palette.lemon); // feet
    a.outline();
    a.rect(1, 6, 16, 1, ink); // rim
    a.rect(2, 9, 14, 1, palette.pink, onlyOn(palette.paper));
    a.set(8, 1, white).set(4, 3, white).set(12, 3, white);
    a.set(9, 3, light(palette.sky, 0.6)).set(5, 5, light(palette.sky, 0.6));
  } else if (kind === "sleep") {
    a.rect(0, 2, 3, 13, palette.pink); // headboard
    a.rect(15, 7, 3, 8, palette.pink); // footboard
    a.rect(3, 8, 12, 4, palette.lavender); // blanket
    a.roundRect(3, 5, 5, 3, 1, white); // pillow
    a.rect(3, 12, 12, 1, palette.pink);
    a.outline();
    a.rect(1, 3, 1, 3, light(palette.pink, 0.4));
    a.rect(9, 9, 1, 1, palette.pink).rect(12, 10, 1, 1, palette.pink);
  } else if (kind === "slide") {
    a.rect(1, 1, 3, 14, palette.sky); // ladder
    a.rect(1, 1, 6, 2, palette.lemon); // top
    a.poly([[5, 1], [8, 1], [17.5, 12.5], [17.5, 15], [14.5, 15], [5, 4]], palette.pink); // slide
    a.outline();
    for (let y = 5; y < 15; y += 3) a.rect(2, y, 1, 1, ink);
    a.line(7, 2, 16, 12, light(palette.pink, 0.5));
  } else if (kind === "dance") {
    a.roundRect(1, 4, 16, 10, 2, 0xff9a6b); // radio
    a.line(13, 4, 16, 0, ink); // antenna
    a.outline();
    a.circle(6, 9, 3, dark(0xff9a6b, 0.25)); // speaker
    a.rect(11, 6, 4, 2, palette.lemon); // dial
    a.rect(12, 10, 2, 2, white);
  } else {
    a.roundRect(5, 0, 8, 4, 1, ink); // handle
    a.roundRect(1, 3, 16, 12, 2, palette.lavender); // suitcase
    a.outline();
    a.rect(6, 1, 6, 2, palette.paper); // inside of the handle
    a.rect(1, 7, 16, 1, dark(palette.lavender, 0.25)).rect(5, 3, 1, 12, dark(palette.lavender, 0.25)).rect(12, 3, 1, 12, dark(palette.lavender, 0.25));
    a.circle(9, 11, 1.6, palette.pink); // sticker
  }
  return a;
}

// --- Bathtub, sized for the doll house (same look as the Spa's, at half the pixels)

export const HOUSE_TUB_W = 56;
/** Rim top in the front art, and the front's height below it. */
export const HOUSE_TUB_FOAM = 4;
export const HOUSE_TUB_H = 20;

export function drawHouseTubBack(): PixelArt {
  const W = HOUSE_TUB_W;
  const a = new PixelArt(W, 10, 1);
  a.ellipse(W / 2, 5.5, W / 2 - 1, 4.5, 0xd6cdee);
  a.outline();
  a.ellipse(W / 2, 7, W / 2 - 4, 2.8, 0xa8dcff, onlyOn(0xd6cdee));
  a.rect(W / 2 - 11, 7, 8, 1, 0xd8f0ff, onlyOn(0xa8dcff));
  return a;
}

export function drawHouseTubFront(): PixelArt {
  const W = HOUSE_TUB_W;
  const top = HOUSE_TUB_FOAM;
  const a = new PixelArt(W, top + HOUSE_TUB_H, 1);
  const body = palette.paper;
  const shade = 0xe4dcf4;
  const feet = palette.lemon;
  a.ellipse(9, top + 17, 3, 2.5, feet).ellipse(W - 9, top + 17, 3, 2.5, feet); // feet
  a.rect(3, top + 2, W - 6, 8, body); // body
  a.ellipse(W / 2, top + 8.5, W / 2 - 3, 7, body);
  a.roundRect(1, top, W - 2, 4, 1, body); // rim
  a.outline();
  a.ellipse(W / 2 + 2, top + 10, W / 2 - 5, 6.5, shade, onlyOn(body));
  a.ellipse(W / 2 - 1, top + 8.5, W / 2 - 6, 6, body, onlyOn(shade));
  a.rect(2, top + 4, W - 4, 1, ink, onlyOn(body, shade)); // rim edge
  a.rect(3, top + 1, W - 8, 1, white, onlyOn(body));
  a.rect(3, top + 7, W - 6, 2, palette.pink, onlyOn(body, shade)); // pink band
  a.rect(3, top + 9, W - 6, 1, palette.pinkDark, onlyOn(body, shade));
  // Foam on the sides of the rim; the middle stays clear for the chin.
  const foam = new PixelArt(W, top + HOUSE_TUB_H, 1);
  const blobs: [number, number, number][] = [
    [3, 3, 2], [6, 2, 2.4], [9.5, 3, 2], [13, 2, 1.8], [16, 3.2, 1.5],
    [W - 3, 3, 2], [W - 6, 2, 2.4], [W - 9.5, 3, 2], [W - 13, 2, 1.8], [W - 16, 3.2, 1.5],
  ];
  for (const [x, y, r] of blobs) foam.circle(x, y, r, 0xf6fbff);
  foam.outline(0x9fcdee);
  for (const [x, y, r] of blobs) if (r >= 2) foam.set(Math.round(x - r / 2), Math.round(y - r / 2), white);
  a.stamp(foam);
  return a;
}

// --- Snacks from the fridge (7×7) and bath bubbles

export type SnackKind = "apple" | "cheese" | "milk" | "berry";
export const SNACKS: SnackKind[] = ["apple", "cheese", "milk", "berry"];

export function drawSnack(kind: SnackKind): PixelArt {
  const a = new PixelArt(7, 7, 1);
  if (kind === "apple") {
    a.circle(3.5, 4, 3, 0xff5a72);
    a.rect(3, 0, 1, 2, dark(wood, 0.4)).rect(4, 0, 2, 1, palette.mint);
    a.outline();
    a.rect(1, 3, 1, 2, light(0xff5a72, 0.5));
  } else if (kind === "cheese") {
    a.poly([[0, 7], [0, 3], [7, 1], [7, 7]], palette.lemon);
    a.outline();
    a.circle(2, 5, 0.8, dark(palette.lemon, 0.2)).set(5, 3, dark(palette.lemon, 0.2)).set(4, 5, dark(palette.lemon, 0.2));
  } else if (kind === "milk") {
    a.rect(1, 2, 5, 5, white).poly([[1, 2], [3.5, 0], [6, 2]], white);
    a.outline();
    a.rect(1, 2, 5, 1, palette.sky).rect(2, 4, 3, 2, light(palette.sky, 0.2));
  } else {
    a.poly([[0, 1.5], [7, 1.5], [3.5, 7.5]], palette.pink);
    a.rect(1, 0, 5, 2, palette.mint);
    a.outline();
    a.set(2, 3, white).set(4, 3, white).set(3, 5, white);
  }
  return a;
}

/** A soapy bubble, size×size, for the bath. */
export function drawBathBubble(size: number): PixelArt {
  const a = new PixelArt(size, size, 1);
  const rim = light(palette.sky, 0.5);
  const c = size / 2;
  a.circle(c, c, c, rim);
  a.outline(dark(palette.sky, 0.3));
  a.circle(c, c, c - 1.2, light(palette.sky, 0.82), onlyOn(rim));
  const s = Math.max(1, Math.floor(size * 0.25));
  a.rect(s, s + 1, 1, 2, white).rect(s + 1, s, 2, 1, white);
  a.set(size - 3, size - 3, white);
  return a;
}
