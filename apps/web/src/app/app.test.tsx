import { render, screen, waitFor, fireEvent, act, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AuthProvider } from '../lib/auth'
import { toast } from '../components/Toast'
import { uid } from '../lib/storage'
import { isoDate, toDateTimeLocal } from '../lib/data'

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
  // Existing tests exercise the app as a returning user; the first-run tour
  // is covered by its own tests below.
  localStorage.setItem('buddie.onboarded', 'true')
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

  it('pluralises the consistency total on the dashboard', async () => {
    seedNote()
    renderAt('/app')
    // The count and the noun are separate nodes, so match on the paragraph's text.
    const label = await screen.findByText(
      (_content, element) =>
        element?.tagName === 'P' && /1 action in the last 12 weeks/.test(element.textContent ?? ''),
    )
    expect(label.textContent).toContain('1 action in the last 12 weeks')
    expect(screen.queryByText(/1 actions/)).toBeNull()
  })

  it('uses the plural when the consistency total is more than one', async () => {
    const stamp = new Date().toISOString()
    localStorage.setItem(
      'buddie.notes',
      JSON.stringify([
        { id: 'n1', title: 'One', body: '<p>a</p>', updatedAt: stamp, pinned: false },
        { id: 'n2', title: 'Two', body: '<p>b</p>', updatedAt: stamp, pinned: false },
      ]),
    )
    renderAt('/app')
    const label = await screen.findByText(
      (_content, element) =>
        element?.tagName === 'P' && /2 actions in the last 12 weeks/.test(element.textContent ?? ''),
    )
    expect(label.textContent).toContain('2 actions in the last 12 weeks')
  })

  it('collapses a dashboard card and remembers it', async () => {
    localStorage.setItem(
      'buddie.tasks',
      JSON.stringify([{ id: 't1', title: 'Task one', done: false, project: 'Personal', priority: 'high' }]),
    )
    renderAt('/app')

    const header = await screen.findByRole('button', { name: /Priorities/i })
    expect(header.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(header)

    await waitFor(() => expect(header.getAttribute('aria-expanded')).toBe('false'))
    const panel = document.getElementById('dashboard-priorities')
    expect(panel?.className).toContain('hidden')
    expect(JSON.parse(localStorage.getItem('buddie.dashboard.collapsed') ?? '{}')).toMatchObject({
      priorities: true,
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

    // The row dissolves before it leaves storage.
    expect(document.querySelector('.vanish-away')).toBeTruthy()
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('buddie.notes') ?? '[]')).toHaveLength(0)
    })
  })

  it.each(['/app/tasks', '/app/inbox', '/app/notes', '/app/calendar', '/app/data', '/app/privacy', '/app/settings'])(
    'renders %s',
    async (path) => {
      renderAt(path)
      await waitFor(() => expect(screen.queryByText('Loading Buddie.')).toBeNull())
      expect(screen.getAllByText('Buddie').length).toBeGreaterThan(0)
    },
  )

  it('imports a text backlog from the Import & export page', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (url.includes('/api/auth/me')) return jsonResponse({ user })
      if (method === 'GET' && /\/api\/(notes|tasks|events|inbox|people)$/.test(url)) return jsonResponse({ items: [] })
      if (url.includes('/api/data/import') && method === 'POST') {
        return jsonResponse({
          ok: true,
          imported: { tasks: 2, notes: 0, events: 0, inbox: 0, people: 0 },
          skipped: { tasks: 1, notes: 0, events: 0, inbox: 0, people: 0 },
          importedTotal: 2,
          skippedTotal: 1,
        })
      }
      return jsonResponse({ ok: true })
    })
    vi.stubGlobal('fetch', fetchMock)

    renderAt('/app/data')
    await waitFor(() => expect(screen.queryByText('Loading Buddie.')).toBeNull())

    // Copy is tailored to Buddie, not generic bookmarks.
    expect(await screen.findByText(/one task per line/i)).toBeTruthy()
    expect(screen.getByText(/every task, note, event, inbox capture and person as json/i)).toBeTruthy()

    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File(['Buy milk\n- [x] Ship release\n'], 'backlog.txt', { type: 'text/plain' })
    fireEvent.change(input, { target: { files: [file] } })

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/data/import'))
      expect(call).toBeTruthy()
      const body = JSON.parse(String((call?.[1] as RequestInit | undefined)?.body ?? '{}'))
      expect(body.tasks).toEqual([
        { title: 'Buy milk', done: false },
        { title: 'Ship release', done: true },
      ])
    })

    expect(
      await screen.findByText('Imported 2 tasks. Skipped 1 task already in Buddie.'),
    ).toBeTruthy()
  })

  it('downloads an export from the Import & export page', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (url.includes('/api/auth/me')) return jsonResponse({ user })
      if (method === 'GET' && /\/api\/(notes|tasks|events|inbox|people)$/.test(url)) return jsonResponse({ items: [] })
      if (url.includes('/api/data/export')) {
        return jsonResponse({
          app: 'buddie',
          version: 1,
          counts: { tasks: 3, notes: 1, events: 0, inbox: 0, people: 0 },
          data: { tasks: [], notes: [], events: [], inbox: [], people: [] },
        })
      }
      return jsonResponse({ ok: true })
    })
    vi.stubGlobal('fetch', fetchMock)

    // jsdom has no object URLs; stub them so the download path can run.
    const createObjectURL = vi.fn(() => 'blob:buddie-export')
    const revokeObjectURL = vi.fn()
    const originalCreate = URL.createObjectURL
    const originalRevoke = URL.revokeObjectURL
    URL.createObjectURL = createObjectURL as unknown as typeof URL.createObjectURL
    URL.revokeObjectURL = revokeObjectURL as unknown as typeof URL.revokeObjectURL
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    try {
      renderAt('/app/data')
      await waitFor(() => expect(screen.queryByText('Loading Buddie.')).toBeNull())

      fireEvent.click(await screen.findByText('Download'))

      await waitFor(() => {
        expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/data/export'))).toBe(true)
      })
      await waitFor(() => expect(clickSpy).toHaveBeenCalled())

      const anchor = clickSpy.mock.contexts[0] as HTMLAnchorElement
      expect(anchor.download).toMatch(/^buddie-export-\d{4}-\d{2}-\d{2}\.json$/)
      expect(createObjectURL).toHaveBeenCalled()

      // The toast reports what actually went into the file.
      expect(await screen.findByText('Exported 3 tasks, 1 note.')).toBeTruthy()
    } finally {
      clickSpy.mockRestore()
      URL.createObjectURL = originalCreate
      URL.revokeObjectURL = originalRevoke
    }
  })

  it('explains how to enable notifications from Settings', async () => {
    renderAt('/app/settings')
    await waitFor(() => expect(screen.queryByText('Loading Buddie.')).toBeNull())

    fireEvent.click(await screen.findByLabelText('How to enable notifications'))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Getting notifications working')).toBeTruthy()
    expect(within(dialog).getByText('Supported browsers')).toBeTruthy()
  })

  it('labels all three theme options in Settings and switches theme', async () => {
    renderAt('/app/settings')
    await waitFor(() => expect(screen.queryByText('Loading Buddie.')).toBeNull())

    const group = within(await screen.findByRole('group', { name: 'Theme' }))
    // Every option is a visible label, so "System" is never a mystery icon.
    for (const label of ['Light', 'Dark', 'System']) {
      expect(group.getByText(label)).toBeTruthy()
    }

    fireEvent.click(group.getByText('Dark'))
    await waitFor(() => expect(document.documentElement.classList.contains('dark')).toBe(true))
    expect(group.getByText('Dark').closest('button')?.getAttribute('aria-pressed')).toBe('true')
    expect(group.getByText('System').closest('button')?.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(group.getByText('Light'))
    await waitFor(() => expect(document.documentElement.classList.contains('dark')).toBe(false))
  })

  it('opens Help & feedback from the top bar and sends a report', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (url.includes('/api/auth/me')) return jsonResponse({ user })
      if (method === 'GET' && /\/api\/(notes|tasks|events|inbox)$/.test(url)) return jsonResponse({ items: [] })
      if (url.includes('/api/feedback') && method === 'POST') {
        return jsonResponse({ ok: true, id: 'f1' })
      }
      return jsonResponse({ ok: true })
    })
    vi.stubGlobal('fetch', fetchMock)

    renderAt('/app')
    await waitFor(() => expect(screen.queryByText('Loading Buddie.')).toBeNull())

    fireEvent.click((await screen.findAllByLabelText('Help & feedback'))[0])

    const dialog = await screen.findByRole('dialog')
    // Three categories, defaulting to Bug.
    expect(within(dialog).getByText('Bug')).toBeTruthy()
    expect(within(dialog).getByText('Complaint')).toBeTruthy()
    expect(within(dialog).getByText('Question')).toBeTruthy()
    expect(within(dialog).getByText(/account and browser info are attached automatically/i)).toBeTruthy()

    const textarea = within(dialog).getByLabelText('Your message')
    const send = within(dialog).getByText('Send').closest('button') as HTMLButtonElement
    expect(send.disabled).toBe(true)

    fireEvent.change(textarea, { target: { value: 'The calendar chevron overlaps the date.' } })
    expect(send.disabled).toBe(false)

    fireEvent.click(within(dialog).getByText('Question'))
    fireEvent.click(send)

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/feedback'))
      expect(call).toBeTruthy()
      const body = JSON.parse(String((call?.[1] as RequestInit | undefined)?.body ?? '{}'))
      expect(body.kind).toBe('question')
      expect(body.message).toContain('calendar chevron')
      // Browser/context is attached automatically.
      expect(body.meta.browser).toBeTruthy()
      expect(body.meta.platform).toBeTruthy()
      expect(body.page).toBe('/app')
    })

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('shows the first-run tour to new users and remembers it was seen', async () => {
    localStorage.removeItem('buddie.onboarded')
    renderAt('/app')

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Getting started · 1 of/)).toBeTruthy()
    expect(within(dialog).getByText('My Day is your home base')).toBeTruthy()

    fireEvent.click(within(dialog).getByText('Next'))
    expect(await within(dialog).findByText('Capture first with AI Inbox')).toBeTruthy()

    fireEvent.click(within(dialog).getByText('Next'))
    expect(await within(dialog).findByText('Tasks keeps everything you need to do')).toBeTruthy()

    // Skipping closes it and records that the user has seen the tour.
    fireEvent.click(within(dialog).getByText('Skip tour'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(localStorage.getItem('buddie.onboarded')).toBe('true')
  })

  it('replays the tour from Settings → Getting started', async () => {
    renderAt('/app/settings')
    await waitFor(() => expect(screen.queryByText('Loading Buddie.')).toBeNull())

    fireEvent.click(await screen.findByText('Show tour'))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('My Day is your home base')).toBeTruthy()
  })

  it('opens the step-by-step install guide from the Install Buddie card', async () => {
    renderAt('/app/settings')
    await waitFor(() => expect(screen.queryByText('Loading Buddie.')).toBeNull())

    fireEvent.click(await screen.findByLabelText('How to install Buddie'))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Install Buddie as an app')).toBeTruthy()
    expect(within(dialog).getByText('Add Buddie to your home screen or desktop. It opens full-screen and works offline.')).toBeTruthy()

    // Device tabs, with the current one selected.
    const tabs = within(dialog).getAllByRole('tab')
    expect(tabs.map((tab) => tab.textContent)).toEqual(['iPhone & iPad', 'Android', 'Desktop'])

    fireEvent.click(within(dialog).getByRole('tab', { name: 'Android' }))
    expect(within(dialog).getByText(/three-dot menu/i)).toBeTruthy()
    expect(within(dialog).getByText(/Good to know/i)).toBeTruthy()
  })

  it('opens the guided tour from Settings and steps through the sections', async () => {
    renderAt('/app/settings')
    await waitFor(() => expect(screen.queryByText('Loading Buddie.')).toBeNull())

    fireEvent.click(await screen.findByText('Guided tour'))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Your daily briefing')).toBeTruthy()
    expect(within(dialog).getByText(/Guided tour · 1 of/)).toBeTruthy()

    fireEvent.click(within(dialog).getByText('Next'))
    expect(within(dialog).getByText('Priorities')).toBeTruthy()
    expect(within(dialog).getByText(/Guided tour · 2 of/)).toBeTruthy()

    fireEvent.click(within(dialog).getByText('Back'))
    expect(within(dialog).getByText('Your daily briefing')).toBeTruthy()

    fireEvent.click(within(dialog).getByText('Skip'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('clears a task reminder from the edit sheet', async () => {
    localStorage.setItem(
      'buddie.tasks',
      JSON.stringify([
        {
          id: 't1',
          title: 'Call Ada',
          done: false,
          project: 'Personal',
          priority: 'high',
          remindAt: '2030-01-01T09:00:00.000Z',
          remindedAt: null,
        },
      ]),
    )
    renderAt('/app/tasks')

    fireEvent.click(await screen.findByText('Call Ada'))
    fireEvent.click(await screen.findByLabelText('Clear reminder'))

    await waitFor(() => {
      const [task] = JSON.parse(localStorage.getItem('buddie.tasks') ?? '[]')
      expect(task.remindAt).toBeNull()
      expect(task.remindedAt).toBeNull()
    })
  })

  it('clears the reminder when a task is marked done', async () => {
    localStorage.setItem(
      'buddie.tasks',
      JSON.stringify([
        {
          id: 't1',
          title: 'Call Ada',
          done: false,
          project: 'Personal',
          priority: 'high',
          remindAt: '2030-01-01T09:00:00.000Z',
          remindedAt: null,
        },
      ]),
    )
    renderAt('/app/tasks')

    fireEvent.click(await screen.findByRole('button', { name: 'Mark as done' }))

    await waitFor(() => {
      const [task] = JSON.parse(localStorage.getItem('buddie.tasks') ?? '[]')
      expect(task.done).toBe(true)
      expect(task.remindAt).toBeNull()
      expect(task.remindedAt).toBeNull()
    })
  })

  it('lets an AI Inbox item be marked as done manually', async () => {
    localStorage.setItem(
      'buddie.inbox',
      JSON.stringify([
        { id: 'i1', text: 'Remember to call Ada', createdAt: new Date().toISOString(), status: 'review' },
      ]),
    )
    renderAt('/app/inbox')

    fireEvent.click(await screen.findByText('Remember to call Ada'))
    fireEvent.click(await screen.findByText('Mark as done'))

    await waitFor(() => {
      const [item] = JSON.parse(localStorage.getItem('buddie.inbox') ?? '[]')
      expect(item.status).toBe('processed')
    })
  })

  it('makes the desktop sidebar independently scrollable', async () => {
    renderAt('/app')
    const nav = await screen.findByRole('navigation', { name: 'Main navigation' })
    expect(nav.className).toContain('overflow-y-auto')
    expect(nav.className).toContain('overscroll-contain')
  })

  it('stacks Getting started buttons below the text on mobile and hides Send test', async () => {
    renderAt('/app/settings')
    await waitFor(() => expect(screen.queryByText('Loading Buddie.')).toBeNull())

    expect(screen.queryByText('Send test')).toBeNull()
    const buttonRow = (await screen.findByText('Show tour')).parentElement as HTMLElement
    expect(buttonRow.className).toContain('grid-cols-2')
    expect(buttonRow.className).toContain('sm:flex')
    const row = buttonRow.parentElement as HTMLElement
    expect(row.className).toContain('flex-col')
    expect(row.className).toContain('sm:flex-row')
    expect(within(buttonRow).getByText('Guided tour')).toBeTruthy()
  })

  it('validates task reminders and keeps the clear button out of the date label', async () => {
    localStorage.setItem(
      'buddie.tasks',
      JSON.stringify([
        {
          id: 't1',
          title: 'Call Ada',
          done: false,
          project: 'Personal',
          priority: 'high',
          remindAt: '2030-01-01T09:00:00.000Z',
          remindedAt: null,
        },
      ]),
    )
    renderAt('/app/tasks')
    fireEvent.click(await screen.findByText('Call Ada'))

    const input = (await screen.findByLabelText('Remind me')) as HTMLInputElement
    // Wrapping the clear button in a <label> made iOS reopen the date picker.
    expect(input.closest('label')).toBeNull()
    expect(input.getAttribute('min')).toBeTruthy()

    fireEvent.change(input, {
      target: { value: toDateTimeLocal(new Date(Date.now() + 60_000).toISOString()) },
    })
    expect(await screen.findByText('Pick a time at least 10 minutes from now.')).toBeTruthy()
    const [unchanged] = JSON.parse(localStorage.getItem('buddie.tasks') ?? '[]')
    expect(unchanged.remindAt).toBe('2030-01-01T09:00:00.000Z')

    fireEvent.click(screen.getByLabelText('Clear reminder'))
    await waitFor(() => {
      const [task] = JSON.parse(localStorage.getItem('buddie.tasks') ?? '[]')
      expect(task.remindAt).toBeNull()
      expect(task.remindedAt).toBeNull()
    })
  })

  it('validates event reminders and guards the 10 min before shortcut', async () => {
    const soon = new Date(Date.now() + 5 * 60 * 1000)
    const date = isoDate(soon)
    const pad = (n: number) => String(n).padStart(2, '0')
    const time = `${pad(soon.getHours())}:${pad(soon.getMinutes())}`
    localStorage.setItem(
      'buddie.events',
      JSON.stringify([
        {
          id: 'e1',
          title: 'Quick sync',
          date,
          time,
          duration: '',
          location: null,
          note: null,
          link: null,
          remindAt: null,
          remindedAt: null,
        },
      ]),
    )
    renderAt('/app/calendar')
    fireEvent.click(await screen.findByText('Quick sync'))

    const input = (await screen.findByLabelText('Remind me')) as HTMLInputElement
    expect(input.closest('label')).toBeNull()
    fireEvent.click(screen.getByText('10 min before'))
    expect(await screen.findByText('The event is too soon for a 10-minute reminder.')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('buddie.events') ?? '[]')[0].remindAt).toBeNull()

    fireEvent.change(input, {
      target: { value: toDateTimeLocal(new Date(Date.now() + 60_000).toISOString()) },
    })
    expect(screen.getByText('Pick a time at least 10 minutes from now.')).toBeTruthy()
  })

  it('uses a mobile spotlight halo in the guided tour', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 })
    // jsdom gives every element a 0x0 rect; give the tour target real bounds.
    const rectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const box = this.hasAttribute('data-tour')
        ? { top: 120, left: 20, width: 350, height: 80 }
        : { top: 0, left: 0, width: 0, height: 0 }
      return {
        ...box,
        right: box.left + box.width,
        bottom: box.top + box.height,
        x: box.left,
        y: box.top,
        toJSON: () => box,
      } as DOMRect
    })
    try {
      renderAt('/app/settings')
      await waitFor(() => expect(screen.queryByText('Loading Buddie.')).toBeNull())

      fireEvent.click(await screen.findByText('Guided tour'))
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText('Your daily briefing')).toBeTruthy()
      const halo = await waitFor(() => {
        const found = document.querySelector('.tour-halo') as HTMLElement | null
        expect(found).toBeTruthy()
        return found as HTMLElement
      })
      expect(halo.style.borderRadius).toBe('18px')
      expect(document.querySelector('[style*="rgba(0, 0, 0, 0.66)"]')).toBeTruthy()
    } finally {
      rectSpy.mockRestore()
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 })
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 768 })
    }
  })

  it('shows activity history and generates a weekly AI report on Insights', async () => {
    const today = isoDate(new Date())
    const insights = {
      daily: [{ date: today, count: 2 }],
      activity: [
        {
          id: 'a1',
          kind: 'task_completed',
          entityId: 't1',
          title: 'Ship the release',
          createdAt: `${today}T10:00:00.000Z`,
        },
      ],
      weekCounts: { task_completed: 2, note_created: 1 },
      report: null,
      weekStart: today,
    }
    const report = {
      weekStart: today,
      headline: 'A steady week',
      summary: 'You finished two tasks and captured a note.',
      wins: ['Shipped the release'],
      recommendations: ['Pick one focus for tomorrow'],
      focus: 'Finish the draft',
      model: '@cf/mistralai/mistral-small-3.1-24b-instruct',
      createdAt: `${today}T11:00:00.000Z`,
    }
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/api/auth/me')) return jsonResponse({ user })
      if (url.includes('/api/ai/insights')) return jsonResponse(insights)
      if (url.includes('/api/ai/report') && init?.method === 'POST') {
        return jsonResponse({ report })
      }
      if (init?.method === 'GET' && /\/api\/(notes|tasks|events|inbox)$/.test(url)) return jsonResponse({ items: [] })
      return jsonResponse({ ok: true })
    })
    vi.stubGlobal('fetch', fetchMock)

    renderAt('/app/insights')
    expect(await screen.findByText('Activity history')).toBeTruthy()
    expect(await screen.findByText('Ship the release')).toBeTruthy()
    expect(screen.getByTestId('insights-heatmap')).toBeTruthy()
    expect(screen.getByText('Tasks done')).toBeTruthy()
    expect(screen.getByText('Generate report')).toBeTruthy()
    expect(screen.queryByText(/Weekly AI reports and recommendations can be added next/)).toBeNull()

    fireEvent.click(screen.getByText('Generate report'))
    expect(await screen.findByText('A steady week')).toBeTruthy()
    expect(screen.getByText('Shipped the release')).toBeTruthy()
    expect(screen.getByText('Pick one focus for tomorrow')).toBeTruthy()
    expect(screen.getByText('Finish the draft')).toBeTruthy()

    const call = fetchMock.mock.calls.find(([url, opts]) =>
      String(url).includes('/api/ai/report') && (opts as RequestInit | undefined)?.method === 'POST',
    )
    expect(call).toBeTruthy()
    const body = JSON.parse(String((call?.[1] as RequestInit | undefined)?.body ?? '{}'))
    expect(body.name).toBe('Dev User')
    expect(body.week).toBe(today)
  })
})

describe('pomodoro and vanish animations', () => {
  it('opens a basic animated Pomodoro timer from the Tasks header', async () => {
    renderAt('/app/tasks')

    const toggle = await screen.findByLabelText('Pomodoro timer')
    expect(toggle.textContent).toContain('25:00')
    fireEvent.click(toggle)

    expect(screen.getByText('Pomodoro')).toBeTruthy()
    expect(screen.getByText('Focus for 25 minutes, then take a breather. The timer keeps running while you move around the app.')).toBeTruthy()

    fireEvent.click(screen.getByText('Short break'))
    expect(screen.getAllByText('05:00').length).toBeGreaterThan(0)

    fireEvent.click(screen.getByText('Start'))
    expect(screen.getByText('Pause')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('buddie.pomodoro') ?? '{}').running).toBe(true)

    fireEvent.click(screen.getByText('Pause'))
    expect(screen.queryByText('Pause')).toBeNull()
    expect(screen.getByRole('button', { name: /Reset timer/i })).toBeTruthy()

    fireEvent.click(screen.getByLabelText('Reset timer'))
    expect(screen.getByText('Start')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('buddie.pomodoro') ?? '{}').running).toBe(false)
  })

  it('vanishes a deleted task before removing it', async () => {
    localStorage.setItem(
      'buddie.tasks',
      JSON.stringify([
        { id: 't1', title: 'Vanish task', done: false, project: 'Personal', priority: 'medium' },
      ]),
    )
    renderAt('/app/tasks')

    fireEvent.click(await screen.findByLabelText('Delete Vanish task'))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByText('Delete'))

    expect(document.querySelector('.vanish-away')).toBeTruthy()
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('buddie.tasks') ?? '[]')).toHaveLength(0)
    })
  })
})
