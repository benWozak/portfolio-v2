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
