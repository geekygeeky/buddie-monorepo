# Buddie

Your personal operating system.

Buddie is a pnpm monorepo with a mobile-first React web app and a Cloudflare Worker API. It helps users capture thoughts, turn them into tasks/notes/calendar items/people, set reminders, and stay on top of what matters.

## Product docs

- [ROADMAP.md](./ROADMAP.md) - what is shipped baseline and what is left (batched rollout plan)
- In-app/public pages: `/features` and `/changelog`

## Stack

- **Web**: React 19, Vite 7, Tailwind CSS v4, React Router 7, vite-plugin-pwa, TypeScript
- **API**: Cloudflare Workers, Hono, D1, Wrangler, TypeScript
- **Tooling**: pnpm workspaces

## Repo structure

```text
apps/
  web/                  React app (landing + authenticated app)
    src/pages/          Public pages (Landing, Login, Features, Changelog)
    src/app/            App shell + product pages
    src/components/     Shared UI components
    src/lib/            Auth, sync, data, push, reminders, utilities
    src/sw.ts           Service worker (precache + push + notification click)
  api/                  Cloudflare Worker API
    src/routes/         Auth, sync, AI, push, reminders, data, feedback, integrations
    src/lib/            Credits, reminders, insights, web push, meeting-bot domain types
    migrations/         D1 migrations
    wrangler.jsonc      Local/dev Worker config
    wrangler.prod.jsonc Production Worker config
.github/workflows/      Separate web/api deploy workflows
```

## Getting started

```bash
pnpm install
pnpm dev
```

`pnpm dev` runs web and API together.

- Web: Vite dev server (default `:5173`)
- API: Wrangler dev server (default `:8787`)
- Vite proxies `/api/*` to `http://127.0.0.1:8787`

Run separately if needed:

```bash
pnpm dev:web
pnpm dev:api
```

### Local database

```bash
pnpm db:migrate:local
```

### Local auth

Copy `apps/api/.dev.vars.example` to `apps/api/.dev.vars`.

- `DEV_AUTH=true` enables the local "Continue as dev user" flow.
- For real OAuth, configure GitHub/Google credentials and callback URLs.
- Keep `OAUTH_CALLBACK_ORIGIN`, provider callback URL, and the URL you browse on the same host (`localhost` vs `127.0.0.1` matters for cookies).

## Core features (current)

- Capture inbox items and organize into tasks, notes, calendar events, and people
- Tasks with subtasks, due dates, priorities, reminders, and Pomodoro focus timer
- Notes editor
- Calendar events with details/reminders
- People records with follow-up/waiting-on context
- Push reminders (with validation/safety checks)
- Insights/activity history and weekly AI report
- AI credits/allowance tracking
- Import/export and privacy/data controls
- PWA install support, guided tour, feedback flow, dark/light theme

## API overview

Common routes (not exhaustive):

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Health check |
| GET/POST | `/api/auth/*` | OAuth/session/dev auth |
| GET | `/api/push/public-key` | VAPID public key |
| POST | `/api/push/subscribe` | Save push subscription |
| POST | `/api/push/test` | Send test push |
| POST | `/api/reminders/run` | Run due reminder sweep (auth) |
| POST | `/api/ai/*` | AI extraction/briefing/insights/report/credits |
| GET/POST | `/api/data/*` | Export/import user data |
| POST | `/api/feedback` | Submit feedback |
| GET/POST/PUT/DELETE | `/api/<resource>` | Sync resources (`tasks`, `notes`, `events`, `inbox`, `people`) |

## Push reminders

1. Generate VAPID keys:
   ```bash
   pnpm --filter @buddie/api vapid:generate
   ```
2. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` in `.dev.vars` (and Worker secrets in prod).
3. Build + preview web (service worker is disabled in Vite dev):
   ```bash
   pnpm --filter @buddie/web build
   pnpm --filter @buddie/web preview
   ```
4. In Settings, enable notifications.

Notes:
- Reminders must be in the future and at least 10 minutes ahead.
- Reminder delivery re-checks item state before sending (e.g. cleared/completed/rescheduled).
- Queue setup (one-time): `wrangler queues create buddie-reminders`

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Run web + API |
| `pnpm dev:web` | Run web only |
| `pnpm dev:api` | Run API only |
| `pnpm build` | Build web app |
| `pnpm typecheck` | Typecheck workspace |
| `pnpm deploy:web` | Deploy web |
| `pnpm deploy:api` | Deploy API |
| `pnpm db:migrate:local` | Apply D1 migrations locally |
| `pnpm db:migrate:remote` | Apply D1 migrations remotely |

## Deploy notes (summary)

- Web and API can deploy independently (`deploy:web` / `deploy:api`).
- For production, configure origins/callbacks consistently (`ALLOWED_ORIGIN`, `WEB_APP_URL`, `OAUTH_CALLBACK_ORIGIN` as needed).
- Set Worker secrets for OAuth/VAPID/AI-related config.
- Apply remote D1 migrations before/with deploys.
- Create the reminders queue before deploying reminder queue/cron flow.

## Troubleshooting auth

- **"Login expired. Please try again."** usually means OAuth state cookie host mismatch (`localhost` vs `127.0.0.1`).
- **`redirect_uri` mismatch** means provider callback URL does not match the Worker callback/origin config.
- After changing `.dev.vars`, restart `pnpm dev`.
