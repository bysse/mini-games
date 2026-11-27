import { Texture } from "pixi.js";
import type { PixelArt } from "./pixel-draw";

/** Texture from procedural PixelArt (see pixel-draw.ts), crisp when scaled. */
export function artTexture(art: PixelArt): Texture {
  const tex = Texture.from(art.toCanvas());
  tex.source.scaleMode = "nearest";
  return tex;
}
