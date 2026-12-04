# Cursor background effects: design

Date: 2026-12-03. Status: awaiting owner review.

## Goal

Add an animated background that reacts to the cursor on every page of the site and always sits behind images and copy. Three effects are built. The owner picks which one is live with a single setting in code.

## Decisions made by the owner

| Question | Decision |
| --- | --- |
| Which effects | Circuit traces, Source reveal, ASCII ink. (Ink in water, Molten fissures and Dithered ink are dropped.) |
| Who chooses the active effect | The owner, in code. One constant in `src/lib/site.ts`. No visitor-facing control, no hidden shortcut. |
| Touch screens | The effect follows the finger while it drags, including while that drag scrolls the page. A tap alone draws nothing, and nothing animates when no finger is down. |
| Scope | Every page. Mounted once in the root layout. |
| Commits | The owner commits at each checkpoint. The tree is left uncommitted, with a list of changed files and a suggested message. |
| Delivery | Three stages, one per effect, with a checkpoint for owner review after each. |

## The three effects

The approved look is `planning/cursor-background/prototype.html` (open it in a browser; the bar at the bottom switches effects and themes). The prototype also contains the dropped effects; only the modes `circuit`, `source` and `ascii` are in scope. Shaders and tuning values are ported from it unchanged unless this document says otherwise.

- **Circuit traces.** A grid of 44 px cells, each holding one of four PCB-style tiles (two bend pairs, a cross with a pad, a line with two vias). Teal traces and orange pads appear where the cursor has just been, with bright pulses travelling along the traces. Driven by the heat field. Tuning: `cool 1.5, spread 0.20, radius 0.0060, amount 0.40`.
- **Source reveal.** A viewport-sized texture of syntax-coloured source code sits "under" the page. The cursor reveals it one character cell at a time, each cell with its own threshold, so characters decode in and out. Driven by the heat field. Tuning: `cool 1.3, spread 0.20, radius 0.0075, amount 0.45`.
- **ASCII ink.** A fluid simulation (ink stirred by the cursor) drawn as a grid of 9×16 px character cells. Denser ink picks a heavier glyph from the ramp `' .:-=+/<>*{}[]#@'`. Tuning: `velDiss 0.25, dyeDiss 0.85, curl 20, force 4200, radius 0.0011, amount 0.16, maxA 0.50, k 1.4, warm 0.32`.

Two things differ from the prototype on purpose:

1. Text drawn into textures (the ASCII glyph atlas and the source-code texture) uses the site's Geist Mono font, so it looks the same on every platform. The prototype used the system monospace font.
2. The prototype's autopilot cursor is not ported. The effect only reacts to real input.

## Architecture

All new code lives in `src/components/background/`.

```
src/lib/site.ts                               + BACKGROUND_EFFECT constant and its type
src/app/layout.tsx                            + <CursorBackground /> as the first child of <Providers>
src/components/background/
  CursorBackground.tsx    client component: gating, canvas element, engine lifecycle
  types.ts                Theme, Point, Effect, EffectContext, EffectFactory
  engine.ts               WebGL context, sizing, input wiring, context loss
  loop.ts                 the sleep/wake scheduler (pure logic, injected clock and rAF)
  pointer.ts              mouse, pen and touch input turned into cursor positions
  gl.ts                   small WebGL2 helpers: programs, render targets, textures, splats
  heat.ts                 heat field (splat, diffuse, decay) shared by circuit and source
  fluid.ts                stable-fluids simulation used by ascii (stage 3)
  fonts.ts                Geist Mono for canvas text (stage 2)
  palette.ts              colours per effect and theme
  effects/circuit.ts      stage 1
  effects/source.ts       stage 2
  effects/sourceText.ts   stage 2: the code lines and the tokenizer that colours them
  effects/ascii.ts        stage 3
src/utils/hooks/usePrefersReducedMotion.ts    the reduced-motion media query as a hook
```

### Configuration

```ts
// src/lib/site.ts
export type BackgroundEffect = "circuit" | "source" | "ascii" | "off";
export const BACKGROUND_EFFECT: BackgroundEffect = "circuit";
```

The union grows by one member per stage, so the type never names an effect that does not exist yet. `"off"` renders nothing and loads no effect code.

### Component

`CursorBackground` is a client component with one optional prop, `effect`, which defaults to `BACKGROUND_EFFECT` and exists so tests can choose the effect. It renders nothing when any of these is true:

- The effect is `"off"`.
- The visitor has `prefers-reduced-motion: reduce`. This is read with a new `usePrefersReducedMotion` hook built on `matchMedia` and `useSyncExternalStore`, so it is safe during hydration and reacts to the setting changing. (`useReducedMotion` from `motion/react` is not used because the global test mock of `motion/react` does not provide it.)
- The engine could not start (see "Failure handling").

Otherwise it renders one element:

```html
<canvas data-cursor-background aria-hidden="true" class="pointer-events-none fixed left-0 top-0 -z-10 h-lvh w-full" />
```

`w-full` on a fixed element is the viewport width without the scrollbar, so cursor positions map exactly onto the canvas. `data-cursor-background` is the handle the tests and the screenshot harness use to find it.

After mount it waits for `requestIdleCallback` (fallback: a 200 ms timeout), then dynamically imports `engine.ts` and the one selected effect module, so the shader code is outside the initial bundle and the two unselected effects are never downloaded. It passes the resolved theme from `next-themes` to the engine and calls `engine.destroy()` on unmount.

### Layering

`html` has no background and `body` has `bg-background`, so the body background propagates to the page canvas. A `position: fixed; z-index: -1` element that is a direct child of `body` therefore paints above the page background and below all content. `Providers` renders no DOM element, so `CursorBackground` placed first inside it is a direct child of `body`. Nothing else in the site has to change its z-index.

What the visitor sees through:

- Page sections have no background of their own, so the effect shows behind all of them.
- Project cards (`bg-secondary-bg`) and the 404 screen are opaque and cover it.
- The scrolled header and the mobile menu are translucent with a blur, so the effect shows through them softly.

### Effect interface

Each effect module exports one factory. The engine owns the loop and the input; an effect owns its render targets, programs and textures.

```ts
export type Theme = "dark" | "light";

export interface EffectContext {
  gl: WebGL2RenderingContext;
  width: number;   // canvas width in device pixels
  height: number;  // canvas height in device pixels
  dpr: number;
  theme: Theme;
  gfx: Gfx;        // the WebGL helpers from gl.ts, bound to the engine's context
}

export interface Effect {
  /** Seconds after the last input until nothing is visible any more. */
  settleSeconds: number;
  /** The cursor's movement since the previous frame, in viewport uv (0..1, y up). */
  stroke(from: Point, to: Point, time: number): void;
  step(dt: number): void;
  draw(time: number): void;
  /** Canvas size or theme changed: rebuild what depends on them. */
  configure(ctx: EffectContext): void;
  /** Clear all simulation state. */
  reset(): void;
  dispose(): void;
}

export type EffectFactory = (ctx: EffectContext) => Effect;
```

### Engine

`createEngine(canvas, factory, theme)` returns `{ setTheme, destroy }` or `null` when WebGL is unavailable.

- **Context.** `webgl2` with `alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false`. Requires `EXT_color_buffer_float` or `EXT_color_buffer_half_float` (render targets are `RGBA16F`).
- **Sizing.** The canvas covers the viewport: full width, and `100lvh` tall. Using the large viewport height means a phone's URL bar sliding in and out does not resize it. A `ResizeObserver` on the canvas, debounced by 150 ms, sets the backing size to client size × `min(devicePixelRatio, 2)` and calls `effect.configure`. Simulation state is lost on resize, which is acceptable.
- **Frame loop with sleep.** The loop runs only while there is something to show. Any input wakes it. When `effect.settleSeconds` pass with no input it calls `effect.reset()`, clears the canvas once and stops requesting frames. `dt` is clamped to 33 ms. A hidden tab (`visibilitychange`) stops the loop; it wakes on the next input. `settleSeconds` is 4 for circuit and source and 8 for ascii.
- **Context loss.** `webglcontextlost` is cancelled and stops the loop. `webglcontextrestored` rebuilds the effect from scratch.

### Pointer input

`pointer.ts` turns raw events into cursor positions in viewport uv (x right, y up, both 0..1 over the canvas's client size). Once per frame the engine hands the effect one segment: from where the cursor was at the previous frame to where it is now. This is how the prototype works, and it keeps the effect's strength independent of how often the browser delivers input events.

- **Mouse and pen.** A passive `pointermove` listener on `window`, ignoring `pointerType === "touch"`.
- **Touch.** Passive `touchstart`, `touchmove`, `touchend` and `touchcancel` listeners on `window`, following the first touch only. Touch events are used because pointer events are cancelled as soon as the browser starts scrolling, and the effect should keep following the finger during a scroll.
- **No streaks.** A new stroke starts with no segment: after `touchstart`, after the mouse leaves the document, and after the loop wakes from sleep. The first position only records where the cursor is.
- Listeners never call `preventDefault` and never block scrolling.

How many splats a segment becomes is the effect's business, using the prototype's rules (heat: up to 6 per segment; fluid: up to 8, with force proportional to the movement).

### Colours and themes

`palette.ts` holds the prototype's tuned values for each effect in dark and light. They are constants rather than read from the CSS tokens, because the light theme deliberately uses a darker teal and ink than the tokens to stay legible at low opacity. Each constant has a comment naming the token it derives from.

A theme change calls `engine.setTheme`, which calls `effect.configure`. Circuit and ASCII only swap uniforms. Source reveal redraws its code texture in the new colours.

### Fonts

`fonts.ts` reads the `--font-geist-mono` custom property from `body` and builds the stack `<Geist Mono>, ui-monospace, Menlo, Consolas, monospace`. An effect that draws text builds its texture immediately with that stack, then asks `document.fonts.load` for Geist Mono and redraws the texture once when it resolves. The explicit load is needed because nothing else on the page may have used the mono font yet, and a canvas only uses a web font that has finished loading.

### Source reveal content

The code shown is a curated list of lines in `effects/sourceText.ts`: the same Hero and Home snippets as the prototype. It is not read from the real files, so it does not change when those components change. A small tokenizer splits each line into keyword, string and plain tokens for colouring. Text is laid out in 54-character columns, repeated across the viewport, as in the prototype.

## Failure handling

| Situation | Behaviour |
| --- | --- |
| No WebGL2, or no float render targets | `createEngine` returns `null`; the component removes the canvas. The page looks as it does today. |
| Shader fails to compile or link | Same as above, plus a `console.warn` in development only. |
| Context lost | Loop stops; effect is rebuilt when the context is restored. |
| Reduced motion | Component renders nothing and loads nothing. |
| Dynamic import fails | Caught; the component removes the canvas. |

The effect is decoration. No failure may throw into React or show an error to the visitor.

## Performance budget

- No effect code in the initial bundle; one lazy chunk for the engine plus the selected effect.
- Zero frames requested while idle. The loop is asleep until the first input and again `settleSeconds` after the last one.
- Backing resolution capped at 2× device pixels. Simulation grids are fixed by short side, independent of screen size: heat 256, fluid velocity 128, fluid dye 512.
- ASCII ink is the most expensive effect: about 30 full-grid passes per frame, 20 of them on the 128 grid. It gets a real-phone check at its checkpoint; the fallback if it is too heavy on phones is to lower the dye grid to 384 and the pressure iterations to 12 on coarse-pointer devices.

## Accessibility

- The canvas is `aria-hidden` and `pointer-events: none`. It cannot take focus or intercept clicks.
- Reduced motion disables it entirely.
- Peak opacity stays at the prototype's values, which were tuned for body-copy legibility in both themes. Source reveal draws real letterforms behind real copy, so it is the effect most likely to compete with text; that is a point to judge at its checkpoint.

## Testing

jsdom has no WebGL, so tests cover the logic around the GPU code, and the pixels are checked in a real browser.

Unit tests (Vitest, in `src/__tests__/components/background/`, mirrored by path):

- `loop.test.ts`: wakes on input, sleeps after `settleSeconds`, calls the sleep callback exactly once, can be stopped and restarted, clamps `dt`.
- `pointer.test.ts`: uv conversion, the first position gives no segment, mouse leave and `touchstart` break the stroke, touch pointer events are ignored, only the first touch is followed, listeners are passive and removed on dispose.
- `heat.test.ts`: how a segment is split into splats (ignored when tiny, scaled by distance, capped at six).
- `engine.test.ts` (fake WebGL context): returns `null` when `getContext` returns `null`, when the float extension is missing, or when the effect throws; otherwise forwards theme changes and disposes the effect on destroy.
- `CursorBackground.test.tsx` (engine module mocked): renders nothing for `"off"` and for reduced motion; renders an `aria-hidden` canvas otherwise; removes it when the engine returns `null`; forwards theme changes; destroys the engine on unmount.
- `usePrefersReducedMotion.test.ts` (in `src/__tests__/utils/hooks/`): reflects the media query.
- `effects/sourceText.test.ts` (stage 2): tokenizer classifies keywords, strings and punctuation and preserves the line's text.
- `fluid.test.ts` (stage 3): how a segment is split into ink splats.

Browser check at every stage: `planning/cursor-background/shoot.mjs` drives headless Chrome with a real-time cursor path against `npm run dev` and saves screenshots, for dark and light. The screenshots are compared by eye with the prototype. This verifies stills, not motion; motion and touch are verified by the owner at the checkpoint.

Gate at every checkpoint: `npm run lint`, `rm -rf .next && npx tsc --noEmit`, `npm run test:run`, `npm run build`.

## Verification already done

The code in the three plans was extracted into a throwaway copy of the repo (outside the working tree) on 2026-12-03 and run there: type-check and lint were clean, all 503 tests passed (58 of them new), the production build succeeded, and the screenshot harness showed all three effects rendering behind the page content in both themes and fading out after the cursor stopped. One type error and two lint errors found this way were fixed in the plans. Motion, touch and real-phone performance have not been checked by anyone yet.

## Stages and checkpoints

| Stage | Builds | Checkpoint: the owner reviews |
| --- | --- | --- |
| 1. Foundation + Circuit traces | Config constant, reduced-motion hook, component, engine, loop, pointer (mouse and touch), GL helpers, heat field, palette, circuit effect, layout mount | Circuit traces on desktop in both themes and on a phone; layering on every page; that an idle page uses no GPU |
| 2. Source reveal | Font loading, code text and tokenizer, source effect | Source reveal in both themes; legibility of copy with code behind it |
| 3. ASCII ink | Fluid simulation, glyph atlas, ascii effect, CLAUDE.md convention note | ASCII ink in both themes; phone performance; which effect ships as the default |

At each checkpoint `BACKGROUND_EFFECT` is set to the effect just built, the gate is green, and work stops until the owner has reviewed and committed.

## Out of scope

- A visitor-facing switcher, URL parameter or keyboard shortcut.
- An ambient or idle animation.
- An intensity setting. The prototype's slider is not ported; tuning values are constants in each effect.
- Reading the source-reveal text from the real component files.
- Making the pattern scroll with the page. As in the prototype, the effect is fixed to the viewport.

## Risks

- **Touch during scroll.** Browsers deliver `touchmove` less often while a native scroll is in progress, so the trail may be sparser on a phone than with a mouse. Stage 1 verifies this on a real device; the mitigation is a higher per-segment splat limit for touch.
- **Source reveal behind copy.** Mentioned above; the mitigation is a lower gain for that effect.
- **ASCII ink on low-end phones.** Mentioned above; the mitigation is smaller grids on coarse-pointer devices.
