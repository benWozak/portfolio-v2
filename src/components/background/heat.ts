// A heat field: the cursor deposits heat where it moves, and every frame the
// heat spreads to its neighbours and decays. Effects read the red channel.
import { simSize, type Gfx, type Pair, type Target } from "./gl";
import type { Point } from "./types";

const DIFFUSE = `uniform sampler2D uT; uniform float decay, spread;
void main() {
  float C = texture(uT, vUv).r;
  float avg = (texture(uT, vL).r + texture(uT, vR).r + texture(uT, vT).r + texture(uT, vB).r) * .25;
  o = vec4(min(mix(C, avg, spread) * decay, 1.6), 0., 0., 1.);
}`;

export interface HeatConfig {
  /** Decay rate per second: heat is multiplied by exp(-cool * dt). */
  cool: number;
  /** 0..1: how much each cell moves towards its neighbours' average per frame. */
  spread: number;
  /** Splat size, in squared uv units. */
  radius: number;
  /** Heat added by one frame of fast movement. */
  amount: number;
}

export interface HeatField {
  texture(): Target;
  stroke(from: Point, to: Point): void;
  step(dt: number): void;
  resize(width: number, height: number): void;
  reset(): void;
  dispose(): void;
}

/** Cells on the canvas's short side. */
const SHORT_SIDE = 256;
/** Movement below this (in uv) is treated as standing still. */
const MIN_MOVE = 0.0004;
const MAX_SPLATS = 6;
/** One splat per this much travel, so a fast move leaves a line, not dots. */
const SPLAT_SPACING = 0.03;

/**
 * How one frame's movement becomes splats: how many, and how much heat each
 * adds. Slow movement adds less heat. Null when the cursor barely moved.
 */
export function heatSplats(
  from: Point,
  to: Point,
  aspect: number,
  amount: number
): { count: number; amount: number } | null {
  const distance = Math.hypot((to[0] - from[0]) * aspect, to[1] - from[1]);
  if (distance <= MIN_MOVE) return null;
  const count = Math.min(MAX_SPLATS, Math.max(1, Math.ceil(distance / SPLAT_SPACING)));
  return { count, amount: (amount * Math.min(1, distance * 40)) / count };
}

export function createHeatField(gfx: Gfx, config: HeatConfig, width: number, height: number): HeatField {
  const diffuse = gfx.program(DIFFUSE);
  let aspect = width / height;

  const allocate = (): Pair => {
    const [w, h] = simSize(SHORT_SIDE, width, height);
    return gfx.pair(w, h);
  };
  let field = allocate();

  return {
    texture: () => field.read,
    stroke(from, to) {
      const splats = heatSplats(from, to, aspect, config.amount);
      if (!splats) return;
      for (let index = 1; index <= splats.count; index++) {
        const along = index / splats.count;
        const point: Point = [from[0] + (to[0] - from[0]) * along, from[1] + (to[1] - from[1]) * along];
        gfx.splat(field, point, [splats.amount, 0, 0], config.radius, aspect);
      }
    },
    step(dt) {
      gfx.select(diffuse);
      gfx.texel(field);
      gfx.tex("uT", field.read, 0);
      gfx.f1("decay", Math.exp(-dt * config.cool));
      gfx.f1("spread", config.spread);
      gfx.draw(field.write);
      field.swap();
    },
    resize(nextWidth, nextHeight) {
      gfx.free(field);
      width = nextWidth;
      height = nextHeight;
      aspect = width / height;
      field = allocate();
    },
    reset: () => gfx.wipe(field),
    dispose() {
      gfx.free(field);
      gfx.deleteProgram(diffuse);
    },
  };
}
