// Circuit traces: a grid of PCB-style tiles (bends, crossings with a pad,
// lines with vias) that lights up where the cursor has just been, with pulses
// travelling along the traces. Which tile a cell gets, and how much heat it
// needs before it shows, are both hashed from the cell's position.
import { createHeatField } from "../heat";
import { CIRCUIT_COLORS } from "../palette";
import type { EffectFactory } from "../types";

const SHOW = `uniform sampler2D uT; uniform float time, gain, cellPx; uniform vec3 cA, cB;
float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)); }
float bend(vec2 p, vec2 a, vec2 b){ vec2 a2 = mix(a, vec2(.5), .44), b2 = mix(b, vec2(.5), .44); return min(min(seg(p, a, a2), seg(p, a2, b2)), seg(p, b2, b)); }
void main(){
  float heat = texture(uT, vUv).r;
  if (heat < .02) { o = vec4(0.); return; }
  vec2 g = gl_FragCoord.xy / cellPx, c = floor(g), f = fract(g);
  vec2 L = vec2(0., .5), R = vec2(1., .5), T = vec2(.5, 1.), B = vec2(.5, 0.);
  float r = h1(c), d, pad = 0., aa = 1.2 / cellPx;
  if (r < .3) d = min(bend(f, L, T), bend(f, R, B));
  else if (r < .6) d = min(bend(f, L, B), bend(f, R, T));
  else if (r < .8) { d = min(seg(f, L, R), seg(f, T, B)); pad = 1. - smoothstep(.075, .075 + aa, length(f - .5)); }
  else { vec2 p1 = vec2(.5, .74), p2 = vec2(.5, .26); d = min(seg(f, L, R), min(seg(f, T, p1), seg(f, B, p2)));
    pad = 1. - smoothstep(0., aa, abs(min(length(f - p1), length(f - p2)) - .055) - .6 / cellPx); d = max(d, 0.); }
  float line = 1. - smoothstep(.55 / cellPx, .55 / cellPx + aa, d);
  float pulse = pow(max(0., sin((g.x + g.y * .6) * .9 - time * 2.2 + r * 1.5)), 12.);
  float th = .04 + .25 * h1(c + 7.), m = smoothstep(th, th + .45, heat);
  float a = clamp(line * (.28 + .72 * pulse) * m * gain * .7, 0., 1.), av = clamp(pad * m * gain * .7, 0., 1.);
  o = vec4(cA * a * (1. - av) + cB * av, a * (1. - av) + av);
}`;

const HEAT = { cool: 1.5, spread: 0.2, radius: 0.006, amount: 0.4 };
/** Size of one tile, in CSS pixels. */
const CELL = 44;
const GAIN = 1;

export const createCircuit: EffectFactory = (initial) => {
  let context = initial;
  const { gfx } = context;
  const show = gfx.program(SHOW);
  const heat = createHeatField(gfx, HEAT, context.width, context.height);

  return {
    settleSeconds: 4,
    stroke: (from, to) => heat.stroke(from, to),
    step: (dt) => heat.step(dt),
    draw(time) {
      const [traces, pads] = CIRCUIT_COLORS[context.theme];
      gfx.clear();
      gfx.select(show);
      gfx.tex("uT", heat.texture(), 0);
      gfx.f1("time", time);
      gfx.f1("gain", GAIN);
      gfx.f1("cellPx", Math.round(CELL * context.dpr));
      gfx.f3("cA", traces);
      gfx.f3("cB", pads);
      gfx.draw(null);
    },
    configure(next) {
      const resized = next.width !== context.width || next.height !== context.height;
      context = next;
      if (resized) heat.resize(context.width, context.height);
    },
    reset: () => heat.reset(),
    dispose() {
      heat.dispose();
      gfx.deleteProgram(show);
    },
  };
};
