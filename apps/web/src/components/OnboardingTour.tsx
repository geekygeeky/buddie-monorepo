import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon'
import { ONBOARDING_STEPS, markOnboarded } from '../lib/onboarding'

type OnboardingTourProps = {
  open: boolean
  onClose: () => void
  /** Called when the user finishes the last step (as opposed to skipping). */
  onFinish?: () => void
}

/**
 * A short first-run walkthrough of Buddie's main sections.
 *
 * Rendered as a bottom sheet on mobile and a centered card on desktop, the same
 * shape as `Sheet`, but with its own layout so the step icon, progress dots and
 * Back / Next controls stay in one place. Closing it (Skip, Escape, the close
 * button or finishing the last step) marks the tour as seen so it doesn't
 * reappear on the next visit.
 */
export default function OnboardingTour({ open, onClose, onFinish }: OnboardingTourProps) {
  const [index, setIndex] = useState(0)
  // Parents usually pass an inline arrow for `onClose`; keep the latest one in
  // a ref so the keydown / scroll-lock effect only reruns when `open` flips.
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  // Always start from the first step whenever the tour is (re)opened.
  useEffect(() => {
    if (open) setIndex(0)
  }, [open])

  useEffect(() => {
    if (!open) return
    function close() {
      markOnboarded()
      onCloseRef.current()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close()
      } else if (event.key === 'ArrowRight') {
        setIndex((current) => Math.min(ONBOARDING_STEPS.length - 1, current + 1))
      } else if (event.key === 'ArrowLeft') {
        setIndex((current) => Math.max(0, current - 1))
      }
    }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  if (!open) return null

  const step = ONBOARDING_STEPS[index]
  const isFirst = index === 0
  const isLast = index === ONBOARDING_STEPS.length - 1

  function finish() {
    markOnboarded()
    onCloseRef.current()
  }

  function handleNext() {
    if (isLast) {
      markOnboarded()
      onFinish?.()
      onCloseRef.current()
      return
    }
    setIndex((current) => Math.min(ONBOARDING_STEPS.length - 1, current + 1))
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center md:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="animate-fade-in absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={finish} />

      <div className="sheet-anim relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-line bg-paper shadow-2xl md:max-h-[85dvh] md:max-w-lg md:rounded-3xl">
        <div className="flex items-center justify-between px-5 pt-4 md:px-6 md:pt-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            Getting started · {index + 1} of {ONBOARDING_STEPS.length}
          </p>
          <button
            type="button"
            onClick={finish}
            aria-label="Close tour"
            className="grid size-8 shrink-0 place-items-center rounded-full bg-cream text-muted transition-colors hover:text-ink"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain px-5 pb-2 pt-4 md:px-6 md:pt-5">
          <div key={step.id} className="animate-fade-in">
            <span className="grid size-12 place-items-center rounded-2xl bg-ember-soft text-ember-deep">
              <Icon name={step.icon} className="size-5.5" />
            </span>
            <h2 id="onboarding-title" className="mt-4 text-[21px] font-semibold tracking-[-0.02em] md:text-[23px]">
              {step.title}
            </h2>
            <p className="mt-2 text-[13.5px] leading-relaxed text-ink/75">{step.body}</p>
            {step.tip && (
              <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-line bg-cream px-3.5 py-3">
                <Icon name="spark" className="mt-0.5 size-3.5 shrink-0 text-ember" />
                <p className="text-[12px] leading-relaxed text-ink/75">{step.tip}</p>
              </div>
            )}
          </div>

          <div className="mt-5 flex items-center gap-1.5" aria-label="Tour progress">
            {ONBOARDING_STEPS.map((item, dot) => (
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
        </div>

        <div className="flex items-center justify-between gap-3 px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-4 md:px-6 md:pb-6">
          <button
            type="button"
            onClick={finish}
            className="rounded-full px-2 py-2 text-[12.5px] font-medium text-muted transition-colors hover:text-ink"
          >
            Skip tour
          </button>
          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setIndex((current) => Math.max(0, current - 1))}
                className="rounded-full border border-line bg-white px-4 py-2.5 text-[13px] font-medium text-ink active:scale-95"
              >
                Back
              </button>
            )}
            <button
              type="button"
              onClick={handleNext}
              className="rounded-full bg-ink px-5 py-2.5 text-[13px] font-semibold text-paper active:scale-95"
            >
              {isLast ? 'Get started' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
