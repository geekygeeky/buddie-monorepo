# Buddie Roadmap (What’s Left)

This roadmap is aligned with what is already implemented in Buddie (as of December 2026). It excludes database migration work (D1 -> Postgres/Neon + Hyperdrive) except where noted as a dependency, and includes the planned Meetstream meeting-bot flow.

## Baseline (already implemented)

- **Core workspace:** My Day, Tasks, Notes, Calendar, People, Inbox, Settings.
- **Tasks/focus:** subtasks, due dates/priorities, reminders, Pomodoro (focus/short/long), full-screen focus view + optional screen wake lock.
- **Calendar/People:** event details (location/notes/link/reminder), people records + follow-up/waiting-on fields.
- **Reminders/notifications:** push subscription flow, reminder scheduling/queue delivery path, reminder validation (future + >=10 min), clear/reschedule safety.
- **AI/insights:** AI credits/allowance foundation, insights activity history, weekly AI report generation, briefing endpoint exists (API).
- **PWA/app UX:** install guidance, guided tour/onboarding, feedback sheet, dark/light theme, mobile-first UI, subtle animations + vanish delete effect.
- **Data/trust basics:** import/export (JSON backup + task text import), privacy/data controls page, billing/credits pages.
- **Platform:** Cloudflare Workers API + D1 schema/migrations, sync endpoints, VAPID/reminder queue wiring, auth.
- **Public pages:** Features and Changelog pages.

## Batch 1 - Core capture-to-action loop (highest value)

**Goal:** make Inbox the fastest path from capture to organized action.

- Inbox AI extraction (confirm-first): convert inbox captures into tasks/events/people/follow-ups with preview + user approval before save.
- Quick actions from inbox items: one-tap "make task / make event / make note / save person".
- Natural-language parsing: dates/times/recurrence hints in capture/task/event inputs ("tomorrow 9am", "next Tuesday").
- Undo/safety UX: undo after AI apply/delete/import-like actions where possible.

**Done when:** a user can capture messy text and safely turn it into structured items in under a minute.

## Batch 2 - Find and organize at scale

**Goal:** make Buddie fast once data grows.

- Global search across tasks, notes, events, people, inbox.
- Command palette (`Ctrl/Cmd+K`) for quick jump/create/search/actions.
- Saved filters/views: today/upcoming/overdue/waiting-on, better sorting.
- Follow-ups/waiting-on workflow: dedicated views + due follow-up reminders.

**Done when:** users can find or act on anything in a few keystrokes/taps.

## Batch 3 - Capture surfaces

**Goal:** capture from anywhere with low friction.

- PWA share target: share text/links from OS/browser into Inbox.
- Voice capture + transcription: record -> transcribe -> inbox draft.
- Offline capture queue: reliable capture offline, sync/retry when online.
- Email-to-Inbox (MVP): forwarding address/token to create inbox items.

**Done when:** Buddie can capture input even when the user is not actively inside the app.

## Batch 4 - Calendar and planning depth

**Goal:** make planning reliable for real schedules.

- Google Calendar 2-way sync (then Outlook): create/update/delete sync, conflict handling, sync status.
- Recurring tasks/events: RRULE-like rules + edit scope (this/next/all).
- Time blocking: plan tasks into calendar slots.
- Templates: meeting notes, weekly review, 1:1, planning templates.

**Done when:** Buddie can be trusted as a day-planning system, not just a capture tool.

## Batch 5 - AI assistant depth (credit-metered)

**Goal:** deepen AI value while keeping user control and clear costs.

- Daily briefing / weekly review: actionable "what matters today/this week".
- Note AI: auto-title, summarize, extract action items.
- Ask-your-notes (RAG): search/answer over notes/inbox with citations/snippets.
- Draft replies / communication assistant (confirm before send/copy).
- Duplicate detection/smart merge for tasks/people/inbox.

**Done when:** AI saves time on real workflows and users understand credit usage.

## Batch 6 - Meeting bot (Meetstream) pipeline (prepaid/no-loss)

**Goal:** turn meetings into structured outcomes safely.

### Product/UX
- Attach a Buddie bot to a calendar event.
- Show bot status (scheduled/joining/in call/processing/done/failed).
- Capture transcript and deliver it to Inbox.
- Extract notes/tasks/decisions/people from transcript (confirm-first).

### Billing/limits (prepaid, no-loss)
- Treat minutes as prepaid wallet (included monthly allowance + purchased credits).
- No negative balance.
- Proposed allowances: Free 30 min/month, Pro 60 min/month, Momentum 120 min/month.
- Extra minutes sold as prepaid credit packs.

### Safe backend flow
1. Check eligibility: authenticated user, event ownership, valid meeting link, no active bot for user.
2. Compute available seconds: `included_remaining + purchased_remaining - reserved`.
3. Enforce Meetstream minimum: `in_call_recording_timeout` cannot be lower than 600 seconds, so require `available >= 600`.
4. Reserve seconds atomically (job + ledger + balance reservation).
5. Create Meetstream bot with `Idempotency-Key`, callback URL, transcript config, and timeout = reserved/allowed max.
6. Persist `bot_id`/`transcript_id` and raw response.
7. Process webhooks idempotently (store event, then transition status).
8. On transcript ready, fetch by `transcript_id` (handle 202/polling), save transcript, create Inbox item.
9. Run AI extraction (confirm-first) into notes/tasks/people/decisions.
10. Finalize billing: consume actual/billable seconds, release unused reserved seconds; never go negative.
11. Monthly cycle: grant included minutes by plan; expire unused included minutes per policy; purchased minutes remain.

### Ops/safety
- Idempotency keys for bot creation and webhook/payment processing.
- Webhook audit log + reconciliation job for missing/stuck states.
- Max duration/concurrency caps (one active bot per user).
- Admin visibility into usage, provider cost, failures, and ledger invariants.

**Done when:** meetings can be captured reliably without Buddie taking unpaid provider cost.

## Batch 7 - Notifications and mobile polish

**Goal:** make Buddie feel native and effortless on mobile.

- Push actions: complete/snooze from notification.
- Deep links/app shortcuts: open exact task/event/note/inbox item.
- Home-screen widgets (platform-dependent/native wrapper path).
- Accessibility pass: labels/focus/contrast/screen reader flows.
- Haptics (native wrapper later).

**Done when:** common actions can be completed from notifications/home screen with minimal app navigation.

## Batch 8 - Trust, growth, and scale

**Goal:** harden the platform for broader usage.

- Account linking (GitHub + Google same account) + 2FA.
- Rate limiting/abuse protection (auth, AI, import/export, webhooks).
- Analytics + feature flags (privacy-conscious).
- i18n (English first; then Nigerian Pidgin/French etc.).
- Team/shared workspaces (later, only if validated).

**Done when:** Buddie is safer to operate, easier to grow, and ready for wider audiences.

## Suggested rollout order

1. Batch 1 (capture-to-action)
2. Batch 2 (search/command/follow-ups)
3. Batch 3 (capture surfaces)
4. Batch 4 and Batch 6 in parallel (based on demand)
5. Batch 5 (AI depth)
6. Batch 7 (mobile polish)
7. Batch 8 (trust/growth/scale)

This order protects the core promise: capture anything, organize it quickly, and never lose track of what matters.
