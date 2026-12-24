import type { Bindings } from '../types'

type TokenRow = {
  access_token: string | null
  refresh_token: string | null
  expires_at: string | null
}

/**
 * Returns a valid Google access token for the user, refreshing it when needed.
 * Refresh tokens never expire, so this keeps Calendar working after the hour.
 */
export async function getGoogleAccessToken(env: Bindings, userId: string): Promise<string | null> {
  const row = await env.DB.prepare(
    'SELECT access_token, refresh_token, expires_at FROM oauth_accounts WHERE user_id = ? AND provider = ?',
  )
    .bind(userId, 'google')
    .first<TokenRow>()

  if (!row) return null

  const expiresAt = row.expires_at ? Date.parse(row.expires_at) : 0
  if (row.access_token && expiresAt > Date.now() + 60_000) return row.access_token
  if (!row.refresh_token) return row.access_token

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID ?? '',
      client_secret: env.GOOGLE_CLIENT_SECRET ?? '',
      refresh_token: row.refresh_token,
      grant_type: 'refresh_token',
    }),
  })

  const data = (await response.json()) as { access_token?: string; expires_in?: number }
  if (!data.access_token) return null

  const expiresAtIso = new Date(Date.now() + (data.expires_in ?? 3600) * 1000).toISOString()
  await env.DB.prepare(
    'UPDATE oauth_accounts SET access_token = ?, expires_at = ?, updated_at = ? WHERE user_id = ? AND provider = ?',
  )
    .bind(data.access_token, expiresAtIso, new Date().toISOString(), userId, 'google')
    .run()

  return data.access_token
}
