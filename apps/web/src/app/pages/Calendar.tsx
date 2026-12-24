import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Icon from '../../components/Icon'
import Sheet from '../../components/Sheet'
import { toast } from '../../components/Toast'
import { api } from '../../lib/api'
import { isoDate, type CalendarEvent } from '../../lib/data'
import { uid } from '../../lib/storage'
import { useSyncedCollection } from '../../lib/useSync'
import { EmptyState, PageHeader } from '../ui'

function weekDays(): Date[] {
  const days: Date[] = []
  for (let i = 0; i < 7; i++) {
    const day = new Date()
    day.setDate(day.getDate() + i)
    days.push(day)
  }
  return days
}

const days = weekDays()

type GoogleStatus = { configured: boolean; connected: boolean }

const fieldClass =
  'rounded-xl border border-line bg-white px-3 py-2.5 text-[16px] outline-none focus:border-ink/20 lg:text-[13.5px]'

export default function CalendarPage() {
  const { items: events, create, update, remove } = useSyncedCollection<CalendarEvent>('events', 'buddie.events')
  const [selectedDate, setSelectedDate] = useState(isoDate(new Date()))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<CalendarEvent | null>(null)
  const [google, setGoogle] = useState<GoogleStatus | null>(null)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()

  const selected = events.find((event) => event.id === selectedId) ?? null
  const dayEvents = events
    .filter((event) => event.date === selectedDate)
    .sort((a, b) => a.time.localeCompare(b.time))

  const selectedDateObj = new Date(`${selectedDate}T00:00:00`)

  useEffect(() => {
    let cancelled = false
    api<GoogleStatus>('/api/integrations/google/status')
      .then((status) => {
        if (!cancelled) setGoogle(status)
      })
      .catch(() => {
        if (!cancelled) setGoogle({ configured: false, connected: false })
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const result = searchParams.get('google')
    if (!result) return
    if (result === 'connected') toast({ title: 'Google Calendar connected', variant: 'success' })
    else if (result === 'error') toast({ title: 'Couldn’t connect Google', variant: 'error' })

    const next = new URLSearchParams(searchParams)
    next.delete('google')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  useEffect(() => {
    if (selected) setSelectedDate(selected.date)
  }, [selected])

  function addEvent() {
    const event: CalendarEvent = {
      id: uid(),
      title: 'New event',
      date: selectedDate,
      time: '09:00',
      duration: '30 min',
    }
    create(event)
    setSelectedId(event.id)
  }

  function patchSelected(patch: Partial<CalendarEvent>) {
    if (selected) update(selected.id, patch)
  }

  async function createGoogleEvent() {
    if (!selected) return
    setGoogleBusy(true)
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
      const result = await api<{ link: string | null }>('/api/integrations/google/event', {
        method: 'POST',
        body: JSON.stringify({ eventId: selected.id, timezone }),
      })
      if (result.link) update(selected.id, { link: result.link })
      toast({
        title: 'Added to Google Calendar',
        description: result.link ? 'The Meet link is saved on this event.' : undefined,
        variant: 'success',
      })
    } catch (error) {
      toast({
        title: 'Google Calendar failed',
        description: error instanceof Error ? error.message : undefined,
        variant: 'error',
      })
    } finally {
      setGoogleBusy(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Calendar"
        subtitle={selectedDateObj.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        action={
          <button
            type="button"
            onClick={addEvent}
            aria-label="New event"
            className="grid size-9 place-items-center rounded-full bg-ink text-paper transition-transform active:scale-95"
          >
            <Icon name="plus" className="size-4.5" />
          </button>
        }
      />

      <div className="grid grid-cols-7 gap-1.5">
        {days.map((day) => {
          const iso = isoDate(day)
          const active = iso === selectedDate
          const hasEvents = events.some((event) => event.date === iso)
          return (
            <button
              key={iso}
              type="button"
              onClick={() => setSelectedDate(iso)}
              className={`flex flex-col items-center rounded-2xl py-2.5 transition-all active:scale-95 ${
                active ? 'bg-ink text-paper shadow-lg shadow-ink/15' : 'border border-line bg-white text-ink hover:bg-cream'
              }`}
            >
              <span className={`text-[10px] font-medium uppercase tracking-wide ${active ? 'text-paper/50' : 'text-muted'}`}>
                {day.toLocaleDateString('en-GB', { weekday: 'short' })}
              </span>
              <span className="mt-0.5 text-[15px] font-semibold tabular-nums">{day.getDate()}</span>
              <span className={`mt-1 size-1 rounded-full ${hasEvents ? (active ? 'bg-ember' : 'bg-ember/70') : 'bg-transparent'}`} />
            </button>
          )
        })}
      </div>

      <div className="mt-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Agenda</p>

        {dayEvents.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              icon="calendar"
              title="Nothing scheduled"
              body="A clear day. Tap + to add an event."
            />
          </div>
        ) : (
          <div className="mt-3 overflow-hidden rounded-2xl border border-line bg-white">
            {dayEvents.map((event, index) => (
              <button
                key={event.id}
                type="button"
                onClick={() => setSelectedId(event.id)}
                className={`flex w-full gap-4 px-4 py-3.5 text-left transition-colors hover:bg-paper ${
                  index > 0 ? 'border-t border-line/70' : ''
                }`}
              >
                <div className="w-12 shrink-0 pt-0.5 text-[12.5px] font-semibold tabular-nums">{event.time}</div>
                <div className="relative min-w-0 flex-1 border-l border-line pl-4">
                  <span className="absolute left-[-3.5px] top-1.5 size-1.5 rounded-full bg-ember" />
                  <p className="wrap-break-word text-[14px] font-medium">{event.title}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted">
                    <span>
                      {event.duration}
                      {event.location ? ` · ${event.location}` : ''}
                    </span>
                    {event.note && <Icon name="note" className="size-3" />}
                    {event.link && <Icon name="link" className="size-3" />}
                  </p>
                </div>
                <Icon name="chevron" className="mt-1 size-4 shrink-0 text-muted/40" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-6 flex items-center gap-3 rounded-2xl border border-dashed border-line p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-cream text-muted">
          <Icon name="calendar" className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold">Google Calendar & Meet</p>
          <p className="text-[11.5px] text-muted">
            {google?.connected
              ? 'Connected. Open an event to create a Meet link.'
              : 'Connect to create events with Meet links.'}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-medium ${google?.connected ? 'bg-[#e6f1e9] text-[#3f7351]' : 'bg-cream text-muted'}`}>
          {google?.connected ? 'On' : google?.configured ? 'Off' : 'Setup'}
        </span>
      </div>

      <Sheet
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        title="Event"
        description="Changes save as you type."
      >
        {selected && (
          <div className="flex flex-col gap-4">
            <input
              value={selected.title}
              onChange={(event) => patchSelected({ title: event.target.value })}
              placeholder="Event title"
              className="w-full rounded-xl border border-line bg-white px-4 py-3 text-[16px] font-medium outline-none placeholder:text-muted/50 focus:border-ink/20 lg:text-[15px]"
            />

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Date</span>
                <input type="date" value={selected.date} onChange={(event) => patchSelected({ date: event.target.value })} className={fieldClass} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Time</span>
                <input type="time" value={selected.time} onChange={(event) => patchSelected({ time: event.target.value })} className={fieldClass} />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Duration</span>
                <input value={selected.duration} onChange={(event) => patchSelected({ duration: event.target.value })} placeholder="45 min" className={fieldClass} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Location</span>
                <input value={selected.location ?? ''} onChange={(event) => patchSelected({ location: event.target.value })} placeholder="Optional" className={fieldClass} />
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Link</span>
              <div className="flex items-center gap-2">
                <input
                  value={selected.link ?? ''}
                  onChange={(event) => patchSelected({ link: event.target.value })}
                  placeholder="Meet, Zoom, anything…"
                  inputMode="url"
                  className={`${fieldClass} min-w-0 flex-1`}
                />
                {selected.link && (
                  <a
                    href={selected.link}
                    target="_blank"
                    rel="noreferrer"
                    className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-white text-ink active:scale-95"
                    aria-label="Open link"
                  >
                    <Icon name="link" className="size-4" />
                  </a>
                )}
              </div>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Note</span>
              <textarea
                value={selected.note ?? ''}
                onChange={(event) => patchSelected({ note: event.target.value })}
                rows={3}
                placeholder="Agenda, people, anything…"
                className={`${fieldClass} resize-none leading-relaxed`}
              />
            </label>

            <div className="rounded-xl border border-line bg-white p-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Google</p>
              {google?.connected ? (
                <button
                  type="button"
                  onClick={createGoogleEvent}
                  disabled={googleBusy}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-ink px-4 py-2.5 text-[12.5px] font-semibold text-paper disabled:opacity-50"
                >
                  <Icon name="calendar" className="size-4" />
                  {googleBusy ? 'Creating…' : 'Create Meet event in Google Calendar'}
                </button>
              ) : (
                <>
                  <a
                    href="/api/integrations/google/start"
                    className="mt-2 flex items-center justify-center gap-2 rounded-full border border-line px-4 py-2.5 text-[12.5px] font-semibold"
                  >
                    Connect Google Calendar
                  </a>
                  {google && !google.configured && (
                    <p className="mt-1.5 text-[11px] text-muted">
                      Add GOOGLE_CLIENT_ID/SECRET to enable this.
                    </p>
                  )}
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setDeleteTarget(selected)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-ember/20 bg-ember-soft px-4 py-3 text-[13px] font-medium text-ember-deep active:scale-[0.99]"
            >
              <Icon name="trash" className="size-4" />
              Delete event
            </button>
          </div>
        )}
      </Sheet>

      <Sheet
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete event?"
        description="This can’t be undone."
      >
        {deleteTarget && (
          <div>
            <div className="rounded-xl border border-line bg-white px-4 py-3">
              <p className="truncate text-[13.5px] font-semibold">{deleteTarget.title || 'Untitled event'}</p>
              <p className="mt-0.5 text-[12px] text-muted">
                {deleteTarget.date} · {deleteTarget.time}
              </p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-full border border-line bg-white px-4 py-3 text-[13.5px] font-medium active:scale-[0.99]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  remove(deleteTarget.id)
                  if (selectedId === deleteTarget.id) setSelectedId(null)
                  setDeleteTarget(null)
                }}
                className="rounded-full bg-ember px-4 py-3 text-[13.5px] font-semibold text-paper active:scale-[0.99]"
              >
                Delete
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  )
}
