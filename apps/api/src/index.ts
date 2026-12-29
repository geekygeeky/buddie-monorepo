import { Hono } from 'hono'
import auth from './routes/auth'
import push from './routes/push'
import ai from './routes/ai'
import integrations from './routes/integrations'
import feedback from './routes/feedback'
import data from './routes/data'
import { createSyncRoutes } from './routes/sync'
import { getSessionUser } from './lib/session'
import { deliverReminder, dispatchDueReminders, type ReminderMessage } from './lib/reminders'
import type { AppEnv, ReminderQueueMessage } from './types'

const app = new Hono<AppEnv>()

// Minimal CORS: only the configured web origin is allowed.
app.use('/api/*', async (c, next) => {
  const origin = c.req.header('Origin')
  const allowed = c.env.ALLOWED_ORIGIN
  const allowOrigin = origin && (!allowed || origin === allowed) ? origin : undefined

  if (allowOrigin) {
    c.header('Access-Control-Allow-Origin', allowOrigin)
    c.header('Access-Control-Allow-Credentials', 'true')
    c.header('Vary', 'Origin')
  }
  c.header('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
  c.header('Access-Control-Allow-Headers', 'Content-Type')

  if (c.req.method === 'OPTIONS') {
    return c.body(null, 204)
  }
  await next()
})

// Resolve the signed-in user once per request.
app.use('*', async (c, next) => {
  c.set('user', await getSessionUser(c))
  await next()
})

app.get('/', (c) =>
  c.json({
    service: 'buddie-api',
    health: '/api/health',
  }),
)

app.get('/api/health', (c) =>
  c.json({
    ok: true,
    service: 'buddie-api',
    time: new Date().toISOString(),
  }),
)

app.post('/api/waitlist', async (c) => {
  const body = await c.req.json<{ email?: unknown }>().catch(() => null)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''

  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return c.json({ ok: false, error: 'Enter a valid email address.' }, 400)
  }

  await c.env.DB.prepare('INSERT OR IGNORE INTO waitlist (email) VALUES (?)').bind(email).run()

  return c.json({ ok: true, email })
})

app.get('/api/geo', (c) => c.json({ country: c.req.raw.cf?.country ?? null }))

app.route('/api/auth', auth)
app.route('/api/push', push)
app.route('/api/ai', ai)
app.route('/api/integrations', integrations)
app.route('/api/feedback', feedback)
app.route('/api/data', data)
app.route('/api/notes', createSyncRoutes('notes'))
app.route('/api/tasks', createSyncRoutes('tasks'))
app.route('/api/events', createSyncRoutes('events'))
app.route('/api/inbox', createSyncRoutes('inbox'))
app.route('/api/people', createSyncRoutes('people'))

// Lets the signed-in user (or a quick dev test) run the due-reminder sweep
// immediately instead of waiting for the next cron tick.
app.post('/api/reminders/run', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Sign in first.' }, 401)
  const result = await dispatchDueReminders(c.env)
  return c.json({ ok: true, ...result })
})

app.notFound((c) => c.json({ ok: false, error: 'Not found' }, 404))

app.onError((err, c) => {
  console.error(err)
  return c.json({ ok: false, error: 'Something went wrong.' }, 500)
})

export default {
  fetch: app.fetch,
  async scheduled(controller: ScheduledController, env: AppEnv['Bindings'], ctx: ExecutionContext) {
    ctx.waitUntil(
      dispatchDueReminders(env)
        .then((result) => {
          if (result.tasks + result.events > 0) {
            console.log('reminders dispatched', result, controller.cron)
          }
        })
        .catch((error) => console.error('reminder sweep failed', error)),
    )
  },
  async queue(batch: MessageBatch<unknown>, env: AppEnv['Bindings'], ctx: ExecutionContext) {
    // Deliver first, then ack each message individually: a message is only dropped
    // from the queue once its pushes have been attempted, so a failure is retried
    // instead of silently lost.
    const deliver = async () => {
      for (const message of batch.messages) {
        const payload = message.body as ReminderQueueMessage
        try {
          await deliverReminder(env, payload)
          message.ack()
        } catch (error) {
          console.error('reminder delivery failed', error)
          message.retry()
        }
      }
    }
    // Await inside the handler so the runtime keeps the worker alive for the
    // deliveries; waitUntil would also work but risks running them twice.
    await deliver()
  },
} satisfies ExportedHandler<AppEnv['Bindings']>

