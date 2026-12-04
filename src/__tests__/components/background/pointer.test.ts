import { describe, it, expect, vi, afterEach } from 'vitest'
import { createCursor, trackPointer } from '@/components/background/pointer'

function fire(target: EventTarget, type: string, props: Record<string, unknown> = {}) {
  target.dispatchEvent(Object.assign(new Event(type), props))
}

const touch = (identifier: number, clientX: number, clientY: number) => ({ identifier, clientX, clientY })

function setup(size = { width: 200, height: 100 }) {
  const onMove = vi.fn()
  const onBreak = vi.fn()
  const tracker = trackPointer({ size: () => size, onMove, onBreak })
  return { onMove, onBreak, tracker }
}

describe('trackPointer', () => {
  let dispose: (() => void) | undefined

  afterEach(() => {
    dispose?.()
    dispose = undefined
    vi.restoreAllMocks()
  })

  it('reports mouse positions in viewport uv with y pointing up', () => {
    const { onMove, tracker } = setup()
    dispose = tracker.dispose
    fire(window, 'pointermove', { pointerType: 'mouse', clientX: 50, clientY: 25 })
    expect(onMove).toHaveBeenCalledWith([0.25, 0.75])
  })

  it('ignores pointer events that come from touch', () => {
    const { onMove, tracker } = setup()
    dispose = tracker.dispose
    fire(window, 'pointermove', { pointerType: 'touch', clientX: 50, clientY: 25 })
    expect(onMove).not.toHaveBeenCalled()
  })

  it('starts a touch with a break, then follows that finger only', () => {
    const { onMove, onBreak, tracker } = setup()
    dispose = tracker.dispose
    fire(window, 'touchstart', { changedTouches: [touch(1, 20, 10)] })
    expect(onBreak).toHaveBeenCalledTimes(1)
    expect(onMove).toHaveBeenLastCalledWith([0.1, 0.9])

    fire(window, 'touchstart', { changedTouches: [touch(2, 180, 90)] })
    fire(window, 'touchmove', { changedTouches: [touch(2, 160, 80)] })
    expect(onMove).toHaveBeenCalledTimes(1)

    fire(window, 'touchmove', { changedTouches: [touch(1, 100, 50)] })
    expect(onMove).toHaveBeenLastCalledWith([0.5, 0.5])
  })

  it('breaks the stroke when the followed finger lifts, and follows the next one', () => {
    const { onMove, onBreak, tracker } = setup()
    dispose = tracker.dispose
    fire(window, 'touchstart', { changedTouches: [touch(1, 20, 10)] })
    fire(window, 'touchend', { changedTouches: [touch(1, 20, 10)] })
    expect(onBreak).toHaveBeenCalledTimes(2)

    fire(window, 'touchstart', { changedTouches: [touch(5, 100, 50)] })
    expect(onMove).toHaveBeenLastCalledWith([0.5, 0.5])
  })

  it('breaks the stroke when the mouse leaves the document', () => {
    const { onBreak, tracker } = setup()
    dispose = tracker.dispose
    fire(document.documentElement, 'mouseleave')
    expect(onBreak).toHaveBeenCalledTimes(1)
  })

  it('ignores input while the canvas has no size', () => {
    const { onMove, tracker } = setup({ width: 0, height: 0 })
    dispose = tracker.dispose
    fire(window, 'pointermove', { pointerType: 'mouse', clientX: 50, clientY: 25 })
    expect(onMove).not.toHaveBeenCalled()
  })

  it('listens passively, so it can never block scrolling', () => {
    const add = vi.spyOn(window, 'addEventListener')
    const { tracker } = setup()
    dispose = tracker.dispose
    const types = ['pointermove', 'touchstart', 'touchmove', 'touchend', 'touchcancel']
    for (const type of types) {
      const call = add.mock.calls.find(([name]) => name === type)
      expect(call?.[2]).toEqual({ passive: true })
    }
  })

  it('stops listening on dispose', () => {
    const { onMove, onBreak, tracker } = setup()
    tracker.dispose()
    fire(window, 'pointermove', { pointerType: 'mouse', clientX: 50, clientY: 25 })
    fire(window, 'touchstart', { changedTouches: [touch(1, 20, 10)] })
    fire(document.documentElement, 'mouseleave')
    expect(onMove).not.toHaveBeenCalled()
    expect(onBreak).not.toHaveBeenCalled()
  })
})

describe('createCursor', () => {
  it('has no segment after the first position', () => {
    const cursor = createCursor()
    cursor.move([0.1, 0.1])
    expect(cursor.take()).toBeNull()
  })

  it('returns the movement since the last take, once', () => {
    const cursor = createCursor()
    cursor.move([0.1, 0.1])
    cursor.take()
    cursor.move([0.2, 0.3])
    expect(cursor.take()).toEqual([[0.1, 0.1], [0.2, 0.3]])
    expect(cursor.take()).toBeNull()
  })

  it('joins several moves between takes into one segment', () => {
    const cursor = createCursor()
    cursor.move([0.1, 0.1])
    cursor.move([0.2, 0.2])
    cursor.move([0.4, 0.5])
    expect(cursor.take()).toEqual([[0.1, 0.1], [0.4, 0.5]])
  })

  it('starts over after a cut, so there is no streak from the old position', () => {
    const cursor = createCursor()
    cursor.move([0.1, 0.1])
    cursor.cut()
    cursor.move([0.9, 0.9])
    expect(cursor.take()).toBeNull()
    cursor.move([0.8, 0.9])
    expect(cursor.take()).toEqual([[0.9, 0.9], [0.8, 0.9]])
  })
})
