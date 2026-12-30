# Cursor background quiet zones: design

Date: 2026-12-29. Status: approved by the owner and built the same day. The build differs from the text below in the ways listed under Implementation notes; the first note replaces how text is measured and how scrolling is handled.

## Goal

The cursor background draws straight behind the page's copy, because the sections have no backgrounds of their own. With Source reveal that means letterforms behind letterforms, which the original design flagged as its main legibility risk. This change makes the effect blur and dim where it passes behind text, and leaves it at full strength everywhere else.

## Decisions made by the owner

| Question | Decision |
| --- | --- |
| Shape of the quiet zone | Per line of text. A zone follows each rendered line, ragged right edge included. Soft panels per content block and zones per element box were mocked and rejected. |
| Strength | Blur 4 px, dim 40%, feather 0.75× of the prototype's 14 px base (a 10.5 px soft edge). Tuned by the owner in the prototype. |
| Where it is built | In the engine, as one pass after the effect, so all three effects get it and none of them is edited. Masking inside each effect's own shader was rejected: three implementations, and not a true blur. |
| Which text | All of it, found automatically. No opt-in attributes on headings or paragraphs. |
| Text that has not faded in yet | No zone until the browser reports the text as visible. On or off, with no gradual ramp. |
| Design doc commit | Left uncommitted for the owner. How the implementation's commits are handled is asked before the plan is written, as `CLAUDE.md` requires. |

## The approved look

`planning/cursor-background/quiet-zones-prototype.html` (open it in a browser). It is a cut-down copy of the home page with Source reveal behind it and a bar at the bottom. The approved state is its default: mode C, blur 4 px, dim 40%, feather 0.75×. "Fill screen" reveals the code everywhere so the zones can be seen without moving the cursor; "Show zones" tints them.

The prototype settles the look only. It paints its mask with a 2D canvas on every scroll and measures text once; the site does neither (see below). Its blur-and-dim shader (`COMPOSE`) is ported unchanged.

## Architecture

```
src/components/background/
  gl.ts          + output redirect, an 8-bit mipmapped target
  engine.ts      + wiring: begin/end round effect.draw, resize, rebuild
  quiet/
    index.ts     createQuietZones: the one object the engine talks to; the tuned constants
    zones.ts     DOM text -> line rectangles (no WebGL)
    mask.ts      rectangles + scroll position -> feathered mask texture
    compose.ts   offscreen picture + mask -> canvas
src/components/layout/Header.tsx   data-quiet-fixed on the header element
```

### What the engine sees

```ts
export interface QuietZones {
  /** Before effect.draw. Re-measures if due, updates the mask, and redirects output when a zone is on screen. */
  begin(): void;
  /** After effect.draw. Blurs and dims the offscreen picture onto the canvas. Does nothing if begin did not redirect. */
  end(): void;
  /** The canvas size changed. */
  resize(context: EffectContext): void;
  dispose(): void;
}
```

The engine's frame becomes `stroke`, `step`, `quiet.begin()`, `effect.draw()`, `quiet.end()`. Quiet zones are created in the engine's `build()` beside the effect, so they are rebuilt with it after a context loss. If creating them throws, the engine keeps `quiet` as `null` and runs as it does today.

### Output redirect (`gl.ts`)

`Gfx` gains `output(target | null)`. While a target is set, `draw(null)` and `clear()` go to it instead of the canvas. Both already bind the canvas in exactly one place each, so the effects, which call `gfx.clear()` then `gfx.draw(null)`, need no changes. The redirect is set in `begin` and cleared in `end`, so the engine's own clears (sleep, resize, theme change) still reach the canvas.

`Gfx` also gains a helper for an 8-bit RGBA target with mipmaps, the size of the canvas. The existing `target()` makes half-float targets without mipmaps, which is right for simulations and wasteful here.

### Finding the text (`zones.ts`)

`measureZones(root, host)` walks the text nodes under `document.body` and returns one rectangle per rendered line fragment, using `Range.getClientRects()`.

- A text node that is only whitespace is skipped.
- A node whose parent fails `checkVisibility({ opacityProperty: true, visibilityProperty: true })` is skipped. This is what keeps zones off sections that `AnimatedSection` has not faded in yet. Where `checkVisibility` is missing (Safari before 17.4), all text counts as visible.
- A rectangle under 2 px in either direction is dropped (screen-reader-only text).
- Text under an element with `data-quiet-fixed` is flagged `fixed` and kept in viewport coordinates. All other rectangles are stored in page coordinates (viewport position plus the scroll offset at the time of measuring).

`host` supplies the line rectangles, the visibility check and the scroll offset. In the browser it is the real DOM; tests inject fakes, because jsdom has no layout.

A measurement is reused for 250 ms. `begin` re-measures when the last one is older than that, and `resize` discards it. Because the loop only runs while a trail is alive, this means: once on the first frame after waking, then four times a second, and never while idle. Route changes, font swaps, the entrance animation's 20 px slide and sections fading in are all picked up within a quarter of a second without their own invalidation logic. If a measurement throws, the previous rectangles stay in use.

### The mask (`mask.ts`)

A single-channel target at half the canvas's CSS resolution. Each rectangle is drawn as one instanced quad, and the quad's fragment shader evaluates a Gaussian-blurred rectangle in closed form (a product of two `erf` differences), so the feather needs no separate blur pass and does not shimmer as rectangles cross pixel boundaries during a scroll. Overlapping quads combine as `a + b(1 - a)`, by blending.

This reproduces what the prototype's canvas shadows do:

| Constant | Value (CSS px) | Meaning |
| --- | --- | --- |
| `FEATHER` | 10.5 | The prototype's 14 px base at the owner's 0.75×. The Gaussian's sigma is half of it. |
| `PAD` | 3 + `FEATHER` / 2 = 8.25 | Each rectangle grows by this before it is feathered, so the mask is near 1 across the glyphs themselves. |

Scrolling rectangles are offset by the current `window.scrollX` / `scrollY` in the vertex shader; `fixed` ones are not. The rectangle buffer is uploaded only after a measurement. The mask is redrawn only when the rectangles, the scroll offset or the size changed. `mask.ts` uses its own vertex array object, so the helper's vertex state is untouched.

While drawing, the mask also reports whether any padded rectangle touches the viewport. If none does, `begin` does not redirect and the effect draws straight to the canvas.

### The final pass (`compose.ts`)

After `effect.draw`, `end` generates the offscreen picture's mipmaps (levels 0 to 3 only) and draws one full-screen pass to the canvas. For mask value `k` (smoothstepped):

- Blur: 20 taps on a golden-angle disc of radius `BLUR × k` CSS px, each read from the mip level that matches the radius. Below a radius of 0.3 px it is a single read.
- Dim: the result is multiplied by `1 - DIM × k`.

`BLUR = 4`, `DIM = 0.4`. Colour is premultiplied throughout, as it is in the effects.

## Failure handling

| Situation | Behaviour |
| --- | --- |
| Quiet zones cannot be created (target or shader) | The effect runs without them, exactly as today. `console.warn` in development only. |
| A measurement throws | The previous rectangles stay in use. |
| `checkVisibility` is missing | All text counts as visible, so sections not yet faded in get zones early. |
| Context lost, then restored | Rebuilt with the effect in `build()`. |
| Resize | Targets reallocated in the engine's existing debounced handler; the measurement is discarded. |
| Loop asleep, tab hidden, reduced motion, effect `off` | No quiet-zone work. |

The effect is decoration. No failure may throw into React or show an error to the visitor.

## Performance budget

- Nothing is added while idle: no observers, no timers, no frames.
- While a trail is alive and text is on screen: one mipmap generation (three levels) and one full-screen pass per frame, with 20 texture reads inside zones and two outside them.
- A mask redraw (one instanced draw at half resolution) only on scroll or after a measurement.
- A measurement at most four times a second. It reads layout but never writes it. The whole page is measured; limiting it to text near the viewport is left out until a long project page shows it is needed.
- About 27 MB of GPU memory for the offscreen picture at 2880 × 1800 with its mip chain.

## Testing

Unit tests (Vitest, `src/__tests__/components/background/`, mirrored by path):

- `quiet/zones.test.ts` (fake host): whitespace-only nodes and invisible text are skipped; text under `data-quiet-fixed` is flagged and left in viewport coordinates; other rectangles are converted to page coordinates; tiny rectangles are dropped; a missing `checkVisibility` counts as visible.
- `quiet/mask.test.ts`: how rectangles are packed for the instanced draw (padding, the fixed flag); when a redraw is needed; whether any rectangle touches the viewport for a given scroll offset.
- `quiet/index.test.ts` (fake WebGL context, fake clock): measures on the first `begin` and again only after 250 ms; `resize` forces a new measurement; a throwing measurement keeps the old rectangles; no redirect when no zone is on screen.
- `gl.test.ts`: while `output` is set, `draw(null)` and `clear()` bind the target; after it is cleared they bind the canvas.
- `engine.test.ts`: `begin` and `end` bracket `effect.draw`; the engine still starts and draws when quiet zones throw on creation; quiet zones are rebuilt after a context restore and disposed on destroy.

Browser check: `planning/cursor-background/shoot.mjs` against `npm run dev`, dark and light, compared by eye with the prototype at its defaults. The harness gains an optional scroll step, so one run can show that zones follow the page while the header's zone stays put, and that a section below the fold has no zones before it fades in.

Gate: `npm run lint`, `rm -rf .next && npx tsc --noEmit`, `npm run test:run`, `npm run build`.

## Delivery

One stage, one checkpoint. At the checkpoint the gate is green, `BACKGROUND_EFFECT` is unchanged, and the owner reviews:

- Source reveal on desktop in both themes, on the home page, a project page and the contact page.
- The other two effects, by switching `BACKGROUND_EFFECT`.
- Safari.
- A real phone: the look, and whether scrolling with a finger down stays smooth.

`CLAUDE.md`'s cursor background paragraph gets a sentence on quiet zones and on `data-quiet-fixed`.

## Out of scope

- A visitor-facing or per-effect strength setting. The three constants apply to every effect.
- A zone that ramps in with a section's opacity.
- Zones for anything other than text. Images and filled buttons already cover the effect.
- Measuring only the text near the viewport.

## Risks

- **Phones.** A phone screen is mostly text, so the final pass runs with its full 20 reads over much of the screen, and nobody has measured the cursor background on a real phone yet. Mitigation if it is too heavy: 10 taps on coarse-pointer devices.
- **Fast scrolling with a live trail.** The mask uses the scroll position the main thread sees, which can trail the compositor by a frame. On a flick the zones may sit a few pixels behind the text for that frame. The feather hides small offsets; there is no mitigation planned for large ones.
- **Long project pages.** Measuring every line four times a second may cost more than expected. Mitigation: skip subtrees more than a viewport away.
- **The `erf` approximation.** The mask is computed, not painted as in the prototype, so its falloff may differ slightly. It is compared with the prototype's screenshots at the browser check and `PAD` is adjusted if the glyphs are not fully covered.

## Implementation notes

Added 2026-12-29, where the build differs from the text above.

- **Measured on every scroll frame (owner's decision after review).** The design stored zones in page coordinates, re-measured only every 250 ms and moved them with a scroll offset in the mask's shader. That left the project page's `sticky` sidebar wrong: while stuck, its zones scrolled away with the page and snapped back at the next measurement. Measuring turned out to cost about 0.2 ms a pass on the production build (home, a project page, the project list and contact, in headless Chrome on the owner's Mac), so the build now measures on every frame in which the scroll position has changed, and every 250 ms otherwise. Zones are plain viewport rectangles. The scroll offset in the mask, the `fixed` flag on a zone and the `data-quiet-fixed` attribute on the header are all gone: fixed, sticky and scrolling text are handled the same way. The mask redraws once per measurement. A phone pays the measurement on every frame of a finger scroll; that has not been timed on a real phone.
- **Clipped text.** The 2 px rule does not catch screen-reader-only text: a `Range` reports it at its full laid-out width, not its 1 px box. `measureZones` therefore also drops a line whose middle lies outside its parent element's box, which covers the lines past a line clamp too. `ZoneHost` has a `box` method for this. The 2 px rule stays.
- **Browser zoom.** On a 1x display zoom changes the pixel ratio and the CSS size together and leaves the canvas's backing size as it was, so the engine saw no resize and the zones would have been misplaced. `applySize` now also reports a changed pixel ratio, which makes the effect reconfigure on zoom as well.
- **A failed resize.** If the targets cannot be reallocated, the engine drops the quiet zones and carries on without them, as it does when they cannot be created.
- **`gl.ts`.** Besides `output` and the mipmapped `picture` target, it gained `mask` (the single-channel target), `mipmaps`, and an optional vertex shader for `program`.
- **Mask accuracy.** For the same rectangles the computed mask is within 2/255 of the prototype's canvas shadows, so `PAD` is unchanged.
- **Buttons.** The prototype gave its two buttons a zone the shape of their box. The site follows the "per line" decision, so an outlined button is quiet behind its label only.
