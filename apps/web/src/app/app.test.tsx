import { render, screen, waitFor, fireEvent, act, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AuthProvider } from '../lib/auth'
import { toast } from '../components/Toast'
import { uid } from '../lib/storage'

const user = { id: 'u1', email: 'dev@buddie.local', name: 'Dev User', avatarUrl: null }

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

function seedNote() {
  localStorage.setItem(
    'buddie.notes',
    JSON.stringify([
      { id: 'n1', title: 'Ideas for Buddie', body: '<p>Hello</p>', updatedAt: new Date().toISOString(), pinned: false },
    ]),
  )
}

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (url.includes('/api/auth/me')) return jsonResponse({ user })
      if (method === 'GET' && /\/api\/(notes|tasks|events|inbox)$/.test(url)) return jsonResponse({ items: [] })
      return jsonResponse({ ok: true })
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('app shell', () => {
  it('renders My Day with the tab bar', async () => {
    renderAt('/app')
    expect(await screen.findAllByText(/Good (morning|afternoon|evening)/i)).toBeTruthy()
    expect(screen.getAllByText('Today').length).toBeGreaterThan(0)
  })

  it('toggles a priority from My Day', async () => {
    localStorage.setItem(
      'buddie.tasks',
      JSON.stringify([
        { id: 't1', title: 'Task one', done: false, project: 'Personal', priority: 'high' },
        { id: 't2', title: 'Task two', done: false, project: 'Work', priority: 'low' },
      ]),
    )
    renderAt('/app')
    const checks = await screen.findAllByRole('button', { pressed: false })
    fireEvent.click(checks[0])

    await waitFor(() => {
      const done = JSON.parse(localStorage.getItem('buddie.tasks') ?? '[]').filter(
        (task: { done: boolean }) => task.done,
      ).length
      expect(done).toBe(1)
    })
  })

  it('creates a note and autosaves as you type', async () => {
    renderAt('/app/notes')
    fireEvent.click(await screen.findByLabelText('New note'))

    const title = await screen.findByRole('textbox', { name: 'Title' })
    title.textContent = 'Hello from test'
    fireEvent.input(title)

    await waitFor(() => {
      const notes = JSON.parse(localStorage.getItem('buddie.notes') ?? '[]')
      expect(notes.some((note: { title: string }) => note.title === 'Hello from test')).toBe(true)
    })
  })

  it('opens the rich editor and format panel', async () => {
    seedNote()
    renderAt('/app/notes')
    fireEvent.click(await screen.findByText('Ideas for Buddie'))

    fireEvent.click(await screen.findByRole('button', { name: 'Format' }))
    expect(await screen.findByRole('button', { name: 'Bold' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Insert table' }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: 'Checklist' }).length).toBeGreaterThan(0)
  })

  it('collapses and expands the desktop sidebar', async () => {
    renderAt('/app')
    fireEvent.click(await screen.findByLabelText('Collapse sidebar'))
    expect(await screen.findByLabelText('Expand sidebar')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Expand sidebar'))
    expect(await screen.findByLabelText('Collapse sidebar')).toBeTruthy()
  })

  it('toggles note preview and full screen', async () => {
    seedNote()
    renderAt('/app/notes')
    fireEvent.click(await screen.findByText('Ideas for Buddie'))

    fireEvent.click(await screen.findByLabelText('Hide note list'))
    expect(await screen.findByLabelText('Show note list')).toBeTruthy()

    fireEvent.click(screen.getByLabelText('Full screen'))
    expect(await screen.findByLabelText('Exit full screen')).toBeTruthy()
  })

  it('generates time-ordered UUID v7 ids', () => {
    const id = uid()
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    const timestamp = parseInt(id.replace(/-/g, '').slice(0, 12), 16)
    expect(Math.abs(timestamp - Date.now())).toBeLessThan(5000)
  })

  it('portals the mobile note editor to the body so no ancestor can capture it', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }))
    seedNote()
    renderAt('/app/notes')
    fireEvent.click(await screen.findByText('Ideas for Buddie'))

    const done = await screen.findByLabelText('Done editing')
    const editorRoot = done.closest('.animate-push') as HTMLElement
    expect(editorRoot.parentElement).toBe(document.body)
  })

  it('shows and dismisses a global toast', async () => {
    renderAt('/app')

    act(() => {
      toast({ title: 'Saved to inbox', description: 'Captured' })
    })

    expect(await screen.findByText('Saved to inbox')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Dismiss'))
    await waitFor(() => expect(screen.queryByText('Saved to inbox')).toBeNull())
  })

  it('asks before deleting a note', async () => {
    seedNote()
    renderAt('/app/notes')
    fireEvent.click(await screen.findByText('Ideas for Buddie'))
    fireEvent.click(await screen.findByLabelText('Note options'))
    fireEvent.click(await screen.findByText('Delete note'))

    expect(await screen.findByText('Delete note?')).toBeTruthy()
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByText('Delete'))

    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('buddie.notes') ?? '[]')).toHaveLength(0)
    })
  })

  it.each(['/app/tasks', '/app/inbox', '/app/notes', '/app/calendar', '/app/settings'])(
    'renders %s',
    async (path) => {
      renderAt(path)
      await waitFor(() => expect(screen.queryByText('Loading Buddie…')).toBeNull())
      expect(screen.getAllByText('Buddie').length).toBeGreaterThan(0)
    },
  )
})
