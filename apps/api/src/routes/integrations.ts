import { Hono } from 'hono'
import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { AppEnv } from '../types'
import { sessionCookieOptions } from '../lib/session'
import { uuidv7 } from '../lib/id'
import { getGoogleAccessToken } from '../lib/google'

const integrations = new Hono<AppEnv>()

const STATE_COOKIE = 'buddie_google_state'
const SCOPES = 'https://www.googleapis.com/auth/calendar.events openid email'

function webBase(c: Context<AppEnv>): string {
  return c.env.WEB_APP_URL ?? c.env.ALLOWED_ORIGIN ?? new URL(c.req.url).origin
}

function callbackUrl(c: Context<AppEnv>): string {
  return `${c.env.OAUTH_CALLBACK_ORIGIN ?? new URL(c.req.url).origin}/api/integrations/google/callback`
}

function configured(c: Context<AppEnv>): boolean {
  return Boolean(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET)
}

integrations.get('/google/status', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Sign in first.' }, 401)

  const row = await c.env.DB.prepare('SELECT id FROM oauth_accounts WHERE user_id = ? AND provider = ?')
    .bind(user.id, 'google')
    .first<{ id: string }>()

  return c.json({ configured: configured(c), connected: Boolean(row) })
})

integrations.get('/google/start', (c) => {
  const user = c.get('user')
  if (!user) return c.redirect(`${webBase(c)}/login`)
  if (!configured(c)) return c.json({ error: 'Google integration is not configured.' }, 501)

  const state = crypto.randomUUID()
  setCookie(c, STATE_COOKIE, state, { ...sessionCookieOptions(c), maxAge: 600 })

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.searchParams.set('client_id', c.env.GOOGLE_CLIENT_ID ?? '')
  url.searchParams.set('redirect_uri', callbackUrl(c))
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', SCOPES)
  url.searchParams.set('access_type', 'offline')
  url.searchParams.set('prompt', 'consent')
  url.searchParams.set('include_granted_scopes', 'true')
  url.searchParams.set('state', state)
  return c.redirect(url.toString())
})

integrations.get('/google/callback', async (c) => {
  const user = c.get('user')
  const code = c.req.query('code')
  const state = c.req.query('state')
  const expected = getCookie(c, STATE_COOKIE)
  deleteCookie(c, STATE_COOKIE, { path: '/' })

  if (!user) return c.redirect(`${webBase(c)}/login`)
  if (!code || !state || !expected || state !== expected) {
    return c.redirect(`${webBase(c)}/app/calendar?google=error`)
  }

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: c.env.GOOGLE_CLIENT_ID ?? '',
      client_secret: c.env.GOOGLE_CLIENT_SECRET ?? '',
      redirect_uri: callbackUrl(c),
      grant_type: 'authorization_code',
    }),
  })
  const token = (await tokenResponse.json()) as {
    access_token?: string
    refresh_token?: string
    expires_in?: number
    scope?: string
  }
  if (!token.access_token) return c.redirect(`${webBase(c)}/app/calendar?google=error`)

  const expiresAt = new Date(Date.now() + (token.expires_in ?? 3600) * 1000).toISOString()
  await c.env.DB.prepare(
    `INSERT INTO oauth_accounts (id, user_id, provider, access_token, refresh_token, expires_at, scope, updated_at)
     VALUES (?, ?, 'google', ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, provider) DO UPDATE SET
       access_token = excluded.access_token,
       refresh_token = COALESCE(excluded.refresh_token, oauth_accounts.refresh_token),
       expires_at = excluded.expires_at,
       scope = excluded.scope,
       updated_at = excluded.updated_at`,
  )
    .bind(uuidv7(), user.id, token.access_token, token.refresh_token ?? null, expiresAt, token.scope ?? SCOPES, new Date().toISOString())
    .run()

  return c.redirect(`${webBase(c)}/app/calendar?google=connected`)
})

integrations.post('/google/disconnect', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Sign in first.' }, 401)
  await c.env.DB.prepare('DELETE FROM oauth_accounts WHERE user_id = ? AND provider = ?').bind(user.id, 'google').run()
  return c.json({ ok: true })
})

type EventRow = {
  id: string
  title: string
  date: string
  time: string
  duration: string
  location: string | null
  note: string | null
}

function durationMinutes(value: string): number {
  const hours = /(\d+(?:\.\d+)?)\s*(?:h|hr|hour)/i.exec(value)
  const minutes = /(\d+)\s*(?:m|min)/i.exec(value)
  let total = 0
  if (hours) total += Number(hours[1]) * 60
  if (minutes) total += Number(minutes[1])
  return total > 0 ? Math.min(total, 8 * 60) : 60
}

function addMinutes(wallTime: string, minutes: number): string {
  const [datePart, timePart] = wallTime.split('T')
  const [year, month, day] = datePart.split('-').map(Number)
  const [hour, minute] = timePart.split(':').map(Number)
  const result = new Date(Date.UTC(year, month - 1, day, hour, minute) + minutes * 60_000)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${result.getUTCFullYear()}-${pad(result.getUTCMonth() + 1)}-${pad(result.getUTCDate())}T${pad(result.getUTCHours())}:${pad(result.getUTCMinutes())}:00`
}

integrations.post('/google/event', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Sign in first.' }, 401)

  const input = await c.req.json<{ eventId?: unknown; timezone?: unknown }>().catch(() => null)
  const eventId = typeof input?.eventId === 'string' ? input.eventId : ''
  const timezone = typeof input?.timezone === 'string' && input.timezone.length <= 64 ? input.timezone : 'UTC'
  if (!eventId) return c.json({ error: 'Missing event.' }, 400)

  const event = await c.env.DB.prepare(
    'SELECT id, title, date, time, duration, location, note FROM events WHERE id = ? AND user_id = ?',
  )
    .bind(eventId, user.id)
    .first<EventRow>()
  if (!event) return c.json({ error: 'Event not found.' }, 404)

  const accessToken = await getGoogleAccessToken(c.env, user.id)
  if (!accessToken) return c.json({ error: 'Connect Google Calendar first.' }, 409)

  const start = `${event.date}T${event.time || '09:00'}:00`
  const end = addMinutes(start, durationMinutes(event.duration))

  const response = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary: event.title || 'Buddie event',
        description: event.note ?? undefined,
        location: event.location ?? undefined,
        start: { dateTime: start, timeZone: timezone },
        end: { dateTime: end, timeZone: timezone },
        conferenceData: {
          createRequest: {
            requestId: uuidv7(),
            conferenceSolutionKey: { type: 'hangoutsMeet' },
          },
        },
      }),
    },
  )

  if (!response.ok) {
    console.error('Google Calendar event failed', response.status, (await response.text()).slice(0, 300))
    return c.json({ error: 'Google Calendar rejected the event.' }, 502)
  }

  const created = (await response.json()) as { htmlLink?: string; hangoutLink?: string }
  const link = created.hangoutLink ?? created.htmlLink ?? null

  if (link) {
    await c.env.DB.prepare('UPDATE events SET link = ?, updated_at = ? WHERE id = ? AND user_id = ?')
      .bind(link, new Date().toISOString(), eventId, user.id)
      .run()
  }

  return c.json({ ok: true, link })
})

export default integrations
