import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import Icon from '../../components/Icon'
import { useAuth } from '../../lib/auth'
import { dueLabel, isoDate, type CalendarEvent, type InboxItem, type Task } from '../../lib/data'
import { useSyncedCollection } from '../../lib/useSync'
import { Card, PageHeader, RoundCheck } from '../ui'

function SectionCard({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <Card className="min-w-0 p-5">
      <div className="mb-3.5 flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{title}</p>
        {action}
      </div>
      {children}
    </Card>
  )
}

export default function MyDay() {
  const { user } = useAuth()
  const { items: tasks, update: updateTask } = useSyncedCollection<Task>('tasks', 'buddie.tasks')
  const { items: events } = useSyncedCollection<CalendarEvent>('events', 'buddie.events')
  const { items: inbox } = useSyncedCollection<InboxItem>('inbox', 'buddie.inbox')

  const today = isoDate(new Date())
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const firstName = (user?.name ?? 'there').split(' ')[0]
  const dateLabel = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

  const openTasks = tasks.filter((task) => !task.done)
  const todayTasks = openTasks.filter((task) => task.due === today)
  const priorities = (todayTasks.length > 0 ? todayTasks : openTasks).slice(0, 3)
  const todayEvents = events.filter((event) => event.date === today).sort((a, b) => a.time.localeCompare(b.time))
  const needsReview = inbox.filter((item) => item.status === 'review')

  function toggleTask(id: string) {
    const task = tasks.find((item) => item.id === id)
    if (task) updateTask(id, { done: !task.done })
  }

  const briefing = [
    `${priorities.length} ${priorities.length === 1 ? 'priority' : 'priorities'} today`,
    todayEvents.length > 0 ? `${todayEvents.length} ${todayEvents.length === 1 ? 'event' : 'events'} on your calendar` : null,
    needsReview.length > 0 ? `${needsReview.length} inbox ${needsReview.length === 1 ? 'item needs' : 'items need'} review` : null,
  ]
    .filter(Boolean)
    .join('. ')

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

      <div className="rounded-2xl bg-ember-soft p-4 sm:p-5">
        <div className="flex items-center gap-2 text-ember-deep">
          <Icon name="spark" className="size-4" />
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em]">Daily briefing</span>
        </div>
        <p className="mt-2 wrap-break-word text-[14px] leading-relaxed text-ink/80">
          {briefing || 'Nothing urgent today. A good day to get ahead.'}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <SectionCard
          title="Priorities"
          action={
            <Link to="/app/tasks" className="text-[12px] font-medium text-muted hover:text-ink">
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
                  <span className="min-w-0 flex-1 truncate text-[13.5px]">{task.title}</span>
                  {task.due && (
                    <span className="shrink-0 rounded-full bg-cream px-2 py-0.5 text-[10.5px] font-medium text-muted">
                      {dueLabel(task.due)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Today's schedule"
          action={
            <Link to="/app/calendar" className="text-[12px] font-medium text-muted hover:text-ink">
              Calendar
            </Link>
          }
        >
          {todayEvents.length === 0 ? (
            <p className="py-4 text-center text-[13px] text-muted">Nothing scheduled today.</p>
          ) : (
            <div className="space-y-1">
              {todayEvents.map((event) => (
                <div key={event.id} className="flex gap-3 rounded-xl px-1 py-2">
                  <div className="w-11 shrink-0 pt-0.5 text-[12px] font-semibold tabular-nums text-ink">{event.time}</div>
                  <div className="relative min-w-0 flex-1 border-l border-line pl-3.5">
                    <span className="absolute left-[-3.5px] top-1.5 size-1.5 rounded-full bg-ember" />
                    <p className="wrap-break-word text-[13.5px] font-medium">{event.title}</p>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                      {event.duration}
                      {event.location ? ` · ${event.location}` : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <Card className="mt-4 min-w-0 p-5">
        <div className="mb-3.5 flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Inbox</p>
          <Link to="/app/inbox" className="text-[12px] font-medium text-muted hover:text-ink">
            Open inbox
          </Link>
        </div>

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
      </Card>
    </div>
  )
}
