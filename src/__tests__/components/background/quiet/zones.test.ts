import { describe, it, expect, afterEach } from 'vitest'
import { browserZoneHost, measureZones, type Rect, type ZoneHost } from '@/components/background/quiet/zones'

const rect = (left: number, top: number, right: number, bottom: number): Rect => ({ left, top, right, bottom })
const EVERYWHERE = rect(-10000, -10000, 10000, 10000)
const LINE = rect(10, 20, 110, 40)

function host(overrides: Partial<ZoneHost> = {}): ZoneHost {
  return {
    lines: () => [LINE],
    box: () => EVERYWHERE,
    visible: () => true,
    scroll: () => ({ x: 0, y: 0 }),
    ...overrides,
  }
}

function page(html: string) {
  document.body.innerHTML = html
  return document.body
}

describe('measureZones', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('returns one zone per line of every text node', () => {
    const lines = [LINE, rect(10, 40, 60, 60)]
    const zones = measureZones(page('<h1>Title</h1><p>Some <b>bold</b></p>'), host({ lines: () => lines }))
    expect(zones).toHaveLength(6)
    expect(zones[1]).toEqual({ ...lines[1], fixed: false })
  })

  it('skips text nodes that are only whitespace', () => {
    expect(measureZones(page('<div>\n  <p>Text</p>\n</div>'), host())).toHaveLength(1)
  })

  it('skips text whose element is not visible', () => {
    const zones = measureZones(
      page('<p id="hidden">Not yet</p><p>Here</p>'),
      host({ visible: (element) => element.id !== 'hidden' })
    )
    expect(zones).toHaveLength(1)
  })

  it('stores rectangles in page coordinates', () => {
    const [zone] = measureZones(page('<p>Text</p>'), host({ scroll: () => ({ x: 5, y: 300 }) }))
    expect(zone).toEqual({ left: 15, top: 320, right: 115, bottom: 340, fixed: false })
  })

  it('flags text under data-quiet-fixed and leaves it in viewport coordinates', () => {
    const [zone] = measureZones(
      page('<header data-quiet-fixed><nav><a>About</a></nav></header>'),
      host({ scroll: () => ({ x: 5, y: 300 }) })
    )
    expect(zone).toEqual({ ...LINE, fixed: true })
  })

  it('drops rectangles under 2px in either direction', () => {
    const lines = [rect(0, 0, 1, 20), rect(0, 0, 50, 1), LINE]
    expect(measureZones(page('<p>Text</p>'), host({ lines: () => lines }))).toHaveLength(1)
  })

  it('drops lines that are clipped away by their element', () => {
    const box = host({ box: () => rect(10, 20, 11, 21) })
    expect(measureZones(page('<span class="sr-only">(opens in a new tab)</span>'), box)).toEqual([])
    const clamp = host({ box: () => rect(0, 0, 200, 40), lines: () => [LINE, rect(10, 40, 110, 60)] })
    expect(measureZones(page('<p>Two lines, one shown</p>'), clamp)).toHaveLength(1)
  })
})

describe('browserZoneHost', () => {
  it('counts all text as visible when checkVisibility is missing', () => {
    const element = document.createElement('p')
    Object.defineProperty(element, 'checkVisibility', { value: undefined })
    expect(browserZoneHost().visible(element)).toBe(true)
  })

  it('asks checkVisibility about opacity and visibility too', () => {
    const element = document.createElement('p')
    element.checkVisibility = (options) => !(options?.opacityProperty && options.visibilityProperty)
    expect(browserZoneHost().visible(element)).toBe(false)
  })
})
