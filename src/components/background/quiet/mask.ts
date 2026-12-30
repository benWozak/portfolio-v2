// The quiet-zone mask: a small single-channel picture of the viewport, near 1
// behind lines of text and 0 elsewhere, with a soft edge. Each line is one
// instanced quad whose fragment shader computes a Gaussian-blurred rectangle
// directly, so there is no blur pass and nothing shimmers during a scroll.
import type { Target } from "../gl";
import type { EffectContext } from "../types";
import type { Scroll, Zone } from "./zones";

/** Width of the soft edge, in CSS pixels. The Gaussian's sigma is half of it. */
export const FEATHER = 10.5;
/** Each line grows by this much before it is feathered, so the mask is near 1 across the glyphs. */
export const PAD = 3 + FEATHER / 2;
/** Mask pixels per CSS pixel. */
const SCALE = 0.5;
/** left, top, right, bottom, fixed. */
const FLOATS_PER_ZONE = 5;

// Places one quad round each rectangle, three sigmas wider so the soft edge
// fits. All positions are in CSS pixels from the viewport's top-left corner.
const VERTEX = `#version 300 es
layout(location = 0) in vec4 aRect;
layout(location = 1) in float aFixed;
uniform vec2 view, scroll; uniform float sigma;
out vec2 vAt; flat out vec4 vRect;
void main() {
  vRect = aRect - scroll.xyxy * (1. - aFixed);
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vAt = mix(vRect.xy - 3. * sigma, vRect.zw + 3. * sigma, corner);
  vec2 uv = vAt / view;
  gl_Position = vec4(uv.x * 2. - 1., 1. - uv.y * 2., 0., 1.);
}`;

// A blurred rectangle is the product of two blurred intervals, and a blurred
// interval is a difference of erfs. The erf is Abramowitz and Stegun 7.1.27.
const FEATHERED_RECT = `in vec2 vAt; flat in vec4 vRect; uniform float sigma;
vec4 erf(vec4 x) {
  vec4 a = abs(x), t = 1. + a * (.278393 + a * (.230389 + a * (.000972 + a * .078108)));
  t *= t;
  return sign(x) * (1. - 1. / (t * t));
}
void main() {
  vec4 e = erf((vAt.xyxy - vRect) / (sigma * 1.41421356));
  o = vec4(.25 * (e.x - e.z) * (e.y - e.w));
}`;

/** The zones as instance data, each grown by PAD. */
export function packZones(zones: readonly Zone[]): Float32Array<ArrayBuffer> {
  const packed = new Float32Array(zones.length * FLOATS_PER_ZONE);
  zones.forEach((zone, index) => {
    packed.set(
      [zone.left - PAD, zone.top - PAD, zone.right + PAD, zone.bottom + PAD, zone.fixed ? 1 : 0],
      index * FLOATS_PER_ZONE
    );
  });
  return packed;
}

/** Whether any padded zone touches a viewport of `width` by `height` CSS pixels. */
export function anyOnScreen(zones: readonly Zone[], scroll: Scroll, width: number, height: number): boolean {
  return zones.some((zone) => {
    const x = zone.fixed ? 0 : scroll.x;
    const y = zone.fixed ? 0 : scroll.y;
    return (
      zone.right + PAD - x > 0 &&
      zone.left - PAD - x < width &&
      zone.bottom + PAD - y > 0 &&
      zone.top - PAD - y < height
    );
  });
}

export interface Mask {
  texture(): Target;
  /**
   * Bring the mask up to date; draws only when something changed. `zones` is
   * compared by identity. True when a zone is on screen; when false the mask's
   * contents are out of date and must not be used.
   */
  update(zones: readonly Zone[], scroll: Scroll): boolean;
  resize(context: EffectContext): void;
  dispose(): void;
}

export function createMask(context: EffectContext): Mask {
  const { gfx } = context;
  const { gl } = gfx;
  const program = gfx.program(FEATHERED_RECT, VERTEX);
  let view = { width: 0, height: 0 };

  const allocate = ({ width, height, dpr }: EffectContext): Target => {
    view = { width: width / dpr, height: height / dpr };
    return gfx.mask(Math.max(2, Math.round(view.width * SCALE)), Math.max(2, Math.round(view.height * SCALE)));
  };
  let target = allocate(context);

  // Its own vertex array, so the toolkit's full-screen quad is left alone.
  const vertices = gl.createVertexArray();
  const instances = gl.createBuffer();
  gl.bindVertexArray(vertices);
  gl.bindBuffer(gl.ARRAY_BUFFER, instances);
  const stride = FLOATS_PER_ZONE * Float32Array.BYTES_PER_ELEMENT;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride, 0);
  gl.vertexAttribDivisor(0, 1);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 1, gl.FLOAT, false, stride, 4 * Float32Array.BYTES_PER_ELEMENT);
  gl.vertexAttribDivisor(1, 1);
  gl.bindVertexArray(null);

  let uploaded: readonly Zone[] | null = null;
  /** The scroll offset the last answer was worked out for; null forces a new one. */
  let drawnAt: Scroll | null = null;
  let onScreen = false;

  const upload = (zones: readonly Zone[]) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    gl.bufferData(gl.ARRAY_BUFFER, packZones(zones), gl.DYNAMIC_DRAW);
    uploaded = zones;
  };

  const draw = (count: number, scroll: Scroll) => {
    gfx.select(program);
    gfx.f2("view", view.width, view.height);
    gfx.f2("scroll", scroll.x, scroll.y);
    gfx.f1("sigma", FEATHER / 2);
    // Leaves the target bound, with its viewport set.
    gfx.wipe(target);
    gl.bindVertexArray(vertices);
    gl.enable(gl.BLEND);
    // Overlaps combine as a + b(1 - a): never above 1, and no seams between lines.
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  };

  return {
    texture: () => target,
    update(zones, scroll) {
      const remeasured = zones !== uploaded;
      if (!remeasured && drawnAt?.x === scroll.x && drawnAt.y === scroll.y) return onScreen;
      if (remeasured) upload(zones);
      onScreen = anyOnScreen(zones, scroll, view.width, view.height);
      if (onScreen) draw(zones.length, scroll);
      drawnAt = scroll;
      return onScreen;
    },
    resize(next) {
      gfx.free(target);
      target = allocate(next);
      drawnAt = null;
    },
    dispose() {
      gfx.free(target);
      gfx.deleteProgram(program);
      gl.deleteBuffer(instances);
      gl.deleteVertexArray(vertices);
    },
  };
}
