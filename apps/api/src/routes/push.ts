import { Hono } from 'hono'
import type { AppEnv } from '../types'
import { sendWebPush, type VapidConfig } from '../lib/webpush'
import { uuidv7 } from '../lib/id'

const push = new Hono<AppEnv>()

function vapidConfig(c: { env: { VAPID_PUBLIC_KEY?: string; VAPID_PRIVATE_KEY?: string; VAPID_SUBJECT?: string } }): VapidConfig | null {
  const publicKey = c.env.VAPID_PUBLIC_KEY
  const privateKey = c.env.VAPID_PRIVATE_KEY
  if (!publicKey || !privateKey) return null
  return {
    publicKey,
    privateKey,
    subject: c.env.VAPID_SUBJECT ?? 'mailto:hello@buddie.app',
  }
}

type SubscriptionBody = {
  endpoint?: unknown
  keys?: {
    p256dh?: unknown
    auth?: unknown
  }
}

push.get('/public-key', (c) => c.json({ key: c.env.VAPID_PUBLIC_KEY ?? null }))

push.post('/subscribe', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Sign in first.' }, 401)

  const body = await c.req.json<SubscriptionBody>().catch(() => null)
  const endpoint = typeof body?.endpoint === 'string' ? body.endpoint : ''
  const p256dh = typeof body?.keys?.p256dh === 'string' ? body.keys.p256dh : ''
  const auth = typeof body?.keys?.auth === 'string' ? body.keys.auth : ''

  if (!endpoint.startsWith('https://') || !p256dh || !auth) {
    return c.json({ error: 'Invalid push subscription.' }, 400)
  }

  await c.env.DB.prepare(
    `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET
       user_id = excluded.user_id,
       p256dh = excluded.p256dh,
       auth = excluded.auth`,
  )
    .bind(uuidv7(), user.id, endpoint, p256dh, auth)
    .run()

  return c.json({ ok: true })
})

push.post('/unsubscribe', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Sign in first.' }, 401)

  const body = await c.req.json<{ endpoint?: unknown }>().catch(() => null)
  const endpoint = typeof body?.endpoint === 'string' ? body.endpoint : ''
  if (!endpoint) return c.json({ error: 'Missing endpoint.' }, 400)

  await c.env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?')
    .bind(endpoint, user.id)
    .run()

  return c.json({ ok: true })
})

push.post('/test', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Sign in first.' }, 401)

  const vapid = vapidConfig(c)
  if (!vapid) return c.json({ error: 'Push is not configured on the server.' }, 503)

  const { results } = await c.env.DB.prepare(
    'SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?',
  )
    .bind(user.id)
    .all<{ endpoint: string; p256dh: string; auth: string }>()

  if (results.length === 0) return c.json({ ok: false, sent: 0, error: 'No push subscription on this account.' })

  let sent = 0
  let failed = 0
  for (const target of results) {
    const response = await sendWebPush(
      target,
      JSON.stringify({
        title: 'Buddie',
        body: 'Push notifications are working. Nice.',
        url: '/app',
      }),
      vapid,
    )
    if (response.ok) {
      sent++
    } else {
      failed++
      if (response.status === 404 || response.status === 410) {
        await c.env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(target.endpoint).run()
      }
    }
  }

  return c.json({ ok: sent > 0, sent, failed })
})

export default push
