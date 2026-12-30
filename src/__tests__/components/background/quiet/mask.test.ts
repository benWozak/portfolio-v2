import { describe, it, expect } from 'vitest'
import { createGfx } from '@/components/background/gl'
import { PAD, anyOnScreen, createMask, packZones } from '@/components/background/quiet/mask'
import type { Zone } from '@/components/background/quiet/zones'
import type { EffectContext } from '@/components/background/types'
import { recordingGl } from '../fakeGl'

const zone = (top: number, left = 100): Zone => ({ left, top, right: left + 200, bottom: top + 20 })

describe('packZones', () => {
  it('pads each rectangle', () => {
    expect(PAD).toBe(8.25)
    expect(Array.from(packZones([zone(50), zone(10)]))).toEqual([
      91.75, 41.75, 308.25, 78.25,
      91.75, 1.75, 308.25, 38.25,
    ])
  })
})

describe('anyOnScreen', () => {
  it('counts the padding', () => {
    expect(anyOnScreen([zone(908)], 1440, 900)).toBe(true)
    expect(anyOnScreen([zone(909)], 1440, 900)).toBe(false)
    expect(anyOnScreen([zone(-28)], 1440, 900)).toBe(true)
    expect(anyOnScreen([zone(-29)], 1440, 900)).toBe(false)
  })

  it('looks sideways too', () => {
    expect(anyOnScreen([zone(50, -300)], 1440, 900)).toBe(false)
    expect(anyOnScreen([zone(50, 1500)], 1440, 900)).toBe(false)
  })

  it('is false without zones', () => {
    expect(anyOnScreen([], 1440, 900)).toBe(false)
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

  it('uploads and draws once for the same zones', () => {
    const { mask, count } = setup()
    const zones = [zone(50)]
    expect(mask.update(zones)).toBe(true)
    expect(mask.update(zones)).toBe(true)
    expect(count('drawArraysInstanced')).toBe(1)
    expect(count('bufferData')).toBe(1)
  })

  it('uploads and redraws when the zones are replaced', () => {
    const { mask, count } = setup()
    mask.update([zone(50)])
    mask.update([zone(60)])
    expect(count('drawArraysInstanced')).toBe(2)
    expect(count('bufferData')).toBe(2)
  })

  it('redraws after a resize', () => {
    const { mask, context, count } = setup()
    const zones = [zone(50)]
    mask.update(zones)
    mask.resize({ ...context, width: 1000, height: 800 })
    mask.update(zones)
    expect(count('drawArraysInstanced')).toBe(2)
  })

  it('uploads and draws nothing while no zone is on screen', () => {
    const { mask, count } = setup()
    const zones = [zone(5000)]
    expect(mask.update(zones)).toBe(false)
    expect(mask.update(zones)).toBe(false)
    expect(count('drawArraysInstanced')).toBe(0)
    expect(count('bufferData')).toBe(0)
  })

  it('leaves blending off and the default vertex array bound', () => {
    const { mask, calls } = setup()
    mask.update([zone(50)])
    const last = (name: string) => calls.filter((call) => call.name === name).at(-1)
    expect(last('bindVertexArray')?.args).toEqual([null])
    expect(calls.findLastIndex((call) => call.name === 'disable')).toBeGreaterThan(
      calls.findLastIndex((call) => call.name === 'enable')
    )
  })
})
