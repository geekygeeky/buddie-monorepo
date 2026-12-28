import { Link } from 'react-router-dom'
import Icon from '../../components/Icon'
import { PageHeader } from '../ui'

const stored = [
  {
    title: 'Your stuff',
    body: 'Tasks (with subtasks and reminders), notes, calendar events, inbox captures and people. Stored per account in Buddie’s Cloudflare D1 database, readable only by you.',
  },
  {
    title: 'Your account',
    body: 'Name, email and avatar come from the sign-in provider you chose (GitHub, Google or dev login). Sessions are cookie-based and expire after 30 days.',
  },
  {
    title: 'Device details',
    body: 'If you turn on notifications, we keep the browser push subscription for each device so reminders can reach it. Turning notifications off removes it.',
  },
  {
    title: 'AI usage',
    body: 'Each AI call records the feature, model, credit cost and timestamp in your usage history. Inbox text and briefing inputs are sent to Cloudflare Workers AI to be processed; they are not used for training.',
  },
  {
    title: 'Feedback',
    body: 'Reports you send from Help & feedback include your message and basic browser details (browser, platform, timezone, viewport). No cookies or device IDs.',
  },
  {
    title: 'Integrations',
    body: 'If you connect Google Calendar, we store the OAuth tokens needed to create events on your behalf. Disconnect any time from Calendar and the tokens are deleted.',
  },
]

export default function Privacy() {
  return (
    <div>
      <PageHeader
        title={<span className="font-serif text-[30px] font-normal tracking-tight md:text-[34px]">Privacy</span>}
        subtitle="What Buddie stores, where it lives and your rights."
      />

      <div className="rounded-3xl border border-line bg-white p-5 sm:p-6">
        <p className="text-[14px] leading-relaxed text-ink/80">
          Buddie is a personal tool: everything you put in is yours. We don’t sell data, run ads, or
          share your content with anyone except the services that run the app for you.
        </p>
        <p className="mt-3 text-[14px] leading-relaxed text-ink/80">
          Your data is stored in a database keyed to your account and is only read when you’re signed
          in. Export it any time from{' '}
          <Link to="/app/data" className="font-medium text-ember hover:text-ember-deep">
            Import &amp; export
          </Link>
          .
        </p>
      </div>

      <div className="mt-4 divide-y divide-line rounded-3xl border border-line bg-white">
        {stored.map((item) => (
          <section key={item.title} className="p-5 sm:p-6">
            <h2 className="text-[15px] font-semibold">{item.title}</h2>
            <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{item.body}</p>
          </section>
        ))}
      </div>

      <div className="mt-4 rounded-3xl border border-line bg-white p-5 sm:p-6">
        <h2 className="text-[15px] font-semibold">Your rights</h2>
        <ul className="mt-2.5 space-y-2">
          {[
            'Take a full copy of your data as JSON, whenever you like.',
            'Ask for a correction or deletion of anything in your account.',
            'Delete your account and everything in it. See below.',
          ].map((right) => (
            <li key={right} className="flex items-start gap-2.5 text-[13.5px] leading-relaxed text-ink/80">
              <Icon name="check" className="mt-0.5 size-4 shrink-0 text-ember" />
              {right}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
          To delete your account, use{' '}
          <Link to="/app/settings" className="font-medium text-ember hover:text-ember-deep">
            Help &amp; feedback
          </Link>{' '}
          and pick Complaint, or send us a note from Settings. We’ll confirm and remove your account,
          its content and any connected integrations.
        </p>
      </div>

      <p className="mt-5 px-1 text-[11.5px] leading-relaxed text-muted/70">
        Last updated for Buddie v0.2.0. This page describes how the app behaves, not a legal contract.
      </p>
    </div>
  )
}
