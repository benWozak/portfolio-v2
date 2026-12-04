// Source reveal: a viewport-sized texture of syntax-coloured code sits under
// the page, and the cursor's heat uncovers it one character cell at a time.
// Each cell has its own threshold (hashed from its position), so characters
// decode in and out instead of fading as a block.
import { loadMonoFont, monoFontStack } from "../fonts";
import type { Texture } from "../gl";
import { createHeatField } from "../heat";
import { SOURCE_COLORS } from "../palette";
import type { EffectContext, EffectFactory } from "../types";
import { SOURCE_LINES, tokenize } from "./sourceText";

const SHOW = `uniform sampler2D uT, uC; uniform vec2 cell, res; uniform float gain;
float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec2 top = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y), c = floor(top / cell);
  vec2 cuv = (c + .5) * cell / res; cuv.y = 1. - cuv.y;
  float heat = texture(uT, cuv).r, th = .05 + .3 * h1(c), m = smoothstep(th, th + .3, heat);
  if (m <= 0.) { o = vec4(0.); return; }
  o = texture(uC, vec2(vUv.x, 1. - vUv.y)) * clamp(m * gain * .5, 0., 1.);
}`;

const HEAT = { cool: 1.3, spread: 0.2, radius: 0.0075, amount: 0.45 };
const GAIN = 1;
/** Text metrics in CSS pixels. */
const FONT_SIZE = 12;
const LINE_HEIGHT = 20;
/** Width of one column of code, in characters. The snippet repeats in columns across the viewport. */
const COLUMN_CHARS = 54;
/** Each column starts this many lines further into the snippet, so neighbours differ. */
const COLUMN_OFFSET = 17;

interface CodeImage {
  canvas: HTMLCanvasElement;
  /** Size of one character cell in device pixels: [advance width, line height]. */
  cell: readonly [number, number];
}

/** Draws the code for the whole viewport in the theme's colours. */
function drawCode(context: EffectContext, font: string): CodeImage {
  const canvas = document.createElement("canvas");
  canvas.width = context.width;
  canvas.height = context.height;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("2D canvas is unavailable");

  const colors = SOURCE_COLORS[context.theme];
  const lineHeight = Math.round(LINE_HEIGHT * context.dpr);
  pen.font = `${Math.round(FONT_SIZE * context.dpr)}px ${font}`;
  pen.textBaseline = "middle";
  const charWidth = pen.measureText("M").width;
  const rows = Math.ceil(canvas.height / lineHeight);

  for (let column = 0; column * COLUMN_CHARS * charWidth < canvas.width; column++) {
    for (let row = 0; row < rows; row++) {
      const line = SOURCE_LINES[(row + column * COLUMN_OFFSET) % SOURCE_LINES.length];
      let offset = 0;
      for (const token of tokenize(line)) {
        // Leave a gutter between columns: drop anything that would run into it.
        if (offset + token.text.length <= COLUMN_CHARS - 3) {
          pen.fillStyle = colors[token.kind];
          pen.fillText(token.text, (column * COLUMN_CHARS + 2 + offset) * charWidth, (row + 0.5) * lineHeight);
        }
        offset += token.text.length;
      }
    }
  }
  return { canvas, cell: [charWidth, lineHeight] };
}

export const createSource: EffectFactory = (initial) => {
  let context = initial;
  const { gfx } = context;
  const show = gfx.program(SHOW);
  const heat = createHeatField(gfx, HEAT, context.width, context.height);

  let code: Texture | null = null;
  let cell: readonly [number, number] = [8, 20];
  let disposed = false;

  const paint = () => {
    const image = drawCode(context, monoFontStack());
    gfx.deleteTexture(code);
    code = gfx.upload(image.canvas, true);
    cell = image.cell;
  };

  // Draw now with whatever font is ready, then once more when Geist Mono is.
  paint();
  void loadMonoFont(400).then(() => {
    if (!disposed && !gfx.gl.isContextLost()) paint();
  });

  return {
    settleSeconds: 4,
    stroke: (from, to) => heat.stroke(from, to),
    step: (dt) => heat.step(dt),
    draw() {
      if (!code) return;
      gfx.clear();
      gfx.select(show);
      gfx.tex("uT", heat.texture(), 0);
      gfx.tex("uC", code, 1);
      gfx.f1("gain", GAIN);
      gfx.f2("cell", cell[0], cell[1]);
      gfx.f2("res", context.width, context.height);
      gfx.draw(null);
    },
    configure(next) {
      const resized = next.width !== context.width || next.height !== context.height;
      context = next;
      if (resized) heat.resize(context.width, context.height);
      // The text depends on both the size and the theme's colours.
      paint();
    },
    reset: () => heat.reset(),
    dispose() {
      disposed = true;
      heat.dispose();
      gfx.deleteTexture(code);
      gfx.deleteProgram(show);
    },
  };
};
