import { Component, useEffect, useState, type ReactNode } from 'react'
import Icon, { type IconName } from '../components/Icon'

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h1 className="wrap-break-word text-2xl font-semibold tracking-[-0.02em] md:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function Card({
  children,
  className = '',
  dataTour,
}: {
  children: ReactNode
  className?: string
  /** Optional `data-tour` target id used by the guided tour. */
  dataTour?: string
}) {
  // If the caller supplies its own background utility, don't also apply bg-white:
  // both classes end up in the stylesheet with bg-white emitted later, so it would win
  // (and `.surface-dark` resets --color-white to #fff).
  const hasOwnBg = /(?:^|\s)(?:!?bg-)/.test(className)
  return (
    <div data-tour={dataTour} className={`rounded-2xl border border-line ${hasOwnBg ? '' : 'bg-white'} ${className}`}>
      {children}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: IconName
  title: string
  body: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-12 text-center">
      <span className="grid size-11 place-items-center rounded-2xl bg-cream text-muted">
        <Icon name={icon} className="size-5" />
      </span>
      <p className="mt-4 text-sm font-semibold">{title}</p>
      <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-muted">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Avatar({ name, src, size = 36 }: { name: string | null; src?: string | null; size?: number }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  useEffect(() => {
    setFailedSrc(null)
  }, [src])

  const initials = (name ?? '')
    .split(' ')
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()

  const showImage = Boolean(src) && failedSrc !== src

  if (showImage && src) {
    return (
      <img
        src={src}
        alt={name ?? 'User'}
        width={size}
        height={size}
        className="rounded-full object-cover"
        style={{ width: size, height: size }}
        onError={() => setFailedSrc(src)}
      />
    )
  }

  return (
    <span
      aria-label={name ?? 'User'}
      className="grid shrink-0 place-items-center rounded-full bg-ink text-paper"
      style={{ width: size, height: size }}
    >
      {initials ? (
        <span className="font-semibold" style={{ fontSize: Math.max(10, Math.round(size * 0.34)) }}>
          {initials}
        </span>
      ) : (
        <Icon name="user" className="size-[52%]" />
      )}
    </span>
  )
}

export function Chip({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'ember' | 'green' }) {
  const tones = {
    muted: 'bg-cream text-muted',
    ember: 'bg-ember-soft text-ember-deep',
    green: 'bg-moss-soft text-moss',
  }
  return <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${tones[tone]}`}>{children}</span>
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-cream">
      <div
        className="h-full rounded-full bg-ember transition-[width] duration-500"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  )
}

type BoundaryState = { error: Error | null }

/**
 * Catches page-level errors so the app shell (tabs, sidebar) never disappears.
 */
export class PageErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex flex-col items-center rounded-2xl border border-line bg-white px-6 py-12 text-center">
          <span className="grid size-11 place-items-center rounded-2xl bg-ember-soft text-ember-deep">
            <Icon name="spark" className="size-5" />
          </span>
          <p className="mt-4 text-sm font-semibold">This page hit a snag</p>
          <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-muted">
            {this.state.error.message || 'Something went wrong while rendering.'}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="mt-4 rounded-full bg-ink px-4 py-2 text-[12.5px] font-semibold text-paper active:scale-95"
          >
            Try again
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

export function RoundCheck({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: () => void
  label?: string
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      aria-pressed={checked}
      aria-label={label ?? (checked ? 'Mark as not done' : 'Mark as done')}
      className={`grid size-5 shrink-0 place-items-center rounded-full border transition-all active:scale-90 ${
        checked
          ? 'border-ember bg-ember text-paper'
          : 'border-line bg-white text-transparent hover:border-ember/50'
      }`}
    >
      <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="m5 12 4.5 4.5L19 7" />
      </svg>
    </button>
  )
}
