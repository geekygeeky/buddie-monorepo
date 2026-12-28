import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { api, ApiError } from './api'
import BrandMark from '../components/BrandMark'

export type User = {
  id: string
  email: string
  name: string | null
  avatarUrl: string | null
}

type AuthContextValue = {
  user: User | null
  loading: boolean
  refresh: () => Promise<void>
  logout: () => Promise<void>
  devLogin: () => Promise<void>
}

const USER_CACHE_KEY = 'buddie.user'

function readCachedUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return null
    const u = parsed as Record<string, unknown>
    if (typeof u.id !== 'string' || typeof u.email !== 'string') return null
    return {
      id: u.id,
      email: u.email,
      name: typeof u.name === 'string' ? u.name : null,
      avatarUrl: typeof u.avatarUrl === 'string' ? u.avatarUrl : null,
    }
  } catch {
    return null
  }
}

function writeCachedUser(user: User | null) {
  try {
    if (user) localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user))
    else localStorage.removeItem(USER_CACHE_KEY)
  } catch {
    // storage unavailable
  }
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  // Returning users already have a cached user in localStorage. Render the app
  // straight away and verify the session in the background instead of holding
  // first paint behind a network round-trip to /api/auth/me. That round-trip
  // (and the render-blocking splash it caused) was the biggest reason a cold
  // start, especially an installed iOS PWA, sat on "Loading Buddie." for
  // more than a second. The splash now only shows when there is no cached
  // user to show yet.
  const [user, setUser] = useState<User | null>(() => readCachedUser())
  const [loading, setLoading] = useState<boolean>(() => readCachedUser() === null)

  async function refresh() {
    try {
      const data = await api<{ user: User | null }>('/api/auth/me')
      setUser(data.user)
      writeCachedUser(data.user)
    } catch (error) {
      // Only clear the session on an explicit unauthenticated response.
      // Network/offline errors keep the cached user so the PWA works offline.
      if (error instanceof ApiError && error.status === 401) {
        setUser(null)
        writeCachedUser(null)
      }
      // else keep existing/cached user
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  async function logout() {
    try {
      await api('/api/auth/logout', { method: 'POST' })
    } catch {
      // even if offline, clear local session
    }
    setUser(null)
    writeCachedUser(null)
  }

  async function devLogin() {
    await api('/api/auth/dev', { method: 'POST' })
    await refresh()
  }

  return (
    <AuthContext.Provider value={{ user, loading, refresh, logout, devLogin }}>{children}</AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}

export function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center bg-paper">
      <div className="flex flex-col items-center gap-3">
        <BrandMark size={56} className="animate-pulse" />
        <span className="text-sm font-medium text-muted">Loading Buddie.</span>
      </div>
    </div>
  )
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <Splash />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return children
}
