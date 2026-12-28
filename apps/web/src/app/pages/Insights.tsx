import { useCallback, useEffect, useMemo, useState } from 'react'
import Icon, { type IconName } from '../../components/Icon'
import { toast } from '../../components/Toast'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { isoDate, type Task } from '../../lib/data'
import { useSyncedCollection } from '../../lib/useSync'
import { Card, PageHeader, ProgressBar } from '../ui'

type ActivityItem = {
  id: string
  kind: string
  entityId: string | null
  title: string | null
  createdAt: string
}

type DailyPoint = { date: string; count: number }

type WeeklyReport = {
  weekStart: string
  headline: string
  summary: string
  wins: string[]
  recommendations: string[]
  focus: string
  model: string
  createdAt: string
}

type InsightsResponse = {
  daily: DailyPoint[]
  activity: ActivityItem[]
  weekCounts: Record<string, number>
  report: WeeklyReport | null
  weekStart: string
}

const ACTIVITY_META: Record<string, { label: string; icon: IconName }> = {
  task_created: { label: 'Task added', icon: 'plus' },
  task_completed: { label: 'Task completed', icon: 'check' },
  note_created: { label: 'Note created', icon: 'note' },
  inbox_processed: { label: 'Inbox processed', icon: 'inbox' },
  event_created: { label: 'Event added', icon: 'calendar' },
  person_created: { label: 'Person added', icon: 'users' },
}

const WEEK_COUNTS: Array<{ kind: string; label: string }> = [
  { kind: 'task_completed', label: 'Tasks done' },
  { kind: 'task_created', label: 'Tasks added' },
  { kind: 'note_created', label: 'Notes' },
  { kind: 'inbox_processed', label: 'Inbox cleared' },
  { kind: 'event_created', label: 'Events' },
  { kind: 'person_created', label: 'People' },
]

function PieChart({ done, open, overdue }: { done: number; open: number; overdue: number }) {
  const total = Math.max(1, done + open + overdue)
  // overdue is a subset of open; show Done / Open (not overdue) / Overdue as segments of total tasks
  const openNotOverdue = Math.max(0, open - overdue)
  const segments = [
    { label: 'Done', value: done, color: 'var(--color-moss)' },
    { label: 'Open', value: openNotOverdue, color: 'var(--color-muted)' },
    { label: 'Overdue', value: overdue, color: 'var(--color-ember)' },
  ].filter((s) => s.value > 0)
  const r = 42
  const c = 2 * Math.PI * r
  let offset = 0
  return (
    <div className="flex items-center gap-5">
      <svg viewBox="0 0 100 100" className="size-28 shrink-0 -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--color-line)" strokeWidth="14" />
        {segments.map((seg) => {
          const dash = (seg.value / total) * c
          const node = (
            <circle
              key={seg.label}
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke={seg.color}
              strokeWidth="14"
              strokeDasharray={`${dash} ${c - dash}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
            />
          )
          offset += dash
          return node
        })}
        <circle cx="50" cy="50" r="28" fill="var(--color-paper)" />
      </svg>
      <div className="min-w-0 flex-1 space-y-2">
        {[
          { label: 'Done', value: done, color: 'var(--color-moss)' },
          { label: 'Open', value: openNotOverdue, color: 'var(--color-muted)' },
          { label: 'Overdue', value: overdue, color: 'var(--color-ember)' },
        ].map((item) => (
          <div key={item.label} className="flex items-center gap-2 text-[12px]">
            <span className="size-2.5 rounded-full" style={{ backgroundColor: item.color }} />
            <span className="flex-1 text-muted">{item.label}</span>
            <span className="font-semibold tabular-nums text-ink">{item.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function BarGraph({ projects }: { projects: Array<[string, { open: number; total: number }]> }) {
  const max = Math.max(1, ...projects.map(([, v]) => v.total))
  if (projects.length === 0) return <p className="mt-2 text-[12.5px] text-muted">No projects yet.</p>
  return (
    <div className="mt-4 space-y-3">
      {projects.slice(0, 6).map(([name, value]) => {
        const done = value.total - value.open
        const donePct = (done / max) * 100
        const openPct = (value.open / max) * 100
        return (
          <div key={name}>
            <div className="mb-1 flex items-center justify-between gap-3 text-[12.5px]">
              <span className="truncate font-medium">{name}</span>
              <span className="shrink-0 tabular-nums text-muted">{done}/{value.total}</span>
            </div>
            <div className="flex h-3 overflow-hidden rounded-full bg-cream">
              <div className="h-full bg-ink/75" style={{ width: `${donePct}%` }} title={`Done: ${done}`} />
              <div className="h-full bg-ember/35" style={{ width: `${openPct}%` }} title={`Open: ${value.open}`} />
            </div>
          </div>
        )
      })}
      <div className="flex items-center gap-4 pt-1 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-ink/75" />Done</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-ember/35" />Open</span>
      </div>
    </div>
  )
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

const HEAT_COLORS = ['bg-line/60', 'bg-ember/20', 'bg-ember/40', 'bg-ember/70', 'bg-ember']

function ActivityHeatmap({ daily }: { daily: DailyPoint[] }) {
  const max = Math.max(1, ...daily.map((day) => day.count))
  const total = daily.reduce((sum, day) => sum + day.count, 0)

  const weeks = useMemo(() => {
    const out: DailyPoint[][] = []
    for (let i = 0; i < daily.length; i += 7) out.push(daily.slice(i, i + 7))
    return out
  }, [daily])

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] text-ink/80">
            <span className="font-semibold text-ink">{total}</span>{' '}
            {total === 1 ? 'action' : 'actions'} in the last 12 weeks
          </p>
          <p className="mt-0.5 text-[11.5px] text-muted">Every task, note, event and cleared inbox item.</p>
        </div>
      </div>

      <div className="mt-4 flex w-full gap-1 sm:gap-1.5" data-testid="insights-heatmap">
        {weeks.map((week, wi) => (
          <div key={wi} className="flex min-w-0 flex-1 flex-col gap-1 sm:gap-1.5">
            {week.map((day) => {
              const level = levelFor(day.count, max)
              return (
                <div
                  key={day.date}
                  title={`${day.date}: ${day.count} ${day.count === 1 ? 'action' : 'actions'}`}
                  aria-label={`${day.date} ${day.count} ${day.count === 1 ? 'action' : 'actions'}`}
                  className={`aspect-square w-full rounded-[4px] ${HEAT_COLORS[level]}`}
                />
              )
            })}
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between text-[10.5px] text-muted">
        <span>Less</span>
        <div className="flex items-center gap-1">
          {HEAT_COLORS.map((color, index) => (
            <span key={index} className={`size-2.5 rounded-[3px] ${color}`} />
          ))}
        </div>
        <span>More</span>
      </div>
    </div>
  )
}

function relativeDay(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const today = isoDate(new Date())
  const day = isoDate(date)
  if (day === today) return 'Today'
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  if (day === isoDate(yesterday)) return 'Yesterday'
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function formatWeek(weekStart: string): string {
  const date = new Date(`${weekStart}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return weekStart
  return `Week of ${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })}`
}

export default function Insights() {
  const { user } = useAuth()
  const { items: tasks } = useSyncedCollection<Task>('tasks', 'buddie.tasks')

  const today = isoDate(new Date())
  const done = tasks.filter((task) => task.done).length
  const open = tasks.length - done
  const overdue = tasks.filter((task) => !task.done && task.due && task.due < today).length
  const completion = tasks.length === 0 ? 0 : Math.round((done / tasks.length) * 100)

  const projects = Object.entries(
    tasks.reduce<Record<string, { open: number; total: number }>>((acc, task) => {
      const key = task.project || 'Personal'
      acc[key] ??= { open: 0, total: 0 }
      acc[key].total += 1
      if (!task.done) acc[key].open += 1
      return acc
    }, {}),
  ).sort((a, b) => b[1].total - a[1].total)

  const [insights, setInsights] = useState<InsightsResponse | null>(null)
  const [loadingInsights, setLoadingInsights] = useState(true)
  const [insightsError, setInsightsError] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)
  const [reportError, setReportError] = useState<string | null>(null)

  const loadInsights = useCallback(async () => {
    setInsightsError(null)
    try {
      const data = await api<InsightsResponse>('/api/ai/insights?days=84')
      setInsights({
        daily: Array.isArray(data.daily) ? data.daily : [],
        activity: Array.isArray(data.activity) ? data.activity : [],
        weekCounts: data.weekCounts && typeof data.weekCounts === 'object' ? data.weekCounts : {},
        report: data.report ?? null,
        weekStart: data.weekStart ?? '',
      })
    } catch (error) {
      setInsightsError(error instanceof Error ? error.message : 'Could not load your activity.')
    } finally {
      setLoadingInsights(false)
    }
  }, [])

  useEffect(() => {
    void loadInsights()
  }, [loadInsights])

  async function generateReport() {
    if (generating) return
    setGenerating(true)
    setReportError(null)
    try {
      const response = await api<{ report: WeeklyReport }>('/api/ai/report', {
        method: 'POST',
        body: JSON.stringify({ name: user?.name ?? 'there', week: insights?.weekStart }),
      })
      setInsights((current) =>
        current ? { ...current, report: response.report } : current,
      )
      toast({
        title: 'Weekly report ready',
        description: 'Your review and recommendations are saved for this week.',
        variant: 'success',
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not generate your report.'
      setReportError(message)
      toast({ title: 'Report not generated', description: message, variant: 'error' })
    } finally {
      setGenerating(false)
    }
  }

  const stats = [
    { label: 'Completed', value: done, tone: 'text-ink' },
    { label: 'Open', value: open, tone: 'text-ink' },
    { label: 'Overdue', value: overdue, tone: overdue > 0 ? 'text-ember' : 'text-ink' },
  ]

  const report = insights?.report ?? null
  const weekCounts = insights?.weekCounts ?? {}
  const hasWeekActivity = WEEK_COUNTS.some((item) => (weekCounts[item.kind] ?? 0) > 0)

  return (
    <div>
      <PageHeader title="Insights" subtitle="A quiet look at how you're doing." />

      <div className="grid grid-cols-3 gap-3">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-line bg-white p-4">
            <p className={`text-2xl font-semibold tabular-nums ${stat.tone}`}>{stat.value}</p>
            <p className="mt-0.5 text-[11.5px] text-muted">{stat.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2" data-tour="insights-charts">
        <div className="rounded-2xl border border-line bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-semibold">Task breakdown</p>
            <p className="text-[13px] font-semibold tabular-nums text-ember">{completion}%</p>
          </div>
          <p className="mt-1 text-[12px] text-muted">{done} of {tasks.length} tasks done.</p>
          <div className="mt-4">
            <PieChart done={done} open={open} overdue={overdue} />
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-white p-5">
          <p className="text-[13px] font-semibold">By project</p>
          <p className="mt-1 text-[12px] text-muted">Completed vs open tasks per project.</p>
          <BarGraph projects={projects} />
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-white p-5">
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-semibold">Completion</p>
          <p className="text-[13px] font-semibold tabular-nums text-ember">{completion}%</p>
        </div>
        <div className="mt-3">
          <ProgressBar value={completion} />
        </div>
        <p className="mt-2.5 text-[12px] text-muted">
          {completion >= 80 ? 'Strong momentum. Keep the rhythm.' : completion >= 40 ? 'Steady progress. Small steps count.' : 'A fresh start is still progress.'}
        </p>
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-white p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[13px] font-semibold">Activity history</p>
            <p className="mt-1 text-[12px] text-muted">The last 12 weeks of real actions across Buddie.</p>
          </div>
        </div>

        {loadingInsights ? (
          <p className="mt-4 text-[12.5px] text-muted">Loading activity.</p>
        ) : insightsError ? (
          <div className="mt-4 flex flex-col items-start gap-3">
            <p className="text-[12.5px] text-ember-deep">{insightsError}</p>
            <button
              type="button"
              onClick={() => {
                setLoadingInsights(true)
                void loadInsights()
              }}
              className="rounded-full border border-line bg-white px-3.5 py-1.5 text-[12px] font-medium text-ink hover:bg-cream"
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            {insights && insights.daily.length > 0 && (
              <div className="mt-4">
                <ActivityHeatmap daily={insights.daily} />
              </div>
            )}

            <div className="mt-5 border-t border-line pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">This week</p>
              {hasWeekActivity ? (
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {WEEK_COUNTS.map((item) => {
                    const count = weekCounts[item.kind] ?? 0
                    return (
                      <div key={item.kind} className="rounded-xl border border-line bg-cream/50 px-3 py-2.5">
                        <p className="text-[16px] font-semibold tabular-nums text-ink">{count}</p>
                        <p className="mt-0.5 text-[11px] text-muted">{item.label}</p>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="mt-2 text-[12px] text-muted">Nothing logged yet this week. Add a task or clear an inbox item to start the chart.</p>
              )}
            </div>

            <div className="mt-5 border-t border-line pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Recent activity</p>
              {insights && insights.activity.length > 0 ? (
                <ul className="mt-3 space-y-3">
                  {insights.activity.slice(0, 10).map((item) => {
                    const meta = ACTIVITY_META[item.kind] ?? { label: 'Activity', icon: 'clock' as IconName }
                    return (
                      <li key={item.id} className="flex items-center gap-3">
                        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-cream text-muted">
                          <Icon name={meta.icon} className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12.5px] font-medium text-ink">
                            {item.title || meta.label}
                          </span>
                          <span className="block text-[11px] text-muted">{meta.label}</span>
                        </span>
                        <span className="shrink-0 text-[11px] tabular-nums text-muted">
                          {relativeDay(item.createdAt)}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="mt-2 text-[12px] text-muted">
                  Your activity will show up here as you create tasks, notes, events and people, or clear your inbox.
                </p>
              )}
            </div>
          </>
        )}
      </div>

      <Card className="mt-4 p-5" dataTour="insights-report">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-[13px] font-semibold">
              <Icon name="spark" className="size-4 text-ember" />
              Weekly AI report
            </p>
            <p className="mt-1 text-[12px] text-muted">
              {report
                ? formatWeek(report.weekStart)
                : 'A short review of your week with wins, suggestions and one focus.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void generateReport()}
            disabled={generating || loadingInsights}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-[12px] font-medium text-ink hover:bg-cream disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Icon name="spark" className="size-3.5" />
            {generating ? 'Thinking…' : report ? 'Refresh report' : 'Generate report'}
          </button>
        </div>

        {reportError && (
          <p className="mt-3 text-[12px] font-medium text-ember-deep">{reportError}</p>
        )}

        {generating && !report ? (
          <p className="mt-4 text-[12.5px] text-muted">Reading your week and writing a short review.</p>
        ) : report ? (
          <div className="mt-4 space-y-4">
            <div>
              <p className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{report.headline}</p>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{report.summary}</p>
            </div>

            {report.wins.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Wins</p>
                <ul className="mt-2 space-y-1.5">
                  {report.wins.map((win, index) => (
                    <li key={index} className="flex items-start gap-2 text-[12.5px] text-ink/85">
                      <Icon name="check" className="mt-0.5 size-3.5 shrink-0 text-moss" />
                      <span>{win}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {report.recommendations.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Recommendations</p>
                <ul className="mt-2 space-y-1.5">
                  {report.recommendations.map((tip, index) => (
                    <li key={index} className="flex items-start gap-2 text-[12.5px] text-ink/85">
                      <Icon name="arrow" className="mt-0.5 size-3.5 shrink-0 text-ember" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {report.focus && (
              <div className="rounded-xl border border-line bg-cream/60 px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Focus for next week</p>
                <p className="mt-1 text-[13px] font-medium text-ink">{report.focus}</p>
              </div>
            )}
          </div>
        ) : (
          <p className="mt-4 text-[12.5px] text-muted">
            Generate a review when you are ready. It uses a few AI credits and is saved for the week.
          </p>
        )}
      </Card>
    </div>
  )
}
