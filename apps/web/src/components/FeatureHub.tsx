import BrandMark from './BrandMark'
import Icon, { type IconName } from './Icon'

type Tone = 'ember' | 'moss' | 'sky' | 'violet'

type Feature = {
  title: string
  desc: string
  icon: IconName
  tone: Tone
  x: number
  y: number
  dx: number
  dy: number
}

const toneStyles: Record<Tone, string> = {
  ember: 'bg-ember-soft text-ember-deep',
  moss: 'bg-moss-soft text-moss',
  sky: 'bg-sky-soft text-sky',
  violet: 'bg-violet-soft text-violet',
}

// Nodes sit around the central Buddie logo; x/y are percentages of the canvas
// and dx/dy are the matching SVG viewBox coordinates (1000 x 560).
const features: Feature[] = [
  { title: 'My Day', desc: 'Priorities, agenda & AI briefing', icon: 'sun', tone: 'ember', x: 18, y: 16, dx: 180, dy: 90 },
  { title: 'AI Inbox', desc: 'Capture anything, get organised', icon: 'inbox', tone: 'violet', x: 14, y: 50, dx: 140, dy: 280 },
  { title: 'Tasks & Projects', desc: 'Deadlines, subtasks & reminders', icon: 'check', tone: 'moss', x: 18, y: 84, dx: 180, dy: 470 },
  { title: 'People', desc: 'Follow-ups, notes & timezones', icon: 'users', tone: 'sky', x: 82, y: 16, dx: 820, dy: 90 },
  { title: 'Notes & Documents', desc: 'Everything worth remembering', icon: 'note', tone: 'violet', x: 86, y: 50, dx: 860, dy: 280 },
  { title: 'Insights', desc: 'See how you actually get things done', icon: 'chart', tone: 'ember', x: 82, y: 84, dx: 820, dy: 470 },
]

function curveTo(dx: number, dy: number) {
  const cx1 = dy === 280 ? 360 : 390
  const cx2 = 500 + (dx - 500) * 0.62
  return `M 500 280 C ${cx1} 280, ${cx2} ${dy}, ${dx} ${dy}`
}

export default function FeatureHub() {
  return (
    <section id="connected" className="relative overflow-hidden border-t border-line py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-5 md:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-ember">Everything, connected</p>
          <h2 className="mt-4 text-3xl font-semibold leading-[1.1] tracking-[-0.025em] sm:text-4xl">
            One place for <span className="font-serif italic font-normal text-ember">every</span> part of your day.
          </h2>
          <p className="mt-4 leading-relaxed text-muted">
            Buddie brings your inbox, tasks, notes, people and calendar together, so nothing important slips through
            the cracks.
          </p>
        </div>

        {/* Desktop: Buddie logo in the middle with animated curved connectors */}
        <div className="relative mx-auto mt-14 hidden aspect-[1000/560] w-full max-w-5xl md:block">

          <svg
            className="absolute inset-0 size-full"
            viewBox="0 0 1000 560"
            preserveAspectRatio="none"
            fill="none"
            aria-hidden="true"
          >
            {features.map((feature, i) => (
              <g key={feature.title}>
                <path d={curveTo(feature.dx, feature.dy)} stroke="var(--color-line)" strokeWidth="2" />
                <path
                  d={curveTo(feature.dx, feature.dy)}
                  stroke="var(--color-ember)"
                  strokeWidth="2"
                  strokeDasharray="6 12"
                  className="hub-flow"
                  style={{ animationDelay: `${i * -0.24}s` }}
                />
                <circle
                  cx={feature.dx}
                  cy={feature.dy}
                  r="4"
                  fill="var(--color-ember)"
                  className="hub-dot"
                  style={{ animationDelay: `${i * -0.3}s` }}
                />
              </g>
            ))}
          </svg>

          {/* Center logo */}
          <div className="absolute left-1/2 top-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2 rounded-[26px] border border-line bg-white px-7 py-5 text-center shadow-[0_24px_60px_-28px_rgb(25_23_18/0.28)]">
            <span className="grid size-18 place-items-center rounded-2xl bg-ember-soft">
              <BrandMark size={58} />
            </span>
            <p className="text-[15px] font-semibold tracking-tight">Buddie</p>
            <p className="text-[11px] text-muted">Your personal operating system</p>
          </div>

          {/* Feature nodes */}
          {features.map((feature) => (
            <div
              key={feature.title}
              style={{ left: `${feature.x}%`, top: `${feature.y}%` }}
              className="absolute z-10 flex w-[180px] -translate-x-1/2 -translate-y-1/2 items-start gap-3 rounded-2xl border border-line bg-white p-3.5 shadow-[0_14px_36px_-20px_rgb(25_23_18/0.22)] transition-[transform,border-color] duration-300 hover:-translate-y-1 hover:border-ember/40 lg:w-[220px]"
            >
              <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${toneStyles[feature.tone]}`}>
                <Icon name={feature.icon} className="size-4.5" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold leading-tight">{feature.title}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-muted">{feature.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Mobile: centered logo with an animated line into a feature grid */}
        <div className="mt-10 md:hidden">
          <div className="flex flex-col items-center">
            <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-line bg-white px-6 py-4 text-center shadow-[0_16px_40px_-24px_rgb(25_23_18/0.25)]">
              <BrandMark size={52} />
              <p className="text-[14px] font-semibold tracking-tight">Buddie</p>
              <p className="text-[11px] text-muted">Your personal operating system</p>
            </div>
            <svg width="2" height="36" viewBox="0 0 2 36" fill="none" aria-hidden="true">
              <line x1="1" y1="0" x2="1" y2="36" stroke="var(--color-line)" strokeWidth="2" />
              <line
                x1="1"
                y1="0"
                x2="1"
                y2="36"
                stroke="var(--color-ember)"
                strokeWidth="2"
                strokeDasharray="6 12"
                className="hub-flow"
              />
            </svg>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="flex items-start gap-3 rounded-2xl border border-line bg-white p-3.5"
              >
                <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${toneStyles[feature.tone]}`}>
                  <Icon name={feature.icon} className="size-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold leading-tight">{feature.title}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted">{feature.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
