import { useEffect, useState } from 'react'
import Icon from '../../components/Icon'
import Sheet from '../../components/Sheet'
import { api } from '../../lib/api'
import { isoDate, type InboxItem, type Note, type Task } from '../../lib/data'
import { uid } from '../../lib/storage'
import { useSyncedCollection } from '../../lib/useSync'
import { Chip, EmptyState, PageHeader } from '../ui'

type Suggestion = { title: string; kind: string; meta: string }
type Suggestions = { actions: Suggestion[]; people: string[] }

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

export default function Inbox() {
  const { items, create: createItem, update: updateItem } = useSyncedCollection<InboxItem>('inbox', 'buddie.inbox')
  const { create: createTask } = useSyncedCollection<Task>('tasks', 'buddie.tasks')
  const { create: createNote } = useSyncedCollection<Note>('notes', 'buddie.notes')
  const [draft, setDraft] = useState('')
  const [selected, setSelected] = useState<InboxItem | null>(null)
  const [suggestions, setSuggestions] = useState<Suggestions | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)

  useEffect(() => {
    setSuggestions(null)
    setAiError(null)
  }, [selected?.id])

  async function runExtraction() {
    if (!selected) return
    setAiBusy(true)
    setAiError(null)
    try {
      const result = await api<Suggestions>('/api/ai/extract', {
        method: 'POST',
        body: JSON.stringify({ text: selected.text }),
      })
      setSuggestions(result)
      if (result.actions.length === 0) setAiError('No actions found. Try shortening or editing the text.')
    } catch (error) {
      setAiError(error instanceof Error ? error.message : 'Extraction failed.')
    } finally {
      setAiBusy(false)
    }
  }

  function addSuggestedAction(action: Suggestion) {
    createTask({ id: uid(), title: action.title, done: false, project: 'Inbox', due: isoDate(new Date()), priority: 'medium' })
    setSuggestions((prev) => (prev ? { ...prev, actions: prev.actions.filter((item) => item !== action) } : prev))
  }

  function capture() {
    const text = draft.trim()
    if (!text) return
    createItem({ id: uid(), text, createdAt: new Date().toISOString(), status: 'review' })
    setDraft('')
  }

  function updateStatus(id: string, status: InboxItem['status']) {
    updateItem(id, { status })
  }

  function createTaskFromItem(item: InboxItem) {
    const title = item.text.split('\n')[0].slice(0, 90)
    createTask({ id: uid(), title, done: false, project: 'Inbox', due: isoDate(new Date()), priority: 'medium' })
    updateStatus(item.id, 'processed')
    setSelected(null)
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
  }

  return (
    <div>
      <PageHeader title="AI Inbox" subtitle="Capture anything. Sort it later." />

      <div className="rounded-2xl border border-line bg-white p-4">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') capture()
          }}
          rows={3}
          placeholder="Paste a message, jot a thought, drop a task…"
          className="w-full resize-none bg-transparent text-[16px] leading-relaxed outline-none placeholder:text-muted/60 lg:text-[14px]"
        />
        <div className="mt-2 flex items-center justify-between border-t border-line/70 pt-3">
          <div className="flex items-center gap-1 text-muted">
            <button type="button" className="grid size-8 place-items-center rounded-lg opacity-40" disabled title="Voice capture coming soon">
              <Icon name="mic" className="size-4" />
            </button>
            <span className="hidden text-[11px] sm:inline">⌘ + Enter to capture</span>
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

      <div className="mt-5 flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
          Captured · {items.filter((item) => item.status !== 'archived').length}
        </p>
        <p className="text-[11.5px] text-muted/70">Tap an item to process</p>
      </div>

      <div className="mt-3 space-y-2">
        {items.length === 0 ? (
          <EmptyState icon="inbox" title="Your inbox is empty" body="Capture something above and it lands here, ready to process." />
        ) : (
          items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelected(item)}
              className={`flex w-full items-start gap-3 rounded-2xl border bg-white px-4 py-3.5 text-left transition-all active:scale-[0.995] ${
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
                  Suggested actions
                </p>
                <div className="space-y-1.5">
                  {suggestions.actions.length === 0 && (
                    <p className="text-[12px] text-muted">All suggestions added.</p>
                  )}
                  {suggestions.actions.map((action) => (
                    <button
                      key={`${action.title}-${action.meta}`}
                      type="button"
                      onClick={() => addSuggestedAction(action)}
                      className="flex w-full items-center gap-2.5 rounded-lg border border-line/70 px-3 py-2 text-left active:scale-[0.99]"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-medium">{action.title}</span>
                        <span className="block truncate text-[10.5px] text-muted">
                          {[action.meta, action.kind].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <Icon name="plus" className="size-3.5 shrink-0 text-muted" />
                    </button>
                  ))}
                </div>
                {suggestions.people.length > 0 && (
                  <p className="mt-2 text-[11px] text-muted/70">People: {suggestions.people.join(', ')}</p>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={runExtraction}
                disabled={aiBusy}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line px-4 py-2.5 text-[12.5px] font-medium text-muted active:scale-[0.99] disabled:opacity-50"
              >
                <Icon name="spark" className="size-3.5 text-ember" />
                {aiBusy ? 'Reading…' : 'Extract actions with AI'}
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
