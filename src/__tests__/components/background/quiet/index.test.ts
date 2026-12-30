import { describe, it, expect, vi } from 'vitest'
import { createGfx } from '@/components/background/gl'
import { createQuietZones } from '@/components/background/quiet'
import type { Zone } from '@/components/background/quiet/zones'
import type { EffectContext } from '@/components/background/types'
import { recordingGl } from '../fakeGl'

const ON_SCREEN: Zone = { left: 10, top: 10, right: 100, bottom: 30 }
const BELOW: Zone = { ...ON_SCREEN, top: 5000, bottom: 5020 }

function setup(zones: Zone[] = [ON_SCREEN]) {
  const fake = recordingGl()
  const gfx = createGfx(fake.gl)
  const context: EffectContext = { gfx, width: 800, height: 600, dpr: 1, theme: 'dark' }
  let now = 0
  let scroll = { x: 0, y: 0 }
  const measure = vi.fn(() => [...zones])
  const quiet = createQuietZones(context, { now: () => now, measure, scroll: () => scroll })
  fake.reset()
  return {
    ...fake,
    context,
    quiet,
    measure,
    wait(ms: number) {
      now += ms
    },
    scrollTo(x: number, y: number) {
      scroll = { x, y }
    },
    /** One engine frame. Returns the framebuffer the effect's draw landed in; null is the canvas. */
    frame() {
      quiet.begin()
      gfx.draw(null)
      const landed = fake.onto.at(-1)?.framebuffer
      quiet.end()
      return landed
    },
  }
}

describe('createQuietZones', () => {
  it('measures on the first frame and again only after 250ms', () => {
    const { frame, measure, wait } = setup()
    frame()
    wait(249)
    frame()
    expect(measure).toHaveBeenCalledTimes(1)
    wait(1)
    frame()
    expect(measure).toHaveBeenCalledTimes(2)
  })

  it('measures again on every frame the page has scrolled, either way', () => {
    const { frame, measure, scrollTo } = setup()
    frame()
    scrollTo(0, 40)
    frame()
    expect(measure).toHaveBeenCalledTimes(2)
    frame()
    expect(measure).toHaveBeenCalledTimes(2)
    scrollTo(12, 40)
    frame()
    expect(measure).toHaveBeenCalledTimes(3)
  })

  it('redraws the mask for each new measurement', () => {
    const { frame, scrollTo, count } = setup()
    frame()
    frame()
    expect(count('drawArraysInstanced')).toBe(1)
    scrollTo(0, 40)
    frame()
    expect(count('drawArraysInstanced')).toBe(2)
  })

  it('measures again after a resize', () => {
    const { frame, measure, quiet, context } = setup()
    frame()
    quiet.resize({ ...context, width: 400 })
    frame()
    expect(measure).toHaveBeenCalledTimes(2)
  })

  it('redirects the effect offscreen and finishes on the canvas', () => {
    const { frame, onto } = setup()
    expect(frame()).not.toBeNull()
    expect(onto.at(-1)).toEqual({ name: 'drawArrays', framebuffer: null })
  })

  it('stops redirecting once the frame is over', () => {
    const { frame, context, onto } = setup()
    frame()
    context.gfx.clear()
    expect(onto.at(-1)).toEqual({ name: 'clear', framebuffer: null })
  })

  it('does not redirect, or draw a final pass, when no zone is on screen', () => {
    const { frame, count } = setup([BELOW])
    expect(frame()).toBeNull()
    expect(count('drawArrays')).toBe(1)
    expect(count('generateMipmap')).toBe(0)
  })

  it('keeps the previous zones when a measurement throws, and tries again later', () => {
    const { frame, measure, wait } = setup()
    frame()
    measure.mockImplementationOnce(() => {
      throw new Error('no layout')
    })
    wait(250)
    expect(frame()).not.toBeNull()
    wait(250)
    frame()
    expect(measure).toHaveBeenCalledTimes(3)
  })

  it('carries on without zones when the first measurement throws', () => {
    const { frame, measure } = setup()
    measure.mockImplementationOnce(() => {
      throw new Error('no layout')
    })
    expect(frame()).toBeNull()
  })

  it('frees what it created', () => {
    const { quiet, count } = setup()
    quiet.dispose()
    expect(count('deleteTexture')).toBe(2)
    expect(count('deleteFramebuffer')).toBe(2)
    expect(count('deleteProgram')).toBe(2)
    expect(count('deleteVertexArray')).toBe(1)
    expect(count('deleteBuffer')).toBe(1)
  })
})
