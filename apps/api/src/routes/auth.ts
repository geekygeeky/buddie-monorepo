import { Hono } from 'hono'
import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { AppEnv } from '../types'
import { createSession, destroySession, sessionCookieOptions } from '../lib/session'
import { uuidv7 } from '../lib/id'

const auth = new Hono<AppEnv>()

const STATE_COOKIE = 'buddie_oauth_state'
const NEXT_COOKIE = 'buddie_oauth_next'

function webBase(c: Context<AppEnv>): string {
  return c.env.WEB_APP_URL ?? c.env.ALLOWED_ORIGIN ?? new URL(c.req.url).origin
}

/**
 * Public origin of this worker, as seen by the browser. Must match the OAuth
 * app's registered callback origin. In local dev set it to the URL you browse
 * (e.g. http://localhost:5173) so cookies stay on one host.
 */
function callbackOrigin(c: Context<AppEnv>): string {
  return c.env.OAUTH_CALLBACK_ORIGIN ?? new URL(c.req.url).origin
}

function callbackUrl(c: Context<AppEnv>, provider: 'github' | 'google'): string {
  return `${callbackOrigin(c)}/api/auth/${provider}/callback`
}

function safeNext(next: string | undefined | null): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/app'
}

function oauthCookieOptions(c: Context<AppEnv>) {
  return { ...sessionCookieOptions(c), maxAge: 600 }
}

function startOAuth(c: Context<AppEnv>, next: string | undefined): string {
  const state = crypto.randomUUID()
  setCookie(c, STATE_COOKIE, state, oauthCookieOptions(c))
  setCookie(c, NEXT_COOKIE, safeNext(next), oauthCookieOptions(c))
  return state
}

function finishOAuth(c: Context<AppEnv>): { next: string; state: string | undefined; expected: string | undefined } {
  const state = c.req.query('state')
  const expected = getCookie(c, STATE_COOKIE)
  const next = getCookie(c, NEXT_COOKIE)
  deleteCookie(c, STATE_COOKIE, { path: '/' })
  deleteCookie(c, NEXT_COOKIE, { path: '/' })
  return { next: safeNext(next), state, expected }
}

function loginError(c: Context<AppEnv>, message: string) {
  return c.redirect(`${webBase(c)}/login?error=${encodeURIComponent(message)}`)
}

type UserInput = {
  email: string
  name: string | null
  avatarUrl: string | null
  provider: string
  providerAccountId: string
}

async function upsertUser(c: Context<AppEnv>, input: UserInput): Promise<string> {
  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE provider = ? AND provider_account_id = ?')
    .bind(input.provider, input.providerAccountId)
    .first<{ id: string }>()

  if (existing) {
    await c.env.DB.prepare('UPDATE users SET email = ?, name = ?, avatar_url = ? WHERE id = ?')
      .bind(input.email, input.name, input.avatarUrl, existing.id)
      .run()
    return existing.id
  }

  const id = uuidv7()
  await c.env.DB.prepare(
    'INSERT INTO users (id, email, name, avatar_url, provider, provider_account_id) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(id, input.email, input.name, input.avatarUrl, input.provider, input.providerAccountId)
    .run()
  return id
}

auth.get('/providers', (c) =>
  c.json({
    github: Boolean(c.env.GITHUB_CLIENT_ID && c.env.GITHUB_CLIENT_SECRET),
    google: Boolean(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET),
    dev: c.env.DEV_AUTH === 'true',
  }),
)

auth.get('/me', (c) => c.json({ user: c.get('user') }))

auth.post('/logout', async (c) => {
  await destroySession(c)
  return c.json({ ok: true })
})

auth.get('/github', (c) => {
  const clientId = c.env.GITHUB_CLIENT_ID
  if (!clientId || !c.env.GITHUB_CLIENT_SECRET) {
    return c.json({ error: 'GitHub login is not configured.' }, 501)
  }

  const state = startOAuth(c, c.req.query('next'))
  const redirectUri = callbackUrl(c, 'github')
  const url = new URL('https://github.com/login/oauth/authorize')
  url.searchParams.set('client_id', clientId)
  url.searchParams.set('redirect_uri', redirectUri)
  url.searchParams.set('scope', 'read:user user:email')
  url.searchParams.set('state', state)
  return c.redirect(url.toString())
})

auth.get('/github/callback', async (c) => {
  const providerError = c.req.query('error_description') ?? c.req.query('error')
  const code = c.req.query('code')
  const { next, state, expected } = finishOAuth(c)
  if (providerError) return loginError(c, providerError)
  if (!code || !state || !expected || state !== expected) {
    console.warn('OAuth state mismatch (github)', {
      origin: new URL(c.req.url).origin,
      hasCode: Boolean(code),
      hasState: Boolean(state),
      hasExpectedCookie: Boolean(expected),
    })
    return loginError(c, 'Login expired. Please try again.')
  }

  const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: c.env.GITHUB_CLIENT_ID ?? '',
      client_secret: c.env.GITHUB_CLIENT_SECRET ?? '',
      code,
      redirect_uri: callbackUrl(c, 'github'),
    }),
  })
  const token = (await tokenResponse.json()) as { access_token?: string; error_description?: string }
  if (!token.access_token) return loginError(c, token.error_description ?? 'GitHub login failed.')

  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.access_token}`,
    'User-Agent': 'buddie',
  }
  const profileResponse = await fetch('https://api.github.com/user', { headers })
  if (!profileResponse.ok) return loginError(c, 'Could not read your GitHub profile.')
  const profile = (await profileResponse.json()) as {
    id: number
    name: string | null
    login: string
    email: string | null
    avatar_url: string | null
  }

  let email = profile.email
  if (!email) {
    const emailsResponse = await fetch('https://api.github.com/user/emails', { headers })
    if (emailsResponse.ok) {
      const emails = (await emailsResponse.json()) as Array<{ email: string; primary: boolean; verified: boolean }>
      email = emails.find((e) => e.primary && e.verified)?.email ?? emails.find((e) => e.verified)?.email ?? null
    }
  }
  if (!email) return loginError(c, 'Your GitHub account has no verified email.')

  const userId = await upsertUser(c, {
    email,
    name: profile.name ?? profile.login,
    avatarUrl: profile.avatar_url,
    provider: 'github',
    providerAccountId: String(profile.id),
  })
  await createSession(c, userId)
  return c.redirect(webBase(c) + next)
})

auth.get('/google', (c) => {
  const clientId = c.env.GOOGLE_CLIENT_ID
  if (!clientId || !c.env.GOOGLE_CLIENT_SECRET) {
    return c.json({ error: 'Google login is not configured.' }, 501)
  }

  const state = startOAuth(c, c.req.query('next'))
  const redirectUri = callbackUrl(c, 'google')
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.searchParams.set('client_id', clientId)
  url.searchParams.set('redirect_uri', redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', 'openid email profile')
  url.searchParams.set('state', state)
  return c.redirect(url.toString())
})

auth.get('/google/callback', async (c) => {
  const providerError = c.req.query('error_description') ?? c.req.query('error')
  const code = c.req.query('code')
  const { next, state, expected } = finishOAuth(c)
  if (providerError) return loginError(c, providerError)
  if (!code || !state || !expected || state !== expected) {
    console.warn('OAuth state mismatch (google)', {
      origin: new URL(c.req.url).origin,
      hasCode: Boolean(code),
      hasState: Boolean(state),
      hasExpectedCookie: Boolean(expected),
    })
    return loginError(c, 'Login expired. Please try again.')
  }

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: c.env.GOOGLE_CLIENT_ID ?? '',
      client_secret: c.env.GOOGLE_CLIENT_SECRET ?? '',
      redirect_uri: callbackUrl(c, 'google'),
      grant_type: 'authorization_code',
    }),
  })
  const token = (await tokenResponse.json()) as { access_token?: string; error_description?: string }
  if (!token.access_token) return loginError(c, token.error_description ?? 'Google login failed.')

  const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${token.access_token}` },
  })
  if (!profileResponse.ok) return loginError(c, 'Could not read your Google profile.')
  const profile = (await profileResponse.json()) as {
    sub: string
    email?: string
    name?: string
    picture?: string
  }
  if (!profile.email) return loginError(c, 'Your Google account has no email.')

  const userId = await upsertUser(c, {
    email: profile.email,
    name: profile.name ?? null,
    avatarUrl: profile.picture ?? null,
    provider: 'google',
    providerAccountId: profile.sub,
  })
  await createSession(c, userId)
  return c.redirect(webBase(c) + next)
})

// Local development shortcut, enabled only when DEV_AUTH=true.
auth.post('/dev', async (c) => {
  if (c.env.DEV_AUTH !== 'true') return c.json({ error: 'Dev auth is disabled.' }, 404)

  const userId = await upsertUser(c, {
    email: 'dev@buddie.local',
    name: 'Dev User',
    avatarUrl: null,
    provider: 'dev',
    providerAccountId: 'dev',
  })
  await createSession(c, userId)
  return c.json({ ok: true })
})

export default auth
