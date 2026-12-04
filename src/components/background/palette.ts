// Colours for the cursor background, per effect and theme. These are the
// values tuned in the prototype. They are constants, not read from the CSS
// tokens, because the light theme deliberately uses darker shades than the
// tokens so thin lines stay legible at low opacity.
import type { Rgb, Theme } from "./types";

/** Circuit traces: [traces, pads and vias]. From --secondary-500 (teal) and --primary (orange). */
export const CIRCUIT_COLORS: Record<Theme, readonly [Rgb, Rgb]> = {
  dark: [
    [0.23, 0.81, 0.75],
    [0.93, 0.39, 0.07],
  ],
  light: [
    [0.1, 0.58, 0.53],
    [0.93, 0.36, 0.0],
  ],
};
