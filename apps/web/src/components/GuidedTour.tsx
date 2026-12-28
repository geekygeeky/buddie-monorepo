import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import Icon from './Icon'
import { GUIDED_TOUR_STEPS } from '../lib/guided-tour'

type GuidedTourProps = {
  open: boolean
  onClose: () => void
}

type Box = { top: number; left: number; width: number; height: number }

const CARD_WIDTH = 340
const CARD_ESTIMATED_HEIGHT = 250
const EDGE = 16
/** Space reserved at the bottom for the mobile tour card. */
const MOBILE_CARD_SPACE = 300
const MOBILE_EDGE = 12

function sameBox(a: Box | null, b: Box | null): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return (
    Math.abs(a.top - b.top) < 1 &&
    Math.abs(a.left - b.left) < 1 &&
    Math.abs(a.width - b.width) < 1 &&
    Math.abs(a.height - b.height) < 1
  )
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

/**
 * The guided tour. Unlike the walkthrough, this navigates to each section and
 * spotlights the actual control (matched by `data-tour`), explaining what it
 * does and how to use it. It can be replayed from Settings.
 */
export default function GuidedTour({ open, onClose }: GuidedTourProps) {
  const [index, setIndex] = useState(0)
  const [box, setBox] = useState<Box | null>(null)
  const [viewport, setViewport] = useState({ width: 1024, height: 768 })
  const navigate = useNavigate()
  const location = useLocation()
  const nextRef = useRef<HTMLButtonElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const pathRef = useRef(location.pathname)
  pathRef.current = location.pathname

  const step = GUIDED_TOUR_STEPS[index]

  // Start from the first step each time the tour is opened.
  useEffect(() => {
    if (open) setIndex(0)
  }, [open])

  const close = useCallback(() => {
    onCloseRef.current()
  }, [])

  // Navigate to the step's page. Doing this here (rather than on click) keeps
  // the step index as the single source of truth.
  useEffect(() => {
    if (!open) return
    if (pathRef.current !== step.path) navigate(step.path)
  }, [open, step.path, navigate])

  // Measure the spotlighted element. The target may not exist yet (route is
  // lazy-loaded or the page is still rendering), so poll until it appears.
  useEffect(() => {
    if (!open) {
      setBox(null)
      return
    }
    let cancelled = false
    const selector = `[data-tour="${step.target}"]`
    const startedAt = Date.now()

    function readBox(): Box | null {
      const el = document.querySelector(selector)
      if (!el) return null
      const rect = el.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) return null
      return { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
    }

    function measure(scrollIntoView: boolean) {
      if (cancelled) return
      const el = document.querySelector(selector) as HTMLElement | null
      if (el && scrollIntoView && typeof el.scrollIntoView === 'function') {
        const rect = el.getBoundingClientRect()
        const mobile = window.innerWidth < 640
        const topLimit = mobile ? 72 : 24
        // Keep the target clear of the card at the bottom on mobile.
        const bottomLimit = window.innerHeight - (mobile ? MOBILE_CARD_SPACE : 24)
        if (rect.top < topLimit || rect.bottom > bottomLimit) {
          const center = rect.top + rect.height / 2
          const desiredCenter = topLimit + Math.max(0, bottomLimit - topLimit) / 2
          const delta = center - desiredCenter
          try {
            window.scrollBy({ top: delta, behavior: 'auto' })
          } catch {
            // Very old browsers / test environments: fall back to the plain API.
            try {
              el.scrollIntoView({ block: 'center', behavior: 'auto' })
            } catch {
              // jsdom does not implement scrolling.
            }
          }
        }
      }
      const next = readBox()
      if (!cancelled) setBox((current) => (sameBox(current, next) ? current : next))
    }

    measure(true)
    const poll = window.setInterval(() => {
      const found = readBox()
      if (found) {
        // Re-measure immediately once the element appears.
        measure(true)
      } else if (Date.now() - startedAt > 2500) {
        setBox((current) => (current === null ? current : null))
      }
    }, 150)
    const onViewport = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight })
      measure(false)
    }
    onViewport()
    window.addEventListener('resize', onViewport)
    window.addEventListener('scroll', onViewport, true)

    return () => {
      cancelled = true
      window.clearInterval(poll)
      window.removeEventListener('resize', onViewport)
      window.removeEventListener('scroll', onViewport, true)
    }
  }, [open, index, step.target, location.pathname])

  // Keyboard controls: Escape closes, arrows move between steps.
  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        close()
      } else if (event.key === 'ArrowRight') {
        setIndex((current) => Math.min(GUIDED_TOUR_STEPS.length - 1, current + 1))
      } else if (event.key === 'ArrowLeft') {
        setIndex((current) => Math.max(0, current - 1))
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, close])

  // Move focus into the tour when it opens or the step changes so keyboard
  // users are not left behind the overlay.
  useEffect(() => {
    if (open) nextRef.current?.focus()
  }, [open, index])

  if (!open) return null

  const isFirst = index === 0
  const isLast = index === GUIDED_TOUR_STEPS.length - 1
  const isMobile = viewport.width < 640

  let cardStyle: CSSProperties
  if (isMobile) {
    cardStyle = { left: EDGE, right: EDGE, bottom: `max(${EDGE}px, env(safe-area-inset-bottom))` }
  } else if (box) {
    const below = box.top + box.height + EDGE
    const fitsBelow = below + CARD_ESTIMATED_HEIGHT <= viewport.height - EDGE
    const top = fitsBelow ? below : Math.max(EDGE, box.top - CARD_ESTIMATED_HEIGHT - EDGE)
    const left = clamp(
      box.left + box.width / 2 - CARD_WIDTH / 2,
      EDGE,
      viewport.width - CARD_WIDTH - EDGE,
    )
    cardStyle = { top, left, width: CARD_WIDTH }
  } else {
    cardStyle = {
      top: '50%',
      left: '50%',
      width: CARD_WIDTH,
      transform: 'translate(-50%, -50%)',
    }
  }

  const spotlightPad = isMobile ? 8 : 6
  const hasSpotlight = box !== null
  const ringRadius = isMobile ? 18 : 16

  return createPortal(
    <div
      className="fixed inset-0 z-[80]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guided-tour-title"
    >
      {/* Dimmed backdrop. The spotlight below cuts a hole over the target. */}
      <div
        aria-hidden="true"
        className={`animate-fade-in fixed inset-0 z-[80] ${hasSpotlight ? '' : 'bg-black/60'}`}
        onClick={(event) => {
          // Clicking the dimmed page outside the spotlight closes the tour.
          // Clicks inside the spotlight hole are ignored (and blocked from
          // reaching the page below).
          if (box) {
            const x = event.clientX
            const y = event.clientY
            const inside =
              x >= box.left - spotlightPad &&
              x <= box.left + box.width + spotlightPad &&
              y >= box.top - spotlightPad &&
              y <= box.top + box.height + spotlightPad
            if (inside) return
          }
          close()
        }}
      />
      {box && (
        <>
          {/* Pulsing halo so the target reads clearly on small screens. */}
          <div
            aria-hidden="true"
            className="tour-halo pointer-events-none fixed z-[81]"
            style={{
              top: box.top - spotlightPad,
              left: box.left - spotlightPad,
              width: box.width + spotlightPad * 2,
              height: box.height + spotlightPad * 2,
              borderRadius: ringRadius,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed z-[81] transition-all duration-200"
            style={{
              top: box.top - spotlightPad,
              left: box.left - spotlightPad,
              width: box.width + spotlightPad * 2,
              height: box.height + spotlightPad * 2,
              borderRadius: ringRadius,
              boxShadow: `0 0 0 ${isMobile ? 3 : 2}px var(--color-ember), 0 0 0 9999px rgba(0, 0, 0, ${isMobile ? 0.66 : 0.55})`,
            }}
          />
        </>
      )}

      <div
        className="animate-fade-in fixed z-[82] rounded-3xl border border-line bg-paper p-4 shadow-2xl sm:p-5"
        style={cardStyle}
      >
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            Guided tour · {index + 1} of {GUIDED_TOUR_STEPS.length}
          </p>
          <button
            type="button"
            onClick={close}
            aria-label="Close guided tour"
            className="grid size-7 shrink-0 place-items-center rounded-full bg-cream text-muted transition-colors hover:text-ink"
          >
            <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div key={step.id} className="mt-3 flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-ember-soft text-ember-deep">
            <Icon name={step.icon} className="size-4.5" />
          </span>
          <div className="min-w-0">
            <h2 id="guided-tour-title" className="text-[17px] font-semibold tracking-[-0.01em]">
              {step.title}
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink/75">{step.body}</p>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-1.5" aria-label="Guided tour progress">
          {GUIDED_TOUR_STEPS.map((item, dot) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setIndex(dot)}
              aria-label={`Go to step ${dot + 1}: ${item.title}`}
              aria-current={dot === index ? 'step' : undefined}
              className={`h-1.5 rounded-full transition-all ${
                dot === index ? 'w-5 bg-ember' : 'w-1.5 bg-line hover:bg-muted/40'
              }`}
            />
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={close}
            className="rounded-full px-2 py-2 text-[12.5px] font-medium text-muted transition-colors hover:text-ink"
          >
            Skip
          </button>
          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setIndex((current) => Math.max(0, current - 1))}
                className="rounded-full border border-line bg-white px-4 py-2 text-[12.5px] font-medium text-ink active:scale-95"
              >
                Back
              </button>
            )}
            <button
              ref={nextRef}
              type="button"
              onClick={() => {
                if (isLast) {
                  close()
                  return
                }
                setIndex((current) => Math.min(GUIDED_TOUR_STEPS.length - 1, current + 1))
              }}
              className="rounded-full bg-ink px-5 py-2 text-[12.5px] font-semibold text-paper active:scale-95"
            >
              {isLast ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
