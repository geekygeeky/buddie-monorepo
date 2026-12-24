import Icon from './Icon'

type Priority = { label: string; done: boolean; tag: string }

const priorities: Priority[] = [
  { label: 'Send revised proposal', done: true, tag: 'Client' },
  { label: 'Review Q3 numbers', done: false, tag: 'Today' },
  { label: 'Call Mum back', done: false, tag: 'Evening' },
]

function MyDayCard() {
  return (
    <div className="relative">
      {/* stacked card behind */}
      <div className="absolute inset-x-4 -bottom-3 h-full rounded-[22px] border border-line bg-cream/70" />

      <div className="relative rounded-[22px] border border-line bg-white p-5 shadow-[0_24px_60px_-28px_rgb(25_23_18/0.28)] sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">My Day</p>
            <p className="mt-0.5 text-lg font-semibold tracking-tight">Tuesday, 23 Dec</p>
          </div>
          <span className="grid size-9 place-items-center rounded-full border border-line text-muted">
            <Icon name="sun" className="size-4.5" />
          </span>
        </div>

        <div className="mt-5 rounded-2xl bg-ember-soft p-4">
          <div className="flex items-center gap-2 text-ember-deep">
            <Icon name="spark" className="size-4" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em]">Daily briefing</span>
          </div>
          <p className="mt-2 text-[13.5px] leading-relaxed text-ink/80">
            Three priorities today, and a client call at 10:00. I drafted a follow-up for the proposal.
          </p>
        </div>

        <div className="mt-5 space-y-1">
          {priorities.map((item) => (
            <div key={item.label} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-paper">
              <span
                className={`grid size-5 shrink-0 place-items-center rounded-full border ${
                  item.done ? 'border-ember bg-ember text-paper' : 'border-line text-transparent'
                }`}
              >
                <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5 12 4.5 4.5L19 7" />
                </svg>
              </span>
              <span className={`flex-1 text-sm ${item.done ? 'text-muted line-through' : 'text-ink'}`}>{item.label}</span>
              <span className="rounded-full bg-cream px-2 py-0.5 text-[10.5px] font-medium text-muted">{item.tag}</span>
            </div>
          ))}
        </div>

        <div className="mt-5 flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-cream text-ink">
            <Icon name="calendar" className="size-4" />
          </span>
          <div className="flex-1">
            <p className="text-[13px] font-medium">Client call</p>
            <p className="text-[11.5px] text-muted">Today · 10:00 – 10:45</p>
          </div>
          <span className="flex items-center gap-1 text-[11px] text-muted">
            <Icon name="clock" className="size-3.5" /> in 2h
          </span>
        </div>
      </div>

      {/* floating capture chip */}
      <div className="absolute -right-3 -top-4 hidden items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-[11.5px] font-medium shadow-lg shadow-ink/5 sm:flex">
        <span className="grid size-5 place-items-center rounded-full bg-ember text-paper">
          <Icon name="spark" className="size-3" />
        </span>
        4 items organised
      </div>
    </div>
  )
}

export default function Hero() {
  return (
    <section id="top" className="glow relative overflow-hidden">
      <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-14 md:grid-cols-[1.05fr_0.95fr] md:gap-10 md:px-8 md:pb-28 md:pt-20">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white/70 px-3 py-1 text-[12px] font-medium text-muted backdrop-blur">
            <span className="size-1.5 rounded-full bg-ember" />
            Your personal operating system
          </span>

          <h1 className="mt-6 text-4xl font-semibold leading-[1.05] tracking-[-0.03em] sm:text-5xl md:text-[56px]">
            Never lose track of anything{' '}
            <span className="font-serif italic font-normal tracking-[-0.01em] text-ember">important</span> again.
          </h1>

          <p className="mt-6 max-w-lg text-[16.5px] leading-relaxed text-muted">
            Notes, tasks, meetings, messages and random thoughts arrive from everywhere. Buddie is the one
            place that captures them, organises them with AI, and tells you what actually needs doing.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href="/login"
              className="group inline-flex items-center gap-2 rounded-full bg-ember px-5 py-3 text-sm font-semibold text-paper transition-colors hover:bg-ember-deep"
            >
              Start free
              <Icon name="arrow" className="size-4 transition-transform group-hover:translate-x-0.5" />
            </a>
            <a
              href="#product"
              className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-5 py-3 text-sm font-semibold text-ink transition-colors hover:border-ink/20 hover:bg-cream"
            >
              See how it works
            </a>
          </div>

          <p className="mt-4 flex items-center gap-2 text-[12.5px] text-muted">
            <Icon name="check" className="size-4 text-ember" />
            Free plan available · No card required
          </p>
        </div>

        <MyDayCard />
      </div>

      <div className="border-y border-line bg-white/50">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-5 py-5 text-[12px] font-medium uppercase tracking-[0.16em] text-muted md:px-8">
          <span>Capture</span>
          <span className="text-ember">→</span>
          <span>Organise</span>
          <span className="text-ember">→</span>
          <span>Execute</span>
          <span className="text-ember">→</span>
          <span>Review</span>
        </div>
      </div>
    </section>
  )
}
