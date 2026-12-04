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
