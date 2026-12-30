// Quiet zones: the background blurs and dims where it passes behind lines of
// text. The engine brackets each effect.draw with begin and end; in between,
// what the effect draws to the canvas lands in an offscreen picture instead.
import type { EffectContext } from "../types";
import { createCompose } from "./compose";
import { createMask } from "./mask";
import { browserZoneHost, measureZones, type Scroll, type Zone } from "./zones";

/**
 * How long a measurement is reused, in milliseconds. Measuring again this often
 * picks up route changes, font swaps and sections fading in without watching for them.
 */
const MEASURE_INTERVAL_MS = 250;

export interface QuietZones {
  /** Before effect.draw. Re-measures if due, updates the mask, and redirects output when a zone is on screen. */
  begin(): void;
  /** After effect.draw. Blurs and dims the offscreen picture onto the canvas. Does nothing if begin did not redirect. */
  end(): void;
  /** The canvas size changed. */
  resize(context: EffectContext): void;
  dispose(): void;
}

export interface QuietHost {
  /** Milliseconds, monotonic. */
  now(): number;
  measure(): Zone[];
  scroll(): Scroll;
}

const browserHost: QuietHost = {
  now: () => performance.now(),
  measure: () => measureZones(document.body, browserZoneHost()),
  scroll: () => ({ x: window.scrollX, y: window.scrollY }),
};

/** Throws when a shader or render target cannot be created. `host` is injected in tests. */
export function createQuietZones(context: EffectContext, host: QuietHost = browserHost): QuietZones {
  const { gfx } = context;
  const mask = createMask(context);
  const compose = createCompose(context);

  let zones: Zone[] = [];
  let measuredAt: number | null = null;
  let redirected = false;

  const measureIfDue = () => {
    const now = host.now();
    if (measuredAt !== null && now - measuredAt < MEASURE_INTERVAL_MS) return;
    measuredAt = now;
    try {
      zones = host.measure();
    } catch {
      // Keep the previous zones; the next attempt is one interval away.
    }
  };

  return {
    begin() {
      measureIfDue();
      redirected = mask.update(zones, host.scroll());
      if (redirected) gfx.output(compose.picture());
    },
    end() {
      if (!redirected) return;
      redirected = false;
      gfx.output(null);
      compose.draw(mask.texture());
    },
    resize(next) {
      mask.resize(next);
      compose.resize(next);
      measuredAt = null;
    },
    dispose() {
      mask.dispose();
      compose.dispose();
    },
  };
}
