export type Bindings = {
  DB: D1Database
  AI: Ai
  ALLOWED_ORIGIN?: string
  WEB_APP_URL?: string
  OAUTH_CALLBACK_ORIGIN?: string
  DEV_AUTH?: string
  GITHUB_CLIENT_ID?: string
  GITHUB_CLIENT_SECRET?: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  VAPID_PUBLIC_KEY?: string
  VAPID_PRIVATE_KEY?: string
  VAPID_SUBJECT?: string
}

export type SessionUser = {
  id: string
  email: string
  name: string | null
  avatarUrl: string | null
}

export type AppEnv = {
  Bindings: Bindings
  Variables: {
    user: SessionUser | null
  }
}
