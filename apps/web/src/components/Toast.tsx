import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon'
import { uid } from '../lib/storage'

export type ToastVariant = 'default' | 'success' | 'error'

export type ToastInput = {
  title: string
  description?: string
  variant?: ToastVariant
}

type ToastRecord = ToastInput & { id: string; createdAt: number }

const DURATION = 3600
const DEDUPE_WINDOW = 3000
const MAX_VISIBLE = 3

let toasts: ToastRecord[] = []
const listeners = new Set<(items: ToastRecord[]) => void>()

function emit() {
  for (const listener of listeners) listener(toasts)
}

export function dismissToast(id: string) {
  toasts = toasts.filter((item) => item.id !== id)
  emit()
}

/**
 * Show a toast from anywhere - components, hooks or plain modules.
 * Repeated identical toasts within a few seconds are collapsed.
 */
export function toast(input: ToastInput): string {
  const recent = toasts.find(
    (item) => item.title === input.title && Date.now() - item.createdAt < DEDUPE_WINDOW,
  )
  if (recent) return recent.id

  const record: ToastRecord = { id: uid(), createdAt: Date.now(), ...input }
  toasts = [...toasts.slice(-(MAX_VISIBLE - 1)), record]
  emit()
  window.setTimeout(() => dismissToast(record.id), DURATION)
  return record.id
}

const variantStyles: Record<ToastVariant, { icon: 'spark' | 'check' | 'bell'; className: string }> = {
  default: { icon: 'spark', className: 'bg-ember-soft text-ember-deep' },
  success: { icon: 'check', className: 'bg-[#e6f1e9] text-[#3f7351]' },
  error: { icon: 'bell', className: 'bg-ember text-paper' },
}

/** Renders the global toast stack. Mount once near the app root. */
export function ToastProvider() {
  const [items, setItems] = useState<ToastRecord[]>(toasts)

  useEffect(() => {
    listeners.add(setItems)
    return () => {
      listeners.delete(setItems)
    }
  }, [])

  if (typeof document === 'undefined') return null

  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[80] flex flex-col items-center gap-2 px-4 pb-[max(env(safe-area-inset-bottom),92px)] lg:items-end lg:pb-6 lg:pr-6">
      {items.map((item) => {
        const variant = item.variant ?? 'default'
        const style = variantStyles[variant]
        return (
          <div
            key={item.id}
            role="status"
            className="toast-in pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-line bg-white/95 px-4 py-3 shadow-[0_16px_40px_-20px_rgb(25_23_18_/_0.5)] backdrop-blur-md"
          >
            <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${style.className}`}>
              <Icon name={style.icon} className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold">{item.title}</p>
              {item.description && (
                <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{item.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              aria-label="Dismiss"
              className="grid size-6 shrink-0 place-items-center rounded-full text-muted/60 active:scale-90 hover:text-ink"
            >
              <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        )
      })}
    </div>,
    document.body,
  )
}
