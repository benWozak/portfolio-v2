# Cursor Background, Stage 3: ASCII Ink Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the third cursor background effect, ASCII ink: ink stirred by the cursor, drawn as a grid of code characters that get heavier where the ink is denser. Then document the feature.

**Architecture:** A new effect module behind the existing `Effect` interface. It adds a stable-fluids simulation (velocity and dye on low-resolution grids) and a glyph atlas texture; the display shader picks a glyph per character cell from the dye density. The engine, loop, pointer and component are unchanged apart from registering the effect.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, WebGL2, Canvas 2D, Vitest 5 (jsdom).

**Prerequisite:** Stages 1 and 2 (`plan-1-circuit.md`, `plan-2-source.md`) are complete and the owner has approved both checkpoints.

**Read first:** `planning/cursor-background/design.md`, the mode `ascii` in `planning/cursor-background/prototype.html` (functions `stepFluid`, `makeGlyphs`, shader `showAscii`), and these existing files: `src/components/background/types.ts`, `gl.ts`, `fonts.ts`, `effects/source.ts`.

## Rules for this plan

- **No git commands that record work.** The owner commits at the checkpoint. Never run `git add`, `git commit` or `git stash`.
- **Stop at the checkpoint** (Task 7).
- If `npm run dev` or `npm run build` stops with a Next.js security-upgrade notice, run the same command again; it continues on the second try. Do not run the upgrade it suggests. Mention the notice in the hand-off.
- Source files use double quotes and semicolons. Test files use single quotes and no semicolons.
- Shader source and tuning numbers are ported from the prototype. Do not "improve" them. One deliberate difference: the prototype's vorticity shader has a buoyancy term that ASCII ink sets to zero; it is left out here.

## File map

| File | Responsibility |
| --- | --- |
| `src/components/background/palette.ts` (modify) | add `INK_COLORS` |
| `src/components/background/fluid.ts` (create) | stable-fluids simulation: velocity, pressure, dye |
| `src/components/background/effects/ascii.ts` (create) | ASCII ink effect: glyph atlas and display shader |
| `src/lib/site.ts` (modify) | add `"ascii"` to the type; select it |
| `src/components/background/CursorBackground.tsx` (modify) | register the effect's loader |
| `CLAUDE.md` (modify) | one Conventions entry for the feature |

---

### Task 1: Colours

**Files:**
- Modify: `src/components/background/palette.ts` (append)

- [x] **Step 1: Append to `src/components/background/palette.ts`**

```ts

/**
 * ASCII ink: the dye has two densities. `neutral` is the bulk of the ink (from
 * --foreground, softened); `warm` is an occasional orange tint (from --primary).
 */
export const INK_COLORS: Record<Theme, { neutral: Rgb; warm: Rgb }> = {
  dark: { neutral: [0.8, 0.86, 0.93], warm: [0.93, 0.39, 0.07] },
  light: { neutral: [0.2, 0.27, 0.35], warm: [0.93, 0.36, 0.0] },
};
```

---

### Task 2: Fluid simulation

**Files:**
- Create: `src/components/background/fluid.ts`
- Test: `src/__tests__/components/background/fluid.test.ts`

This is the standard "stable fluids" method on the GPU. Each frame: measure how much the velocity field swirls (curl) and reinforce the swirls (vorticity), measure how much it compresses (divergence), solve for the pressure that cancels the compression (20 Jacobi iterations), subtract the pressure gradient, then carry both the velocity and the dye along the velocity (advection). The cursor adds velocity and dye where it moves.

The dye texture holds two densities: red is neutral ink, green is warm ink.

- [x] **Step 1: Write the failing test**

Create `src/__tests__/components/background/fluid.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { inkSplats, type FluidConfig } from '@/components/background/fluid'

const config: FluidConfig = {
  velDiss: 0.25,
  dyeDiss: 0.85,
  curl: 20,
  force: 4200,
  radius: 0.0011,
  amount: 0.16,
  warm: 0.32,
}

// The warm tint follows sin(time * 0.33 + 0.6) raised to the 4th power.
const TIME_WITH_NO_WARMTH = 12.46 // the sine is -1
const TIME_OF_PEAK_WARMTH = 2.9418 // the sine is 1

describe('inkSplats', () => {
  it('ignores movement too small to see', () => {
    expect(inkSplats([0.5, 0.5], [0.5001, 0.5], 1, config, 0)).toBeNull()
  })

  it('pushes the fluid in the direction of travel, scaled by distance', () => {
    const splats = inkSplats([0.5, 0.5], [0.51, 0.5], 1, config, TIME_WITH_NO_WARMTH)
    expect(splats?.count).toBe(1)
    expect(splats?.force[0]).toBeCloseTo(42)
    expect(splats?.force[1]).toBeCloseTo(0)
  })

  it('adds less ink for slow movement, all of it neutral when there is no warmth', () => {
    const splats = inkSplats([0.5, 0.5], [0.51, 0.5], 1, config, TIME_WITH_NO_WARMTH)
    expect(splats?.neutral).toBeCloseTo(0.072)
    expect(splats?.warm).toBeCloseTo(0)
  })

  it('tints at most the configured share of the ink warm', () => {
    const splats = inkSplats([0.5, 0.5], [0.51, 0.5], 1, config, TIME_OF_PEAK_WARMTH)
    expect(splats?.warm).toBeCloseTo(0.072 * 0.32, 4)
    expect(splats?.neutral).toBeCloseTo(0.072 * 0.68, 4)
  })

  it('splits a long move into at most eight splats that share force and ink', () => {
    const splats = inkSplats([0.1, 0.5], [0.9, 0.5], 1, config, TIME_WITH_NO_WARMTH)
    expect(splats?.count).toBe(8)
    expect(splats?.force[0]).toBeCloseTo(420)
    expect(splats?.neutral).toBeCloseTo(0.16 / 8)
  })
})
```

- [x] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/__tests__/components/background/fluid.test.ts`
Expected: FAIL. Cannot resolve `@/components/background/fluid`.

- [x] **Step 3: Create `src/components/background/fluid.ts`**

```ts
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
```

- [x] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/__tests__/components/background/fluid.test.ts`
Expected: PASS, 5 tests.

---

### Task 3: ASCII ink effect

**Files:**
- Create: `src/components/background/effects/ascii.ts`

No unit test: the file is a shader plus Canvas 2D drawing, which jsdom cannot run. It is verified in a real browser in Task 5. The shader is the prototype's `showAscii`, unchanged.

- [x] **Step 1: Create `src/components/background/effects/ascii.ts`**

```ts
// ASCII ink: a fluid simulation drawn as a grid of code characters. Each
// character cell samples the ink's density once and picks a glyph from a ramp
// that runs from light (".") to heavy ("@"). Cells with almost no ink stay
// empty, so the effect is a plume of characters, not a full-screen grid.
import { createFluid } from "../fluid";
import { loadMonoFont, monoFontStack } from "../fonts";
import type { Texture } from "../gl";
import { INK_COLORS } from "../palette";
import type { EffectFactory } from "../types";

const SHOW = `uniform sampler2D uT, uG; uniform vec3 cN, cW; uniform vec2 cell, res; uniform float gain, maxA, nGlyph;
void main(){
  vec2 c = floor(gl_FragCoord.xy / cell), f = fract(gl_FragCoord.xy / cell);
  vec2 d = max(texture(uT, (c + .5) * cell / res).rg, 0.); float s = d.r + d.g, lv = max(0., (1. - exp(-s * gain)) - .1) / .9;
  float idx = floor(lv * nGlyph);
  if (idx < 1.) { o = vec4(0.); return; }
  idx = min(idx, nGlyph - 1.);
  float g = texture(uG, vec2((idx + f.x) / nGlyph, 1. - f.y)).a;
  vec3 col = (cN * d.r + cW * d.g) / max(s, 1e-5);
  float a = g * maxA * (.45 + .55 * lv);
  o = vec4(col * a, a);
}`;

const FLUID = { velDiss: 0.25, dyeDiss: 0.85, curl: 20, force: 4200, radius: 0.0011, amount: 0.16, warm: 0.32 };
/** Glyphs from lightest to heaviest. The first is a space: no ink, no character. */
const RAMP = " .:-=+/<>*{}[]#@";
/** One character cell on screen, in CSS pixels. */
const CELL_WIDTH = 9;
const CELL_HEIGHT = 16;
/** One glyph in the atlas texture, in texture pixels. */
const GLYPH_WIDTH = 20;
const GLYPH_HEIGHT = 36;
const GAIN = 1.4;
const MAX_ALPHA = 0.5;

/** Draws the ramp as one row of white glyphs; the shader reads the alpha. */
function drawGlyphs(font: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = GLYPH_WIDTH * RAMP.length;
  canvas.height = GLYPH_HEIGHT;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("2D canvas is unavailable");
  pen.fillStyle = "#fff";
  pen.font = `600 26px ${font}`;
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  for (let index = 0; index < RAMP.length; index++) {
    pen.fillText(RAMP[index], index * GLYPH_WIDTH + GLYPH_WIDTH / 2, GLYPH_HEIGHT / 2 + 1);
  }
  return canvas;
}

export const createAscii: EffectFactory = (initial) => {
  let context = initial;
  const { gfx } = context;
  const show = gfx.program(SHOW);
  const fluid = createFluid(gfx, FLUID, context.width, context.height);

  let glyphs: Texture | null = null;
  let disposed = false;

  const paint = () => {
    gfx.deleteTexture(glyphs);
    glyphs = gfx.upload(drawGlyphs(monoFontStack()), false);
  };

  // Draw now with whatever font is ready, then once more when Geist Mono is.
  paint();
  void loadMonoFont(600).then(() => {
    if (!disposed && !gfx.gl.isContextLost()) paint();
  });

  return {
    settleSeconds: 8,
    stroke: (from, to, time) => fluid.stroke(from, to, time),
    step: (dt) => fluid.step(dt),
    draw() {
      if (!glyphs) return;
      const colors = INK_COLORS[context.theme];
      gfx.clear();
      gfx.select(show);
      gfx.tex("uT", fluid.dye(), 0);
      gfx.tex("uG", glyphs, 1);
      gfx.f3("cN", colors.neutral);
      gfx.f3("cW", colors.warm);
      gfx.f2("cell", Math.round(CELL_WIDTH * context.dpr), Math.round(CELL_HEIGHT * context.dpr));
      gfx.f2("res", context.width, context.height);
      gfx.f1("gain", GAIN);
      gfx.f1("maxA", MAX_ALPHA);
      gfx.f1("nGlyph", RAMP.length);
      gfx.draw(null);
    },
    configure(next) {
      const resized = next.width !== context.width || next.height !== context.height;
      context = next;
      if (resized) fluid.resize(context.width, context.height);
    },
    reset: () => fluid.reset(),
    dispose() {
      disposed = true;
      fluid.dispose();
      gfx.deleteTexture(glyphs);
      gfx.deleteProgram(show);
    },
  };
};
```

- [x] **Step 2: Type-check**

Run: `rm -rf .next && npx tsc --noEmit`
Expected: no errors.

---

### Task 4: Register and select the effect

**Files:**
- Modify: `src/lib/site.ts`
- Modify: `src/components/background/CursorBackground.tsx`

- [x] **Step 1: Extend the setting in `src/lib/site.ts`**

Replace:

```ts
export type BackgroundEffect = "circuit" | "source" | "off";
export const BACKGROUND_EFFECT: BackgroundEffect = "source";
```

with:

```ts
export type BackgroundEffect = "circuit" | "source" | "ascii" | "off";
export const BACKGROUND_EFFECT: BackgroundEffect = "ascii";
```

- [x] **Step 2: Register the loader in `src/components/background/CursorBackground.tsx`**

Replace:

```tsx
const EFFECTS: Record<ActiveEffect, () => Promise<EffectFactory>> = {
  circuit: () => import("./effects/circuit").then((module) => module.createCircuit),
  source: () => import("./effects/source").then((module) => module.createSource),
};
```

with:

```tsx
const EFFECTS: Record<ActiveEffect, () => Promise<EffectFactory>> = {
  circuit: () => import("./effects/circuit").then((module) => module.createCircuit),
  source: () => import("./effects/source").then((module) => module.createSource),
  ascii: () => import("./effects/ascii").then((module) => module.createAscii),
};
```

- [x] **Step 3: Type-check and run the whole suite**

```bash
rm -rf .next && npx tsc --noEmit
npm run test:run
```

Expected: no type errors; all tests pass, including the 5 new ones from Task 2.

---

### Task 5: Check it in a real browser

**Files:** none changed, unless the check finds a defect.

- [x] **Step 1: Start the dev server**

Run in the background: `npm run dev`
Wait until it prints the local URL (`http://localhost:3000`).

- [x] **Step 2: Take screenshots of the site and of the prototype, in both themes**

```bash
mkdir -p "$TMPDIR/fx-shots"
node planning/cursor-background/shoot.mjs "http://localhost:3000/" "$TMPDIR/fx-shots/ascii-dark" dark
node planning/cursor-background/shoot.mjs "http://localhost:3000/" "$TMPDIR/fx-shots/ascii-light" light
node planning/cursor-background/shoot.mjs "file://$PWD/planning/cursor-background/prototype.html#mode=ascii" "$TMPDIR/fx-shots/proto-ascii-dark" dark
node planning/cursor-background/shoot.mjs "file://$PWD/planning/cursor-background/prototype.html#mode=ascii&theme=light" "$TMPDIR/fx-shots/proto-ascii-light" light
```

Expected output for the two site runs: `dark: engine started (canvas 1440px wide)` and `light: engine started (canvas 1440px wide)`.

- [x] **Step 3: Compare, using the Read tool on the PNG files**

For each theme, open `ascii-<theme>-end.png` and `proto-ascii-<theme>-end.png` and confirm all of the following in the site screenshot:

1. A plume of characters follows the cursor's path, with light glyphs (`.`, `:`, `-`) at the edges and heavier ones (`=`, `+`, and beyond) where the ink is dense. Similar extent and density to the prototype.
2. Characters are upright and sit on a regular grid.
3. There is no large field of stray dots far from the path.
4. The characters are behind the hero heading, buttons and header.
5. `ascii-<theme>-after4000.png` shows the plume mostly faded. (This effect settles in about 8 seconds, so a few faint characters at 4 seconds are expected.)

- [x] **Step 4: Confirm the two earlier effects still work**

Temporarily set `BACKGROUND_EFFECT` in `src/lib/site.ts` to `"circuit"`, run one screenshot, then `"source"`, run one screenshot, then set it back to `"ascii"`:

```bash
node planning/cursor-background/shoot.mjs "http://localhost:3000/" "$TMPDIR/fx-shots/recheck-circuit" dark
node planning/cursor-background/shoot.mjs "http://localhost:3000/" "$TMPDIR/fx-shots/recheck-source" dark
```

Open both `-moving.png` files. Expected: traces in the first, code in the second. Then confirm `src/lib/site.ts` says `"ascii"` again.

- [x] **Step 5: Stop the dev server**

---

### Task 6: Document the feature

**Files:**
- Modify: `CLAUDE.md`

- [x] **Step 1: Add a Conventions entry**

In `CLAUDE.md`, in the `## Conventions` list, add this bullet directly after the bullet that starts with `- Globe pins`:

```markdown
- Cursor background (`src/components/background/`): `BACKGROUND_EFFECT` in `src/lib/site.ts` picks `circuit`, `source`, `ascii` or `off`. `CursorBackground` must stay the first child of `Providers` in the root layout: its canvas is `fixed` with a negative z-index, which paints above the body background and below all content only while the canvas is a direct child of `body` with no stacking context around it. The engine and the one selected effect are lazy-loaded; the frame loop sleeps when there is no input; `prefers-reduced-motion` disables it. jsdom has no WebGL, so unit tests cover the loop, pointer, gating and splat maths; check pixels with `planning/cursor-background/shoot.mjs` (see the plans beside it).
```

---

### Task 7: Gate and checkpoint

- [x] **Step 1: Run the full gate**

```bash
npm run lint
rm -rf .next && npx tsc --noEmit
npm run test:run
npm run build
```

Expected: each command exits 0.

- [x] **Step 2: Hand off to the owner and STOP**

Report to the owner, in this shape:

- What was built: the ASCII ink effect, now live with `BACKGROUND_EFFECT = "ascii"`. All three effects exist; the constant in `src/lib/site.ts` chooses between `"circuit"`, `"source"`, `"ascii"` and `"off"`.
- Gate results, as run in Step 1.
- Where the screenshots are (absolute path of `$TMPDIR/fx-shots/`) and that they verify stills with a simulated cursor, not motion or touch.
- What the owner should check by hand: the effect in motion in both themes; **performance on a phone** (this is the heaviest of the three: about 30 simulation passes per frame); and which effect should be the default that ships.
- Changed files:
  - `src/lib/site.ts`
  - `src/components/background/CursorBackground.tsx`
  - `src/components/background/palette.ts`
  - `src/components/background/fluid.ts` (new)
  - `src/components/background/effects/ascii.ts` (new)
  - `src/__tests__/components/background/fluid.test.ts` (new)
  - `CLAUDE.md`
- Suggested commit message: `feat(background): ascii ink effect; document the cursor background`

Do not commit. The owner sets the final value of `BACKGROUND_EFFECT`.

---

## If the owner reports a problem at the checkpoint

- **Janky on a phone.** Use smaller grids and fewer pressure iterations on touch devices. In `src/components/background/fluid.ts` replace

  ```ts
  const DYE_SHORT_SIDE = 512;
  const PRESSURE_ITERATIONS = 20;
  ```

  with

  ```ts
  // Phones and tablets get a cheaper simulation.
  const COARSE_POINTER = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const DYE_SHORT_SIDE = COARSE_POINTER ? 384 : 512;
  const PRESSURE_ITERATIONS = COARSE_POINTER ? 12 : 20;
  ```

  and re-run the gate. (`src/__tests__/setup.ts` already mocks `matchMedia`, so the fluid test still imports the module cleanly.)
- **Too strong or too faint.** Change `MAX_ALPHA` in `src/components/background/effects/ascii.ts` (0.5 is the prototype's value).
- **Ink lingers too long.** Raise `dyeDiss` in `FLUID` in the same file (higher fades faster). `settleSeconds` can come down with it: it should be about `7 / dyeDiss` seconds, rounded up.
- **Too many faint dots at the edge of the plume.** In the `SHOW` shader, the `.1` in `- .1) / .9` is the density below which a cell stays empty. Raise both numbers together so they still add up to 1 (for example `- .15) / .85`).
