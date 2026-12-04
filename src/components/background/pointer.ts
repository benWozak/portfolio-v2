// Input for the cursor background: mouse, pen and touch become positions in
// viewport uv (x right, y up, 0..1). Nothing here calls preventDefault and
// every listener is passive, so input handling can never block scrolling.
import type { Point } from "./types";

export interface Cursor {
  /** The cursor is now at `point`. */
  move(point: Point): void;
  /** Forget the position: the next move starts a new stroke with no segment. */
  cut(): void;
  /** The movement since the last call, or null if there was none. */
  take(): readonly [Point, Point] | null;
}

/** Remembers where the cursor was at the previous frame. */
export function createCursor(): Cursor {
  let previous: Point | null = null;
  let current: Point | null = null;
  return {
    move(point) {
      if (!previous) previous = point;
      current = point;
    },
    cut() {
      previous = null;
      current = null;
    },
    take() {
      if (!previous || !current) return null;
      if (previous[0] === current[0] && previous[1] === current[1]) return null;
      const segment = [previous, current] as const;
      previous = current;
      return segment;
    },
  };
}

export interface PointerOptions {
  /** The canvas's CSS size. The canvas is fixed at the viewport's top-left corner. */
  size(): { width: number; height: number };
  onMove(point: Point): void;
  /** The stroke ended: a finger lifted or came down, or the mouse left the page. */
  onBreak(): void;
}

export interface PointerTracker {
  dispose(): void;
}

const PASSIVE = { passive: true } as const;

export function trackPointer({ size, onMove, onBreak }: PointerOptions): PointerTracker {
  let touchId: number | null = null;

  const report = (clientX: number, clientY: number) => {
    const { width, height } = size();
    if (width <= 0 || height <= 0) return;
    onMove([clientX / width, 1 - clientY / height]);
  };

  const onPointerMove = (event: PointerEvent) => {
    // Touch is handled below with touch events: pointer events are cancelled
    // as soon as a drag starts scrolling the page.
    if (event.pointerType !== "touch") report(event.clientX, event.clientY);
  };

  const onMouseLeave = () => onBreak();

  const onTouchStart = (event: TouchEvent) => {
    if (touchId !== null) return;
    const first = event.changedTouches[0];
    if (!first) return;
    touchId = first.identifier;
    onBreak();
    report(first.clientX, first.clientY);
  };

  const onTouchMove = (event: TouchEvent) => {
    for (const item of Array.from(event.changedTouches)) {
      if (item.identifier === touchId) report(item.clientX, item.clientY);
    }
  };

  const onTouchEnd = (event: TouchEvent) => {
    for (const item of Array.from(event.changedTouches)) {
      if (item.identifier === touchId) {
        touchId = null;
        onBreak();
      }
    }
  };

  window.addEventListener("pointermove", onPointerMove, PASSIVE);
  window.addEventListener("touchstart", onTouchStart, PASSIVE);
  window.addEventListener("touchmove", onTouchMove, PASSIVE);
  window.addEventListener("touchend", onTouchEnd, PASSIVE);
  window.addEventListener("touchcancel", onTouchEnd, PASSIVE);
  document.documentElement.addEventListener("mouseleave", onMouseLeave);

  return {
    dispose() {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      document.documentElement.removeEventListener("mouseleave", onMouseLeave);
    },
  };
}
