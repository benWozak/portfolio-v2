import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createEngine } from '@/components/background/engine'
import { createQuietZones, type QuietZones } from '@/components/background/quiet'
import type { Effect, EffectFactory } from '@/components/background/types'

vi.mock('@/components/background/quiet', () => ({ createQuietZones: vi.fn() }))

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

function fakeQuiet(): QuietZones {
  return { begin: vi.fn(), end: vi.fn(), resize: vi.fn(), dispose: vi.fn() }
}

describe('createEngine', () => {
  let quiet: QuietZones

  beforeEach(() => {
    quiet = fakeQuiet()
    vi.mocked(createQuietZones).mockReset().mockImplementation(() => quiet)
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

  describe('quiet zones', () => {
    /** Runs queued animation frames by hand. */
    let runFrame: () => void

    beforeEach(() => {
      let queued: FrameRequestCallback | null = null
      vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
        queued = callback
        return 1
      })
      vi.stubGlobal('cancelAnimationFrame', () => {
        queued = null
      })
      runFrame = () => {
        const callback = queued
        queued = null
        callback?.(0)
      }
    })

    function sizedCanvas() {
      const canvas = canvasWith(fakeGl())
      Object.defineProperty(canvas, 'clientWidth', { value: 800, configurable: true })
      Object.defineProperty(canvas, 'clientHeight', { value: 600, configurable: true })
      return canvas
    }

    function moveMouse() {
      window.dispatchEvent(Object.assign(new Event('pointermove'), { pointerType: 'mouse', clientX: 5, clientY: 5 }))
    }

    it('begin and end bracket effect.draw', () => {
      const effect = fakeEffect()
      const engine = createEngine(sizedCanvas(), () => effect, 'dark')
      moveMouse()
      runFrame()
      const order = [effect.step, quiet.begin, effect.draw, quiet.end].map(
        (method) => vi.mocked(method).mock.invocationCallOrder[0]
      )
      expect(order.every((call) => call > 0)).toBe(true)
      expect(order).toEqual([...order].sort((a, b) => a - b))
      engine?.destroy()
    })

    it('runs the effect without them when they fail to start', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      vi.mocked(createQuietZones).mockImplementation(() => {
        throw new Error('shader did not compile')
      })
      const effect = fakeEffect()
      const engine = createEngine(sizedCanvas(), () => effect, 'dark')
      expect(engine).not.toBeNull()
      expect(warn).toHaveBeenCalled()
      moveMouse()
      runFrame()
      expect(effect.draw).toHaveBeenCalledTimes(1)
      engine?.destroy()
    })

    it('rebuilds them after a context restore', () => {
      const canvas = sizedCanvas()
      const engine = createEngine(canvas, fakeEffect, 'dark')
      const first = quiet
      quiet = fakeQuiet()
      canvas.dispatchEvent(new Event('webglcontextlost'))
      canvas.dispatchEvent(new Event('webglcontextrestored'))
      expect(createQuietZones).toHaveBeenCalledTimes(2)
      moveMouse()
      runFrame()
      expect(first.begin).not.toHaveBeenCalled()
      expect(quiet.begin).toHaveBeenCalledTimes(1)
      engine?.destroy()
    })

    it('disposes them on destroy', () => {
      const engine = createEngine(sizedCanvas(), fakeEffect, 'dark')
      engine?.destroy()
      expect(quiet.dispose).toHaveBeenCalledTimes(1)
    })

    describe('on resize', () => {
      let resized: () => void

      beforeEach(() => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        vi.stubGlobal(
          'ResizeObserver',
          class {
            constructor(callback: () => void) {
              resized = () => {
                callback()
                vi.runAllTimers()
              }
            }
            observe() {}
            disconnect() {}
          }
        )
      })

      afterEach(() => {
        vi.useRealTimers()
      })

      it('passes on the new size', () => {
        const canvas = sizedCanvas()
        const engine = createEngine(canvas, fakeEffect, 'dark')
        Object.defineProperty(canvas, 'clientWidth', { value: 400 })
        resized()
        expect(quiet.resize).toHaveBeenCalledWith(expect.objectContaining({ width: 400, height: 600 }))
        engine?.destroy()
      })

      it('counts browser zoom as a resize even when the backing size stays the same', () => {
        const canvas = sizedCanvas()
        const engine = createEngine(canvas, fakeEffect, 'dark')
        vi.stubGlobal('devicePixelRatio', 2)
        Object.defineProperty(canvas, 'clientWidth', { value: 400 })
        Object.defineProperty(canvas, 'clientHeight', { value: 300 })
        resized()
        expect(quiet.resize).toHaveBeenCalledWith(expect.objectContaining({ width: 800, height: 600, dpr: 2 }))
        engine?.destroy()
      })

      it('drops them, and keeps the effect, when they cannot be resized', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        vi.mocked(quiet.resize).mockImplementation(() => {
          throw new Error('no texture')
        })
        const effect = fakeEffect()
        const canvas = sizedCanvas()
        const engine = createEngine(canvas, () => effect, 'dark')
        Object.defineProperty(canvas, 'clientWidth', { value: 400 })
        expect(resized).not.toThrow()
        moveMouse()
        runFrame()
        expect(quiet.dispose).toHaveBeenCalledTimes(1)
        expect(quiet.begin).not.toHaveBeenCalled()
        expect(effect.draw).toHaveBeenCalledTimes(1)
        engine?.destroy()
      })
    })
  })
})
