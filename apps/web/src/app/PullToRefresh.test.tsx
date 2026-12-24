import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PullToRefresh from './PullToRefresh'

const originalMatchMedia = window.matchMedia

function matchesMedia(query: string) {
  return {
    matches: query.includes('max-width'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  } as MediaQueryList
}

beforeEach(() => {
  vi.useFakeTimers()
  window.matchMedia = matchesMedia as typeof window.matchMedia
})

afterEach(() => {
  vi.useRealTimers()
  window.matchMedia = originalMatchMedia
})

function contentDiv(): HTMLElement {
  return screen.getByText('content').parentElement as HTMLElement
}

function rootDiv(): HTMLElement {
  return contentDiv().parentElement as HTMLElement
}

describe('PullToRefresh', () => {
  it('tracks the pull and removes the transform after springing back', () => {
    render(
      <PullToRefresh onRefresh={async () => undefined}>
        <div>content</div>
      </PullToRefresh>,
    )

    fireEvent.touchStart(rootDiv(), { touches: [{ clientY: 0 }] })
    fireEvent.touchMove(rootDiv(), { touches: [{ clientY: 100 }] })
    expect(contentDiv().style.transform).toContain('translateY')

    fireEvent.touchEnd(rootDiv())
    vi.advanceTimersByTime(350)

    // A lingering translateY(0) would make this element a containing block
    // and break fixed-position children (the note editor).
    expect(contentDiv().style.transform).toBe('')
  })

  it('refreshes past the threshold and clears the transform afterwards', async () => {
    const onRefresh = vi.fn(async () => undefined)
    render(
      <PullToRefresh onRefresh={onRefresh}>
        <div>content</div>
      </PullToRefresh>,
    )

    fireEvent.touchStart(rootDiv(), { touches: [{ clientY: 0 }] })
    fireEvent.touchMove(rootDiv(), { touches: [{ clientY: 220 }] })
    fireEvent.touchEnd(rootDiv())

    await vi.advanceTimersByTimeAsync(1000)

    expect(onRefresh).toHaveBeenCalled()
    expect(contentDiv().style.transform).toBe('')
  })
})
