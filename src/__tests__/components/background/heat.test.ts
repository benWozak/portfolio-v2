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
