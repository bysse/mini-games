import { Container, FederatedPointerEvent, Point } from "pixi.js";
import type { Game } from "./app";

export interface DragHandlers {
  /** Return false to refuse the drag. Positions are in root (design) coordinates. */
  onStart?(p: Point): boolean | void;
  onMove?(p: Point, delta: Point): void;
  onEnd?(p: Point): void;
}

/**
 * Make `target` draggable with one finger. Moves are tracked on the whole
 * stage so fast swipes don't lose the object. Does not move the object
 * itself; do that in `onMove` (or use `followFinger`).
 */
export function draggable(game: Game, target: Container, handlers: DragHandlers): () => void {
  const stage = game.app.stage;
  stage.eventMode = "static";
  stage.hitArea = game.app.screen;
  target.eventMode = "static";
  target.cursor = "grab";

  let pointerId: number | null = null;
  let last = new Point();

  const local = (e: FederatedPointerEvent) => game.root.toLocal(e.global);

  const down = (e: FederatedPointerEvent) => {
    if (pointerId !== null) return;
    const p = local(e);
    if (handlers.onStart?.(p) === false) return;
    pointerId = e.pointerId;
    last = p;
    stage.on("globalpointermove", move);
    stage.on("pointerup", up);
    stage.on("pointerupoutside", up);
    // Pixi doesn't pass the browser's pointercancel on, so listen on the page:
    // when the system takes the touch away, the drag ends where it last was.
    window.addEventListener("pointercancel", cancel);
  };
  const move = (e: FederatedPointerEvent) => {
    if (e.pointerId !== pointerId) return;
    const p = local(e);
    handlers.onMove?.(p, new Point(p.x - last.x, p.y - last.y));
    last = p;
  };
  const up = (e: FederatedPointerEvent) => {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    stage.off("globalpointermove", move);
    stage.off("pointerup", up);
    stage.off("pointerupoutside", up);
    window.removeEventListener("pointercancel", cancel);
    handlers.onEnd?.(local(e));
  };
  const cancel = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    stage.off("globalpointermove", move);
    stage.off("pointerup", up);
    stage.off("pointerupoutside", up);
    window.removeEventListener("pointercancel", cancel);
    handlers.onEnd?.(last.clone());
  };

  target.on("pointerdown", down);
  return () => {
    target.off("pointerdown", down);
    stage.off("globalpointermove", move);
    stage.off("pointerup", up);
    stage.off("pointerupoutside", up);
    window.removeEventListener("pointercancel", cancel);
  };
}
