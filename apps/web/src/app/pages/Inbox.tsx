import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import Icon from '../../components/Icon'
import Sheet from '../../components/Sheet'
import { api } from '../../lib/api'
import { toast } from '../../components/Toast'
import {
  isoDate,
  type CalendarEvent,
  type InboxItem,
  type Note,
  type Person,
  type Priority,
  type Task,
} from '../../lib/data'
import { uid } from '../../lib/storage'
import { useSyncedCollection } from '../../lib/useSync'
import { Chip, EmptyState, PageHeader } from '../ui'

type ExtractedTask = {
  title: string
  kind: 'task' | 'follow_up' | 'deadline'
  due: string | null
  remindAt: string | null
  priority: Priority
  meta: string
}

type ExtractedEvent = {
  title: string
  date: string | null
  time: string | null
  duration: string | null
  location: string | null
  remindAt: string | null
  meta: string
}

type ExtractedNote = {
  title: string
  body: string
}

type Suggestions = {
  summary: string
  tasks: ExtractedTask[]
  events: ExtractedEvent[]
  notes: ExtractedNote[]
  people: string[]
}

function timeAgo(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

const statusTone = {
  review: 'ember',
  processed: 'green',
  archived: 'muted',
} as const

const statusLabel = {
  review: 'Needs review',
  processed: 'Processed',
  archived: 'Archived',
} as const

function formatDateLabel(date: string | null): string | null {
  if (!date) return null
  const parsed = new Date(`${date}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return date
  return parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

function formatTimeLabel(time: string | null): string | null {
  if (!time) return null
  const [h, m] = time.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time
  const suffix = h >= 12 ? 'PM' : 'AM'
  const hour = h % 12 === 0 ? 12 : h % 12
  return `${hour}:${String(m).padStart(2, '0')} ${suffix}`
}

function suggestionCount(value: Suggestions): number {
  return value.tasks.length + value.events.length + value.notes.length + value.people.length
}

export default function Inbox() {
  const { items, create: createItem, update: updateItem } = useSyncedCollection<InboxItem>('inbox', 'buddie.inbox')
  const { create: createTask } = useSyncedCollection<Task>('tasks', 'buddie.tasks')
  const { create: createEvent } = useSyncedCollection<CalendarEvent>('events', 'buddie.events')
  const { create: createNote } = useSyncedCollection<Note>('notes', 'buddie.notes')
  const { items: people, create: createPerson } = useSyncedCollection<Person>('people', 'buddie.people')
  const [searchParams, setSearchParams] = useSearchParams()
  const [draft, setDraft] = useState('')
  const [fullscreen, setFullscreen] = useState(false)
  const [selected, setSelected] = useState<InboxItem | null>(null)
  const [suggestions, setSuggestions] = useState<Suggestions | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [listening, setListening] = useState(false)
  const [voiceSupported, setVoiceSupported] = useState(false)
  const recognitionRef = useRef<any>(null)
  const handledShareRef = useRef(false)
  const draftRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    const w = window as any
    setVoiceSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition))
  }, [])

  // Escape closes the fullscreen capture box.
  useEffect(() => {
    if (!fullscreen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setFullscreen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [fullscreen])

  // PWA share target / quick capture: /app/inbox?text=...&title=...&url=...
  useEffect(() => {
    if (handledShareRef.current) return
    const title = searchParams.get('title') ?? ''
    const text = searchParams.get('text') ?? ''
    const url = searchParams.get('url') ?? ''
    const capture = searchParams.get('capture')
    const shared = [title, text, url].filter(Boolean).join('\n').trim()
    if (shared) {
      handledShareRef.current = true
      createItem({ id: uid(), text: shared, createdAt: new Date().toISOString(), status: 'review' })
      setSearchParams({}, { replace: true })
      return
    }
    if (capture) {
      handledShareRef.current = true
      setSearchParams({}, { replace: true })
      requestAnimationFrame(() => draftRef.current?.focus())
    }
  }, [searchParams, setSearchParams, createItem])

  useEffect(() => {
    setSuggestions(null)
    setAiError(null)
  }, [selected?.id])

  function toggleFullscreen() {
    const next = !fullscreen
    setFullscreen(next)
    requestAnimationFrame(() => {
      const el = draftRef.current
      if (!el) return
      if (next) {
        el.style.height = ''
        el.focus()
        const end = el.value.length
        try { el.setSelectionRange(end, end) } catch {}
      } else {
        el.style.height = 'auto'
        el.style.height = Math.min(el.scrollHeight, 240) + 'px'
      }
    })
  }

  async function runExtraction() {
    if (!selected) return
    setAiBusy(true)
    setAiError(null)
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      const result = await api<Suggestions>('/api/ai/extract', {
        method: 'POST',
        body: JSON.stringify({ text: selected.text, timezone }),
      })
      setSuggestions(result)
      if (suggestionCount(result) === 0) {
        setAiError('Nothing actionable found. Try adding more detail, or file it as a note.')
      }
    } catch (error) {
      setAiError(error instanceof Error ? error.message : 'Extraction failed.')
    } finally {
      setAiBusy(false)
    }
  }

  function addSuggestedTask(task: ExtractedTask) {
    createTask({
      id: uid(),
      title: task.title,
      done: false,
      project: 'Inbox',
      due: task.due ?? undefined,
      priority: task.priority,
      subtasks: [],
      remindAt: task.remindAt,
      remindedAt: null,
    })
    setSuggestions((prev) => (prev ? { ...prev, tasks: prev.tasks.filter((item) => item !== task) } : prev))
    toast({ title: 'Task created', description: task.title, variant: 'success' })
  }

  function addSuggestedEvent(event: ExtractedEvent) {
    createEvent({
      id: uid(),
      title: event.title,
      date: event.date ?? isoDate(new Date()),
      time: event.time ?? '09:00',
      duration: event.duration ?? '30 min',
      location: event.location ?? undefined,
      remindAt: event.remindAt,
      remindedAt: null,
    })
    setSuggestions((prev) => (prev ? { ...prev, events: prev.events.filter((item) => item !== event) } : prev))
    toast({ title: 'Event added', description: event.title, variant: 'success' })
  }

  function addSuggestedNote(note: ExtractedNote) {
    createNote({
      id: uid(),
      title: note.title || 'Captured note',
      body: note.body,
      updatedAt: new Date().toISOString(),
      pinned: false,
    })
    setSuggestions((prev) => (prev ? { ...prev, notes: prev.notes.filter((item) => item !== note) } : prev))
    toast({ title: 'Note saved', description: note.title || 'Captured note', variant: 'success' })
  }

  function addPerson(name: string) {
    const clean = name.trim()
    if (!clean) return
    const exists = people.some((p) => p.name.trim().toLowerCase() === clean.toLowerCase())
    if (exists) {
      toast({ title: 'Already saved', description: `${clean} is already in People.`, variant: 'default' })
      return
    }
    createPerson({
      id: uid(),
      name: clean,
      email: null,
      phone: null,
      company: null,
      notes: `Added from Inbox: ${(selected?.text ?? '').slice(0, 160)}`,
      lastContact: isoDate(new Date()),
      nextFollowUp: null,
      birthday: null,
      waitingOn: false,
      updatedAt: new Date().toISOString(),
    })
    setSuggestions((prev) => (prev ? { ...prev, people: prev.people.filter((p) => p !== name) } : prev))
    toast({ title: 'Person added', description: clean, variant: 'success' })
  }

  function capture() {
    const text = draft.trim()
    if (!text) return
    createItem({ id: uid(), text, createdAt: new Date().toISOString(), status: 'review' })
    setDraft('')
    setFullscreen(false)
    requestAnimationFrame(() => {
      if (draftRef.current) draftRef.current.style.height = 'auto'
    })
  }

  function toggleVoiceCapture() {
    const w = window as any
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition
    if (!Ctor) return
    if (listening) {
      recognitionRef.current?.stop?.()
      setListening(false)
      return
    }
    const recognition = new Ctor()
    recognition.lang = navigator.language || 'en-US'
    recognition.interimResults = true
    recognition.continuous = true
    let base = draft ? draft + ' ' : ''
    recognition.onresult = (event: any) => {
      let final = ''
      let interim = ''
      for (let i = 0; i < event.results.length; i++) {
        const chunk = event.results[i][0]?.transcript ?? ''
        if (event.results[i].isFinal) final += chunk
        else interim += chunk
      }
      setDraft((base + final + interim).trimStart())
      requestAnimationFrame(() => {
        const el = draftRef.current
        if (!el) return
        if (!fullscreen) {
          // auto-grow then keep caret/scroll at the bottom while dictating
          el.style.height = 'auto'
          el.style.height = Math.min(el.scrollHeight, 240) + 'px'
        }
        el.scrollTop = el.scrollHeight
        const end = el.value.length
        try { el.setSelectionRange(end, end) } catch {}
      })
    }
    recognition.onerror = () => setListening(false)
    recognition.onend = () => setListening(false)
    recognitionRef.current = recognition
    try {
      recognition.start()
      setListening(true)
    } catch {
      setListening(false)
    }
  }

  function updateStatus(id: string, status: InboxItem['status']) {
    updateItem(id, { status })
  }

  function createTaskFromItem(item: InboxItem) {
    const title = item.text.split('\n')[0].slice(0, 90)
    createTask({ id: uid(), title, done: false, project: 'Inbox', due: isoDate(new Date()), priority: 'medium' })
    updateStatus(item.id, 'processed')
    setSelected(null)
    toast({ title: 'Task created', variant: 'success' })
  }

  function saveAsNote(item: InboxItem) {
    const firstLine = item.text.split('\n')[0]
    createNote({
      id: uid(),
      title: firstLine.slice(0, 48) || 'Captured note',
      body: item.text,
      updatedAt: new Date().toISOString(),
      pinned: false,
    })
    updateStatus(item.id, 'processed')
    setSelected(null)
    toast({ title: 'Saved as note', variant: 'success' })
  }

  const captureBox = (
    <div
      data-no-pull
      data-tour="inbox-capture"
      className={
        fullscreen
          ? 'fixed inset-0 z-55 flex flex-col bg-paper px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-[max(env(safe-area-inset-top),16px)] sm:p-6'
          : 'rounded-2xl border border-line bg-white p-4'
      }
    >
      {fullscreen && (
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Capture</p>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label="Exit fullscreen"
            className="grid size-8 place-items-center rounded-lg text-muted hover:bg-cream hover:text-ink"
          >
            <Icon name="collapse" className="size-4" />
          </button>
        </div>
      )}
      <textarea
        ref={draftRef}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value)
          if (!fullscreen) {
            const el = event.target
            el.style.height = 'auto'
            el.style.height = Math.min(el.scrollHeight, 240) + 'px'
          }
        }}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') capture()
        }}
        rows={3}
        placeholder="Paste a message, jot a thought, drop a task."
        className={`w-full resize-none overflow-y-auto bg-transparent text-[16px] leading-relaxed outline-none placeholder:text-muted/60 lg:text-[14px] ${
          fullscreen ? 'min-h-0 flex-1' : 'max-h-60'
        }`}
      />
      <div className="mt-2 flex items-center justify-between border-t border-line/70 pt-3">
        <div className="flex items-center gap-2 text-muted">
          <button
            type="button"
            onClick={toggleVoiceCapture}
            disabled={!voiceSupported}
            title={voiceSupported ? (listening ? 'Stop voice capture' : 'Voice capture') : 'Voice capture not supported in this browser'}
            className={`grid size-8 place-items-center rounded-lg transition-colors ${listening ? 'bg-ember-soft text-ember-deep' : voiceSupported ? 'hover:bg-cream text-muted' : 'opacity-40'}`}
            aria-label={listening ? 'Stop voice capture' : 'Start voice capture'}
          >
            <Icon name="mic" className="size-4" />
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            title={fullscreen ? 'Exit fullscreen' : 'Expand to fullscreen'}
            className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-cream hover:text-ink"
            aria-label={fullscreen ? 'Exit fullscreen' : 'Expand to fullscreen'}
          >
            <Icon name={fullscreen ? 'collapse' : 'expand'} className="size-4" />
          </button>
          {listening && <span className="text-[11px] text-ember-deep">Listening…</span>}
          {!listening && <span className="hidden text-[11px] sm:inline">Ctrl/Cmd + Enter to capture</span>}
        </div>
        <button
          type="button"
          onClick={capture}
          disabled={!draft.trim()}
          className="inline-flex items-center gap-1.5 rounded-full bg-ember px-4 py-2 text-[12.5px] font-semibold text-paper transition-all active:scale-95 disabled:opacity-30"
        >
          <Icon name="plus" className="size-3.5" />
          Capture
        </button>
      </div>
    </div>
  )

  return (
    <div>
      <PageHeader title="AI Inbox" subtitle="Capture anything. Sort it later." />

      {fullscreen ? createPortal(captureBox, document.body) : captureBox}

      <div className="mt-5 flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
          Captured · {items.filter((item) => item.status !== 'archived').length}
        </p>
        <p className="text-[11.5px] text-muted/70">Tap an item to process</p>
      </div>

      <div className="mt-3 space-y-2" data-tour="inbox-list">
        {items.length === 0 ? (
          <EmptyState icon="inbox" title="Your inbox is empty" body="Capture something above and it lands here, ready to process." />
        ) : (
          items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelected(item)}
              className={`item-enter flex w-full items-start gap-3 rounded-2xl border bg-white px-4 py-3.5 text-left transition-all active:scale-[0.995] ${
                item.status === 'archived' ? 'border-line/60 opacity-60' : 'border-line hover:border-ink/15'
              }`}
            >
              <span
                className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl ${
                  item.status === 'review' ? 'bg-ember-soft text-ember-deep' : 'bg-cream text-muted'
                }`}
              >
                <Icon name={item.status === 'review' ? 'spark' : 'check'} className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 wrap-break-word text-[13.5px] leading-relaxed text-ink/85">{item.text}</span>
                <span className="mt-1.5 flex items-center gap-2">
                  <Chip tone={statusTone[item.status]}>{statusLabel[item.status]}</Chip>
                  <span className="text-[11px] text-muted/70">{timeAgo(item.createdAt)}</span>
                </span>
              </span>
              <Icon name="chevron" className="mt-1 size-4 shrink-0 text-muted/40" />
            </button>
          ))
        )}
      </div>

      <Sheet
        open={selected !== null}
        onClose={() => setSelected(null)}
        title="Process capture"
        description={selected ? timeAgo(selected.createdAt) : undefined}
      >
        {selected && (
          <div>
            <p className="whitespace-pre-wrap wrap-break-word rounded-xl border border-line bg-white p-4 text-[13.5px] leading-relaxed text-ink/85">
              {selected.text}
            </p>

            {suggestions ? (
              <div className="mt-3 rounded-xl border border-line bg-white p-3">
                <p className="mb-2 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
                  <Icon name="spark" className="size-3 text-ember" />
                  AI breakdown
                </p>
                {suggestions.summary && (
                  <p className="mb-3 rounded-lg bg-paper px-3 py-2 text-[12px] leading-relaxed text-ink/75">
                    {suggestions.summary}
                  </p>
                )}

                {suggestionCount(suggestions) === 0 && (
                  <p className="text-[12px] text-muted">Everything has been added.</p>
                )}

                {suggestions.tasks.length > 0 && (
                  <div className="mb-3">
                    <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">Tasks</p>
                    <div className="space-y-1.5">
                      {suggestions.tasks.map((task, index) => (
                        <button
                          key={`${task.title}-${index}`}
                          type="button"
                          onClick={() => addSuggestedTask(task)}
                          className="flex w-full items-center gap-2.5 rounded-lg border border-line/70 px-3 py-2 text-left active:scale-[0.99]"
                        >
                          <span className="grid size-6 shrink-0 place-items-center rounded-md bg-cream text-muted">
                            <Icon name="check" className="size-3" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[12.5px] font-medium">{task.title}</span>
                            <span className="block truncate text-[10.5px] text-muted">
                              {[
                                task.due ? `Due ${formatDateLabel(task.due)}` : null,
                                task.remindAt ? 'Reminder' : null,
                                task.priority === 'high' ? 'High priority' : null,
                                task.meta,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </span>
                          <Icon name="plus" className="size-3.5 shrink-0 text-muted" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {suggestions.events.length > 0 && (
                  <div className="mb-3">
                    <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">Events</p>
                    <div className="space-y-1.5">
                      {suggestions.events.map((event, index) => (
                        <button
                          key={`${event.title}-${index}`}
                          type="button"
                          onClick={() => addSuggestedEvent(event)}
                          className="flex w-full items-center gap-2.5 rounded-lg border border-line/70 px-3 py-2 text-left active:scale-[0.99]"
                        >
                          <span className="grid size-6 shrink-0 place-items-center rounded-md bg-ember-soft text-ember-deep">
                            <Icon name="calendar" className="size-3" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[12.5px] font-medium">{event.title}</span>
                            <span className="block truncate text-[10.5px] text-muted">
                              {[
                                formatDateLabel(event.date),
                                formatTimeLabel(event.time),
                                event.duration,
                                event.location,
                                event.remindAt ? 'Reminder' : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </span>
                          <Icon name="plus" className="size-3.5 shrink-0 text-muted" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {suggestions.notes.length > 0 && (
                  <div className="mb-3">
                    <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">Notes</p>
                    <div className="space-y-1.5">
                      {suggestions.notes.map((note, index) => (
                        <button
                          key={`${note.title}-${index}`}
                          type="button"
                          onClick={() => addSuggestedNote(note)}
                          className="flex w-full items-center gap-2.5 rounded-lg border border-line/70 px-3 py-2 text-left active:scale-[0.99]"
                        >
                          <span className="grid size-6 shrink-0 place-items-center rounded-md bg-cream text-muted">
                            <Icon name="note" className="size-3" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[12.5px] font-medium">{note.title || 'Captured note'}</span>
                            <span className="block truncate text-[10.5px] text-muted">{note.body}</span>
                          </span>
                          <Icon name="plus" className="size-3.5 shrink-0 text-muted" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {suggestions.people.length > 0 && (
                  <div className="border-t border-line/70 pt-2.5">
                    <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">People mentioned</p>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestions.people.map((person) => (
                        <button
                          key={person}
                          type="button"
                          onClick={() => addPerson(person)}
                          className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-2.5 py-1 text-[11.5px] font-medium text-ink hover:bg-cream"
                        >
                          <Icon name="plus" className="size-3 text-muted" />
                          {person}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void runExtraction()}
                disabled={aiBusy}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line px-4 py-2.5 text-[12.5px] font-medium text-muted active:scale-[0.99] disabled:opacity-50"
              >
                <Icon name="spark" className="size-3.5 text-ember" />
                {aiBusy ? 'Reading…' : 'Sort with AI'}
              </button>
            )}
            {aiError && <p className="mt-2 text-[11.5px] text-ember-deep">{aiError}</p>}

            <div className="mt-4 grid gap-2">
              <button
                type="button"
                onClick={() => createTaskFromItem(selected)}
                className="flex items-center gap-3 rounded-xl bg-ink px-4 py-3 text-left text-[13.5px] font-medium text-paper active:scale-[0.99]"
              >
                <Icon name="check" className="size-4" />
                Turn into a task
                <Icon name="chevron" className="ml-auto size-4 opacity-40" />
              </button>
              <button
                type="button"
                onClick={() => saveAsNote(selected)}
                className="flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-left text-[13.5px] font-medium active:scale-[0.99]"
              >
                <Icon name="note" className="size-4" />
                Save as a note
                <Icon name="chevron" className="ml-auto size-4 opacity-40" />
              </button>
              <button
                type="button"
                onClick={() => {
                  updateStatus(selected.id, 'processed')
                  setSelected(null)
                  toast({ title: 'Marked as done', variant: 'success' })
                }}
                className="flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-left text-[13.5px] font-medium active:scale-[0.99]"
              >
                <Icon name="check" className="size-4" />
                Mark as done
                <Icon name="chevron" className="ml-auto size-4 opacity-40" />
              </button>
              <button
                type="button"
                onClick={() => {
                  updateStatus(selected.id, 'archived')
                  setSelected(null)
                }}
                className="flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-left text-[13.5px] font-medium text-muted active:scale-[0.99]"
              >
                <Icon name="inbox" className="size-4" />
                Archive
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  )
}
