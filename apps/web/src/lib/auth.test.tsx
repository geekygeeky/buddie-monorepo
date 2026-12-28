import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider, RequireAuth, type User } from './auth'

const cached: User = { id: 'u1', email: 'cached@buddie.local', name: 'Cached User', avatarUrl: null }

function renderProtected() {
  return render(
    <MemoryRouter initialEntries={['/app']}>
      <AuthProvider>
        <RequireAuth>
          <p>Protected content</p>
        </RequireAuth>
      </AuthProvider>
    </MemoryRouter>,
  )
}

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe('AuthProvider splash behaviour', () => {
  it('renders returning users immediately without waiting for /api/auth/me', async () => {
    localStorage.setItem('buddie.user', JSON.stringify(cached))
    // A request that never resolves: the app must not sit on the splash.
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>(() => {
            /* never settles */
          }),
      ),
    )

    renderProtected()

    // No "Loading Buddie." splash: the protected page is on screen right away.
    expect(screen.queryByText('Loading Buddie.')).toBeNull()
    expect(screen.getByText('Protected content')).toBeTruthy()
  })

  it('shows the splash for signed-out visitors until the session check finishes', async () => {
    let resolveMe: (value: Response) => void = () => {}
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveMe = resolve
          }),
      ),
    )

    renderProtected()

    expect(screen.getByText('Loading Buddie.')).toBeTruthy()

    resolveMe(
      new Response(JSON.stringify({ user: cached }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    expect(await screen.findByText('Protected content')).toBeTruthy()
    await waitFor(() => expect(screen.queryByText('Loading Buddie.')).toBeNull())
  })

  it('clears the session when /api/auth/me returns 401', async () => {
    localStorage.setItem('buddie.user', JSON.stringify(cached))
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          }),
      ),
    )

    renderProtected()

    // Optimistically shown first...
    expect(screen.getByText('Protected content')).toBeTruthy()

    // ...then bounced to the login route once the 401 comes back.
    await waitFor(() => expect(screen.queryByText('Protected content')).toBeNull())
    expect(localStorage.getItem('buddie.user')).toBeNull()
  })
})
