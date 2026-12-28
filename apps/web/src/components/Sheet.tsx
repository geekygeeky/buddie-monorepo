import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react'
import { createPortal } from 'react-dom'

type SheetProps = {
  open: boolean
  onClose: () => void
  title?: ReactNode
  description?: ReactNode
  children: ReactNode
  wide?: boolean
}

/**
 * Bottom sheet on mobile, centered modal on desktop.
 * Drag the handle down to dismiss on touch devices.
 */
export default function Sheet({ open, onClose, title, description, children, wide = false }: SheetProps) {
  const [dragY, setDragY] = useState<number | null>(null)
  const startY = useRef<number | null>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [open, onClose])

  useEffect(() => {
    if (!open) setDragY(null)
  }, [open])

  if (!open) return null

  function handleTouchStart(event: TouchEvent) {
    startY.current = event.touches[0]?.clientY ?? null
  }

  function handleTouchMove(event: TouchEvent) {
    if (startY.current === null) return
    const delta = (event.touches[0]?.clientY ?? 0) - startY.current
    setDragY(Math.max(0, delta))
  }

  function handleTouchEnd() {
    if (dragY !== null && dragY > 110) onClose()
    setDragY(null)
    startY.current = null
  }

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center" role="dialog" aria-modal="true">
      <div className="animate-fade-in absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />

      <div
        className={`sheet-anim relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-line bg-paper shadow-2xl md:max-h-[85dvh] md:rounded-3xl ${
          wide ? 'md:max-w-2xl' : 'md:max-w-lg'
        } ${dragY === null ? 'transition-transform duration-200' : ''}`}
        style={dragY !== null ? { transform: `translateY(${dragY}px)` } : undefined}
      >
        <div
          className="shrink-0 touch-none px-5 pb-1 pt-2.5 md:hidden"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div className="mx-auto h-1.5 w-10 rounded-full bg-line" />
        </div>

        {(title || description) && (
          <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-3 md:px-6 md:pt-5">
            <div>
              {title && <h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>}
              {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="grid size-8 shrink-0 place-items-center rounded-full bg-cream text-muted transition-colors hover:text-ink"
              aria-label="Close"
            >
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        )}

        <div className="overflow-y-auto overscroll-contain px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-1 md:px-6 md:pb-6">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  )
}
