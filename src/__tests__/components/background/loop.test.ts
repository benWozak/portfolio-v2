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
