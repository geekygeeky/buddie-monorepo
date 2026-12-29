import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import Icon from '../../components/Icon'
import Sheet from '../../components/Sheet'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { toast } from '../../components/Toast'
import { dueLabel, formatReminder, isoDate, type CalendarEvent, type InboxItem, type Note, type Task } from '../../lib/data'
import { useSyncedCollection } from '../../lib/useSync'
import { downloadFile, renderProgressShareImage } from '../../lib/share-progress'
import { Card, PageHeader, RoundCheck } from '../ui'

const COLLAPSE_KEY = 'buddie.dashboard.collapsed'

function readCollapsed(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(COLLAPSE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {}
  } catch {
    return {}
  }
}

/** Remembers which dashboard cards the user folded away (mobile only). */
function useCollapsible(id: string) {
  const [collapsed, setCollapsed] = useState(() => Boolean(readCollapsed()[id]))

  function toggle() {
    setCollapsed((previous) => {
      const next = !previous
      const all = readCollapsed()
      all[id] = next
      try {
        localStorage.setItem(COLLAPSE_KEY, JSON.stringify(all))
      } catch {
        // storage unavailable: the toggle still works for this session
      }
      return next
    })
  }

  return { collapsed, toggle }
}

/** Pluralised count label, e.g. `1 action` / `3 actions`. */
function countLabel(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

function DashboardCard({
  id,
  title,
  summary,
  action,
  dataTour,
  children,
}: {
  id: string
  title: string
  summary?: string
  action?: ReactNode
  dataTour?: string
  children: ReactNode
}) {
  const { collapsed, toggle } = useCollapsible(id)

  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <div className="mb-3.5 flex items-center justify-between gap-2" data-tour={dataTour}>
        {/* The toggle is a mobile affordance: on desktop the card is always open
            and the heading is plain text, so there is no dead click target. */}
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-controls={`dashboard-${id}`}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left md:pointer-events-none"
        >
          <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{title}</span>
          {collapsed && summary ? (
            <span className="min-w-0 truncate text-[11.5px] text-muted/70 md:hidden">{summary}</span>
          ) : null}
          <Icon
            name="chevron"
            className={`size-3.5 shrink-0 text-muted/50 transition-transform md:hidden ${
              collapsed ? '' : 'rotate-90'
            }`}
          />
        </button>
        {action}
      </div>
      {/* Collapsed content is only hidden on mobile: desktop always shows everything. */}
      <div id={`dashboard-${id}`} className={collapsed ? 'hidden md:block' : undefined}>
        {children}
      </div>
    </Card>
  )
}

type Briefing = { briefing: string; focus: string[]; nudge: string }

function dayKey(d: Date) {
  return isoDate(d)
}

function buildProgress(days: number, tasks: Task[], inbox: InboxItem[], notes: Note[]) {
  const out: { date: string; count: number }[] = []
  const now = new Date()
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(now.getDate() - i)
    const key = dayKey(d)
    const taskDone = tasks.filter((t) => t.done && ((t.due && t.due === key) || (t as any).updatedAt?.slice(0, 10) === key)).length
    // fall back: count completed tasks with no timestamp as 0; this is best-effort without a completedAt field
    const inboxCount = inbox.filter((it) => (it.status === 'processed' || it.status === 'archived') && it.createdAt?.slice(0, 10) === key).length
    const noteCount = notes.filter((n) => n.updatedAt?.slice(0, 10) === key).length
    const count = taskDone + inboxCount + noteCount
    out.push({ date: key, count })
  }
  return out
}

function levelFor(count: number, max: number) {
  if (count <= 0) return 0
  if (max <= 1) return 4
  const ratio = count / max
  if (ratio <= 0.25) return 1
  if (ratio <= 0.5) return 2
  if (ratio <= 0.75) return 3
  return 4
}

function ProgressWidget({
  tasks,
  inbox,
  notes,
}: {
  tasks: Task[]
  inbox: InboxItem[]
  notes: Note[]
}) {
  const days = 84 // 12 weeks (mobile-friendly)
  const data = useMemo(() => buildProgress(days, tasks, inbox, notes), [days, tasks, inbox, notes])
  const max = Math.max(1, ...data.map((d) => d.count))
  const total = data.reduce((s, d) => s + d.count, 0)
  const streak = (() => {
    let sCount = 0
    for (let i = data.length - 1; i >= 0; i--) {
      if (data[i].count > 0) sCount++
      else break
    }
    return sCount
  })()
  const colors = ['bg-line/60', 'bg-ember/20', 'bg-ember/40', 'bg-ember/70', 'bg-ember']

  const [sharing, setSharing] = useState(false)

  const totalLabel = countLabel(total, 'action')
  const streakLabel = streak > 0 ? `${streak}-day streak` : 'Start a streak today'

  async function shareProgress() {
    if (sharing) return
    setSharing(true)
    const text = `My Buddie progress: ${totalLabel} in the last ${days} days (${streakLabel}). Building consistency with Buddie.`
    const shareUrl = window.location.origin
    try {
      let file: File | null = null
      try {
        file = await renderProgressShareImage({ data, total, streak, days, url: shareUrl })
      } catch {
        file = null
      }

      // Prefer the native share sheet with the screenshot attached.
      if (navigator.share) {
        const canShareFile =
          file !== null &&
          typeof navigator.canShare === 'function' &&
          navigator.canShare({ files: [file] })
        try {
          if (canShareFile && file) {
            await navigator.share({ title: 'My Buddie progress', text, url: shareUrl, files: [file] })
          } else {
            await navigator.share({ title: 'My Buddie progress', text, url: shareUrl })
          }
          return
        } catch (error) {
          // User dismissed the share sheet: don't fall through to copying.
          if (error instanceof DOMException && error.name === 'AbortError') return
        }
      }

      // Fallback: save the image (if generated) and copy the text.
      if (file) downloadFile(file)
      try {
        await navigator.clipboard.writeText(`${text} ${shareUrl}`)
        toast({
          title: file ? 'Progress image saved' : 'Progress copied',
          description: file
            ? 'The screenshot was saved to your device and the caption copied.'
            : 'Share it anywhere to keep your streak accountable.',
          variant: 'success',
        })
      } catch {
        toast({
          title: file ? 'Progress image saved' : 'Could not share',
          description: file
            ? 'The screenshot was saved to your device.'
            : 'Copy not available on this device.',
          variant: file ? 'success' : 'error',
        })
      }
    } finally {
      setSharing(false)
    }
  }

  // layout into weeks (columns) for a GitHub-like grid
  const weeks: { date: string; count: number }[][] = []
  for (let i = 0; i < data.length; i += 7) weeks.push(data.slice(i, i + 7))

  return (
    <DashboardCard id="consistency" title="Consistency" summary={`${totalLabel} · ${streakLabel}`}>
      <div className="mb-3.5 flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] text-ink/80">
            <span className="font-semibold text-ink">{total}</span> {total === 1 ? 'action' : 'actions'} in the last 12 weeks
          </p>
          <p className="mt-0.5 text-[11.5px] text-muted">{streakLabel}.</p>
        </div>
        <button
          type="button"
          onClick={() => void shareProgress()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-[11.5px] font-medium text-muted hover:text-ink"
        >
          <Icon name="share" className="size-3.5" />
          {sharing ? 'Sharing…' : 'Share'}
        </button>
      </div>

      <div className="flex w-full gap-1 sm:gap-1.5">
        {weeks.map((week, wi) => (
          <div key={wi} className="flex min-w-0 flex-1 flex-col gap-1 sm:gap-1.5">
            {week.map((day) => {
              const level = levelFor(day.count, max)
              return (
                <div
                  key={day.date}
                  title={`${day.date}: ${countLabel(day.count, 'action')}`}
                  className={`aspect-square w-full rounded-[4px] ${colors[level]}`}
                  aria-label={`${day.date} ${countLabel(day.count, 'action')}`}
                />
              )
            })}
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between text-[10.5px] text-muted">
        <span>Less</span>
        <div className="flex items-center gap-1">
          {colors.map((c, i) => <span key={i} className={`size-2.5 rounded-[3px] ${c}`} />)}
        </div>
        <span>More</span>
      </div>
    </DashboardCard>
  )
}

export default function MyDay() {
  const { user } = useAuth()
  const { items: tasks, update: updateTask } = useSyncedCollection<Task>('tasks', 'buddie.tasks')
  const { items: events } = useSyncedCollection<CalendarEvent>('events', 'buddie.events')
  const { items: inbox } = useSyncedCollection<InboxItem>('inbox', 'buddie.inbox')
  const { items: notes } = useSyncedCollection<Note>('notes', 'buddie.notes')
  const [subtaskTaskId, setSubtaskTaskId] = useState<string | null>(null)
  const [expandedPriorityIds, setExpandedPriorityIds] = useState<Record<string, true>>({})
  const [expandedSubtaskIds, setExpandedSubtaskIds] = useState<Record<string, true>>({})
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null)
  const [aiBriefing, setAiBriefing] = useState<Briefing | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const { collapsed: briefingCollapsed, toggle: toggleBriefing } = useCollapsible('briefing')

  const today = isoDate(new Date())
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const firstName = (user?.name ?? 'there').split(' ')[0]
  const dateLabel = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

  const openTasks = tasks.filter((task) => !task.done)
  const todayTasks = openTasks.filter((task) => task.due === today)
  const prioritiesFromToday = todayTasks.length > 0
  const priorities = (prioritiesFromToday ? todayTasks : openTasks).slice(0, 3)
  const prioritiesSummary =
    priorities.length === 0
      ? 'All clear'
      : prioritiesFromToday
        ? `${countLabel(priorities.length, 'priority', 'priorities')} today`
        : countLabel(priorities.length, 'open task')
  const todayEvents = events.filter((event) => event.date === today).sort((a, b) => a.time.localeCompare(b.time))
  const needsReview = inbox.filter((item) => item.status === 'review')
  const subtaskTask = tasks.find((task) => task.id === subtaskTaskId) ?? null
  const selectedEvent = events.find((event) => event.id === selectedEventId) ?? null

  function toggleTask(id: string) {
    const task = tasks.find((item) => item.id === id)
    if (!task) return
    const hasSubtasks = (task.subtasks?.length ?? 0) > 0
    // Completing a task with subtasks: open the subtasks sheet first.
    if (!task.done && hasSubtasks) {
      setSubtaskTaskId(id)
      return
    }
    // Unchecking a completed parent also unchecks its subtasks.
    if (task.done && hasSubtasks) {
      updateTask(id, { done: false, subtasks: (task.subtasks ?? []).map((s) => ({ ...s, done: false })) })
      return
    }
    // Completing clears the reminder so a done task never fires one.
    updateTask(id, task.done ? { done: false } : { done: true, remindAt: null, remindedAt: null })
  }

  function toggleSubtask(taskId: string, subtaskId: string) {
    const task = tasks.find((item) => item.id === taskId)
    if (!task) return
    const subtasks = (task.subtasks ?? []).map((subtask) =>
      subtask.id === subtaskId ? { ...subtask, done: !subtask.done } : subtask,
    )
    const allDone = subtasks.length > 0 && subtasks.every((s) => s.done)
    // Auto-completing the parent via subtasks clears its reminder too.
    updateTask(taskId, allDone ? { subtasks, done: true, remindAt: null, remindedAt: null } : { subtasks, done: false })
  }

  function toggleTaskDoneFromSheet(taskId: string) {
    const task = tasks.find((item) => item.id === taskId)
    if (!task) return
    const nextDone = !task.done
    const subtasks = task.subtasks ?? []
    // Completing clears the reminder so a done task never fires one.
    const reminder = nextDone ? { remindAt: null, remindedAt: null } : {}
    if (subtasks.length > 0) {
      updateTask(taskId, {
        done: nextDone,
        subtasks: subtasks.map((s) => ({ ...s, done: nextDone })),
        ...reminder,
      })
    } else {
      updateTask(taskId, { done: nextDone, ...reminder })
    }
  }

  const briefing = [
    `${priorities.length} ${priorities.length === 1 ? 'priority' : 'priorities'} today`,
    todayEvents.length > 0 ? `${todayEvents.length} ${todayEvents.length === 1 ? 'event' : 'events'} on your calendar` : null,
    needsReview.length > 0 ? `${needsReview.length} inbox ${needsReview.length === 1 ? 'item needs' : 'items need'} review` : null,
  ]
    .filter(Boolean)
    .join('. ')

  async function generateBriefing() {
    setAiBusy(true)
    setAiError(null)
    try {
      const payload = {
        name: firstName,
        tasks: priorities.map((t) => ({ title: t.title, due: t.due ?? null, priority: t.priority, done: t.done })),
        events: todayEvents.map((e) => ({ title: e.title, time: e.time, location: e.location ?? null })),
        inbox: needsReview.slice(0, 5).map((i) => ({ text: i.text })),
      }
      const res = await api<Briefing>('/api/ai/briefing', { method: 'POST', body: JSON.stringify(payload) })
      setAiBriefing({
        briefing: res.briefing || briefing || 'Nothing urgent today. A good day to get ahead.',
        focus: Array.isArray(res.focus) ? res.focus : [],
        nudge: res.nudge || '',
      })
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Couldn't generate a briefing.")
    } finally {
      setAiBusy(false)
    }
  }

  return (
    <div>
      <PageHeader
        title={
          <>
            {greeting}, <span className="text-ember">{firstName}</span>
          </>
        }
        subtitle={dateLabel}
        action={
          <Link
            to="/app/inbox"
            className="hidden items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-paper transition-colors hover:bg-ink-soft sm:inline-flex"
          >
            <Icon name="plus" className="size-4" /> Capture
          </Link>
        }
      />

      <div className="rounded-2xl bg-ember-soft p-4 sm:p-5" data-tour="myday-briefing">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={toggleBriefing}
            aria-expanded={!briefingCollapsed}
            aria-controls="dashboard-briefing"
            className="flex min-w-0 flex-1 items-center gap-2 text-left text-ember-deep md:pointer-events-none"
          >
            <Icon name="spark" className="size-4 shrink-0" />
            <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.14em]">Daily briefing</span>
            {briefingCollapsed ? (
              <span className="min-w-0 truncate text-[11.5px] font-medium text-ember-deep/70 md:hidden">
                {aiBriefing?.briefing || briefing || 'Nothing urgent today.'}
              </span>
            ) : null}
            <Icon
              name="chevron"
              className={`size-3.5 shrink-0 text-ember-deep/60 transition-transform md:hidden ${
                briefingCollapsed ? '' : 'rotate-90'
              }`}
            />
          </button>
          <button
            type="button"
            onClick={() => void generateBriefing()}
            disabled={aiBusy}
            className="shrink-0 rounded-full border border-ember/20 bg-paper/70 px-3 py-1.5 text-[11.5px] font-semibold text-ember-deep transition-colors hover:bg-paper disabled:opacity-60"
          >
            {aiBusy ? 'Thinking…' : aiBriefing ? 'Refresh' : 'AI brief'}
          </button>
        </div>
        <div id="dashboard-briefing" className={briefingCollapsed ? 'hidden md:block' : undefined}>
          <p className="mt-2 wrap-break-word text-[14px] leading-relaxed text-ink/80">
            {aiBriefing?.briefing || briefing || 'Nothing urgent today. A good day to get ahead.'}
          </p>
          {aiBriefing?.focus?.length ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {aiBriefing.focus.map((item) => (
                <span key={item} className="rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-medium text-ink/75">
                  {item}
                </span>
              ))}
            </div>
          ) : null}
          {aiBriefing?.nudge ? <p className="mt-2 text-[12px] text-ink/65">{aiBriefing.nudge}</p> : null}
          {aiError ? <p className="mt-2 text-[12px] text-ember-deep">{aiError}</p> : null}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <DashboardCard
          id="priorities"
          title="Priorities"
          summary={prioritiesSummary}
          dataTour="myday-priorities"
          action={
            <Link to="/app/tasks" className="shrink-0 text-[12px] font-medium text-muted hover:text-ink">
              View all
            </Link>
          }
        >
          {priorities.length === 0 ? (
            <p className="py-4 text-center text-[13px] text-muted">All clear. Nothing pending.</p>
          ) : (
            <div className="-mx-2">
              {priorities.map((task) => (
                <div key={task.id} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-paper">
                  <RoundCheck checked={task.done} onChange={() => toggleTask(task.id)} />
                  <button
                    type="button"
                    onClick={() => {
                      if (!expandedPriorityIds[task.id] && (task.title?.length ?? 0) > 42) {
                        setExpandedPriorityIds((prev) => ({ ...prev, [task.id]: true }))
                        return
                      }
                      setSubtaskTaskId(task.id)
                    }}
                    className={`min-w-0 flex-1 text-left text-[13.5px] active:opacity-70 ${expandedPriorityIds[task.id] ? 'whitespace-normal break-words' : 'truncate'}`}
                  >
                    {task.title}
                  </button>
                  {task.due && (
                    <span className="shrink-0 rounded-full bg-cream px-2 py-0.5 text-[10.5px] font-medium text-muted">
                      {dueLabel(task.due)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </DashboardCard>

        <DashboardCard
          id="schedule"
          title="Today's schedule"
          dataTour="myday-schedule"
          summary={
            todayEvents.length === 0
              ? 'Nothing scheduled'
              : `${countLabel(todayEvents.length, 'event')} today`
          }
          action={
            <Link to="/app/calendar" className="shrink-0 text-[12px] font-medium text-muted hover:text-ink">
              Calendar
            </Link>
          }
        >
          {todayEvents.length === 0 ? (
            <p className="py-4 text-center text-[13px] text-muted">Nothing scheduled today.</p>
          ) : (
            <div className="space-y-1">
              {todayEvents.map((event) => (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => setSelectedEventId(event.id)}
                  className="flex w-full gap-3 rounded-xl px-1 py-2 text-left transition-colors hover:bg-paper active:scale-[0.995]"
                >
                  <div className="w-11 shrink-0 pt-0.5 text-[12px] font-semibold tabular-nums text-ink">{event.time}</div>
                  <div className="relative min-w-0 flex-1 border-l border-line pl-3.5">
                    <span className="absolute left-[-3.5px] top-1.5 size-1.5 rounded-full bg-ember" />
                    <p className="wrap-break-word text-[13.5px] font-medium">{event.title}</p>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                      {event.duration}
                      {event.location ? ` · ${event.location}` : ''}
                    </p>
                  </div>
                  <Icon name="chevron" className="mt-1 size-4 shrink-0 text-muted/40" />
                </button>
              ))}
            </div>
          )}
        </DashboardCard>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <DashboardCard
          id="inbox"
          title="Inbox"
          summary={needsReview.length === 0 ? 'Inbox zero' : `${needsReview.length} to review`}
          action={
            <Link to="/app/inbox" className="shrink-0 text-[12px] font-medium text-muted hover:text-ink">
              Open inbox
            </Link>
          }
        >
          {needsReview.length === 0 ? (
            <p className="py-3 text-center text-[13px] text-muted">Inbox zero. Nicely done.</p>
          ) : (
            <div className="space-y-2">
              {needsReview.slice(0, 3).map((item) => (
                <Link
                  key={item.id}
                  to="/app/inbox"
                  className="flex items-center gap-3 rounded-xl border border-line bg-paper px-3 py-2.5 transition-colors hover:border-ink/15"
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-ember-soft text-ember-deep">
                    <Icon name="spark" className="size-3.5" />
                  </span>
                  <span className="line-clamp-1 min-w-0 flex-1 wrap-break-word text-[13px] text-ink/80">{item.text}</span>
                  <Icon name="chevron" className="size-4 shrink-0 text-muted/50" />
                </Link>
              ))}
            </div>
          )}
        </DashboardCard>

        <ProgressWidget tasks={tasks} inbox={inbox} notes={notes} />
      </div>

      <Sheet
        open={subtaskTask !== null}
        onClose={() => setSubtaskTaskId(null)}
        title={subtaskTask?.title ?? 'Task'}
        description="Check off subtasks before completing this task."
      >
        {subtaskTask && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2.5 rounded-xl border border-line bg-paper px-3 py-2.5">
              <RoundCheck
                checked={subtaskTask.done}
                onChange={() => toggleTaskDoneFromSheet(subtaskTask.id)}
              />
              <div className="min-w-0 flex-1">
                <p className={`truncate text-[13px] font-medium ${subtaskTask.done ? 'text-muted line-through' : ''}`}>
                  Mark task as done
                </p>
                <p className="text-[11px] text-muted">Checks all subtasks too</p>
              </div>
            </div>

            <div className="space-y-1">
              {(subtaskTask.subtasks ?? []).map((subtask) => (
                <div key={subtask.id} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5">
                  <RoundCheck
                    checked={subtask.done}
                    onChange={() => toggleSubtask(subtaskTask.id, subtask.id)}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSubtaskIds((prev) => {
                        const next = { ...prev }
                        if (next[subtask.id]) delete next[subtask.id]
                        else next[subtask.id] = true
                        return next
                      })
                    }
                    className={`min-w-0 flex-1 text-left text-[13px] ${expandedSubtaskIds[subtask.id] ? 'whitespace-normal break-words' : 'truncate'} ${subtask.done ? 'text-muted line-through' : ''}`}
                    title="Tap to show full subtask"
                  >
                    {subtask.title}
                  </button>
                </div>
              ))}
              {(subtaskTask.subtasks ?? []).length === 0 && (
                <p className="py-2 text-[12px] text-muted">No subtasks.</p>
              )}
            </div>

            <Link
              to="/app/tasks"
              className="text-center text-[12px] font-medium text-muted underline decoration-line underline-offset-4"
              onClick={() => setSubtaskTaskId(null)}
            >
              Edit task details
            </Link>
          </div>
        )}
      </Sheet>

      <Sheet
        open={selectedEvent !== null}
        onClose={() => setSelectedEventId(null)}
        title={selectedEvent?.title ?? 'Event'}
        description={selectedEvent ? dueLabel(selectedEvent.date) ?? selectedEvent.date : undefined}
      >
        {selectedEvent && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-ember-soft px-2.5 py-1 text-[11.5px] font-semibold text-ember-deep">
                <Icon name="clock" className="size-3.5" />
                {selectedEvent.time}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-cream px-2.5 py-1 text-[11.5px] font-medium text-muted">
                <Icon name="calendar" className="size-3.5" />
                {selectedEvent.duration}
              </span>
              {selectedEvent.location && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-cream px-2.5 py-1 text-[11.5px] font-medium text-muted">
                  <Icon name="pin" className="size-3.5" />
                  {selectedEvent.location}
                </span>
              )}
            </div>

            {selectedEvent.note && (
              <p className="whitespace-pre-wrap wrap-break-word rounded-xl border border-line bg-paper p-3.5 text-[13px] leading-relaxed text-ink/85">
                {selectedEvent.note}
              </p>
            )}

            {selectedEvent.link && (
              <a
                href={selectedEvent.link}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2.5 rounded-xl border border-line bg-white px-3.5 py-3 text-[13px] font-medium text-ink hover:border-ink/20"
              >
                <Icon name="link" className="size-4 shrink-0 text-muted" />
                <span className="min-w-0 flex-1 truncate">{selectedEvent.link}</span>
                <Icon name="arrow" className="size-4 shrink-0 text-muted" />
              </a>
            )}

            {selectedEvent.remindAt && (
              <p className="flex items-center gap-1.5 text-[12px] text-muted">
                <Icon name="bell" className="size-3.5" />
                Reminder {formatReminder(selectedEvent.remindAt)}
                {selectedEvent.remindedAt ? ' · sent' : ''}
              </p>
            )}

            <div className="mt-1 grid gap-2">
              <Link
                to={`/app/calendar?event=${encodeURIComponent(selectedEvent.id)}`}
                onClick={() => setSelectedEventId(null)}
                className="flex items-center gap-3 rounded-xl bg-ink px-4 py-3 text-left text-[13.5px] font-medium text-paper active:scale-[0.99]"
              >
                <Icon name="calendar" className="size-4" />
                Open in Calendar
                <Icon name="chevron" className="ml-auto size-4 opacity-40" />
              </Link>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  )
}




