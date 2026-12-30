// The last pass: the effect's finished picture, blurred and dimmed where the
// quiet-zone mask says there is text, drawn onto the canvas.
import type { Target } from "../gl";
import type { EffectContext } from "../types";

/** Blur radius at full mask strength, in CSS pixels. */
const BLUR = 4;
/** Share of the picture's strength taken away at full mask strength. */
const DIM = 0.4;

// Ported from the prototype without its "show zones" tint. Colour is premultiplied throughout.
const COMPOSE = `uniform sampler2D uS, uM; uniform vec2 res; uniform float blur, dim;
void main(){
  float k = clamp(texture(uM, vUv).r, 0., 1.); k = k * k * (3. - 2. * k);
  float r = blur * k;
  vec4 col;
  if (r > .3) {
    float lod = log2(max(r * .6, 1.)); vec4 acc = vec4(0.);
    for (int i = 0; i < 20; i++) { float a = float(i) * 2.399963, d = sqrt((float(i) + .5) / 20.) * r;
      acc += textureLod(uS, vUv + vec2(cos(a), sin(a)) * d / res, lod); }
    col = acc / 20.;
  } else col = texture(uS, vUv);
  col *= 1. - dim * k;
  o = col;
}`;

export interface Compose {
  /** The offscreen target the effect draws into. */
  picture(): Target;
  /** Draw the picture onto the canvas, softened by `mask`. */
  draw(mask: Target): void;
  resize(context: EffectContext): void;
  dispose(): void;
}

export function createCompose(initial: EffectContext): Compose {
  let context = initial;
  const { gfx } = context;
  const program = gfx.program(COMPOSE);
  let picture = gfx.picture(context.width, context.height);

  return {
    picture: () => picture,
    draw(mask) {
      gfx.mipmaps(picture);
      gfx.select(program);
      gfx.tex("uS", picture, 0);
      gfx.tex("uM", mask, 1);
      gfx.f2("res", context.width, context.height);
      gfx.f1("blur", BLUR * context.dpr);
      gfx.f1("dim", DIM);
      gfx.draw(null);
    },
    resize(next) {
      context = next;
      gfx.free(picture);
      picture = gfx.picture(context.width, context.height);
    },
    dispose() {
      gfx.free(picture);
      gfx.deleteProgram(program);
    },
  };
}
