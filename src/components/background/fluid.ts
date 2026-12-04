// A 2D fluid simulation on the GPU (the "stable fluids" method): a velocity
// field that the cursor pushes, and dye that the velocity carries around.
// The dye's red channel is neutral ink and its green channel is warm ink.
import { simSize, type Gfx, type Target } from "./gl";
import type { Point } from "./types";

// How much the velocity field swirls at each cell.
const CURL = `uniform sampler2D uV;
void main() {
  float L = texture(uV, vL).y, R = texture(uV, vR).y, T = texture(uV, vT).x, B = texture(uV, vB).x;
  o = vec4(.5 * (R - L - T + B), 0., 0., 1.);
}`;

// Pushes velocity towards where the swirl is strongest, which keeps eddies alive.
const VORTICITY = `uniform sampler2D uV, uC; uniform float curl, dt;
void main() {
  float L = texture(uC, vL).x, R = texture(uC, vR).x, T = texture(uC, vT).x, B = texture(uC, vB).x, C = texture(uC, vUv).x;
  vec2 f = .5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  f /= length(f) + 1e-4; f *= curl * C; f.y *= -1.;
  o = vec4(clamp(texture(uV, vUv).xy + f * dt, -1000., 1000.), 0., 1.);
}`;

// How much the velocity field compresses at each cell. Walls reflect.
const DIVERGENCE = `uniform sampler2D uV;
void main() {
  float L = texture(uV, vL).x, R = texture(uV, vR).x, T = texture(uV, vT).y, B = texture(uV, vB).y;
  vec2 C = texture(uV, vUv).xy;
  if (vL.x < 0.) L = -C.x; if (vR.x > 1.) R = -C.x; if (vT.y > 1.) T = -C.y; if (vB.y < 0.) B = -C.y;
  o = vec4(.5 * (R - L + T - B), 0., 0., 1.);
}`;

const SCALE = `uniform sampler2D uT; uniform float value;
void main() { o = value * texture(uT, vUv); }`;

// One Jacobi iteration towards the pressure that cancels the divergence.
const PRESSURE = `uniform sampler2D uP, uD;
void main() {
  float L = texture(uP, vL).x, R = texture(uP, vR).x, T = texture(uP, vT).x, B = texture(uP, vB).x;
  o = vec4((L + R + B + T - texture(uD, vUv).x) * .25, 0., 0., 1.);
}`;

const GRADIENT = `uniform sampler2D uP, uV;
void main() {
  float L = texture(uP, vL).x, R = texture(uP, vR).x, T = texture(uP, vT).x, B = texture(uP, vB).x;
  o = vec4(texture(uV, vUv).xy - vec2(R - L, T - B), 0., 1.);
}`;

// Carries a field along the velocity and lets it fade.
const ADVECT = `uniform sampler2D uV, uS; uniform vec2 texel; uniform float dt, diss;
void main() {
  vec2 c = vUv - dt * texture(uV, vUv).xy * texel;
  o = texture(uS, c) / (1. + diss * dt);
}`;

export interface FluidConfig {
  /** How fast velocity dies away, per second. */
  velDiss: number;
  /** How fast dye fades, per second. */
  dyeDiss: number;
  /** Strength of the vorticity push. */
  curl: number;
  /** Velocity added per unit of cursor movement. */
  force: number;
  /** Splat size, in squared uv units. */
  radius: number;
  /** Dye added by one frame of fast movement. */
  amount: number;
  /** Largest share of the dye that is warm, 0..1. */
  warm: number;
}

export interface FluidField {
  dye(): Target;
  stroke(from: Point, to: Point, time: number): void;
  step(dt: number): void;
  resize(width: number, height: number): void;
  reset(): void;
  dispose(): void;
}

export interface InkSplats {
  count: number;
  /** Velocity each splat adds, in grid units per second. */
  force: readonly [number, number];
  /** Neutral and warm dye each splat adds. */
  neutral: number;
  warm: number;
}

/** Cells on the canvas's short side. */
const VELOCITY_SHORT_SIDE = 128;
const DYE_SHORT_SIDE = 512;
const PRESSURE_ITERATIONS = 20;
/** Pressure carried over from the previous frame, as a starting guess. */
const PRESSURE_KEEP = 0.8;
/** Movement below this (in uv) is treated as standing still. */
const MIN_MOVE = 0.0004;
const MAX_SPLATS = 8;

/**
 * How one frame's movement becomes splats. Slow movement adds less dye. The
 * warm share drifts slowly over time, so most strokes are neutral and now and
 * then one is tinted. Null when the cursor barely moved.
 */
export function inkSplats(
  from: Point,
  to: Point,
  aspect: number,
  config: FluidConfig,
  time: number
): InkSplats | null {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const distance = Math.hypot(dx * aspect, dy);
  if (distance <= MIN_MOVE) return null;
  const count = Math.min(MAX_SPLATS, Math.max(1, Math.ceil(distance / (Math.sqrt(config.radius) * 0.6))));
  const warmShare = config.warm * Math.pow(Math.max(0, Math.sin(time * 0.33 + 0.6)), 4);
  const amount = (config.amount * Math.min(1, distance * 45)) / count;
  return {
    count,
    force: [(dx * config.force) / count, (dy * config.force) / count],
    neutral: amount * (1 - warmShare),
    warm: amount * warmShare,
  };
}

export function createFluid(gfx: Gfx, config: FluidConfig, width: number, height: number): FluidField {
  const curl = gfx.program(CURL);
  const vorticity = gfx.program(VORTICITY);
  const divergence = gfx.program(DIVERGENCE);
  const scale = gfx.program(SCALE);
  const pressure = gfx.program(PRESSURE);
  const gradient = gfx.program(GRADIENT);
  const advect = gfx.program(ADVECT);
  const programs = [curl, vorticity, divergence, scale, pressure, gradient, advect];

  let aspect = width / height;

  const allocate = () => {
    const [vw, vh] = simSize(VELOCITY_SHORT_SIDE, width, height);
    const [dw, dh] = simSize(DYE_SHORT_SIDE, width, height);
    return {
      velocity: gfx.pair(vw, vh),
      pressure: gfx.pair(vw, vh),
      divergence: gfx.target(vw, vh),
      curl: gfx.target(vw, vh),
      dye: gfx.pair(dw, dh),
    };
  };
  let grid = allocate();

  const release = () => {
    gfx.free(grid.velocity);
    gfx.free(grid.pressure);
    gfx.free(grid.divergence);
    gfx.free(grid.curl);
    gfx.free(grid.dye);
  };

  return {
    dye: () => grid.dye.read,

    stroke(from, to, time) {
      const splats = inkSplats(from, to, aspect, config, time);
      if (!splats) return;
      // Velocity splats are widened on landscape canvases so the push stays round.
      const velocityRadius = config.radius * (aspect > 1 ? aspect : 1);
      for (let index = 1; index <= splats.count; index++) {
        const along = index / splats.count;
        const point: Point = [from[0] + (to[0] - from[0]) * along, from[1] + (to[1] - from[1]) * along];
        gfx.splat(grid.velocity, point, [splats.force[0], splats.force[1], 0], velocityRadius, aspect);
        gfx.splat(grid.dye, point, [splats.neutral, splats.warm, 0], config.radius, aspect);
      }
    },

    step(dt) {
      const { velocity } = grid;

      gfx.select(curl);
      gfx.texel(velocity);
      gfx.tex("uV", velocity.read, 0);
      gfx.draw(grid.curl);

      gfx.select(vorticity);
      gfx.texel(velocity);
      gfx.tex("uV", velocity.read, 0);
      gfx.tex("uC", grid.curl, 1);
      gfx.f1("curl", config.curl);
      gfx.f1("dt", dt);
      gfx.draw(velocity.write);
      velocity.swap();

      gfx.select(divergence);
      gfx.texel(velocity);
      gfx.tex("uV", velocity.read, 0);
      gfx.draw(grid.divergence);

      gfx.select(scale);
      gfx.tex("uT", grid.pressure.read, 0);
      gfx.f1("value", PRESSURE_KEEP);
      gfx.draw(grid.pressure.write);
      grid.pressure.swap();

      gfx.select(pressure);
      gfx.texel(velocity);
      gfx.tex("uD", grid.divergence, 0);
      for (let iteration = 0; iteration < PRESSURE_ITERATIONS; iteration++) {
        gfx.tex("uP", grid.pressure.read, 1);
        gfx.draw(grid.pressure.write);
        grid.pressure.swap();
      }

      gfx.select(gradient);
      gfx.texel(velocity);
      gfx.tex("uP", grid.pressure.read, 0);
      gfx.tex("uV", velocity.read, 1);
      gfx.draw(velocity.write);
      velocity.swap();

      gfx.select(advect);
      gfx.texel(velocity);
      gfx.f1("dt", dt);
      // The velocity carries itself...
      gfx.tex("uV", velocity.read, 0);
      gfx.tex("uS", velocity.read, 1);
      gfx.f1("diss", config.velDiss);
      gfx.draw(velocity.write);
      velocity.swap();
      // ...and then the dye.
      gfx.tex("uV", velocity.read, 0);
      gfx.tex("uS", grid.dye.read, 1);
      gfx.f1("diss", config.dyeDiss);
      gfx.draw(grid.dye.write);
      grid.dye.swap();
    },

    resize(nextWidth, nextHeight) {
      release();
      width = nextWidth;
      height = nextHeight;
      aspect = width / height;
      grid = allocate();
    },

    reset() {
      gfx.wipe(grid.velocity);
      gfx.wipe(grid.pressure);
      gfx.wipe(grid.dye);
    },

    dispose() {
      release();
      for (const program of programs) gfx.deleteProgram(program);
    },
  };
}
