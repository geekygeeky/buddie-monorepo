import { isoDate, type Task } from '../../lib/data'
import { useSyncedCollection } from '../../lib/useSync'
import { PageHeader, ProgressBar } from '../ui'

export default function Insights() {
  const { items: tasks } = useSyncedCollection<Task>('tasks', 'buddie.tasks')

  const today = isoDate(new Date())
  const done = tasks.filter((task) => task.done).length
  const open = tasks.length - done
  const overdue = tasks.filter((task) => !task.done && task.due && task.due < today).length
  const completion = tasks.length === 0 ? 0 : Math.round((done / tasks.length) * 100)

  const projects = Object.entries(
    tasks.reduce<Record<string, { open: number; total: number }>>((acc, task) => {
      acc[task.project] ??= { open: 0, total: 0 }
      acc[task.project].total += 1
      if (!task.done) acc[task.project].open += 1
      return acc
    }, {}),
  ).sort((a, b) => b[1].total - a[1].total)

  const maxTotal = Math.max(1, ...projects.map(([, value]) => value.total))

  const stats = [
    { label: 'Completed', value: done, tone: 'text-ink' },
    { label: 'Open', value: open, tone: 'text-ink' },
    { label: 'Overdue', value: overdue, tone: overdue > 0 ? 'text-ember' : 'text-ink' },
  ]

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

      <div className="mt-4 rounded-2xl border border-line bg-white p-5">
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-semibold">Completion</p>
          <p className="text-[13px] font-semibold tabular-nums text-ember">{completion}%</p>
        </div>
        <div className="mt-3">
          <ProgressBar value={completion} />
        </div>
        <p className="mt-2.5 text-[12px] text-muted">
          {done} of {tasks.length} tasks done. Small steps count.
        </p>
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-white p-5">
        <p className="text-[13px] font-semibold">By project</p>
        {projects.length === 0 ? (
          <p className="mt-2 text-[12.5px] text-muted">No projects yet.</p>
        ) : (
          <div className="mt-4 space-y-3.5">
            {projects.map(([name, value]) => (
              <div key={name}>
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="font-medium">{name}</span>
                  <span className="tabular-nums text-muted">
                    {value.total - value.open}/{value.total}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-cream">
                  <div
                    className="h-full rounded-full bg-ink/70"
                    style={{ width: `${((value.total - value.open) / maxTotal) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="mt-4 px-1 text-[11.5px] leading-relaxed text-muted/70">
        Weekly AI reports and recommendations arrive in Phase 3, once insights are wired to your real activity.
      </p>
    </div>
  )
}
