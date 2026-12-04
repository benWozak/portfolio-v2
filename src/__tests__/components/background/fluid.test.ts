import { describe, it, expect } from 'vitest'
import { inkSplats, type FluidConfig } from '@/components/background/fluid'

const config: FluidConfig = {
  velDiss: 0.25,
  dyeDiss: 0.85,
  curl: 20,
  force: 4200,
  radius: 0.0011,
  amount: 0.16,
  warm: 0.32,
}

// The warm tint follows sin(time * 0.33 + 0.6) raised to the 4th power.
const TIME_WITH_NO_WARMTH = 12.46 // the sine is -1
const TIME_OF_PEAK_WARMTH = 2.9418 // the sine is 1

describe('inkSplats', () => {
  it('ignores movement too small to see', () => {
    expect(inkSplats([0.5, 0.5], [0.5001, 0.5], 1, config, 0)).toBeNull()
  })

  it('pushes the fluid in the direction of travel, scaled by distance', () => {
    const splats = inkSplats([0.5, 0.5], [0.51, 0.5], 1, config, TIME_WITH_NO_WARMTH)
    expect(splats?.count).toBe(1)
    expect(splats?.force[0]).toBeCloseTo(42)
    expect(splats?.force[1]).toBeCloseTo(0)
  })

  it('adds less ink for slow movement, all of it neutral when there is no warmth', () => {
    const splats = inkSplats([0.5, 0.5], [0.51, 0.5], 1, config, TIME_WITH_NO_WARMTH)
    expect(splats?.neutral).toBeCloseTo(0.072)
    expect(splats?.warm).toBeCloseTo(0)
  })

  it('tints at most the configured share of the ink warm', () => {
    const splats = inkSplats([0.5, 0.5], [0.51, 0.5], 1, config, TIME_OF_PEAK_WARMTH)
    expect(splats?.warm).toBeCloseTo(0.072 * 0.32, 4)
    expect(splats?.neutral).toBeCloseTo(0.072 * 0.68, 4)
  })

  it('splits a long move into at most eight splats that share force and ink', () => {
    const splats = inkSplats([0.1, 0.5], [0.9, 0.5], 1, config, TIME_WITH_NO_WARMTH)
    expect(splats?.count).toBe(8)
    expect(splats?.force[0]).toBeCloseTo(420)
    expect(splats?.neutral).toBeCloseTo(0.16 / 8)
  })
})
