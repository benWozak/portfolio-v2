import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { useTheme } from 'next-themes'
import { CursorBackground } from '@/components/background/CursorBackground'
import { createEngine } from '@/components/background/engine'

vi.mock('next-themes', () => ({
  useTheme: vi.fn(),
}))

vi.mock('@/components/background/engine', () => ({
  createEngine: vi.fn(),
}))

vi.mock('@/components/background/effects/circuit', () => ({
  createCircuit: vi.fn(),
}))

const engine = { setTheme: vi.fn(), destroy: vi.fn() }

function setTheme(resolvedTheme: 'dark' | 'light') {
  vi.mocked(useTheme).mockReturnValue({ resolvedTheme } as ReturnType<typeof useTheme>)
}

function setReducedMotion(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  })
}

// The canvas is aria-hidden decoration, so there is no role or label to query by.
const canvasIn = (container: HTMLElement) => container.querySelector('[data-cursor-background]')

describe('CursorBackground', () => {
  beforeEach(() => {
    engine.setTheme.mockClear()
    engine.destroy.mockClear()
    vi.mocked(createEngine).mockReset().mockReturnValue(engine)
    setTheme('light')
    setReducedMotion(false)
  })

  afterEach(() => setReducedMotion(false))

  it('renders nothing and starts nothing when the effect is off', () => {
    const { container } = render(<CursorBackground effect="off" />)
    expect(canvasIn(container)).toBeNull()
    expect(createEngine).not.toHaveBeenCalled()
  })

  it('renders nothing when the visitor asks for reduced motion', () => {
    setReducedMotion(true)
    const { container } = render(<CursorBackground effect="circuit" />)
    expect(canvasIn(container)).toBeNull()
    expect(createEngine).not.toHaveBeenCalled()
  })

  it('renders a decorative canvas that cannot take clicks', () => {
    const { container } = render(<CursorBackground effect="circuit" />)
    const canvas = canvasIn(container)
    expect(canvas).toBeInstanceOf(HTMLCanvasElement)
    expect(canvas).toHaveAttribute('aria-hidden', 'true')
    expect(canvas).toHaveClass('pointer-events-none')
  })

  it('starts the engine on that canvas with the current theme', async () => {
    setTheme('dark')
    const { container } = render(<CursorBackground effect="circuit" />)
    await waitFor(() => expect(createEngine).toHaveBeenCalledTimes(1))
    expect(createEngine).toHaveBeenCalledWith(canvasIn(container), expect.any(Function), 'dark')
  })

  it('removes the canvas when the engine cannot start', async () => {
    vi.mocked(createEngine).mockReturnValue(null)
    const { container } = render(<CursorBackground effect="circuit" />)
    await waitFor(() => expect(canvasIn(container)).toBeNull())
  })

  it('passes a theme change on to the engine', async () => {
    const { rerender } = render(<CursorBackground effect="circuit" />)
    await waitFor(() => expect(createEngine).toHaveBeenCalledTimes(1))
    setTheme('dark')
    rerender(<CursorBackground effect="circuit" />)
    expect(engine.setTheme).toHaveBeenCalledWith('dark')
  })

  it('destroys the engine when it unmounts', async () => {
    const { unmount } = render(<CursorBackground effect="circuit" />)
    await waitFor(() => expect(createEngine).toHaveBeenCalledTimes(1))
    unmount()
    expect(engine.destroy).toHaveBeenCalledTimes(1)
  })
})
