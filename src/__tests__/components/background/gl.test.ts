import { describe, it, expect } from 'vitest'
import { createGfx, simSize } from '@/components/background/gl'
import { recordingGl } from './fakeGl'

describe('simSize', () => {
  it('gives the short side to the height on a landscape canvas', () => {
    expect(simSize(256, 1440, 900)).toEqual([410, 256])
  })

  it('gives the short side to the width on a portrait canvas', () => {
    expect(simSize(256, 390, 844)).toEqual([256, 554])
  })
})

describe('output', () => {
  function setup() {
    const fake = recordingGl()
    const gfx = createGfx(fake.gl)
    const picture = gfx.picture(100, 50)
    const other = gfx.target(10, 10)
    fake.reset()
    return { ...fake, gfx, picture, other }
  }

  it('sends clear and draw(null) to the target while it is set', () => {
    const { gfx, picture, onto, calls } = setup()
    gfx.output(picture)
    gfx.clear()
    gfx.draw(null)
    expect(onto).toEqual([
      { name: 'clear', framebuffer: picture.fb },
      { name: 'drawArrays', framebuffer: picture.fb },
    ])
    expect(calls).toContainEqual({ name: 'viewport', args: [0, 0, 100, 50] })
  })

  it('sends them to the canvas again once it is cleared', () => {
    const { gfx, picture, onto } = setup()
    gfx.output(picture)
    gfx.output(null)
    gfx.clear()
    gfx.draw(null)
    expect(onto).toEqual([
      { name: 'clear', framebuffer: null },
      { name: 'drawArrays', framebuffer: null },
    ])
  })

  it('leaves draws into an explicit target alone', () => {
    const { gfx, picture, other, onto } = setup()
    gfx.output(picture)
    gfx.draw(other)
    expect(onto[0].framebuffer).toBe(other.fb)
  })
})
