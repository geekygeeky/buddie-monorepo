import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { AppEnv, SessionUser } from '../types'

export const SESSION_COOKIE = 'buddie_session'
const SESSION_DAYS = 30

/**
 * Localhost and private LAN addresses are treated as "local": cookies stay
 * non-Secure so phone testing over http://<lan-ip> works.
 */
export function isLocalRequest(c: Context): boolean {
  const { hostname } = new URL(c.req.url)
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') return true
  if (/^10\./.test(hostname)) return true
  if (/^192\.168\./.test(hostname)) return true
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(hostname)) return true
  if (hostname.endsWith('.local')) return true
  return false
}

export function sessionCookieOptions(c: Context) {
  const local = isLocalRequest(c)
  return {
    httpOnly: true,
    path: '/',
    sameSite: local ? ('Lax' as const) : ('None' as const),
    secure: !local,
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  }
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function createSession(c: Context<AppEnv>, userId: string): Promise<void> {
  const token = randomToken()
  const id = await sha256Hex(token)
  await c.env.DB.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, datetime('now', ?))")
    .bind(id, userId, `+${SESSION_DAYS} days`)
    .run()
  setCookie(c, SESSION_COOKIE, token, sessionCookieOptions(c))
}

export async function destroySession(c: Context<AppEnv>): Promise<void> {
  const token = getCookie(c, SESSION_COOKIE)
  if (token) {
    const id = await sha256Hex(token)
    await c.env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run()
  }
  deleteCookie(c, SESSION_COOKIE, { path: '/' })
}

export async function getSessionUser(c: Context<AppEnv>): Promise<SessionUser | null> {
  const token = getCookie(c, SESSION_COOKIE)
  if (!token) return null

  const id = await sha256Hex(token)
  const row = await c.env.DB.prepare(
    `SELECT u.id, u.email, u.name, u.avatar_url AS avatarUrl
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.id = ? AND s.expires_at > datetime('now')`,
  )
    .bind(id)
    .first<SessionUser>()

  return row ?? null
}
