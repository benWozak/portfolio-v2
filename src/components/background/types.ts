// Shared types for the cursor background. The engine owns the WebGL context,
// the frame loop and the input; an effect owns its programs, render targets
// and textures, and talks to the engine only through `Effect`.
import type { Gfx } from "./gl";

export type Theme = "dark" | "light";

/** A position in viewport uv: x to the right, y up, both 0..1. */
export type Point = readonly [number, number];

/** Linear-ish RGB, each channel 0..1, as passed to a vec3 uniform. */
export type Rgb = readonly [number, number, number];

export interface EffectContext {
  /** WebGL helpers bound to the engine's context. The same object for the effect's whole life. */
  gfx: Gfx;
  /** Canvas backing size in device pixels. */
  width: number;
  height: number;
  /** Device pixels per CSS pixel, capped by the engine. */
  dpr: number;
  theme: Theme;
}

export interface Effect {
  /** Seconds after the last input until nothing is visible any more. The engine sleeps then. */
  readonly settleSeconds: number;
  /** The cursor's movement since the previous frame. `time` is in seconds. */
  stroke(from: Point, to: Point, time: number): void;
  /** Advance the simulation by `dt` seconds. */
  step(dt: number): void;
  /** Draw to the canvas. `time` is in seconds. */
  draw(time: number): void;
  /** The canvas size or the theme changed. */
  configure(context: EffectContext): void;
  /** Clear all simulation state. */
  reset(): void;
  dispose(): void;
}

export type EffectFactory = (context: EffectContext) => Effect;
