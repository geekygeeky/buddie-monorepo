import { useState } from "react";
import Icon, { type IconName } from "./Icon";

type ActionKind = "Task" | "Event" | "Reminder" | "Follow-up";

type ExtractedAction = {
  title: string;
  meta: string;
  kind: ActionKind;
};

type Sample = {
  id: string;
  tab: string;
  message: string;
  actions: ExtractedAction[];
  people: string[];
};

const samples: Sample[] = [
  {
    id: "client",
    tab: "Client message",
    message:
      "Please send me the revised proposal by Friday. Also, remind me that we have a meeting next Tuesday at 10 AM.",
    actions: [
      {
        title: "Revise and send proposal",
        meta: "Deadline: Friday",
        kind: "Task",
      },
      {
        title: "Attend meeting",
        meta: "Next Tuesday · 10:00 AM",
        kind: "Event",
      },
    ],
    people: ["Ngozi (client)"],
  },
  {
    id: "personal",
    tab: "Personal",
    message:
      "Call Mum back tonight. And don't forget to renew the car insurance before the 30th.",
    actions: [
      { title: "Call Mum back", meta: "Tonight · 8:00 PM", kind: "Reminder" },
      { title: "Renew car insurance", meta: "Before the 30th", kind: "Task" },
    ],
    people: ["Mum"],
  },
  {
    id: "notes",
    tab: "Meeting notes",
    message:
      "Chidi asked for the Q3 numbers and a short summary. I promised to share the deck before the client call on Monday.",
    actions: [
      {
        title: "Send Q3 numbers + summary to Chidi",
        meta: "No date set",
        kind: "Follow-up",
      },
      { title: "Share deck before client call", meta: "Monday", kind: "Task" },
    ],
    people: ["Chidi"],
  },
];

const kindStyles: Record<ActionKind, string> = {
  Task: "bg-ember-soft text-ember-deep",
  Event: "bg-sky-soft text-sky",
  Reminder: "bg-violet-soft text-violet",
  "Follow-up": "bg-moss-soft text-moss",
};

const kindIcons: Record<ActionKind, IconName> = {
  Task: "check",
  Event: "calendar",
  Reminder: "bell",
  "Follow-up": "users",
};

export default function InboxDemo() {
  const [active, setActive] = useState<string>(samples[0].id);
  const sample = samples.find((s) => s.id === active) ?? samples[0];

  return (
    <section
      id="product"
      className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20 md:px-8 md:py-28"
    >
      <div className="grid items-center gap-12 md:grid-cols-[0.9fr_1.1fr] md:gap-16">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-ember">
            Meet the AI Inbox
          </p>
          <h2 className="mt-4 text-3xl font-semibold leading-[1.1] tracking-tight sm:text-4xl">
            Capture anything.
            <br />
            Buddie organises it.
          </h2>
          <p className="mt-5 max-w-md leading-relaxed text-muted">
            Paste a message, drop a voice note, forward an email or scribble a
            thought. The AI Inbox pulls out tasks, dates, people and follow-ups,
            then files them where they belong.
          </p>

          <ul className="mt-8 space-y-4">
            {[
              {
                icon: "inbox" as const,
                title: "One inbox for everything",
                body: "Text, voice notes, documents, meeting notes and copied messages.",
              },
              {
                icon: "spark" as const,
                title: "AI that does the filing",
                body: "Extracts actions, deadlines, people and follow-ups automatically.",
              },
              {
                icon: "check" as const,
                title: "You stay in control",
                body: "Review what was created before anything changes. Confirm dates when they are ambiguous.",
              },
            ].map((item) => (
              <li key={item.title} className="flex gap-3.5">
                <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-white text-ink">
                  <Icon name={item.icon} className="size-4.5" />
                </span>
                <div>
                  <p className="text-sm font-semibold">{item.title}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-muted">
                    {item.body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="surface-dark dot-grid relative min-w-0 overflow-hidden rounded-[26px] bg-ink p-4 text-paper sm:p-6">
          <div className="rounded-2xl border border-white/10 bg-ink-soft/80 backdrop-blur">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span className="grid size-6 place-items-center rounded-md bg-ember text-paper">
                  <Icon name="spark" className="size-3.5" />
                </span>
                <span className="text-[13px] font-semibold">AI Inbox</span>
              </div>
              <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10.5px] font-medium text-paper/80">
                <span className="size-1.5 rounded-full bg-moss" />
                Processed
              </span>
            </div>

            <div className="flex gap-1.5 overflow-x-auto px-4 pt-4">
              {samples.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActive(s.id)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-medium transition-colors ${
                    active === s.id
                      ? "bg-paper text-ink"
                      : "bg-white/5 text-paper/60 hover:bg-white/10 hover:text-paper"
                  }`}
                >
                  {s.tab}
                </button>
              ))}
            </div>

            <div key={active} className="animate-rise p-4 sm:p-5">
              <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-paper/40">
                  Captured message
                </p>
                <p className="mt-2 wrap-break-word text-[13.5px] leading-relaxed text-paper/85">
                  "{sample.message}"
                </p>
              </div>

              <p className="mb-2.5 mt-5 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-paper/40">
                <Icon name="spark" className="size-3 text-ember" />
                Extracted actions
              </p>

              <div className="space-y-2">
                {sample.actions.map((action) => (
                  <div
                    key={action.title}
                    className="flex min-w-0 items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3.5 py-3"
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-white/10 text-paper/80">
                      <Icon
                        name={kindIcons[action.kind]}
                        className="size-3.5"
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-paper">
                        {action.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-paper/45">
                        {action.meta}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${kindStyles[action.kind]}`}
                    >
                      {action.kind}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] uppercase tracking-[0.12em] text-paper/35">
                  People
                </span>
                {sample.people.map((person) => (
                  <span
                    key={person}
                    className="rounded-full border border-white/10 px-2 py-0.5 text-[10.5px] text-paper/70"
                  >
                    {person}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <p className="mt-3 px-1 text-center text-[10.5px] leading-relaxed text-paper/35">
            Illustrative interface. Dates are resolved in your timezone and
            confirmed when ambiguous.
          </p>
        </div>
      </div>
    </section>
  );
}
