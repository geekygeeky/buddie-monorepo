import Icon, { type IconName } from "./Icon";

type Module = {
  n: string;
  icon: IconName;
  title: string;
  body: string;
  bullets: string[];
  featured?: boolean;
};

const modules: Module[] = [
  {
    n: "01",
    icon: "sun",
    title: "My Day",
    body: "The home screen and daily command centre.",
    bullets: ["Daily agenda", "Today's priorities", "AI daily briefing"],
  },
  {
    n: "02",
    icon: "check",
    title: "Tasks & Projects",
    body: "Manage everything that needs to get done.",
    bullets: [
      "Projects & subtasks",
      "Deadlines & priorities",
      "Recurring tasks",
    ],
  },
  {
    n: "03",
    icon: "inbox",
    title: "AI Inbox",
    body: "The centre of the product. Capture anything, let AI organise it.",
    bullets: [
      "Voice, text, documents",
      "Extracts tasks & dates",
      "Follow-ups & people",
    ],
    featured: true,
  },
  {
    n: "04",
    icon: "users",
    title: "People & Follow-ups",
    body: "A lightweight personal relationship manager.",
    bullets: ["Conversation notes", "Commitments tracked", "Important dates"],
  },
  {
    n: "05",
    icon: "note",
    title: "Notes & Documents",
    body: "A searchable personal knowledge base.",
    bullets: ["Meeting notes", "AI summaries", "Ask your documents"],
  },
  {
    n: "06",
    icon: "chat",
    title: "Communication Assistant",
    body: "Help writing like a professional.",
    bullets: ["Draft emails", "Reply suggestions", "Meeting summaries"],
  },
  {
    n: "07",
    icon: "chart",
    title: "Personal Insights",
    body: "Understand how you actually spend your time.",
    bullets: ["Weekly reports", "Missed deadlines", "Recommendations"],
  },
];

// type RoadmapGroup = {
//   phase: string;
//   items: string[];
//   tone: "active" | "soon" | "later";
// };

// const roadmap: RoadmapGroup[] = [
//   {
//     phase: "First release",
//     items: ["My Day", "Tasks & reminders", "AI Inbox", "Notes", "Calendar"],
//     tone: "active",
//   },
//   {
//     phase: "Phase 2",
//     items: [
//       "People & follow-ups",
//       "Document intelligence",
//       "Email integration",
//     ],
//     tone: "soon",
//   },
//   { phase: "Phase 3", items: ["Advanced analytics"], tone: "later" },
// ];

export default function Modules() {
  return (
    <section
      id="modules"
      className="scroll-mt-20 border-y border-line bg-white/60"
    >
      <div className="mx-auto max-w-6xl px-5 py-20 md:px-8 md:py-28">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-ember">
              The ecosystem
            </p>
            <h2 className="mt-4 max-w-xl text-3xl font-semibold leading-[1.1] tracking-tight sm:text-4xl">
              Seven modules. One place for your whole life.
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-muted">
            Each module works on its own, but they share one brain. Something
            captured in the inbox can become a task, a note, a follow-up and a
            calendar event.
          </p>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((m) => (
            <article
              key={m.n}
              className={`group relative flex flex-col rounded-2xl border p-6 transition-all duration-300 hover:-translate-y-0.5 ${
                m.featured
                  ? "surface-dark border-transparent bg-ink text-paper shadow-[0_20px_50px_-24px_rgb(25_23_18/0.5)]"
                  : "border-line bg-paper hover:border-ink/15 hover:shadow-[0_16px_40px_-24px_rgb(25_23_18/0.25)]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`grid size-10 place-items-center rounded-xl ${
                    m.featured
                      ? "bg-ember text-paper"
                      : "border border-line bg-white text-ink"
                  }`}
                >
                  <Icon name={m.icon} className="size-5" />
                </span>
                <span
                  className={`text-[11px] font-medium tracking-[0.14em] ${m.featured ? "text-paper/40" : "text-muted/60"}`}
                >
                  {m.n}
                </span>
              </div>

              <h3 className="mt-5 text-[17px] font-semibold tracking-tight">
                {m.title}
                {m.featured && (
                  <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 align-middle text-[10px] font-medium uppercase tracking-widest text-paper/70">
                    Buddie Intelligence
                  </span>
                )}
              </h3>
              <p
                className={`mt-1.5 text-[13.5px] leading-relaxed ${m.featured ? "text-paper/60" : "text-muted"}`}
              >
                {m.body}
              </p>

              <ul className="mt-5 flex flex-wrap gap-1.5">
                {m.bullets.map((b) => (
                  <li
                    key={b}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                      m.featured
                        ? "bg-white/10 text-paper/70"
                        : "bg-cream text-muted"
                    }`}
                  >
                    {b}
                  </li>
                ))}
              </ul>
            </article>
          ))}

          <article className="flex flex-col justify-between rounded-2xl border border-dashed border-line bg-transparent p-6">
            <div>
              <span className="grid size-10 place-items-center rounded-xl border border-line bg-white text-ember">
                <Icon name="spark" className="size-5" />
              </span>
              <h3 className="mt-5 text-[17px] font-semibold tracking-tight">
                Useful in five minutes
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
                The goal is not a demo. It is something genuinely useful right
                after you sign up.
              </p>
            </div>
            <a
              href="/login"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-ember hover:text-ember-deep"
            >
              Start free <Icon name="arrow" className="size-4" />
            </a>
          </article>
        </div>

        {/* <div className="mt-14 rounded-2xl border border-line bg-paper p-6 sm:p-7">
          <div className="grid gap-6 md:grid-cols-3">
            {roadmap.map((group) => (
              <div key={group.phase}>
                <div className="flex items-center gap-2">
                  <span
                    className={`size-2 rounded-full ${
                      group.tone === "active"
                        ? "bg-ember"
                        : group.tone === "soon"
                          ? "bg-muted/50"
                          : "bg-line"
                    }`}
                  />
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                    {group.phase}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {group.items.map((item) => (
                    <span
                      key={item}
                      className={`rounded-full border px-2.5 py-1 text-[11.5px] ${
                        group.tone === "active"
                          ? "border-ember/25 bg-ember-soft text-ember-deep"
                          : "border-line bg-white text-muted"
                      }`}
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div> */}
      </div>
    </section>
  );
}
