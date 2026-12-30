import { describe, it, expect } from 'vitest'
import { createGfx } from '@/components/background/gl'
import { PAD, anyOnScreen, createMask, packZones } from '@/components/background/quiet/mask'
import type { Zone } from '@/components/background/quiet/zones'
import type { EffectContext } from '@/components/background/types'
import { recordingGl } from '../fakeGl'

const zone = (top: number, fixed = false): Zone => ({ left: 100, top, right: 300, bottom: top + 20, fixed })
const TOP = { x: 0, y: 0 }

describe('packZones', () => {
  it('pads each rectangle and appends the fixed flag', () => {
    expect(PAD).toBe(8.25)
    expect(Array.from(packZones([zone(50), zone(10, true)]))).toEqual([
      91.75, 41.75, 308.25, 78.25, 0,
      91.75, 1.75, 308.25, 38.25, 1,
    ])
  })
})

describe('anyOnScreen', () => {
  it('counts the padding', () => {
    expect(anyOnScreen([zone(908)], TOP, 1440, 900)).toBe(true)
    expect(anyOnScreen([zone(909)], TOP, 1440, 900)).toBe(false)
  })

  it('moves page rectangles with the scroll, but not fixed ones', () => {
    expect(anyOnScreen([zone(1500)], { x: 0, y: 800 }, 1440, 900)).toBe(true)
    expect(anyOnScreen([zone(50)], { x: 0, y: 800 }, 1440, 900)).toBe(false)
    expect(anyOnScreen([zone(50, true)], { x: 0, y: 800 }, 1440, 900)).toBe(true)
  })

  it('looks sideways too', () => {
    expect(anyOnScreen([zone(50)], { x: 400, y: 0 }, 1440, 900)).toBe(false)
  })

  it('is false without zones', () => {
    expect(anyOnScreen([], TOP, 1440, 900)).toBe(false)
  })
})

describe('createMask', () => {
  function setup() {
    const fake = recordingGl()
    const context: EffectContext = { gfx: createGfx(fake.gl), width: 2880, height: 1800, dpr: 2, theme: 'dark' }
    const mask = createMask(context)
    fake.reset()
    return { ...fake, context, mask }
  }

  it('is half the CSS size of the canvas', () => {
    expect(setup().mask.texture()).toMatchObject({ w: 720, h: 450 })
  })

  it('draws once for the same zones and scroll offset', () => {
    const { mask, count } = setup()
    const zones = [zone(50)]
    expect(mask.update(zones, TOP)).toBe(true)
    expect(mask.update(zones, { x: 0, y: 0 })).toBe(true)
    expect(count('drawArraysInstanced')).toBe(1)
  })

  it('redraws after a scroll without uploading the zones again', () => {
    const { mask, count } = setup()
    const zones = [zone(50)]
    mask.update(zones, TOP)
    mask.update(zones, { x: 0, y: 10 })
    expect(count('drawArraysInstanced')).toBe(2)
    expect(count('bufferData')).toBe(1)
  })

  it('uploads and redraws when the zones are replaced', () => {
    const { mask, count } = setup()
    mask.update([zone(50)], TOP)
    mask.update([zone(60)], TOP)
    expect(count('drawArraysInstanced')).toBe(2)
    expect(count('bufferData')).toBe(2)
  })

  it('redraws after a resize', () => {
    const { mask, context, count } = setup()
    const zones = [zone(50)]
    mask.update(zones, TOP)
    mask.resize({ ...context, width: 1000, height: 800 })
    mask.update(zones, TOP)
    expect(count('drawArraysInstanced')).toBe(2)
  })

  it('draws nothing while no zone is on screen', () => {
    const { mask, count } = setup()
    expect(mask.update([zone(5000)], TOP)).toBe(false)
    expect(count('drawArraysInstanced')).toBe(0)
  })

  it('leaves blending off and the default vertex array bound', () => {
    const { mask, calls } = setup()
    mask.update([zone(50)], TOP)
    const last = (name: string) => calls.filter((call) => call.name === name).at(-1)
    expect(last('bindVertexArray')?.args).toEqual([null])
    expect(calls.findLastIndex((call) => call.name === 'disable')).toBeGreaterThan(
      calls.findLastIndex((call) => call.name === 'enable')
    )
  })
})
