import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import Icon, { type IconName } from '../components/Icon'
import BrandMark from '../components/BrandMark'
import Sheet from '../components/Sheet'
import PullToRefresh from './PullToRefresh'
import { Avatar, PageErrorBoundary } from './ui'
import { useAuth } from '../lib/auth'
import { useLocalStorage } from '../lib/storage'

type NavItem = {
  to: string
  label: string
  short: string
  icon: IconName
  end?: boolean
}

const primary: NavItem[] = [
  { to: '/app', label: 'My Day', short: 'Today', icon: 'sun', end: true },
  { to: '/app/tasks', label: 'Tasks', short: 'Tasks', icon: 'check' },
  { to: '/app/inbox', label: 'AI Inbox', short: 'Inbox', icon: 'inbox' },
  { to: '/app/notes', label: 'Notes', short: 'Notes', icon: 'note' },
]

const secondary: NavItem[] = [
  { to: '/app/calendar', label: 'Calendar', short: 'Calendar', icon: 'calendar' },
  { to: '/app/people', label: 'People', short: 'People', icon: 'users' },
  { to: '/app/insights', label: 'Insights', short: 'Insights', icon: 'chart' },
  { to: '/app/settings', label: 'Settings', short: 'Settings', icon: 'settings' },
]

function MobileTab({ item }: { item: NavItem }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        `flex select-none flex-col items-center gap-1 pb-2 pt-1.5 text-[10px] font-medium transition-colors ${
          isActive ? 'text-ember' : 'text-muted'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={`grid h-7 w-12 max-w-full place-items-center rounded-full transition-colors ${
              isActive ? 'bg-ember-soft' : ''
            }`}
          >
            <Icon name={item.icon} className="size-4.75" />
          </span>
          {item.short}
        </>
      )}
    </NavLink>
  )
}

export default function AppLayout() {
  const [moreOpen, setMoreOpen] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [sidebarCollapsed, setSidebarCollapsed] = useLocalStorage<boolean>('buddie.sidebar.collapsed', false)
  const { user, logout, refresh } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  async function handleRefresh() {
    await Promise.allSettled([refresh(), new Promise((resolve) => setTimeout(resolve, 450))])
    // Remount the page so its hooks re-read the server and local caches.
    setRefreshKey((key) => key + 1)
  }

  const onSecondary = secondary.some((item) => location.pathname.startsWith(item.to))

  async function handleSignOut() {
    await logout()
    setMoreOpen(false)
    navigate('/login')
  }

  return (
    <div className="min-h-dvh bg-paper">
      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 border-b border-line/70 bg-paper/85 px-4 pb-2.5 pt-[max(env(safe-area-inset-top),12px)] backdrop-blur-md lg:hidden">
        <div className="flex items-center justify-between">
          <Link to="/app" className="flex items-center gap-2">
            <BrandMark size={28} />
            <span className="text-[15px] font-semibold tracking-tight">Buddie</span>
          </Link>
          <Link to="/app/settings" aria-label="Your profile" className="active:scale-95">
            <Avatar name={user?.name ?? null} src={user?.avatarUrl} size={30} />
          </Link>
        </div>
      </header>

      {/* Desktop sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-line bg-white/60 py-5 transition-[width,padding] duration-300 lg:flex ${
          sidebarCollapsed ? 'w-[76px] px-3' : 'w-[248px] px-4'
        }`}
      >
        <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between px-2'}`}>
          <Link to="/app" className="flex items-center gap-2.5">
            <BrandMark size={32} />
            {!sidebarCollapsed && <span className="text-[17px] font-semibold tracking-tight">Buddie</span>}
          </Link>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-cream hover:text-ink"
            >
              <Icon name="chevron" className="size-4 rotate-180" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            aria-label="Expand sidebar"
            className="mx-auto mt-3 grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-cream hover:text-ink"
          >
            <Icon name="chevron" className="size-4" />
          </button>
        )}

        <Link
          to="/app/inbox"
          title={sidebarCollapsed ? 'Capture' : undefined}
          className={`mt-6 flex items-center justify-center gap-2 rounded-full bg-ember text-[13px] font-semibold text-paper transition-colors hover:bg-ember-deep ${
            sidebarCollapsed ? 'mx-auto size-10' : 'px-4 py-2.5'
          }`}
        >
          <Icon name="plus" className="size-4" />
          {!sidebarCollapsed && 'Capture'}
        </Link>

        <nav className="mt-6 flex flex-col gap-0.5">
          {[...primary, ...secondary].map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={sidebarCollapsed ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl text-[13.5px] font-medium transition-colors ${
                  sidebarCollapsed ? 'justify-center px-0 py-2.5' : 'px-3 py-2'
                } ${isActive ? 'bg-ink text-paper' : 'text-ink/70 hover:bg-cream hover:text-ink'}`
              }
            >
              <Icon name={item.icon} className="size-4.5 shrink-0" />
              {!sidebarCollapsed && item.label}
            </NavLink>
          ))}
        </nav>

        <div
          className={`mt-auto ${
            sidebarCollapsed ? 'flex flex-col items-center gap-2' : 'rounded-xl border border-line bg-paper p-2.5'
          }`}
        >
          {sidebarCollapsed ? (
            <>
              <Link to="/app/settings" aria-label="Your profile" className="active:scale-95">
                <Avatar name={user?.name ?? null} src={user?.avatarUrl} size={32} />
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-cream hover:text-ink"
                aria-label="Sign out"
              >
                <Icon name="logout" className="size-4" />
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2.5">
              <Avatar name={user?.name ?? null} src={user?.avatarUrl} size={32} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold">{user?.name ?? 'You'}</p>
                <p className="truncate text-[11px] text-muted">{user?.email}</p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="grid size-7 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-cream hover:text-ink"
                aria-label="Sign out"
              >
                <Icon name="logout" className="size-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      <main className={`transition-[padding] duration-300 ${sidebarCollapsed ? 'lg:pl-[76px]' : 'lg:pl-[248px]'}`}>
        <div className="mx-auto w-full max-w-4xl px-4 pb-28 pt-5 md:px-8 md:pt-8 lg:pb-16">
          <PullToRefresh onRefresh={handleRefresh}>
            <div key={`${location.pathname}-${refreshKey}`} className="animate-page">
              <PageErrorBoundary>
                <Outlet />
              </PageErrorBoundary>
            </div>
          </PullToRefresh>
        </div>
      </main>

      {/* Mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-paper/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
        <div className="grid grid-cols-5">
          {primary.map((item) => (
            <MobileTab key={item.to} item={item} />
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`flex select-none flex-col items-center gap-1 pb-2 pt-1.5 text-[10px] font-medium transition-colors ${
              onSecondary || moreOpen ? 'text-ember' : 'text-muted'
            }`}
          >
            <span className={`grid h-7 w-12 place-items-center rounded-full ${onSecondary ? 'bg-ember-soft' : ''}`}>
              <Icon name="more" className="size-4.75" />
            </span>
            More
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More" description="Everything else, one tap away.">
        <div className="grid grid-cols-2 gap-2.5">
          {secondary.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMoreOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-2xl border p-3.5 text-[13.5px] font-medium transition-colors active:scale-[0.98] ${
                  isActive ? 'border-ember/30 bg-ember-soft text-ember-deep' : 'border-line bg-white text-ink'
                }`
              }
            >
              <span className="grid size-8 place-items-center rounded-xl bg-paper">
                <Icon name={item.icon} className="size-4" />
              </span>
              {item.label}
            </NavLink>
          ))}
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-line bg-white px-4 py-3.5 text-[13.5px] font-medium text-muted transition-colors active:scale-[0.99] hover:text-ink"
        >
          <Icon name="logout" className="size-4" />
          Sign out
        </button>

        <p className="mt-5 text-center text-[11px] text-muted/70">Buddie · Your personal operating system</p>
      </Sheet>
    </div>
  )
}
