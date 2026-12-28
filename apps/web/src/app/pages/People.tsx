import { useMemo, useState } from 'react'
import Icon from '../../components/Icon'
import Sheet from '../../components/Sheet'
import { toast } from '../../components/Toast'
import { isoDate, type Person, type Task } from '../../lib/data'
import { uid } from '../../lib/storage'
import { useSyncedCollection } from '../../lib/useSync'
import { useVanish } from '../../lib/useVanish'
import { Chip, EmptyState, PageHeader, RoundCheck } from '../ui'

type PersonDraft = {
  name: string
  email: string
  phone: string
  company: string
  notes: string
  lastContact: string
  nextFollowUp: string
  birthday: string
  timezone: string
  waitingOn: boolean
}

const emptyDraft: PersonDraft = {
  name: '',
  email: '',
  phone: '',
  company: '',
  notes: '',
  lastContact: '',
  nextFollowUp: '',
  birthday: '',
  timezone: '',
  waitingOn: false,
}

function toDraft(person?: Person | null): PersonDraft {
  if (!person) return emptyDraft
  return {
    name: person.name ?? '',
    email: person.email ?? '',
    phone: person.phone ?? '',
    company: person.company ?? '',
    notes: person.notes ?? '',
    lastContact: person.lastContact ?? '',
    nextFollowUp: person.nextFollowUp ?? '',
    birthday: person.birthday ?? '',
    timezone: person.timezone ?? '',
    waitingOn: Boolean(person.waitingOn),
  }
}

function fmtDate(iso?: string | null) {
  if (!iso) return null
  const d = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function personTime(timeZone?: string | null) {
  if (!timeZone) return null
  try {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(new Date())
  } catch {
    return null
  }
}

const TIMEZONE_OPTIONS = (() => {
  const fallback = ['UTC','Africa/Lagos','Europe/London','Europe/Paris','America/New_York','America/Chicago','America/Denver','America/Los_Angeles','Asia/Dubai','Asia/Kolkata','Asia/Singapore','Asia/Tokyo','Australia/Sydney']
  try {
    const supported = (Intl as any).supportedValuesOf?.('timeZone')
    const list = Array.isArray(supported) && supported.length ? supported : fallback
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone
    return local && !list.includes(local) ? [local, ...list] : list
  } catch {
    return fallback
  }
})()

function isOverdue(iso?: string | null) {
  if (!iso) return false
  return iso < isoDate(new Date())
}

export default function People() {
  const { items, create, update, remove } = useSyncedCollection<Person>('people', 'buddie.people')
  const { create: createTask } = useSyncedCollection<Task>('tasks', 'buddie.tasks')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'followup' | 'waiting'>('all')
  const [editingId, setEditingId] = useState<string | null | 'new'>(null)
  const [draft, setDraft] = useState<PersonDraft>(emptyDraft)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const { isVanishing, vanish } = useVanish(remove)

  const today = isoDate(new Date())

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items
      .filter((p) => {
        if (filter === 'waiting' && !p.waitingOn) return false
        if (filter === 'followup' && !p.nextFollowUp) return false
        if (!q) return true
        return [p.name, p.email, p.phone, p.company, p.notes].some((v) => (v ?? '').toLowerCase().includes(q))
      })
      .sort((a, b) => {
        const af = a.nextFollowUp ?? '9999-99-99'
        const bf = b.nextFollowUp ?? '9999-99-99'
        if (af !== bf) return af.localeCompare(bf)
        return (a.name || '').localeCompare(b.name || '')
      })
  }, [items, query, filter])

  const dueFollowUps = items.filter((p) => p.nextFollowUp && p.nextFollowUp <= today)
  const waitingOn = items.filter((p) => p.waitingOn)

  function openNew() {
    setDraft(emptyDraft)
    setEditingId('new')
  }

  function openEdit(person: Person) {
    setDraft(toDraft(person))
    setEditingId(person.id)
  }

  function closeEditor() {
    setEditingId(null)
  }

  function save() {
    const name = draft.name.trim()
    if (!name) {
      toast({ title: 'Name is required', variant: 'error' })
      return
    }
    const payload = {
      name,
      email: draft.email.trim() || null,
      phone: draft.phone.trim() || null,
      company: draft.company.trim() || null,
      notes: draft.notes.trim() || null,
      lastContact: draft.lastContact || null,
      nextFollowUp: draft.nextFollowUp || null,
      birthday: draft.birthday || null,
      timezone: draft.timezone || null,
      waitingOn: draft.waitingOn,
      updatedAt: new Date().toISOString(),
    }
    if (editingId === 'new') {
      create({ id: uid(), ...payload })
      toast({ title: 'Person added', variant: 'success' })
    } else if (editingId) {
      update(editingId, payload)
      toast({ title: 'Person updated', variant: 'success' })
    }
    closeEditor()
  }

  function createFollowUpTask(person: Person) {
    if (!person.nextFollowUp) {
      toast({ title: 'Set a follow-up date first', variant: 'error' })
      return
    }
    createTask({
      id: uid(),
      title: `Follow up with ${person.name}`,
      done: false,
      project: 'People',
      due: person.nextFollowUp,
      priority: 'medium',
      subtasks: [],
    })
    toast({ title: 'Follow-up task created', description: `Due ${fmtDate(person.nextFollowUp) ?? person.nextFollowUp}`, variant: 'success' })
  }

  const editingPerson = editingId && editingId !== 'new' ? items.find((p) => p.id === editingId) ?? null : null
  const deletePerson = confirmDeleteId ? items.find((p) => p.id === confirmDeleteId) ?? null : null

  return (
    <div>
      <PageHeader
        title="People"
        subtitle="Keep track of relationships, commitments, and follow-ups."
        action={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ink px-3 py-2 text-[12.5px] font-medium text-paper transition-colors hover:bg-ink-soft sm:px-4 sm:text-[13px]"
            aria-label="Add person"
            data-tour="people-add"
          >
            <Icon name="plus" className="size-4" />
            <span className="sm:hidden">Add</span>
            <span className="hidden sm:inline">Add person</span>
          </button>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-line bg-white p-4">
          <p className="text-2xl font-semibold tabular-nums">{items.length}</p>
          <p className="mt-0.5 text-[11.5px] text-muted">People</p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-4">
          <p className={`text-2xl font-semibold tabular-nums ${dueFollowUps.length > 0 ? 'text-ember' : ''}`}>{dueFollowUps.length}</p>
          <p className="mt-0.5 text-[11.5px] text-muted">Follow-ups due</p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-4">
          <p className="text-2xl font-semibold tabular-nums">{waitingOn.length}</p>
          <p className="mt-0.5 text-[11.5px] text-muted">Waiting on</p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5">
          <Icon name="search" className="size-4 shrink-0 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people..."
            className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted/60 lg:text-[13.5px]"
          />
        </div>
        <div className="flex items-center gap-1 rounded-full border border-line bg-white p-1 text-[11.5px] font-semibold">
          {([
            ['all', 'All'],
            ['followup', 'Follow-ups'],
            ['waiting', 'Waiting on'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-full px-3 py-1.5 transition-colors ${filter === key ? 'bg-ink text-paper' : 'text-muted hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        {visible.length === 0 ? (
          <EmptyState
            icon="users"
            title={items.length === 0 ? 'No people yet' : 'No matches'}
            body={items.length === 0 ? 'Add people you want to keep up with, track follow-ups, and remember commitments.' : 'Try a different search or filter.'}
            action={items.length === 0 ? (
              <button type="button" onClick={openNew} className="rounded-full bg-ink px-4 py-2 text-[12.5px] font-semibold text-paper">Add your first person</button>
            ) : undefined}
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-line bg-white divide-y divide-line/70">
            {visible.map((person) => {
              const overdue = isOverdue(person.nextFollowUp)
              return (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => openEdit(person)}
                  className={`item-enter flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-paper ${isVanishing(person.id) ? 'vanish-away' : ''}`}
                >
                  <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-cream text-[12px] font-semibold text-ink">
                    {(person.name || '?').split(' ').map((p) => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-semibold">{person.name}</p>
                        <p className="truncate text-[12px] text-muted">
                          {[person.company, person.email, person.phone].filter(Boolean).join(' · ') || 'No contact details'}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {person.timezone && personTime(person.timezone) && <Chip tone="muted">{personTime(person.timezone)}</Chip>}
                        {person.waitingOn && <Chip tone="ember">Waiting on</Chip>}
                        {person.nextFollowUp && (
                          <Chip tone={overdue ? 'ember' : 'muted'}>{overdue ? 'Overdue ' : 'Follow up '}{fmtDate(person.nextFollowUp)}</Chip>
                        )}
                      </div>
                    </div>
                    {person.notes && <p className="mt-1 line-clamp-1 text-[12px] text-muted/80">{person.notes}</p>}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>

      <Sheet open={editingId !== null} onClose={closeEditor} title={editingId === 'new' ? 'Add person' : 'Person details'} wide>
        <div className="flex flex-col gap-3">
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Name *</span>
            <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Full name" className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[16px] outline-none focus:border-ink/20 lg:text-[13.5px]" />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Email</span>
              <input value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} placeholder="email@example.com" type="email" className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[16px] outline-none focus:border-ink/20 lg:text-[13.5px]" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Phone</span>
              <input value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} placeholder="+234..." className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[16px] outline-none focus:border-ink/20 lg:text-[13.5px]" />
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Company / role</span>
            <input value={draft.company} onChange={(e) => setDraft({ ...draft, company: e.target.value })} placeholder="Where they work" className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[16px] outline-none focus:border-ink/20 lg:text-[13.5px]" />
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Timezone</span>
            <select value={draft.timezone} onChange={(e) => setDraft({ ...draft, timezone: e.target.value })} className="block h-11 w-full min-w-0 max-w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[16px] outline-none focus:border-ink/20 lg:text-[13.5px]">
              <option value="">No timezone</option>
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz} value={tz}>{tz.replace(/_/g, ' ')}</option>
              ))}
            </select>
            {draft.timezone && personTime(draft.timezone) && (
              <p className="mt-1 text-[11px] text-muted">Current time there: <span className="font-medium text-ink">{personTime(draft.timezone)}</span></p>
            )}
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block min-w-0">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Last contact</span>
              <input value={draft.lastContact} onChange={(e) => setDraft({ ...draft, lastContact: e.target.value })} type="date" className="block h-11 w-full min-w-0 max-w-full appearance-none rounded-xl border border-line bg-white px-3 py-2.5 text-[16px] outline-none focus:border-ink/20 lg:text-[13.5px]" />
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Next follow-up</span>
              <input value={draft.nextFollowUp} onChange={(e) => setDraft({ ...draft, nextFollowUp: e.target.value })} type="date" className="block h-11 w-full min-w-0 max-w-full appearance-none rounded-xl border border-line bg-white px-3 py-2.5 text-[16px] outline-none focus:border-ink/20 lg:text-[13.5px]" />
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Birthday</span>
              <input value={draft.birthday} onChange={(e) => setDraft({ ...draft, birthday: e.target.value })} type="date" className="block h-11 w-full min-w-0 max-w-full appearance-none rounded-xl border border-line bg-white px-3 py-2.5 text-[16px] outline-none focus:border-ink/20 lg:text-[13.5px]" />
            </label>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-line bg-paper px-3 py-2.5">
            <RoundCheck checked={draft.waitingOn} onChange={() => setDraft({ ...draft, waitingOn: !draft.waitingOn })} label="Waiting on them" />
            <div>
              <p className="text-[13px] font-medium">Waiting on a reply</p>
              <p className="text-[11px] text-muted">Mark when they owe you a response.</p>
            </div>
          </div>

          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Notes / commitments</span>
            <textarea value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} rows={4} placeholder="What did you discuss? What was promised? What matters?" className="w-full resize-none rounded-xl border border-line bg-white px-3 py-2.5 text-[16px] leading-relaxed outline-none focus:border-ink/20 lg:text-[13.5px]" />
          </label>

          {editingPerson && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => { createFollowUpTask(editingPerson); }}
                className="rounded-full border border-line bg-white px-3 py-2 text-[12px] font-medium text-ink hover:bg-cream"
              >
                Create follow-up task
              </button>
              <button
                type="button"
                onClick={() => { setDraft({ ...draft, lastContact: today }); }}
                className="rounded-full border border-line bg-white px-3 py-2 text-[12px] font-medium text-ink hover:bg-cream"
              >
                Mark contacted today
              </button>
            </div>
          )}

          <div className="mt-2 flex items-center gap-2">
            {editingPerson && (
              <button
                type="button"
                onClick={() => { setConfirmDeleteId(editingPerson.id); closeEditor(); }}
                className="rounded-full border border-ember/20 bg-ember-soft px-4 py-2.5 text-[13px] font-medium text-ember-deep"
              >
                Delete
              </button>
            )}
            <div className="flex-1" />
            <button type="button" onClick={closeEditor} className="rounded-full border border-line bg-white px-4 py-2.5 text-[13px] font-medium">Cancel</button>
            <button type="button" onClick={save} className="rounded-full bg-ink px-4 py-2.5 text-[13px] font-semibold text-paper">{editingId === 'new' ? 'Add person' : 'Save'}</button>
          </div>
        </div>
      </Sheet>

      <Sheet open={deletePerson !== null} onClose={() => setConfirmDeleteId(null)} title="Delete person?" description="This removes their contact record from Buddie.">
        {deletePerson && (
          <div>
            <div className="rounded-xl border border-line bg-white px-4 py-3">
              <p className="text-[13.5px] font-semibold">{deletePerson.name}</p>
              <p className="mt-0.5 text-[12px] text-muted">{deletePerson.company || deletePerson.email || 'No details'}</p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setConfirmDeleteId(null)} className="rounded-full border border-line bg-white px-4 py-3 text-[13.5px] font-medium">Cancel</button>
              <button type="button" onClick={() => { setConfirmDeleteId(null); vanish(deletePerson.id); toast({ title: 'Person deleted', variant: 'success' }); }} className="rounded-full bg-ember px-4 py-3 text-[13.5px] font-semibold text-paper">Delete</button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  )
}
