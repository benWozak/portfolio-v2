// The cursor background's engine: owns the WebGL2 context on one canvas, keeps
// its backing size in step with its CSS size, feeds the cursor's movement to
// the effect once per frame, and stops drawing when there is nothing to show.
// The effect is decoration, so nothing here may throw into the page.
import { createGfx, supportsFloatTargets, type Gfx } from "./gl";
import { createLoop } from "./loop";
import { createCursor, trackPointer } from "./pointer";
import type { Effect, EffectContext, EffectFactory, Theme } from "./types";

/** Backing pixels per CSS pixel are capped here; more costs fill rate for no visible gain. */
const MAX_DPR = 2;
const RESIZE_DEBOUNCE_MS = 150;

export interface Engine {
  setTheme(theme: Theme): void;
  destroy(): void;
}

function warn(error: unknown) {
  if (process.env.NODE_ENV !== "production") {
    console.warn("[background] the effect could not start", error);
  }
}

/** Null when the browser cannot run the effect; the caller then removes the canvas. */
export function createEngine(canvas: HTMLCanvasElement, factory: EffectFactory, theme: Theme): Engine | null {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl || !supportsFloatTargets(gl)) return null;

  let currentTheme = theme;
  let dpr = 1;
  let lost = false;
  let gfx!: Gfx;
  let effect!: Effect;

  /** Match the backing size to the CSS size. True when it changed. */
  const applySize = (): boolean => {
    dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const width = Math.max(2, Math.round(canvas.clientWidth * dpr));
    const height = Math.max(2, Math.round(canvas.clientHeight * dpr));
    if (canvas.width === width && canvas.height === height) return false;
    canvas.width = width;
    canvas.height = height;
    return true;
  };

  const context = (): EffectContext => ({
    gfx,
    width: canvas.width,
    height: canvas.height,
    dpr,
    theme: currentTheme,
  });

  const build = () => {
    applySize();
    gfx = createGfx(gl);
    effect = factory(context());
  };

  try {
    build();
  } catch (error) {
    warn(error);
    return null;
  }

  const cursor = createCursor();

  const sleep = () => {
    cursor.cut();
    effect.reset();
    gfx.clear();
  };

  const loop = createLoop({
    settleSeconds: effect.settleSeconds,
    frame(dt, time) {
      const segment = cursor.take();
      if (segment) effect.stroke(segment[0], segment[1], time);
      effect.step(dt);
      effect.draw(time);
    },
    sleep,
  });

  const pointer = trackPointer({
    size: () => ({ width: canvas.clientWidth, height: canvas.clientHeight }),
    onMove(point) {
      if (lost) return;
      cursor.move(point);
      loop.poke();
    },
    onBreak: () => cursor.cut(),
  });

  let resizeTimer: ReturnType<typeof setTimeout> | undefined;
  const observer = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (lost || !applySize()) return;
      effect.configure(context());
      gfx.clear();
    }, RESIZE_DEBOUNCE_MS);
  });
  observer.observe(canvas);

  const onVisibility = () => {
    if (document.hidden && !lost) {
      loop.stop();
      sleep();
    }
  };

  const onContextLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    loop.stop();
  };

  const onContextRestored = () => {
    try {
      // Everything the old effect made died with the old context; this only stops its callbacks.
      effect.dispose();
      build();
      cursor.cut();
      lost = false;
    } catch (error) {
      warn(error);
    }
  };

  document.addEventListener("visibilitychange", onVisibility);
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  return {
    setTheme(next) {
      currentTheme = next;
      if (lost) return;
      effect.configure(context());
      if (!loop.running) gfx.clear();
    },
    destroy() {
      loop.stop();
      pointer.dispose();
      observer.disconnect();
      clearTimeout(resizeTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      if (lost) return;
      effect.dispose();
      gfx.clear();
      gfx.dispose();
    },
  };
}
