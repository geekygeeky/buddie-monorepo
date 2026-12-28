import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../components/Icon'
import { api } from '../../lib/api'
import { Card, Chip, PageHeader } from '../ui'

type UsageRow = {
  id: string
  feature: string
  model: string
  credits: number
  status: string
  note: string | null
  allowanceCredits: number
  balanceCredits: number
  createdAt: string
}

type CreditState = {
  balance: number
  plan: string
  planName: string
  period: string
  allowanceLimit: number
  allowanceUsed: number
  allowanceRemaining: number
  usedToday: number
  usage: UsageRow[]
}

function featureLabel(feature: string) {
  if (feature === 'extract') return 'Inbox extraction'
  if (feature === 'briefing') return 'Daily briefing'
  if (feature === 'report') return 'Weekly report'
  return feature
}

function statusTone(status: string): 'muted' | 'ember' | 'green' {
  if (status === 'charged') return 'green'
  if (status === 'refunded' || status === 'failed') return 'ember'
  return 'muted'
}

function fmtWhen(iso: string) {
  const d = new Date(iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function Credits() {
  const [state, setState] = useState<CreditState | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api<CreditState>('/api/ai/credits/usage?limit=100')
      .then(setState)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load credits.'))
  }, [])

  const pct = state
    ? Math.min(100, (state.allowanceUsed / Math.max(1, state.allowanceLimit)) * 100)
    : 0

  return (
    <div>
      <PageHeader
        title="AI credits"
        subtitle="Your daily allowance, purchased credits and how they've been used."
        action={
          <Link
            to="/app/billing"
            className="inline-flex min-w-30 sm:min-w-fit items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[12.5px] font-semibold text-paper active:scale-95"
          >
            <Icon name="spark" className="size-3.5" /> Get credits
          </Link>
        }
      />

      {error && (
        <div className="mb-4 rounded-2xl border border-ember/30 bg-ember-soft px-4 py-3 text-[12.5px] text-ember-deep">
          {error}
        </div>
      )}

      {!state && !error && (
        <p className="py-10 text-center text-sm text-muted">Loading credits…</p>
      )}

      {state && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card className="p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                Daily allowance
              </p>
              <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight">
                {state.allowanceRemaining}
                <span className="text-base font-normal text-muted"> / {state.allowanceLimit}</span>
              </p>
              <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-cream">
                <div className="h-full rounded-full bg-ember" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1.5 text-[11.5px] text-muted">
                {state.allowanceUsed} used today · resets at 00:00 UTC
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                Purchased credits
              </p>
              <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight">{state.balance}</p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
                Used after your daily allowance runs out. They don&apos;t expire.
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Plan</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight">{state.planName}</p>
              <p className="mt-0.5 text-[11.5px] text-muted">
                {state.allowanceLimit} credits of daily allowance
              </p>
              {state.plan !== 'momentum' && (
                <p className="mt-1 text-[11.5px] text-muted">
                  {state.plan === 'pro'
                    ? 'Momentum doubles it to 50 a day.'
                    : 'Pro gives 25 a day, Momentum 50.'}
                </p>
              )}
              <Link
                to="/app/billing"
                className="mt-2 inline-flex text-[12px] font-medium text-ember hover:text-ember-deep"
              >
                {state.plan === 'free' ? 'Upgrade plan' : 'Manage plan'}
              </Link>
            </Card>
          </div>

          <Card className="mt-4 overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-line/70 px-4 py-3.5">
              <p className="text-[13px] font-semibold">Activity</p>
              <span className="text-[11.5px] text-muted">{state.usage.length} calls</span>
            </div>

            {state.usage.length === 0 ? (
              <p className="px-4 py-10 text-center text-[13px] text-muted">
                No AI usage yet. Capture something in your Inbox or generate a daily briefing.
              </p>
            ) : (
              <ul className="divide-y divide-line/70">
                {state.usage.map((row) => (
                  <li key={row.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-cream text-ink">
                      <Icon name={row.feature === 'briefing' ? 'sun' : 'spark'} className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">{featureLabel(row.feature)}</p>
                      <p className="mt-0.5 truncate text-[11px] text-muted">
                        {fmtWhen(row.createdAt)} · {row.model.split('/').pop()}
                        {row.balanceCredits > 0 && row.allowanceCredits > 0
                          ? ` · ${row.allowanceCredits} allowance + ${row.balanceCredits} purchased`
                          : row.balanceCredits > 0
                            ? ' · purchased credits'
                            : ' · daily allowance'}
                      </p>
                    </div>
                    <span className="shrink-0 text-[13px] font-semibold tabular-nums">
                      {row.status === 'refunded' ? '+ ' : '− '}
                      {row.credits}
                    </span>
                    <Chip tone={statusTone(row.status)}>{row.status}</Chip>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <p className="mt-4 text-center text-[11.5px] text-muted">
            Your plan includes {state.allowanceLimit} credits of daily allowance. Once that&apos;s used, AI calls
            draw from your purchased credits. Every call costs at least 1 credit; failed calls are refunded.
          </p>
        </>
      )}
    </div>
  )
}
