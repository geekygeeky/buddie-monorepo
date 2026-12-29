import { Link } from 'react-router-dom'
import Nav from '../components/Nav'
import Footer from '../components/Footer'

type ChangelogItem = {
  date: string
  title: string
  summary: string
  tags: string[]
  changes: string[]
}

const entries: ChangelogItem[] = [
  {
    date: 'December 2026',
    title: 'Focus, polish, and planning',
    summary: 'New focus tools, smoother interactions, and groundwork for meeting workflows.',
    tags: ['New', 'Improved', 'Planned'],
    changes: [
      'Added Pomodoro timer on Tasks with focus/short/long break modes and persistent state.',
      'Added full-screen Pomodoro focus view with optional screen wake lock on supported devices.',
      'Added subtle UI animations across the app, including a vanish-style delete effect for removed items.',
      'Improved avatar fallback so offline/missing profile images show initials or a user icon instead of a broken image.',
      'Planned meeting-bot workflow (Meetstream): attach a bot to a calendar event, capture transcript, send to Inbox, then extract notes/tasks/decisions/people.',
    ],
  },
  {
    date: 'December 2026',
    title: 'Insights, reminders, and reliability',
    summary: 'Better visibility into activity and safer reminder behavior.',
    tags: ['New', 'Improved'],
    changes: [
      'Added Insights activity history and weekly AI report generation.',
      'Added reminder validation (must be in the future and at least 10 minutes ahead).',
      'Improved reminder clearing/rescheduling behavior so cleared or completed reminders do not fire unexpectedly.',
      'Improved mobile guided tour spotlight and onboarding flow.',
      'Added feedback, install guide, and in-app help improvements.',
    ],
  },
  {
    date: 'December 2026',
    title: 'Data controls and account features',
    summary: 'More control over your data and account setup.',
    tags: ['New'],
    changes: [
      'Added Import & export (JSON backup/restore and supported task text import).',
      'Added Privacy/data controls page.',
      'Added Billing and Credits pages for plan and AI credit visibility.',
      'Added settings improvements for notifications and PWA install guidance.',
    ],
  },
  {
    date: 'Earlier',
    title: 'Buddie core foundation',
    summary: 'The core workspace for capture, planning, and follow-through.',
    tags: ['Core'],
    changes: [
      'Authentication and personal workspace setup.',
      'Inbox, Tasks, Notes, Calendar, and People modules.',
      'Task subtasks, due dates, priorities, and reminders.',
      'Calendar event details, links, and reminders.',
      'People follow-up and waiting-on context.',
      'Push notification support for reminders (supported devices/browsers).',
      'PWA install support and app-like mobile experience.',
      'AI credits foundation and sync across devices.',
    ],
  },
]

function tagClass(tag: string): string {
  if (tag === 'New') return 'bg-moss-soft text-moss'
  if (tag === 'Improved') return 'bg-sky-soft text-sky'
  if (tag === 'Planned') return 'bg-ember-soft text-ember-deep'
  return 'bg-cream text-muted'
}

export default function Changelog() {
  return (
    <div id="top" className="min-h-dvh bg-paper text-ink">
      <Nav />
      <main className="mx-auto max-w-4xl px-5 pb-16 pt-10 md:px-8 md:pt-14">
        <div className="max-w-3xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Changelog</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em] md:text-5xl">What’s new in Buddie</h1>
          <p className="mt-4 text-[15px] leading-relaxed text-muted md:text-base">
            A running log of shipped improvements, fixes, and planned product direction.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link to="/features" className="rounded-full border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink hover:bg-cream">
              See features
            </Link>
            <Link to="/login" className="rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-paper hover:bg-ink-soft">
              Open Buddie
            </Link>
          </div>
        </div>

        <div className="mt-12 space-y-5">
          {entries.map((entry) => (
            <article key={entry.title} className="rounded-3xl border border-line bg-white p-5 md:p-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{entry.date}</p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-[-0.02em]">{entry.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{entry.summary}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {entry.tags.map((tag) => (
                    <span key={tag} className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${tagClass(tag)}`}>
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <ul className="mt-5 space-y-3">
                {entry.changes.map((change) => (
                  <li key={change} className="flex gap-3 text-sm leading-relaxed text-ink/85">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-ember" />
                    <span>{change}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  )
}
