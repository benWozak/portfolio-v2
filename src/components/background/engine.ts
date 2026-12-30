// The cursor background's engine: owns the WebGL2 context on one canvas, keeps
// its backing size in step with its CSS size, feeds the cursor's movement to
// the effect once per frame, softens the picture behind text (quiet/), and
// stops drawing when there is nothing to show.
// The effect is decoration, so nothing here may throw into the page.
import { createGfx, supportsFloatTargets, type Gfx } from "./gl";
import { createLoop } from "./loop";
import { createCursor, trackPointer } from "./pointer";
import { createQuietZones, type QuietZones } from "./quiet";
import type { Effect, EffectContext, EffectFactory, Theme } from "./types";

/** Backing pixels per CSS pixel are capped here; more costs fill rate for no visible gain. */
const MAX_DPR = 2;
const RESIZE_DEBOUNCE_MS = 150;

export interface Engine {
  setTheme(theme: Theme): void;
  destroy(): void;
}

function warn(message: string, error: unknown) {
  if (process.env.NODE_ENV !== "production") {
    console.warn(`[background] ${message}`, error);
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
  /** Null when they could not be created: the effect then runs without them. */
  let quiet: QuietZones | null = null;

  /** Match the backing size to the CSS size. True when it or the pixel ratio changed. */
  const applySize = (): boolean => {
    const previousDpr = dpr;
    dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const width = Math.max(2, Math.round(canvas.clientWidth * dpr));
    const height = Math.max(2, Math.round(canvas.clientHeight * dpr));
    // Browser zoom changes the ratio and the CSS size together and can leave the backing size as it was.
    if (canvas.width === width && canvas.height === height && dpr === previousDpr) return false;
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

  const buildQuiet = () => {
    try {
      quiet = createQuietZones(context());
    } catch (error) {
      quiet = null;
      warn("quiet zones could not start", error);
    }
  };

  const resizeQuiet = () => {
    try {
      quiet?.resize(context());
    } catch (error) {
      quiet?.dispose();
      quiet = null;
      warn("quiet zones could not be resized", error);
    }
  };

  const build = () => {
    applySize();
    gfx = createGfx(gl);
    effect = factory(context());
    buildQuiet();
  };

  try {
    build();
  } catch (error) {
    warn("the effect could not start", error);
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
      quiet?.begin();
      effect.draw(time);
      quiet?.end();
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
      resizeQuiet();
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
      warn("the effect could not start", error);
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
      quiet?.dispose();
      gfx.clear();
      gfx.dispose();
    },
  };
}
