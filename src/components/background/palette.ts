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

/**
 * Source reveal: CSS colours for the code text, by token kind. Plain text is
 * from --foreground, keywords from --primary (orange), strings from
 * --secondary-500 (teal); comments are plain text pulled towards the
 * background.
 */
export const SOURCE_COLORS: Record<
  Theme,
  { plain: string; keyword: string; string: string; comment: string }
> = {
  dark: { plain: "#dfe7f0", keyword: "#ec6313", string: "#3bcebf", comment: "#8494a5" },
  light: { plain: "#2a3a4a", keyword: "#d95400", string: "#167a70", comment: "#6f8092" },
};

/**
 * ASCII ink: the dye has two densities. `neutral` is the bulk of the ink (from
 * --foreground, softened); `warm` is an occasional orange tint (from --primary).
 */
export const INK_COLORS: Record<Theme, { neutral: Rgb; warm: Rgb }> = {
  dark: { neutral: [0.8, 0.86, 0.93], warm: [0.93, 0.39, 0.07] },
  light: { neutral: [0.2, 0.27, 0.35], warm: [0.93, 0.36, 0.0] },
};
