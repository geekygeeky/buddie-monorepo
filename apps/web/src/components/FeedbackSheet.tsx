import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import Sheet from './Sheet'
import { toast } from './Toast'
import { submitFeedback, type FeedbackKind } from '../lib/feedback'

const kinds: { value: FeedbackKind; label: string; placeholder: string }[] = [
  { value: 'bug', label: 'Bug', placeholder: 'Tell us what happened.' },
  { value: 'complaint', label: 'Complaint', placeholder: 'Tell us what frustrated you.' },
  { value: 'question', label: 'Question', placeholder: 'Ask us anything about Buddie.' },
]

const MAX = 4000

/**
 * Help & feedback: a bottom sheet on mobile, a centered modal on desktop
 * (both handled by `Sheet`). Account and browser details are attached
 * automatically on the server + client so the user doesn't have to type them.
 */
export default function FeedbackSheet({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const [kind, setKind] = useState<FeedbackKind>('bug')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const location = useLocation()

  useEffect(() => {
    if (!open) return
    setError(null)
  }, [open])

  const placeholder = kinds.find((item) => item.value === kind)?.placeholder ?? ''
  const canSend = message.trim().length >= 3 && !busy

  async function handleSend() {
    if (!canSend) return
    setBusy(true)
    setError(null)
    try {
      await submitFeedback({ kind, message: message.trim(), page: location.pathname })
      setMessage('')
      setKind('bug')
      onClose()
      toast({ title: 'Thanks, we got it.', description: 'Your feedback helps shape Buddie.', variant: 'success' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send that. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={<span className="font-serif text-[24px] font-normal tracking-tight">Help &amp; feedback</span>}
      description="Report a problem or tell us what to change."
    >
      <div
        role="group"
        aria-label="Feedback type"
        className="flex items-center gap-1 rounded-2xl bg-cream p-1"
      >
        {kinds.map((item) => {
          const active = kind === item.value
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => setKind(item.value)}
              aria-pressed={active}
              className={`flex-1 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors ${
                active ? 'bg-paper text-ink shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          )
        })}
      </div>

      <label className="sr-only" htmlFor="feedback-message">
        Your message
      </label>
      <textarea
        id="feedback-message"
        value={message}
        onChange={(event) => setMessage(event.target.value.slice(0, MAX))}
        placeholder={placeholder}
        rows={6}
        maxLength={MAX}
        className="mt-3 w-full resize-none rounded-2xl border border-line bg-white px-4 py-3 text-[14px] leading-relaxed text-ink outline-none transition-colors placeholder:text-muted/70 focus:border-ink/30"
      />

      {error && <p className="mt-2 text-[12px] text-ember-deep">{error}</p>}

      <div className="mt-4 flex items-end justify-between gap-4">
        <p className="max-w-[15rem] text-[11.5px] leading-relaxed text-muted">
          Your account and browser info are attached automatically.
        </p>
        <button
          type="button"
          onClick={handleSend}
          disabled={!canSend}
          className="inline-flex shrink-0 items-center justify-center rounded-2xl bg-ink px-8 py-3.5 text-[14px] font-medium text-paper transition-opacity active:scale-[0.98] disabled:opacity-100 disabled:bg-muted/70 disabled:text-ink"
        >
          {busy ? 'Sending…' : 'Send'}
        </button>
      </div>
    </Sheet>
  )
}
