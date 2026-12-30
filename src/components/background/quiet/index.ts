// Quiet zones: the background blurs and dims where it passes behind lines of
// text. The engine brackets each effect.draw with begin and end; in between,
// what the effect draws to the canvas lands in an offscreen picture instead.
import type { EffectContext } from "../types";
import { createCompose } from "./compose";
import { createMask } from "./mask";
import { browserZoneHost, measureZones, type Zone } from "./zones";

/**
 * How long a measurement is reused while the page is not scrolling, in
 * milliseconds. Measuring again this often picks up route changes, font swaps
 * and sections fading in without watching for them.
 */
const MEASURE_INTERVAL_MS = 250;

export interface Scroll {
  x: number;
  y: number;
}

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
  /** The lines of text on the page, in viewport coordinates. */
  measure(): Zone[];
  /** Read every frame, only to tell whether the page has moved. */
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
  /** When and where the page was last measured; null forces a new measurement. */
  let measured: { at: number; scroll: Scroll } | null = null;
  let redirected = false;

  // Zones are in viewport coordinates, so every scroll makes them stale. Measuring
  // on each frame the page has moved keeps them on the text whatever it is doing:
  // scrolling, fixed like the header, or sticky like a project page's sidebar.
  const measureIfDue = () => {
    const now = host.now();
    const scroll = host.scroll();
    if (
      measured !== null &&
      measured.scroll.x === scroll.x &&
      measured.scroll.y === scroll.y &&
      now - measured.at < MEASURE_INTERVAL_MS
    ) {
      return;
    }
    measured = { at: now, scroll };
    try {
      zones = host.measure();
    } catch {
      // Keep the previous zones; the next attempt is one interval away.
    }
  };

  return {
    begin() {
      measureIfDue();
      redirected = mask.update(zones);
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
      measured = null;
    },
    dispose() {
      mask.dispose();
      compose.dispose();
    },
  };
}
