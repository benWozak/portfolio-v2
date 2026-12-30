// A small WebGL2 toolkit for the cursor background: full-screen passes between
// render targets (half-float ones for the simulations). Every pass draws one
// quad with the shared vertex shader below; a pass is a fragment shader plus
// its uniforms.
import type { Point, Rgb } from "./types";

const VERTEX = `#version 300 es
in vec2 aP;
out vec2 vUv, vL, vR, vT, vB;
uniform vec2 texel;
void main() {
  vUv = aP * .5 + .5;
  vL = vUv - vec2(texel.x, 0.);
  vR = vUv + vec2(texel.x, 0.);
  vT = vUv + vec2(0., texel.y);
  vB = vUv - vec2(0., texel.y);
  gl_Position = vec4(aP, 0., 1.);
}`;

/** Prepended to every fragment shader passed to `program`. The output is `o`. */
const FRAGMENT_HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv, vL, vR, vT, vB;
out vec4 o;
`;

// Adds a soft round blob of `color` at `point` to the target.
const SPLAT = `uniform sampler2D uT; uniform float aspect, radius; uniform vec3 color; uniform vec2 point;
void main() {
  vec2 p = vUv - point; p.x *= aspect;
  o = vec4(texture(uT, vUv).xyz + exp(-dot(p, p) / radius) * color, 1.);
}`;

export interface Program {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

/** Anything that can be bound as a sampler. */
export interface Texture {
  tex: WebGLTexture;
}

export interface Target extends Texture {
  fb: WebGLFramebuffer;
  w: number;
  h: number;
}

/** Two targets for passes that read their own previous result. */
export interface Pair {
  read: Target;
  write: Target;
  w: number;
  h: number;
  swap(): void;
}

export interface Gfx {
  gl: WebGL2RenderingContext;
  /**
   * Compile a fragment shader body (without the `#version` header) into a
   * program. `ownVertex` is a complete vertex shader that replaces the shared one.
   */
  program(fragment: string, ownVertex?: string): Program;
  deleteProgram(program: Program): void;
  target(w: number, h: number): Target;
  /** An 8-bit RGBA target with mipmaps, for a finished picture. Fill them with `mipmaps`. */
  picture(w: number, h: number): Target;
  /** An 8-bit single-channel target. */
  mask(w: number, h: number): Target;
  /** Regenerate a picture's mipmaps from what was last drawn into it. */
  mipmaps(picture: Target): void;
  pair(w: number, h: number): Pair;
  free(item: Target | Pair | null): void;
  /** Clear a target or both halves of a pair to zero. */
  wipe(item: Target | Pair): void;
  /** Upload a 2D canvas as an RGBA8 texture. */
  upload(source: TexImageSource, premultiply: boolean): Texture;
  deleteTexture(texture: Texture | null): void;
  /** Make `program` current: the uniform setters and `draw` below apply to it. */
  select(program: Program): void;
  tex(name: string, texture: Texture, unit: number): void;
  f1(name: string, value: number): void;
  f2(name: string, x: number, y: number): void;
  f3(name: string, value: Rgb): void;
  /** Set the `texel` uniform (one cell of `size`) used for the neighbour varyings. */
  texel(size: { w: number; h: number }): void;
  /** Send what is meant for the canvas (`draw(null)` and `clear`) to `target` instead, until set back to null. */
  output(target: Target | null): void;
  /** Draw the current program into `target`, or onto the canvas when null. */
  draw(target: Target | null): void;
  /** Clear the canvas to transparent. */
  clear(): void;
  splat(buffer: Pair, point: Point, color: Rgb, radius: number, aspect: number): void;
  dispose(): void;
}

/** RGBA16F render targets need one of these extensions. */
export function supportsFloatTargets(gl: WebGL2RenderingContext): boolean {
  return Boolean(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
}

/** A simulation grid with `shortSide` cells on the canvas's short side and the canvas's proportions. */
export function simSize(shortSide: number, width: number, height: number): [number, number] {
  const aspect = width / height;
  return aspect >= 1 ? [Math.round(shortSide * aspect), shortSide] : [shortSide, Math.round(shortSide / aspect)];
}

function must<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`WebGL: could not create ${what}`);
  return value;
}

/** The smallest mipmap level a picture has: an eighth of its size. */
const PICTURE_MAX_LEVEL = 3;

const isPair = (item: Target | Pair): item is Pair => "read" in item;

export function createGfx(gl: WebGL2RenderingContext): Gfx {
  const compile = (type: number, source: string): WebGLShader => {
    const shader = must(gl.createShader(type), "shader");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(`WebGL: shader did not compile: ${gl.getShaderInfoLog(shader) ?? ""}`);
    }
    return shader;
  };

  const vertex = compile(gl.VERTEX_SHADER, VERTEX);
  const quad = must(gl.createBuffer(), "buffer");
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.BLEND);

  let current: Program | null = null;
  const location = (name: string) => current?.uniforms[name] ?? null;

  /** Where `draw(null)` and `clear` go. Null is the canvas. */
  let redirect: Target | null = null;

  const program = (fragment: string, ownVertex?: string): Program => {
    const handle = must(gl.createProgram(), "program");
    const shader = compile(gl.FRAGMENT_SHADER, FRAGMENT_HEAD + fragment);
    const vertexShader = ownVertex === undefined ? vertex : compile(gl.VERTEX_SHADER, ownVertex);
    gl.attachShader(handle, vertexShader);
    gl.attachShader(handle, shader);
    gl.bindAttribLocation(handle, 0, "aP");
    gl.linkProgram(handle);
    gl.deleteShader(shader);
    if (vertexShader !== vertex) gl.deleteShader(vertexShader);
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
      throw new Error(`WebGL: program did not link: ${gl.getProgramInfoLog(handle) ?? ""}`);
    }
    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    const count = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number;
    for (let index = 0; index < count; index++) {
      const info = gl.getActiveUniform(handle, index);
      if (info) uniforms[info.name] = gl.getUniformLocation(handle, info.name);
    }
    return { program: handle, uniforms };
  };

  const setSampling = () => {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };

  const bind = (destination: Target | null) => {
    if (destination) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, destination.fb);
      gl.viewport(0, 0, destination.w, destination.h);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    }
  };

  const wipeTarget = (item: Target | null) => {
    bind(item);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  };

  const createTarget = (w: number, h: number, internalFormat: number, format: number, type: number): Target => {
    const tex = must(gl.createTexture(), "texture");
    gl.bindTexture(gl.TEXTURE_2D, tex);
    setSampling();
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);
    const fb = must(gl.createFramebuffer(), "framebuffer");
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const created = { tex, fb, w, h };
    wipeTarget(created);
    return created;
  };

  const target = (w: number, h: number) => createTarget(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT);
  const mask = (w: number, h: number) => createTarget(w, h, gl.R8, gl.RED, gl.UNSIGNED_BYTE);

  const mipmaps = (item: Target) => {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, item.tex);
    gl.generateMipmap(gl.TEXTURE_2D);
  };

  const picture = (w: number, h: number): Target => {
    // createTarget leaves the new texture bound, so these apply to it.
    const created = createTarget(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, PICTURE_MAX_LEVEL);
    return created;
  };

  const pair = (w: number, h: number): Pair => ({
    read: target(w, h),
    write: target(w, h),
    w,
    h,
    swap() {
      const held = this.read;
      this.read = this.write;
      this.write = held;
    },
  });

  const freeTarget = (item: Target) => {
    gl.deleteTexture(item.tex);
    gl.deleteFramebuffer(item.fb);
  };

  const select = (next: Program) => {
    current = next;
    gl.useProgram(next.program);
  };

  const tex = (name: string, texture: Texture, unit: number) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture.tex);
    gl.uniform1i(location(name), unit);
  };

  const f1 = (name: string, value: number) => gl.uniform1f(location(name), value);
  const f2 = (name: string, x: number, y: number) => gl.uniform2f(location(name), x, y);
  const f3 = (name: string, value: Rgb) => gl.uniform3f(location(name), value[0], value[1], value[2]);

  const draw = (destination: Target | null) => {
    bind(destination ?? redirect);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  const splatProgram = program(SPLAT);

  return {
    gl,
    program,
    deleteProgram: (item) => gl.deleteProgram(item.program),
    target,
    picture,
    mask,
    mipmaps,
    pair,
    free(item) {
      if (!item) return;
      if (isPair(item)) {
        freeTarget(item.read);
        freeTarget(item.write);
      } else {
        freeTarget(item);
      }
    },
    wipe(item) {
      if (isPair(item)) {
        wipeTarget(item.read);
        wipeTarget(item.write);
      } else {
        wipeTarget(item);
      }
    },
    upload(source, premultiply) {
      const created = must(gl.createTexture(), "texture");
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, created);
      setSampling();
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      return { tex: created };
    },
    deleteTexture(texture) {
      if (texture) gl.deleteTexture(texture.tex);
    },
    select,
    tex,
    f1,
    f2,
    f3,
    texel: (size) => gl.uniform2f(location("texel"), 1 / size.w, 1 / size.h),
    output(next) {
      redirect = next;
    },
    draw,
    clear: () => wipeTarget(redirect),
    splat(buffer, point, color, radius, aspect) {
      select(splatProgram);
      tex("uT", buffer.read, 0);
      f1("aspect", aspect);
      f1("radius", radius);
      f2("point", point[0], point[1]);
      f3("color", color);
      draw(buffer.write);
      buffer.swap();
    },
    dispose() {
      gl.deleteProgram(splatProgram.program);
      gl.deleteShader(vertex);
      gl.deleteBuffer(quad);
    },
  };
}
