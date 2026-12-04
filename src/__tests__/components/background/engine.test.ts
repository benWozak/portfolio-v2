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
