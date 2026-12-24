import { useEffect, useRef, useState, type ReactNode } from 'react'
import Icon from '../components/Icon'

const MAX_PULL = 110
const THRESHOLD = 64
const RESISTANCE = 0.45

type PullToRefreshProps = {
  children: ReactNode
  onRefresh: () => Promise<void>
}

/**
 * Native-style pull-to-refresh for touch screens.
 *
 * The gesture drives DOM transforms directly (no React re-render per touch
 * move), with rubber-band resistance. Crossing the threshold arms the
 * indicator; releasing runs `onRefresh` with a minimum spinner time.
 */
export default function PullToRefresh({ children, onRefresh }: PullToRefreshProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const indicatorRef = useRef<HTMLDivElement>(null)
  const pullRef = useRef(0)
  const startYRef = useRef<number | null>(null)
  const refreshingRef = useRef(false)
  const clearTransformTimer = useRef<number | undefined>(undefined)
  const onRefreshRef = useRef(onRefresh)
  onRefreshRef.current = onRefresh

  const [armed, setArmed] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return

    const enabled = () => window.matchMedia('(max-width: 1023px)').matches

    function applyPull(distance: number, animate = false) {
      pullRef.current = distance
      const content = contentRef.current
      const indicator = indicatorRef.current
      window.clearTimeout(clearTransformTimer.current)

      if (content) {
        content.style.transition = animate ? 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none'

        if (distance > 0) {
          content.style.transform = `translateY(${distance}px)`
        } else if (animate) {
          // Spring back, then drop the inline transform entirely: a lingering
          // `translateY(0)` still makes this element the containing block for
          // fixed descendants (the note editor) and traps their z-index.
          content.style.transform = 'translateY(0px)'
          clearTransformTimer.current = window.setTimeout(() => {
            if (pullRef.current === 0 && content) {
              content.style.transition = 'none'
              content.style.transform = ''
            }
          }, 300)
        } else {
          content.style.transform = ''
        }
      }
      if (indicator) {
        indicator.style.transition = animate
          ? 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease'
          : 'opacity 120ms ease'
        indicator.style.opacity = String(Math.min(1, distance / 40))
        indicator.style.transform = `translateY(${Math.max(distance - 46, -40)}px) rotate(${distance * 2.6}deg)`
      }
    }

    async function runRefresh() {
      refreshingRef.current = true
      setRefreshing(true)
      setArmed(false)
      applyPull(52, true)

      const started = Date.now()
      try {
        await onRefreshRef.current()
      } catch {
        // page-level errors are handled by the error boundary
      }
      const elapsed = Date.now() - started
      if (elapsed < 500) await new Promise((resolve) => setTimeout(resolve, 500 - elapsed))

      applyPull(0, true)
      refreshingRef.current = false
      setRefreshing(false)
    }

    function onTouchStart(event: TouchEvent) {
      if (refreshingRef.current || !enabled() || event.touches.length !== 1) return
      if (window.scrollY > 0) return
      const target = event.target as HTMLElement | null
      if (target?.closest('[data-no-pull]')) return
      startYRef.current = event.touches[0]?.clientY ?? null
    }

    function onTouchMove(event: TouchEvent) {
      if (startYRef.current === null || refreshingRef.current) return
      const y = event.touches[0]?.clientY ?? 0
      const delta = y - startYRef.current

      if (delta <= 0 || window.scrollY > 0) {
        if (pullRef.current !== 0) {
          applyPull(0)
          setArmed(false)
        }
        return
      }

      event.preventDefault()
      const distance = Math.min(MAX_PULL, delta * RESISTANCE)
      applyPull(distance)

      const isArmed = distance >= THRESHOLD
      setArmed((previous) => (previous === isArmed ? previous : isArmed))
    }

    function onTouchEnd() {
      if (startYRef.current === null) return
      startYRef.current = null
      if (refreshingRef.current) return

      if (pullRef.current >= THRESHOLD) {
        void runRefresh()
      } else {
        applyPull(0, true)
        setArmed(false)
      }
    }

    root.addEventListener('touchstart', onTouchStart, { passive: true })
    root.addEventListener('touchmove', onTouchMove, { passive: false })
    root.addEventListener('touchend', onTouchEnd)
    root.addEventListener('touchcancel', onTouchEnd)

    return () => {
      window.clearTimeout(clearTransformTimer.current)
      root.removeEventListener('touchstart', onTouchStart)
      root.removeEventListener('touchmove', onTouchMove)
      root.removeEventListener('touchend', onTouchEnd)
      root.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [])

  return (
    <div ref={rootRef} className="relative">
      <div
        ref={indicatorRef}
        className="pointer-events-none absolute inset-x-0 top-0 z-0 flex justify-center opacity-0"
        aria-hidden="true"
      >
        <span
          className={`grid size-9 place-items-center rounded-full border border-line bg-white text-ember shadow-sm transition-shadow ${
            refreshing ? 'ptr-spin' : ''
          } ${armed ? 'ring-2 ring-ember/25' : ''}`}
        >
          <Icon name="spark" className="size-4" />
        </span>
      </div>
      <div ref={contentRef} className="relative">
        {children}
      </div>
    </div>
  )
}
