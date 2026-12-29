import { Link } from 'react-router-dom'
import Nav from '../components/Nav'
import Footer from '../components/Footer'
import Icon, { type IconName } from '../components/Icon'

type Plan = 'free' | 'pro' | 'momentum'

type Feature = {
  icon: IconName
  name: string
  description: string
  availability: Record<Plan, string>
  note?: string
}

type FeatureGroup = {
  title: string
  summary: string
  features: Feature[]
}

const planLabels: Record<Plan, string> = {
  free: 'Free',
  pro: 'Pro',
  momentum: 'Momentum',
}

const planStyles: Record<Plan, string> = {
  free: 'bg-cream text-ink',
  pro: 'bg-ember-soft text-ember-deep',
  momentum: 'bg-ink text-paper',
}

const groups: FeatureGroup[] = [
  {
    title: 'Capture and inbox',
    summary: 'Get things out of your head quickly, then decide what they become.',
    features: [
      {
        icon: 'inbox',
        name: 'Inbox capture',
        description:
          'Capture tasks, ideas, notes, and reminders in one place so nothing gets lost before you organize it.',
        availability: {
          free: 'Included',
          pro: 'Included',
          momentum: 'Included',
        },
      },
      {
        icon: 'spark',
        name: 'AI inbox cleanup (planned)',
        description:
          'Turn messy captures into suggested tasks, events, people, and follow-ups with confirmation before anything is saved.',
        availability: {
          free: 'Planned (limited credits)',
          pro: 'Planned (higher limits)',
          momentum: 'Planned (highest limits)',
        },
        note: 'AI actions use credits when available.',
      },
      {
        icon: 'mic',
        name: 'Voice capture and transcription (planned)',
        description: 'Capture by voice and turn recordings into text you can review and act on.',
        availability: {
          free: 'Planned',
          pro: 'Planned',
          momentum: 'Planned',
        },
      },
    ],
  },
  {
    title: 'Tasks and focus',
    summary: 'Plan your work, break it down, and keep momentum.',
    features: [
      {
        icon: 'check',
        name: 'Tasks with subtasks',
        description:
          'Create tasks, set due dates and priorities, break work into subtasks, and track completion.',
        availability: {
          free: 'Included',
          pro: 'Included',
          momentum: 'Included',
        },
      },
      {
        icon: 'clock',
        name: 'Task reminders',
        description:
          'Set reminders for tasks and get notified at the right time. Reminders must be at least 10 minutes in the future.',
        availability: {
          free: 'Included',
          pro: 'Included',
          momentum: 'Included',
        },
      },
      {
        icon: 'timer',
        name: 'Pomodoro focus timer',
        description:
          'Use a built-in focus timer on the Tasks page, including focus/break modes and a full-screen focus view with optional screen wake lock.',
        availability: {
          free: 'Included',
          pro: 'Included',
          momentum: 'Included',
        },
      },
    ],
  },
  {
    title: 'Notes, calendar, and people',
    summary: 'Keep context close to the work it belongs to.',
    features: [
      {
        icon: 'note',
        name: 'Notes',
        description: 'Write and organize notes with a clean editor for plans, ideas, and meeting context.',
        availability: {
          free: 'Included',
          pro: 'Included',
          momentum: 'Included',
        },
      },
      {
        icon: 'calendar',
        name: 'Calendar events',
        description: 'Create and manage events with date, time, location, notes, links, and reminders.',
        availability: {
          free: 'Included',
          pro: 'Included',
          momentum: 'Included',
        },
      },
      {
        icon: 'users',
        name: 'People',
        description:
          'Keep track of important people, relationship notes, follow-up dates, and waiting-on context.',
        availability: {
          free: 'Included',
          pro: 'Included',
          momentum: 'Included',
        },
      },
    ],
  },
  {
    title: 'AI and insights',
    summary: 'Use AI when it helps, with clear limits and control.',
    features: [
      {
        icon: 'chart',
        name: 'Insights and activity history',
        description:
          'See your recent activity, consistency, and progress trends across tasks, notes, and planning.',
        availability: {
          free: 'Included',
          pro: 'Included',
          momentum: 'Included',
        },
      },
      {
        icon: 'spark',
        name: 'AI credits',
        description:
          'AI features use credits so usage is transparent. Plans include different daily/monthly allowances and options to buy more credits.',
        availability: {
          free: 'Starter allowance',
          pro: 'Higher allowance',
          momentum: 'Highest allowance',
        },
      },
      {
        icon: 'spark',
        name: 'Weekly AI report',
        description:
          'Generate a weekly summary with wins, recommendations, and focus areas based on your activity.',
        availability: {
          free: 'Uses credits',
          pro: 'Uses credits (more included)',
          momentum: 'Uses credits (most included)',
        },
      },
    ],
  },
  {
    title: 'Meetings (pipeline)',
    summary: 'Planned Meetstream-powered meeting workflow.',
    features: [
      {
        icon: 'mic',
        name: 'Meeting bot for calendar events',
        description:
          'Attach a Buddie bot to a calendar event so it can join the meeting, capture the transcript, and send it to Inbox for follow-up actions (notes, tasks, decisions, people).',
        availability: {
          free: 'Planned: 30 min/month',
          pro: 'Planned: 60 min/month',
          momentum: 'Planned: 120 min/month',
        },
        note: 'Planned with Meetstream. Extra minutes will be prepaid credits; usage will be capped to available balance.',
      },
    ],
  },
  {
    title: 'Account, data, and access',
    summary: 'Own your data and use Buddie across devices.',
    features: [
      {
        icon: 'download',
        name: 'Import and export',
        description:
          'Export your Buddie data as JSON and import supported backups/text task lists when moving or restoring.',
        availability: {
          free: 'Included',
          pro: 'Included',
          momentum: 'Included',
        },
      },
      {
        icon: 'bell',
        name: 'Push reminders',
        description:
          'Enable browser push notifications for reminders on supported devices, including iOS Home Screen installs.',
        availability: {
          free: 'Included',
          pro: 'Included',
          momentum: 'Included',
        },
      },
      {
        icon: 'monitor',
        name: 'PWA install and cross-device use',
        description:
          'Install Buddie on mobile or desktop for an app-like experience with quick access and offline-friendly shell behavior.',
        availability: {
          free: 'Included',
          pro: 'Included',
          momentum: 'Included',
        },
      },
      {
        icon: 'settings',
        name: 'Settings, privacy, and feedback',
        description:
          'Manage profile and preferences, review privacy/data controls, and send feedback from inside the app.',
        availability: {
          free: 'Included',
          pro: 'Included',
          momentum: 'Included',
        },
      },
    ],
  },
]

export default function Features() {
  return (
    <div id="top" className="min-h-dvh bg-paper text-ink">
      <Nav />
      <main className="mx-auto max-w-6xl px-5 pb-16 pt-10 md:px-8 md:pt-14">
        <div className="max-w-3xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Features</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em] md:text-5xl">
            Everything Buddie can do, by plan.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-muted md:text-base">
            Buddie is built to help you capture, organize, and follow through. Core planning features are available
            across plans, while AI and upcoming meeting-bot limits scale by plan.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link to="/login" className="rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-paper hover:bg-ink-soft">
              Get started
            </Link>
            <Link to="/changelog" className="rounded-full border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink hover:bg-cream">
              View changelog
            </Link>
          </div>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {(['free', 'pro', 'momentum'] as Plan[]).map((plan) => (
            <div key={plan} className="rounded-2xl border border-line bg-white p-5">
              <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${planStyles[plan]}`}>
                {planLabels[plan]}
              </span>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                {plan === 'free' && 'For getting started and staying organized with core Buddie tools.'}
                {plan === 'pro' && 'For people who use Buddie daily and want more AI and meeting minutes.'}
                {plan === 'momentum' && 'For heavy personal workflows with the highest AI and meeting allowances.'}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-12 space-y-10">
          {groups.map((group) => (
            <section key={group.title} className="rounded-3xl border border-line bg-white/70 p-5 md:p-7">
              <div className="max-w-3xl">
                <h2 className="text-2xl font-semibold tracking-[-0.02em]">{group.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">{group.summary}</p>
              </div>

              <div className="mt-6 space-y-4">
                {group.features.map((feature) => (
                  <article key={feature.name} className="rounded-2xl border border-line bg-white p-4 md:p-5">
                    <div className="flex items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-cream text-ink">
                        <Icon name={feature.icon} className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[15px] font-semibold">{feature.name}</h3>
                        <p className="mt-1 text-sm leading-relaxed text-muted">{feature.description}</p>
                        <div className="mt-3 grid gap-2 sm:grid-cols-3">
                          {(['free', 'pro', 'momentum'] as Plan[]).map((plan) => (
                            <div key={plan} className="rounded-xl border border-line/80 bg-paper px-3 py-2.5">
                              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                                {planLabels[plan]}
                              </p>
                              <p className="mt-1 text-[12.5px] leading-relaxed text-ink/85">{feature.availability[plan]}</p>
                            </div>
                          ))}
                        </div>
                        {feature.note && <p className="mt-3 text-[12px] leading-relaxed text-muted">{feature.note}</p>}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  )
}
