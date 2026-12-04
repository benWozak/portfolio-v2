# Cursor Background, Stage 1: Foundation + Circuit Traces Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mount a cursor-driven WebGL background behind every page and ship the first effect, Circuit traces.

**Architecture:** A client component in the root layout renders one fixed canvas behind the page and lazy-loads an engine plus the one selected effect. The engine owns the WebGL2 context, a frame loop that sleeps when there is no input, and pointer tracking; an effect owns its shaders and render targets behind a small `Effect` interface. Circuit traces is a procedural shader driven by a shared heat field.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind 3.4, WebGL2 (no library), next-themes, Vitest 5 + Testing Library (jsdom).

**Read first:** `planning/cursor-background/design.md` (the approved design) and `planning/cursor-background/prototype.html` (the approved look; mode `circuit`). `CLAUDE.md` at the repo root.

## Rules for this plan

- **No git commands that record work.** The owner commits at the checkpoint. Never run `git add`, `git commit` or `git stash`. There are no commit steps in this plan on purpose.
- **Stop at the checkpoint** (Task 12). Do not start Stage 2.
- If `npm run dev` or `npm run build` stops with a Next.js security-upgrade notice, run the same command again; it continues on the second try. Do not run the upgrade it suggests. Mention the notice in the hand-off.
- Source files use double quotes and semicolons. Test files use single quotes and no semicolons (match the existing files in each folder).
- Tests live in `src/__tests__/`, mirrored by path.
- Shader source and tuning numbers are ported from the prototype. Do not "improve" them.

## File map

| File | Responsibility |
| --- | --- |
| `src/lib/site.ts` (modify) | `BACKGROUND_EFFECT` constant and `BackgroundEffect` type |
| `src/utils/hooks/usePrefersReducedMotion.ts` (create) | reduced-motion media query as a hook |
| `src/utils/hooks/index.ts` (modify) | export the hook |
| `src/components/background/types.ts` (create) | `Theme`, `Point`, `Rgb`, `Effect`, `EffectContext`, `EffectFactory` |
| `src/components/background/loop.ts` (create) | sleep/wake frame scheduler, no DOM or GL |
| `src/components/background/pointer.ts` (create) | input events to cursor positions; per-frame segments |
| `src/components/background/gl.ts` (create) | WebGL2 helpers |
| `src/components/background/palette.ts` (create) | colours per effect and theme |
| `src/components/background/heat.ts` (create) | heat field |
| `src/components/background/effects/circuit.ts` (create) | Circuit traces effect |
| `src/components/background/engine.ts` (create) | context, sizing, wiring, context loss |
| `src/components/background/CursorBackground.tsx` (create) | gating, canvas element, engine lifecycle |
| `src/app/layout.tsx` (modify) | mount `<CursorBackground />` |

---

### Task 1: Configuration constant and shared types

**Files:**
- Modify: `src/lib/site.ts` (append)
- Create: `src/components/background/types.ts`

- [ ] **Step 1: Append the setting to `src/lib/site.ts`**

Add at the end of the file:

```ts

// The cursor-driven background behind every page (src/components/background/).
// Change the value to switch effects; "off" renders nothing and loads no effect code.
export type BackgroundEffect = "circuit" | "off";
export const BACKGROUND_EFFECT: BackgroundEffect = "circuit";
```

- [ ] **Step 2: Create `src/components/background/types.ts`**

```ts
// Shared types for the cursor background. The engine owns the WebGL context,
// the frame loop and the input; an effect owns its programs, render targets
// and textures, and talks to the engine only through `Effect`.
import type { Gfx } from "./gl";

export type Theme = "dark" | "light";

/** A position in viewport uv: x to the right, y up, both 0..1. */
export type Point = readonly [number, number];

/** Linear-ish RGB, each channel 0..1, as passed to a vec3 uniform. */
export type Rgb = readonly [number, number, number];

export interface EffectContext {
  /** WebGL helpers bound to the engine's context. The same object for the effect's whole life. */
  gfx: Gfx;
  /** Canvas backing size in device pixels. */
  width: number;
  height: number;
  /** Device pixels per CSS pixel, capped by the engine. */
  dpr: number;
  theme: Theme;
}

export interface Effect {
  /** Seconds after the last input until nothing is visible any more. The engine sleeps then. */
  readonly settleSeconds: number;
  /** The cursor's movement since the previous frame. `time` is in seconds. */
  stroke(from: Point, to: Point, time: number): void;
  /** Advance the simulation by `dt` seconds. */
  step(dt: number): void;
  /** Draw to the canvas. `time` is in seconds. */
  draw(time: number): void;
  /** The canvas size or the theme changed. */
  configure(context: EffectContext): void;
  /** Clear all simulation state. */
  reset(): void;
  dispose(): void;
}

export type EffectFactory = (context: EffectContext) => Effect;
```

`./gl` does not exist yet; Task 5 creates it. Do not run `tsc` until then.

---

### Task 2: `usePrefersReducedMotion` hook

**Files:**
- Create: `src/utils/hooks/usePrefersReducedMotion.ts`
- Modify: `src/utils/hooks/index.ts`
- Test: `src/__tests__/utils/hooks/usePrefersReducedMotion.test.ts`

Why not `useReducedMotion` from `motion/react`: `src/__tests__/setup.ts` replaces `motion/react` with a mock that does not provide it.

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/utils/hooks/usePrefersReducedMotion.test.ts`:

```ts
import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { usePrefersReducedMotion } from '@/utils/hooks'

function setReducedMotion(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  })
}

describe('usePrefersReducedMotion', () => {
  afterEach(() => setReducedMotion(false))

  it('is false when the visitor has no motion preference', () => {
    setReducedMotion(false)
    const { result } = renderHook(() => usePrefersReducedMotion())
    expect(result.current).toBe(false)
  })

  it('is true when the visitor asks for reduced motion', () => {
    setReducedMotion(true)
    const { result } = renderHook(() => usePrefersReducedMotion())
    expect(result.current).toBe(true)
  })

  it('asks the reduced-motion media query', () => {
    setReducedMotion(false)
    renderHook(() => usePrefersReducedMotion())
    expect(window.matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/__tests__/utils/hooks/usePrefersReducedMotion.test.ts`
Expected: FAIL. `usePrefersReducedMotion` is not exported from `@/utils/hooks`.

- [ ] **Step 3: Create `src/utils/hooks/usePrefersReducedMotion.ts`**

```ts
import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/**
 * True when the visitor asks for reduced motion. False on the server and
 * during hydration, then the real value, so it never causes a hydration
 * mismatch. Updates when the setting changes.
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false
  );
}
```

- [ ] **Step 4: Export it from `src/utils/hooks/index.ts`**

Add this line at the end of the file:

```ts
export { usePrefersReducedMotion } from "./usePrefersReducedMotion";
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run src/__tests__/utils/hooks/usePrefersReducedMotion.test.ts`
Expected: PASS, 3 tests.

---

### Task 3: Frame loop that sleeps

**Files:**
- Create: `src/components/background/loop.ts`
- Test: `src/__tests__/components/background/loop.test.ts`

The loop requests animation frames only between an input and `settleSeconds` after the last input. The clock and `requestAnimationFrame` are injected so the tests are deterministic.

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/components/background/loop.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest'
import { createLoop, type LoopHost } from '@/components/background/loop'

function fakeHost() {
  let now = 0
  let queued: (() => void) | null = null
  let scheduled = 0
  const host: LoopHost = {
    now: () => now,
    raf: (callback) => {
      queued = callback
      scheduled += 1
      return scheduled
    },
    caf: () => {
      queued = null
    },
  }
  return {
    host,
    /** Move the clock forward and run the queued frame, if any. */
    advance(ms: number) {
      now += ms
      const callback = queued
      queued = null
      callback?.()
    },
    get pending() {
      return queued !== null
    },
    get scheduled() {
      return scheduled
    },
  }
}

function setup(settleSeconds = 1) {
  const clock = fakeHost()
  const frame = vi.fn()
  const sleep = vi.fn()
  const loop = createLoop({ settleSeconds, frame, sleep, host: clock.host })
  return { clock, frame, sleep, loop }
}

describe('createLoop', () => {
  it('requests no frames until there is input', () => {
    const { clock, loop } = setup()
    expect(loop.running).toBe(false)
    expect(clock.pending).toBe(false)
  })

  it('runs frames after input, passing dt and time in seconds', () => {
    const { clock, frame, loop } = setup()
    loop.poke()
    expect(loop.running).toBe(true)
    clock.advance(16)
    expect(frame).toHaveBeenCalledTimes(1)
    expect(frame.mock.calls[0][0]).toBeCloseTo(0.016)
    expect(frame.mock.calls[0][1]).toBeCloseTo(0.016)
    expect(clock.pending).toBe(true)
  })

  it('clamps dt to 33 ms', () => {
    const { clock, frame, loop } = setup()
    loop.poke()
    clock.advance(500)
    expect(frame.mock.calls[0][0]).toBeCloseTo(0.033)
  })

  it('goes to sleep once, settleSeconds after the last input', () => {
    const { clock, frame, sleep, loop } = setup(1)
    loop.poke()
    clock.advance(500)
    clock.advance(500)
    expect(frame).toHaveBeenCalledTimes(1)
    expect(sleep).toHaveBeenCalledTimes(1)
    expect(loop.running).toBe(false)
    expect(clock.pending).toBe(false)
    clock.advance(1000)
    expect(sleep).toHaveBeenCalledTimes(1)
  })

  it('extends the deadline on new input without scheduling twice', () => {
    const { clock, frame, sleep, loop } = setup(1)
    loop.poke()
    clock.advance(600)
    loop.poke()
    expect(clock.scheduled).toBe(2)
    clock.advance(600)
    expect(frame).toHaveBeenCalledTimes(2)
    expect(sleep).not.toHaveBeenCalled()
  })

  it('wakes again after sleeping, with a small first dt', () => {
    const { clock, frame, loop } = setup(1)
    loop.poke()
    clock.advance(1000)
    expect(loop.running).toBe(false)
    clock.advance(5000)
    loop.poke()
    clock.advance(16)
    expect(frame).toHaveBeenCalledTimes(1)
    expect(frame.mock.calls[0][0]).toBeCloseTo(0.016)
  })

  it('stop cancels the pending frame without calling sleep', () => {
    const { clock, frame, sleep, loop } = setup()
    loop.poke()
    loop.stop()
    expect(loop.running).toBe(false)
    expect(clock.pending).toBe(false)
    clock.advance(16)
    expect(frame).not.toHaveBeenCalled()
    expect(sleep).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/__tests__/components/background/loop.test.ts`
Expected: FAIL. Cannot resolve `@/components/background/loop`.

- [ ] **Step 3: Create `src/components/background/loop.ts`**

```ts
// The frame scheduler for the cursor background. It asks for animation frames
// only while there is something to show: from an input until `settleSeconds`
// after the last one. An idle page costs nothing.

export interface LoopHost {
  /** Milliseconds, monotonic. */
  now(): number;
  raf(callback: () => void): number;
  caf(id: number): void;
}

export interface LoopOptions {
  /** Seconds without input after which the loop goes to sleep. */
  settleSeconds: number;
  /** One frame. `dt` and `time` are in seconds; `dt` is at most 0.033. */
  frame(dt: number, time: number): void;
  /** Called once each time the loop goes to sleep on its own. */
  sleep(): void;
  /** Injected in tests. Defaults to performance.now and requestAnimationFrame. */
  host?: LoopHost;
}

export interface Loop {
  /** Input arrived: wake up, or stay awake longer. */
  poke(): void;
  /** Stop requesting frames now. Does not call `sleep`. `poke` starts it again. */
  stop(): void;
  readonly running: boolean;
}

const MAX_DT = 0.033;

const browserHost: LoopHost = {
  now: () => performance.now(),
  raf: (callback) => requestAnimationFrame(() => callback()),
  caf: (id) => cancelAnimationFrame(id),
};

export function createLoop(options: LoopOptions): Loop {
  const host = options.host ?? browserHost;
  let frameId: number | null = null;
  let lastFrame = 0;
  let lastInput = 0;

  const tick = () => {
    const now = host.now();
    if ((now - lastInput) / 1000 >= options.settleSeconds) {
      frameId = null;
      options.sleep();
      return;
    }
    const dt = Math.min(MAX_DT, (now - lastFrame) / 1000);
    lastFrame = now;
    options.frame(dt, now / 1000);
    frameId = host.raf(tick);
  };

  return {
    poke() {
      lastInput = host.now();
      if (frameId === null) {
        lastFrame = lastInput;
        frameId = host.raf(tick);
      }
    },
    stop() {
      if (frameId !== null) {
        host.caf(frameId);
        frameId = null;
      }
    },
    get running() {
      return frameId !== null;
    },
  };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/__tests__/components/background/loop.test.ts`
Expected: PASS, 7 tests.

---

### Task 4: Pointer tracking

**Files:**
- Create: `src/components/background/pointer.ts`
- Test: `src/__tests__/components/background/pointer.test.ts`

Two units. `trackPointer` turns mouse, pen and touch events into positions in viewport uv. `createCursor` remembers where the cursor was at the previous frame so the engine can ask once per frame for the segment travelled.

Touch uses touch events, not pointer events: the browser cancels pointer events as soon as a drag starts scrolling the page, and the effect must keep following the finger.

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/components/background/pointer.test.ts`:

```ts
import { describe, it, expect, vi, afterEach } from 'vitest'
import { createCursor, trackPointer } from '@/components/background/pointer'

function fire(target: EventTarget, type: string, props: Record<string, unknown> = {}) {
  target.dispatchEvent(Object.assign(new Event(type), props))
}

const touch = (identifier: number, clientX: number, clientY: number) => ({ identifier, clientX, clientY })

function setup(size = { width: 200, height: 100 }) {
  const onMove = vi.fn()
  const onBreak = vi.fn()
  const tracker = trackPointer({ size: () => size, onMove, onBreak })
  return { onMove, onBreak, tracker }
}

describe('trackPointer', () => {
  let dispose: (() => void) | undefined

  afterEach(() => {
    dispose?.()
    dispose = undefined
    vi.restoreAllMocks()
  })

  it('reports mouse positions in viewport uv with y pointing up', () => {
    const { onMove, tracker } = setup()
    dispose = tracker.dispose
    fire(window, 'pointermove', { pointerType: 'mouse', clientX: 50, clientY: 25 })
    expect(onMove).toHaveBeenCalledWith([0.25, 0.75])
  })

  it('ignores pointer events that come from touch', () => {
    const { onMove, tracker } = setup()
    dispose = tracker.dispose
    fire(window, 'pointermove', { pointerType: 'touch', clientX: 50, clientY: 25 })
    expect(onMove).not.toHaveBeenCalled()
  })

  it('starts a touch with a break, then follows that finger only', () => {
    const { onMove, onBreak, tracker } = setup()
    dispose = tracker.dispose
    fire(window, 'touchstart', { changedTouches: [touch(1, 20, 10)] })
    expect(onBreak).toHaveBeenCalledTimes(1)
    expect(onMove).toHaveBeenLastCalledWith([0.1, 0.9])

    fire(window, 'touchstart', { changedTouches: [touch(2, 180, 90)] })
    fire(window, 'touchmove', { changedTouches: [touch(2, 160, 80)] })
    expect(onMove).toHaveBeenCalledTimes(1)

    fire(window, 'touchmove', { changedTouches: [touch(1, 100, 50)] })
    expect(onMove).toHaveBeenLastCalledWith([0.5, 0.5])
  })

  it('breaks the stroke when the followed finger lifts, and follows the next one', () => {
    const { onMove, onBreak, tracker } = setup()
    dispose = tracker.dispose
    fire(window, 'touchstart', { changedTouches: [touch(1, 20, 10)] })
    fire(window, 'touchend', { changedTouches: [touch(1, 20, 10)] })
    expect(onBreak).toHaveBeenCalledTimes(2)

    fire(window, 'touchstart', { changedTouches: [touch(5, 100, 50)] })
    expect(onMove).toHaveBeenLastCalledWith([0.5, 0.5])
  })

  it('breaks the stroke when the mouse leaves the document', () => {
    const { onBreak, tracker } = setup()
    dispose = tracker.dispose
    fire(document.documentElement, 'mouseleave')
    expect(onBreak).toHaveBeenCalledTimes(1)
  })

  it('ignores input while the canvas has no size', () => {
    const { onMove, tracker } = setup({ width: 0, height: 0 })
    dispose = tracker.dispose
    fire(window, 'pointermove', { pointerType: 'mouse', clientX: 50, clientY: 25 })
    expect(onMove).not.toHaveBeenCalled()
  })

  it('listens passively, so it can never block scrolling', () => {
    const add = vi.spyOn(window, 'addEventListener')
    const { tracker } = setup()
    dispose = tracker.dispose
    const types = ['pointermove', 'touchstart', 'touchmove', 'touchend', 'touchcancel']
    for (const type of types) {
      const call = add.mock.calls.find(([name]) => name === type)
      expect(call?.[2]).toEqual({ passive: true })
    }
  })

  it('stops listening on dispose', () => {
    const { onMove, onBreak, tracker } = setup()
    tracker.dispose()
    fire(window, 'pointermove', { pointerType: 'mouse', clientX: 50, clientY: 25 })
    fire(window, 'touchstart', { changedTouches: [touch(1, 20, 10)] })
    fire(document.documentElement, 'mouseleave')
    expect(onMove).not.toHaveBeenCalled()
    expect(onBreak).not.toHaveBeenCalled()
  })
})

describe('createCursor', () => {
  it('has no segment after the first position', () => {
    const cursor = createCursor()
    cursor.move([0.1, 0.1])
    expect(cursor.take()).toBeNull()
  })

  it('returns the movement since the last take, once', () => {
    const cursor = createCursor()
    cursor.move([0.1, 0.1])
    cursor.take()
    cursor.move([0.2, 0.3])
    expect(cursor.take()).toEqual([[0.1, 0.1], [0.2, 0.3]])
    expect(cursor.take()).toBeNull()
  })

  it('joins several moves between takes into one segment', () => {
    const cursor = createCursor()
    cursor.move([0.1, 0.1])
    cursor.move([0.2, 0.2])
    cursor.move([0.4, 0.5])
    expect(cursor.take()).toEqual([[0.1, 0.1], [0.4, 0.5]])
  })

  it('starts over after a cut, so there is no streak from the old position', () => {
    const cursor = createCursor()
    cursor.move([0.1, 0.1])
    cursor.cut()
    cursor.move([0.9, 0.9])
    expect(cursor.take()).toBeNull()
    cursor.move([0.8, 0.9])
    expect(cursor.take()).toEqual([[0.9, 0.9], [0.8, 0.9]])
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/__tests__/components/background/pointer.test.ts`
Expected: FAIL. Cannot resolve `@/components/background/pointer`.

- [ ] **Step 3: Create `src/components/background/pointer.ts`**

```ts
// Input for the cursor background: mouse, pen and touch become positions in
// viewport uv (x right, y up, 0..1). Nothing here calls preventDefault and
// every listener is passive, so input handling can never block scrolling.
import type { Point } from "./types";

export interface Cursor {
  /** The cursor is now at `point`. */
  move(point: Point): void;
  /** Forget the position: the next move starts a new stroke with no segment. */
  cut(): void;
  /** The movement since the last call, or null if there was none. */
  take(): readonly [Point, Point] | null;
}

/** Remembers where the cursor was at the previous frame. */
export function createCursor(): Cursor {
  let previous: Point | null = null;
  let current: Point | null = null;
  return {
    move(point) {
      if (!previous) previous = point;
      current = point;
    },
    cut() {
      previous = null;
      current = null;
    },
    take() {
      if (!previous || !current) return null;
      if (previous[0] === current[0] && previous[1] === current[1]) return null;
      const segment = [previous, current] as const;
      previous = current;
      return segment;
    },
  };
}

export interface PointerOptions {
  /** The canvas's CSS size. The canvas is fixed at the viewport's top-left corner. */
  size(): { width: number; height: number };
  onMove(point: Point): void;
  /** The stroke ended: a finger lifted or came down, or the mouse left the page. */
  onBreak(): void;
}

export interface PointerTracker {
  dispose(): void;
}

const PASSIVE = { passive: true } as const;

export function trackPointer({ size, onMove, onBreak }: PointerOptions): PointerTracker {
  let touchId: number | null = null;

  const report = (clientX: number, clientY: number) => {
    const { width, height } = size();
    if (width <= 0 || height <= 0) return;
    onMove([clientX / width, 1 - clientY / height]);
  };

  const onPointerMove = (event: PointerEvent) => {
    // Touch is handled below with touch events: pointer events are cancelled
    // as soon as a drag starts scrolling the page.
    if (event.pointerType !== "touch") report(event.clientX, event.clientY);
  };

  const onMouseLeave = () => onBreak();

  const onTouchStart = (event: TouchEvent) => {
    if (touchId !== null) return;
    const first = event.changedTouches[0];
    if (!first) return;
    touchId = first.identifier;
    onBreak();
    report(first.clientX, first.clientY);
  };

  const onTouchMove = (event: TouchEvent) => {
    for (const item of Array.from(event.changedTouches)) {
      if (item.identifier === touchId) report(item.clientX, item.clientY);
    }
  };

  const onTouchEnd = (event: TouchEvent) => {
    for (const item of Array.from(event.changedTouches)) {
      if (item.identifier === touchId) {
        touchId = null;
        onBreak();
      }
    }
  };

  window.addEventListener("pointermove", onPointerMove, PASSIVE);
  window.addEventListener("touchstart", onTouchStart, PASSIVE);
  window.addEventListener("touchmove", onTouchMove, PASSIVE);
  window.addEventListener("touchend", onTouchEnd, PASSIVE);
  window.addEventListener("touchcancel", onTouchEnd, PASSIVE);
  document.documentElement.addEventListener("mouseleave", onMouseLeave);

  return {
    dispose() {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      document.documentElement.removeEventListener("mouseleave", onMouseLeave);
    },
  };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/__tests__/components/background/pointer.test.ts`
Expected: PASS, 12 tests.

---

### Task 5: WebGL helpers and palette

**Files:**
- Create: `src/components/background/gl.ts`
- Create: `src/components/background/palette.ts`
- Test: `src/__tests__/components/background/gl.test.ts`

jsdom has no WebGL, so only the pure `simSize` function gets a unit test here. The rest of `gl.ts` is exercised through a fake context in the engine test (Task 8) and in a real browser (Task 11).

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/components/background/gl.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { simSize } from '@/components/background/gl'

describe('simSize', () => {
  it('gives the short side to the height on a landscape canvas', () => {
    expect(simSize(256, 1440, 900)).toEqual([410, 256])
  })

  it('gives the short side to the width on a portrait canvas', () => {
    expect(simSize(256, 390, 844)).toEqual([256, 554])
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/__tests__/components/background/gl.test.ts`
Expected: FAIL. Cannot resolve `@/components/background/gl`.

- [ ] **Step 3: Create `src/components/background/gl.ts`**

```ts
// A small WebGL2 toolkit for the cursor background: full-screen passes between
// half-float render targets. Every pass draws one quad with the shared vertex
// shader below; a pass is a fragment shader plus its uniforms.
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
  /** Compile a fragment shader body (without the `#version` header) into a program. */
  program(fragment: string): Program;
  deleteProgram(program: Program): void;
  target(w: number, h: number): Target;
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

  const program = (fragment: string): Program => {
    const handle = must(gl.createProgram(), "program");
    const shader = compile(gl.FRAGMENT_SHADER, FRAGMENT_HEAD + fragment);
    gl.attachShader(handle, vertex);
    gl.attachShader(handle, shader);
    gl.bindAttribLocation(handle, 0, "aP");
    gl.linkProgram(handle);
    gl.deleteShader(shader);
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

  const wipeTarget = (item: Target) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, item.fb);
    gl.viewport(0, 0, item.w, item.h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  };

  const target = (w: number, h: number): Target => {
    const tex = must(gl.createTexture(), "texture");
    gl.bindTexture(gl.TEXTURE_2D, tex);
    setSampling();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    const fb = must(gl.createFramebuffer(), "framebuffer");
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const created = { tex, fb, w, h };
    wipeTarget(created);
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
    if (destination) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, destination.fb);
      gl.viewport(0, 0, destination.w, destination.h);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  const splatProgram = program(SPLAT);

  return {
    gl,
    program,
    deleteProgram: (item) => gl.deleteProgram(item.program),
    target,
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
    draw,
    clear() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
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
```

- [ ] **Step 4: Create `src/components/background/palette.ts`**

```ts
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
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run src/__tests__/components/background/gl.test.ts`
Expected: PASS, 2 tests.

- [ ] **Step 6: Type-check**

Run: `rm -rf .next && npx tsc --noEmit`
Expected: no errors. (`types.ts` from Task 1 now resolves `./gl`.)

---

### Task 6: Heat field

**Files:**
- Create: `src/components/background/heat.ts`
- Test: `src/__tests__/components/background/heat.test.ts`

The heat field is a low-resolution texture. The cursor adds heat where it moves; every frame the heat spreads a little and decays. Circuit traces (this stage) and Source reveal (Stage 2) both read it.

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/components/background/heat.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { heatSplats } from '@/components/background/heat'

describe('heatSplats', () => {
  it('ignores movement too small to see', () => {
    expect(heatSplats([0.5, 0.5], [0.5001, 0.5], 1, 0.4)).toBeNull()
  })

  it('scales a short move by its distance', () => {
    const splats = heatSplats([0.5, 0.5], [0.51, 0.5], 1, 0.4)
    expect(splats?.count).toBe(1)
    expect(splats?.amount).toBeCloseTo(0.16)
  })

  it('measures horizontal distance in screen proportions', () => {
    const splats = heatSplats([0.5, 0.5], [0.51, 0.5], 2, 0.4)
    expect(splats?.amount).toBeCloseTo(0.32)
  })

  it('splits a long move into at most six splats that share the amount', () => {
    const splats = heatSplats([0.1, 0.5], [0.9, 0.5], 1, 0.4)
    expect(splats?.count).toBe(6)
    expect(splats?.amount).toBeCloseTo(0.4 / 6)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/__tests__/components/background/heat.test.ts`
Expected: FAIL. Cannot resolve `@/components/background/heat`.

- [ ] **Step 3: Create `src/components/background/heat.ts`**

```ts
// A heat field: the cursor deposits heat where it moves, and every frame the
// heat spreads to its neighbours and decays. Effects read the red channel.
import { simSize, type Gfx, type Pair, type Target } from "./gl";
import type { Point } from "./types";

const DIFFUSE = `uniform sampler2D uT; uniform float decay, spread;
void main() {
  float C = texture(uT, vUv).r;
  float avg = (texture(uT, vL).r + texture(uT, vR).r + texture(uT, vT).r + texture(uT, vB).r) * .25;
  o = vec4(min(mix(C, avg, spread) * decay, 1.6), 0., 0., 1.);
}`;

export interface HeatConfig {
  /** Decay rate per second: heat is multiplied by exp(-cool * dt). */
  cool: number;
  /** 0..1: how much each cell moves towards its neighbours' average per frame. */
  spread: number;
  /** Splat size, in squared uv units. */
  radius: number;
  /** Heat added by one frame of fast movement. */
  amount: number;
}

export interface HeatField {
  texture(): Target;
  stroke(from: Point, to: Point): void;
  step(dt: number): void;
  resize(width: number, height: number): void;
  reset(): void;
  dispose(): void;
}

/** Cells on the canvas's short side. */
const SHORT_SIDE = 256;
/** Movement below this (in uv) is treated as standing still. */
const MIN_MOVE = 0.0004;
const MAX_SPLATS = 6;
/** One splat per this much travel, so a fast move leaves a line, not dots. */
const SPLAT_SPACING = 0.03;

/**
 * How one frame's movement becomes splats: how many, and how much heat each
 * adds. Slow movement adds less heat. Null when the cursor barely moved.
 */
export function heatSplats(
  from: Point,
  to: Point,
  aspect: number,
  amount: number
): { count: number; amount: number } | null {
  const distance = Math.hypot((to[0] - from[0]) * aspect, to[1] - from[1]);
  if (distance <= MIN_MOVE) return null;
  const count = Math.min(MAX_SPLATS, Math.max(1, Math.ceil(distance / SPLAT_SPACING)));
  return { count, amount: (amount * Math.min(1, distance * 40)) / count };
}

export function createHeatField(gfx: Gfx, config: HeatConfig, width: number, height: number): HeatField {
  const diffuse = gfx.program(DIFFUSE);
  let aspect = width / height;

  const allocate = (): Pair => {
    const [w, h] = simSize(SHORT_SIDE, width, height);
    return gfx.pair(w, h);
  };
  let field = allocate();

  return {
    texture: () => field.read,
    stroke(from, to) {
      const splats = heatSplats(from, to, aspect, config.amount);
      if (!splats) return;
      for (let index = 1; index <= splats.count; index++) {
        const along = index / splats.count;
        const point: Point = [from[0] + (to[0] - from[0]) * along, from[1] + (to[1] - from[1]) * along];
        gfx.splat(field, point, [splats.amount, 0, 0], config.radius, aspect);
      }
    },
    step(dt) {
      gfx.select(diffuse);
      gfx.texel(field);
      gfx.tex("uT", field.read, 0);
      gfx.f1("decay", Math.exp(-dt * config.cool));
      gfx.f1("spread", config.spread);
      gfx.draw(field.write);
      field.swap();
    },
    resize(nextWidth, nextHeight) {
      gfx.free(field);
      width = nextWidth;
      height = nextHeight;
      aspect = width / height;
      field = allocate();
    },
    reset: () => gfx.wipe(field),
    dispose() {
      gfx.free(field);
      gfx.deleteProgram(diffuse);
    },
  };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/__tests__/components/background/heat.test.ts`
Expected: PASS, 4 tests.

---

### Task 7: Circuit traces effect

**Files:**
- Create: `src/components/background/effects/circuit.ts`

No unit test: this file is a shader and its uniforms, which jsdom cannot run. It is verified in a real browser in Task 11. The shader is the prototype's `showCircuit`, unchanged.

- [ ] **Step 1: Create `src/components/background/effects/circuit.ts`**

```ts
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
```

- [ ] **Step 2: Type-check**

Run: `rm -rf .next && npx tsc --noEmit`
Expected: no errors.

---

### Task 8: Engine

**Files:**
- Create: `src/components/background/engine.ts`
- Test: `src/__tests__/components/background/engine.test.ts`

The test uses a fake WebGL context: a `Proxy` whose every member is a function returning an object. That is enough for `createGfx` to run, so the test can cover start-up, failure paths, theme changes and teardown. Frame rendering is covered by the loop and pointer tests and by the browser check.

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/components/background/engine.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createEngine } from '@/components/background/engine'
import type { Effect, EffectFactory } from '@/components/background/types'

/** Every member is a function that returns an object; getExtension returns `extension`. */
function fakeGl(extension: unknown = {}) {
  return new Proxy(
    {},
    { get: (_target, key) => (key === 'getExtension' ? () => extension : () => ({})) }
  ) as unknown as WebGL2RenderingContext
}

function canvasWith(context: WebGL2RenderingContext | null) {
  const canvas = document.createElement('canvas')
  canvas.getContext = vi.fn(() => context) as unknown as HTMLCanvasElement['getContext']
  return canvas
}

function fakeEffect(): Effect {
  return {
    settleSeconds: 4,
    stroke: vi.fn(),
    step: vi.fn(),
    draw: vi.fn(),
    configure: vi.fn(),
    reset: vi.fn(),
    dispose: vi.fn(),
  }
}

describe('createEngine', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      }
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('returns null when the browser has no WebGL2', () => {
    const factory = vi.fn()
    expect(createEngine(canvasWith(null), factory, 'dark')).toBeNull()
    expect(factory).not.toHaveBeenCalled()
  })

  it('returns null when float render targets are unsupported', () => {
    const factory = vi.fn()
    expect(createEngine(canvasWith(fakeGl(null)), factory, 'dark')).toBeNull()
    expect(factory).not.toHaveBeenCalled()
  })

  it('returns null, without throwing, when the effect fails to start', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const factory: EffectFactory = () => {
      throw new Error('shader did not compile')
    }
    expect(createEngine(canvasWith(fakeGl()), factory, 'dark')).toBeNull()
    expect(warn).toHaveBeenCalled()
  })

  it('starts the effect with the canvas size and theme', () => {
    const effect = fakeEffect()
    const factory = vi.fn(() => effect)
    const engine = createEngine(canvasWith(fakeGl()), factory, 'dark')
    expect(engine).not.toBeNull()
    expect(factory).toHaveBeenCalledTimes(1)
    expect(factory).toHaveBeenCalledWith(expect.objectContaining({ theme: 'dark', width: 2, height: 2 }))
    engine?.destroy()
  })

  it('passes a theme change on to the effect', () => {
    const effect = fakeEffect()
    const engine = createEngine(canvasWith(fakeGl()), () => effect, 'dark')
    engine?.setTheme('light')
    expect(effect.configure).toHaveBeenCalledWith(expect.objectContaining({ theme: 'light' }))
    engine?.destroy()
  })

  it('disposes the effect and stops listening on destroy', () => {
    const effect = fakeEffect()
    const engine = createEngine(canvasWith(fakeGl()), () => effect, 'dark')
    engine?.destroy()
    expect(effect.dispose).toHaveBeenCalledTimes(1)
    window.dispatchEvent(Object.assign(new Event('pointermove'), { pointerType: 'mouse', clientX: 5, clientY: 5 }))
    expect(effect.stroke).not.toHaveBeenCalled()
  })
})
```

(In jsdom a canvas has no layout, so `clientWidth` is 0 and the engine's minimum backing size of 2×2 applies. That is where `width: 2, height: 2` comes from.)

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/__tests__/components/background/engine.test.ts`
Expected: FAIL. Cannot resolve `@/components/background/engine`.

- [ ] **Step 3: Create `src/components/background/engine.ts`**

```ts
// The cursor background's engine: owns the WebGL2 context on one canvas, keeps
// its backing size in step with its CSS size, feeds the cursor's movement to
// the effect once per frame, and stops drawing when there is nothing to show.
// The effect is decoration, so nothing here may throw into the page.
import { createGfx, supportsFloatTargets, type Gfx } from "./gl";
import { createLoop } from "./loop";
import { createCursor, trackPointer } from "./pointer";
import type { Effect, EffectContext, EffectFactory, Theme } from "./types";

/** Backing pixels per CSS pixel are capped here; more costs fill rate for no visible gain. */
const MAX_DPR = 2;
const RESIZE_DEBOUNCE_MS = 150;

export interface Engine {
  setTheme(theme: Theme): void;
  destroy(): void;
}

function warn(error: unknown) {
  if (process.env.NODE_ENV !== "production") {
    console.warn("[background] the effect could not start", error);
  }
}

/** Null when the browser cannot run the effect; the caller then removes the canvas. */
export function createEngine(canvas: HTMLCanvasElement, factory: EffectFactory, theme: Theme): Engine | null {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl || !supportsFloatTargets(gl)) return null;

  let currentTheme = theme;
  let dpr = 1;
  let lost = false;
  let gfx!: Gfx;
  let effect!: Effect;

  /** Match the backing size to the CSS size. True when it changed. */
  const applySize = (): boolean => {
    dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const width = Math.max(2, Math.round(canvas.clientWidth * dpr));
    const height = Math.max(2, Math.round(canvas.clientHeight * dpr));
    if (canvas.width === width && canvas.height === height) return false;
    canvas.width = width;
    canvas.height = height;
    return true;
  };

  const context = (): EffectContext => ({
    gfx,
    width: canvas.width,
    height: canvas.height,
    dpr,
    theme: currentTheme,
  });

  const build = () => {
    applySize();
    gfx = createGfx(gl);
    effect = factory(context());
  };

  try {
    build();
  } catch (error) {
    warn(error);
    return null;
  }

  const cursor = createCursor();

  const sleep = () => {
    cursor.cut();
    effect.reset();
    gfx.clear();
  };

  const loop = createLoop({
    settleSeconds: effect.settleSeconds,
    frame(dt, time) {
      const segment = cursor.take();
      if (segment) effect.stroke(segment[0], segment[1], time);
      effect.step(dt);
      effect.draw(time);
    },
    sleep,
  });

  const pointer = trackPointer({
    size: () => ({ width: canvas.clientWidth, height: canvas.clientHeight }),
    onMove(point) {
      if (lost) return;
      cursor.move(point);
      loop.poke();
    },
    onBreak: () => cursor.cut(),
  });

  let resizeTimer: ReturnType<typeof setTimeout> | undefined;
  const observer = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (lost || !applySize()) return;
      effect.configure(context());
      gfx.clear();
    }, RESIZE_DEBOUNCE_MS);
  });
  observer.observe(canvas);

  const onVisibility = () => {
    if (document.hidden && !lost) {
      loop.stop();
      sleep();
    }
  };

  const onContextLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    loop.stop();
  };

  const onContextRestored = () => {
    try {
      // Everything the old effect made died with the old context; this only stops its callbacks.
      effect.dispose();
      build();
      cursor.cut();
      lost = false;
    } catch (error) {
      warn(error);
    }
  };

  document.addEventListener("visibilitychange", onVisibility);
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  return {
    setTheme(next) {
      currentTheme = next;
      if (lost) return;
      effect.configure(context());
      if (!loop.running) gfx.clear();
    },
    destroy() {
      loop.stop();
      pointer.dispose();
      observer.disconnect();
      clearTimeout(resizeTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      if (lost) return;
      effect.dispose();
      gfx.clear();
      gfx.dispose();
    },
  };
}
```

Note for the implementer: `destroy` deliberately does not call `WEBGL_lose_context`. In development React mounts, unmounts and remounts the component on the same canvas element, and a canvas hands back the same context every time; a context that was forced lost would stay lost.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/__tests__/components/background/engine.test.ts`
Expected: PASS, 6 tests.

---

### Task 9: `CursorBackground` component

**Files:**
- Create: `src/components/background/CursorBackground.tsx`
- Test: `src/__tests__/components/background/CursorBackground.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/components/background/CursorBackground.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { useTheme } from 'next-themes'
import { CursorBackground } from '@/components/background/CursorBackground'
import { createEngine } from '@/components/background/engine'

vi.mock('next-themes', () => ({
  useTheme: vi.fn(),
}))

vi.mock('@/components/background/engine', () => ({
  createEngine: vi.fn(),
}))

vi.mock('@/components/background/effects/circuit', () => ({
  createCircuit: vi.fn(),
}))

const engine = { setTheme: vi.fn(), destroy: vi.fn() }

function setTheme(resolvedTheme: 'dark' | 'light') {
  vi.mocked(useTheme).mockReturnValue({ resolvedTheme } as ReturnType<typeof useTheme>)
}

function setReducedMotion(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  })
}

// The canvas is aria-hidden decoration, so there is no role or label to query by.
const canvasIn = (container: HTMLElement) => container.querySelector('[data-cursor-background]')

describe('CursorBackground', () => {
  beforeEach(() => {
    engine.setTheme.mockClear()
    engine.destroy.mockClear()
    vi.mocked(createEngine).mockReset().mockReturnValue(engine)
    setTheme('light')
    setReducedMotion(false)
  })

  afterEach(() => setReducedMotion(false))

  it('renders nothing and starts nothing when the effect is off', () => {
    const { container } = render(<CursorBackground effect="off" />)
    expect(canvasIn(container)).toBeNull()
    expect(createEngine).not.toHaveBeenCalled()
  })

  it('renders nothing when the visitor asks for reduced motion', () => {
    setReducedMotion(true)
    const { container } = render(<CursorBackground effect="circuit" />)
    expect(canvasIn(container)).toBeNull()
    expect(createEngine).not.toHaveBeenCalled()
  })

  it('renders a decorative canvas that cannot take clicks', () => {
    const { container } = render(<CursorBackground effect="circuit" />)
    const canvas = canvasIn(container)
    expect(canvas).toBeInstanceOf(HTMLCanvasElement)
    expect(canvas).toHaveAttribute('aria-hidden', 'true')
    expect(canvas).toHaveClass('pointer-events-none')
  })

  it('starts the engine on that canvas with the current theme', async () => {
    setTheme('dark')
    const { container } = render(<CursorBackground effect="circuit" />)
    await waitFor(() => expect(createEngine).toHaveBeenCalledTimes(1))
    expect(createEngine).toHaveBeenCalledWith(canvasIn(container), expect.any(Function), 'dark')
  })

  it('removes the canvas when the engine cannot start', async () => {
    vi.mocked(createEngine).mockReturnValue(null)
    const { container } = render(<CursorBackground effect="circuit" />)
    await waitFor(() => expect(canvasIn(container)).toBeNull())
  })

  it('passes a theme change on to the engine', async () => {
    const { rerender } = render(<CursorBackground effect="circuit" />)
    await waitFor(() => expect(createEngine).toHaveBeenCalledTimes(1))
    setTheme('dark')
    rerender(<CursorBackground effect="circuit" />)
    expect(engine.setTheme).toHaveBeenCalledWith('dark')
  })

  it('destroys the engine when it unmounts', async () => {
    const { unmount } = render(<CursorBackground effect="circuit" />)
    await waitFor(() => expect(createEngine).toHaveBeenCalledTimes(1))
    unmount()
    expect(engine.destroy).toHaveBeenCalledTimes(1)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/__tests__/components/background/CursorBackground.test.tsx`
Expected: FAIL. Cannot resolve `@/components/background/CursorBackground`.

- [ ] **Step 3: Create `src/components/background/CursorBackground.tsx`**

```tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { BACKGROUND_EFFECT, type BackgroundEffect } from "@/lib/site";
import { usePrefersReducedMotion } from "@/utils/hooks";
import type { Engine } from "./engine";
import type { EffectFactory, Theme } from "./types";

type ActiveEffect = Exclude<BackgroundEffect, "off">;

// Each effect is its own chunk, so only the selected one is ever downloaded.
const EFFECTS: Record<ActiveEffect, () => Promise<EffectFactory>> = {
  circuit: () => import("./effects/circuit").then((module) => module.createCircuit),
};

/** How long to wait for an idle moment in browsers without requestIdleCallback. */
const IDLE_FALLBACK_MS = 200;

/**
 * The cursor-driven background behind every page. It must stay a direct child
 * of <body> (the first child of <Providers> in the root layout): its canvas is
 * fixed with a negative z-index, which paints above the body background and
 * below all content only while no ancestor creates a stacking context.
 *
 * Renders nothing when the effect is "off", when the visitor asks for reduced
 * motion, or when the browser cannot run it.
 */
export function CursorBackground({ effect = BACKGROUND_EFFECT }: { effect?: BackgroundEffect }) {
  const reducedMotion = usePrefersReducedMotion();
  const { resolvedTheme } = useTheme();
  const theme: Theme = resolvedTheme === "dark" ? "dark" : "light";

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const themeRef = useRef(theme);
  const [failed, setFailed] = useState(false);

  const enabled = effect !== "off" && !reducedMotion && !failed;

  useEffect(() => {
    // `enabled` already rules out "off"; TypeScript narrows `effect` through it.
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const loadEffect = EFFECTS[effect];
    let cancelled = false;

    const start = async () => {
      try {
        const [{ createEngine }, factory] = await Promise.all([import("./engine"), loadEffect()]);
        if (cancelled) return;
        const engine = createEngine(canvas, factory, themeRef.current);
        if (engine) engineRef.current = engine;
        else setFailed(true);
      } catch {
        if (!cancelled) setFailed(true);
      }
    };

    // Wait for an idle moment so the effect never competes with first paint.
    let idleHandle: number | undefined;
    let timeoutHandle: number | undefined;
    if (typeof window.requestIdleCallback === "function") {
      idleHandle = window.requestIdleCallback(() => void start());
    } else {
      timeoutHandle = window.setTimeout(() => void start(), IDLE_FALLBACK_MS);
    }

    return () => {
      cancelled = true;
      if (idleHandle !== undefined) window.cancelIdleCallback(idleHandle);
      if (timeoutHandle !== undefined) window.clearTimeout(timeoutHandle);
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, [enabled, effect]);

  useEffect(() => {
    themeRef.current = theme;
    engineRef.current?.setTheme(theme);
  }, [theme]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      data-cursor-background
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 -z-10 h-lvh w-full"
    />
  );
}
```

Notes for the implementer:
- `h-lvh` is the large viewport height (Tailwind 3.4). It does not change when a phone's URL bar slides away, so scrolling on a phone never resizes the canvas.
- `w-full` on a fixed element is the viewport width without the scrollbar, so `clientX / canvas.clientWidth` is exact.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/__tests__/components/background/CursorBackground.test.tsx`
Expected: PASS, 7 tests.

---

### Task 10: Mount it in the root layout

**Files:**
- Modify: `src/app/layout.tsx`

- [ ] **Step 1: Add the import**

After the line `import { Header, Footer } from "@/components/layout";` add:

```tsx
import { CursorBackground } from "@/components/background/CursorBackground";
```

- [ ] **Step 2: Render it as the first child of `<Providers>`**

Replace:

```tsx
        <Providers>
          <div className="min-h-screen flex flex-col">
```

with:

```tsx
        <Providers>
          <CursorBackground />
          <div className="min-h-screen flex flex-col">
```

- [ ] **Step 3: Run the whole test suite**

Run: `npm run test:run`
Expected: all tests pass, including the 41 new ones from Tasks 2 to 9.

---

### Task 11: Check it in a real browser

**Files:** none changed, unless the check finds a defect.

The unit tests cannot see pixels. This task drives headless Chrome with a simulated cursor and compares screenshots with the approved prototype.

- [ ] **Step 1: Start the dev server**

Run in the background: `npm run dev`
Wait until it prints the local URL (`http://localhost:3000`).

- [ ] **Step 2: Take screenshots of the site in both themes**

```bash
mkdir -p "$TMPDIR/fx-shots"
node planning/cursor-background/shoot.mjs "http://localhost:3000/" "$TMPDIR/fx-shots/circuit-dark" dark
node planning/cursor-background/shoot.mjs "http://localhost:3000/" "$TMPDIR/fx-shots/circuit-light" light
```

Expected output, once per run: `dark: engine started (canvas 1440px wide)` and `light: engine started (canvas 1440px wide)`.

If it prints `canvas found but the engine never started`, open `http://localhost:3000` in a normal browser and read the console: the `[background] the effect could not start` warning carries the shader or WebGL error.

- [ ] **Step 3: Take reference screenshots of the prototype**

```bash
node planning/cursor-background/shoot.mjs "file://$PWD/planning/cursor-background/prototype.html#mode=circuit" "$TMPDIR/fx-shots/proto-circuit-dark" dark
node planning/cursor-background/shoot.mjs "file://$PWD/planning/cursor-background/prototype.html#mode=circuit&theme=light" "$TMPDIR/fx-shots/proto-circuit-light" light
```

- [ ] **Step 4: Compare, using the Read tool on the PNG files**

For each theme, open `circuit-<theme>-moving.png` and `proto-circuit-<theme>-moving.png` and confirm all of the following in the site screenshot:

1. Teal traces and orange pads are visible along the cursor's recent path, at the same scale and brightness as the prototype.
2. They are behind the hero heading, the buttons and the header, never on top of text.
3. Nothing is drawn far from the cursor's path.
4. `circuit-<theme>-after4000.png` shows no traces at all: the effect has faded and the loop has gone to sleep.

If the canvas is not visible at all, confirm in the browser's element inspector that the canvas is a direct child of `<body>`. A wrapper element with a transform, filter, opacity or z-index would trap it behind the body background.

- [ ] **Step 5: Check the other pages**

```bash
node planning/cursor-background/shoot.mjs "http://localhost:3000/projects/professional" "$TMPDIR/fx-shots/circuit-projects" dark
node planning/cursor-background/shoot.mjs "http://localhost:3000/contact" "$TMPDIR/fx-shots/circuit-contact" dark
```

Open both `-moving.png` files. Expected: traces behind the page content; project cards cover them.

- [ ] **Step 6: Stop the dev server**

---

### Task 12: Gate and checkpoint

- [ ] **Step 1: Run the full gate**

```bash
npm run lint
rm -rf .next && npx tsc --noEmit
npm run test:run
npm run build
```

Expected: each command exits 0. `npm run build` runs `content:check` first; that is normal.

- [ ] **Step 2: Hand off to the owner and STOP**

Report to the owner, in this shape:

- What was built: the foundation and the Circuit traces effect, live on every page with `BACKGROUND_EFFECT = "circuit"`.
- Gate results, as run in Step 1.
- Where the screenshots are (`$TMPDIR/fx-shots/`, give the absolute path) and that they verify stills with a simulated cursor, not motion or touch.
- What the owner should check by hand: the effect in motion on desktop in both themes; on a phone, dragging and scrolling (a production build served on the LAN, or a preview deploy); that copy stays readable; that the pattern is as subtle as the prototype.
- Changed files:
  - `src/lib/site.ts`
  - `src/app/layout.tsx`
  - `src/utils/hooks/index.ts`
  - `src/utils/hooks/usePrefersReducedMotion.ts`
  - `src/components/background/` (new: `CursorBackground.tsx`, `engine.ts`, `loop.ts`, `pointer.ts`, `gl.ts`, `heat.ts`, `palette.ts`, `types.ts`, `effects/circuit.ts`)
  - `src/__tests__/components/background/` (new: `CursorBackground.test.tsx`, `engine.test.ts`, `loop.test.ts`, `pointer.test.ts`, `gl.test.ts`, `heat.test.ts`)
  - `src/__tests__/utils/hooks/usePrefersReducedMotion.test.ts`
  - `planning/` (design, plans, prototype, screenshot harness), if not committed already
- Suggested commit message: `feat(background): cursor-driven circuit traces behind every page`

Do not commit. Do not start Stage 2 until the owner says so.

---

## If the owner reports a problem at the checkpoint

- **Trail is sparse or dotted when dragging on a phone.** Browsers deliver `touchmove` less often during a scroll. In `src/components/background/heat.ts` raise `MAX_SPLATS` from `6` to `12`, update the "at most six" test in `heat.test.ts` to expect `12` and `0.4 / 12`, and re-run the gate.
- **Too strong or too faint.** Change `GAIN` in `src/components/background/effects/circuit.ts` (1 is the prototype's value; 0.7 is noticeably quieter, 1.4 noticeably stronger).
- **Fades too slowly or too quickly.** Change `cool` in `HEAT` in the same file (higher fades faster). If it goes below 1.2, raise `settleSeconds` to `Math.ceil(5 / cool)` so the loop does not sleep while traces are still visible.
