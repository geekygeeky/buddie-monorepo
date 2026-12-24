import Icon from '../../components/Icon'
import { Chip, PageHeader } from '../ui'

const features = [
  'Save contacts and conversation notes',
  'Track commitments you made (and were given)',
  'Schedule follow-ups and reminders',
  'Remember important dates',
  'See who is waiting on a reply from you',
]

export default function People() {
  return (
    <div>
      <PageHeader title="People" subtitle="A lightweight personal CRM." />

      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <div className="border-b border-line/70 p-6">
          <div className="flex items-start justify-between gap-4">
            <span className="grid size-11 place-items-center rounded-2xl bg-cream text-muted">
              <Icon name="users" className="size-5" />
            </span>
            <Chip>Phase 2</Chip>
          </div>
          <h2 className="mt-4 text-[17px] font-semibold tracking-tight">Your people, in one place</h2>
          <p className="mt-1.5 max-w-md text-[13.5px] leading-relaxed text-muted">
            Buddie will remember who you owe a reply, what you promised, and when to follow up, so nothing slips
            through the cracks.
          </p>
        </div>

        <ul className="divide-y divide-line/70">
          {features.map((feature) => (
            <li key={feature} className="flex items-center gap-3 px-6 py-3.5 text-[13.5px] text-ink/75">
              <Icon name="check" className="size-4 shrink-0 text-ember" />
              {feature}
            </li>
          ))}
        </ul>

        <div className="border-t border-line/70 bg-paper px-6 py-4 text-[12px] text-muted">
          For now, this space is reserved. Follow-ups can already be tracked as tasks.
        </div>
      </div>
    </div>
  )
}
