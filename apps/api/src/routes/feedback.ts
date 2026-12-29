import { Hono } from 'hono'
import type { AppEnv } from '../types'
import { uuidv7 } from '../lib/id'

const feedback = new Hono<AppEnv>()

export const FEEDBACK_KINDS = ['bug', 'complaint', 'question'] as const
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]

const MAX_MESSAGE = 8000
const MAX_META = 2000

/** Only the fields we want in the report; anything else the client sends is dropped. */
type MetaInput = {
  browser?: unknown
  platform?: unknown
  locale?: unknown
  timezone?: unknown
  viewport?: unknown
  appVersion?: unknown
  url?: unknown
}

function cleanMeta(input: MetaInput | null): Record<string, string> {
  const out: Record<string, string> = {}
  if (!input) return out
  for (const key of ['browser', 'platform', 'locale', 'timezone', 'viewport', 'appVersion', 'url'] as const) {
    const value = input[key]
    if (typeof value === 'string' && value.trim()) out[key] = value.slice(0, 300)
  }
  return out
}

feedback.post('/', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Sign in first.' }, 401)

  const body = await c.req
    .json<{ kind?: unknown; message?: unknown; page?: unknown; meta?: MetaInput }>()
    .catch(() => null)

  const kind =
    typeof body?.kind === 'string' && (FEEDBACK_KINDS as readonly string[]).includes(body.kind)
      ? (body.kind as FeedbackKind)
      : null
  const message = typeof body?.message === 'string' ? body.message.trim() : ''

  if (!kind) return c.json({ error: 'Pick what kind of feedback this is.' }, 400)
  if (message.length < 3) return c.json({ error: 'Please add a little more detail.' }, 400)
  if (message.length > MAX_MESSAGE) {
    return c.json({ error: `That's a bit long. Keep it under ${MAX_MESSAGE} characters.` }, 400)
  }

  const page = typeof body?.page === 'string' ? body.page.slice(0, 300) : null
  const meta = cleanMeta(body?.meta ?? null)
  const metaJson = JSON.stringify(meta)
  if (metaJson.length > MAX_META) return c.json({ error: 'Report payload too large.' }, 413)

  const id = uuidv7()
  await c.env.DB.prepare(
    `INSERT INTO feedback (id, user_id, kind, message, page, meta)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, user.id, kind, message, page, metaJson)
    .run()

  return c.json({ ok: true, id })
})

/** The signed-in user's own past submissions, newest first. */
feedback.get('/mine', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Sign in first.' }, 401)

  const { results } = await c.env.DB.prepare(
    `SELECT id, kind, message, status, created_at AS createdAt
       FROM feedback
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT 20`,
  )
    .bind(user.id)
    .all<{ id: string; kind: string; message: string; status: string; createdAt: string }>()

  return c.json({ items: results })
})

export default feedback
