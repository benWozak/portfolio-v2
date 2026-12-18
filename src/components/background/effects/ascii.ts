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

  // Draw now with whatever font is ready, then once more when the site mono is.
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
