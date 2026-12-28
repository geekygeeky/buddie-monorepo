import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Icon from '../../components/Icon'
import Sheet from '../../components/Sheet'
import InstallGuideSheet from '../../components/InstallGuideSheet'
import { useAuth } from '../../lib/auth'
import { openOnboarding } from '../../lib/onboarding'
import { openGuidedTour } from '../../lib/guided-tour'
import { useOnline } from '../../lib/online'
import { readOfflineEnabled, writeOfflineEnabled } from '../../lib/offline'
import { applyTheme, readTheme, type Theme } from '../../lib/theme'
import {
  disablePush,
  enablePush,
  pushDiagnostics,
  readPushState,
  sendTestPush,
  type PushState,
} from '../../lib/push'
import { pushGuidance } from '../../lib/push-guidance'
import { Avatar, Chip, PageHeader } from '../ui'
import { api } from '../../lib/api'

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const pushLabels: Record<PushState, string> = {
  checking: 'Checking.',
  unsupported: 'Unavailable here',
  subscribed: 'On',
  unsubscribed: 'Off',
  denied: 'Blocked',
}

export default function Settings() {
  const { user, logout } = useAuth()
  const online = useOnline()
  const navigate = useNavigate()

  const [pushState, setPushState] = useState<PushState>('checking')
  const [pushBusy, setPushBusy] = useState(false)
  const [pushMessage, setPushMessage] = useState<string | null>(null)
  const [pushInfoOpen, setPushInfoOpen] = useState(false)
  // Computed while the sheet is open so the steps reflect the browser's
  // current permission and device. Cheap enough to derive per render.
  const pushInfo = pushInfoOpen ? pushGuidance(pushDiagnostics()) : null
  const [offlineEnabled, setOfflineEnabled] = useState<boolean>(() => readOfflineEnabled())
  const [theme, setTheme] = useState<Theme>(() => readTheme())
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const [credits, setCredits] = useState<{
    balance: number
    plan: string
    planName: string
    period: string
    allowanceLimit: number
    allowanceUsed: number
    allowanceRemaining: number
    usedToday: number
  } | null>(null)
  const [creditsError, setCreditsError] = useState<string | null>(null)
  const [creditsTick, setCreditsTick] = useState(0)

  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(() => window.matchMedia('(display-mode: standalone)').matches)
  const [installGuideOpen, setInstallGuideOpen] = useState(false)

  useEffect(() => {
    readPushState()
      .then(setPushState)
      .catch(() => setPushState('unsupported'))
  }, [])

  useEffect(() => {
    let cancelled = false
    setCreditsError(null)
    api<{
      balance: number
      plan: string
      planName: string
      period: string
      allowanceLimit: number
      allowanceUsed: number
      allowanceRemaining: number
      usedToday: number
    }>('/api/ai/credits')
      .then((state) => {
        if (!cancelled) setCredits(state)
      })
      .catch((err) => {
        if (!cancelled) setCreditsError(err instanceof Error ? err.message : 'Could not load credits.')
      })
    return () => {
      cancelled = true
    }
  }, [creditsTick])

  useEffect(() => {
    function onPrompt(event: Event) {
      event.preventDefault()
      setInstallEvent(event as BeforeInstallPromptEvent)
    }
    function onInstalled() {
      setInstalled(true)
      setInstallEvent(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  async function handleEnablePush() {
    setPushBusy(true)
    setPushMessage(null)
    try {
      const state = await enablePush()
      setPushState(state)
      setPushMessage(
        state === 'subscribed'
          ? 'Push notifications are on.'
          : state === 'denied'
            ? 'Notifications are blocked. Allow them in your browser settings.'
            : 'Permission was not granted.',
      )
    } catch (error) {
      setPushMessage(error instanceof Error ? error.message : 'Could not enable push.')
    } finally {
      setPushBusy(false)
    }
  }

  async function handleDisablePush() {
    setPushBusy(true)
    setPushMessage(null)
    try {
      setPushState(await disablePush())
      setPushMessage('Push notifications are off.')
    } catch (error) {
      setPushMessage(error instanceof Error ? error.message : 'Could not turn push off.')
    } finally {
      setPushBusy(false)
    }
  }

  async function handleTestPush() {
    setPushBusy(true)
    setPushMessage(null)
    try {
      const result = await sendTestPush()
      setPushMessage(
        result.sent > 0
          ? `Test sent to ${result.sent} device${result.sent === 1 ? '' : 's'}.`
          : 'No push subscription found on the server.',
      )
    } catch (error) {
      setPushMessage(error instanceof Error ? error.message : 'Could not send the test.')
    } finally {
      setPushBusy(false)
    }
  }

  async function handleInstall() {
    if (!installEvent) return
    await installEvent.prompt()
    const choice = await installEvent.userChoice
    if (choice.outcome === 'accepted') setInstalled(true)
    setInstallEvent(null)
  }

  async function handleSignOut() {
    await logout()
    navigate('/login')
  }

  function setThemeMode(next: Theme) {
    setTheme(next)
    applyTheme(next)
  }

  async function handleOfflineToggle() {
    const next = !offlineEnabled
    setOfflineEnabled(next)
    writeOfflineEnabled(next)

    // Best-effort apply now: unregister/register service worker based on preference.
    if (!('serviceWorker' in navigator)) return
    if (!next) {
      const regs = await navigator.serviceWorker.getRegistrations()
      await Promise.all(regs.map((r) => r.unregister()))
      // Reload to detach the controlled page from the SW.
      window.location.reload()
      return
    }
    // Re-register by reloading; main.tsx registers the SW on load when enabled.
    window.location.reload()
  }

  return (
    <div>
      <PageHeader title="Settings" subtitle="Your account, app and notifications." />

      <div className="flex items-center gap-3.5 rounded-2xl border border-line bg-white p-4">
        <Avatar name={user?.name ?? null} src={user?.avatarUrl} size={46} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">{user?.name ?? 'You'}</p>
          <p className="truncate text-[12.5px] text-muted">{user?.email}</p>
        </div>
        <Chip tone="green">Signed in</Chip>
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-white">
        <div className="flex items-center justify-between border-b border-line/70 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-cream text-ink">
              <Icon name="bell" className="size-4" />
            </span>
            <p className="text-[13.5px] font-semibold">Notifications</p>
            <button
              type="button"
              onClick={() => setPushInfoOpen(true)}
              aria-label="How to enable notifications"
              title="How to enable notifications"
              className="grid size-6 place-items-center rounded-full text-muted transition-colors hover:bg-paper hover:text-ink active:scale-95"
            >
              <Icon name="info" className="size-4" />
            </button>
          </div>
          <Chip tone={pushState === 'subscribed' ? 'green' : pushState === 'denied' ? 'ember' : 'muted'}>
            {pushLabels[pushState]}
          </Chip>
        </div>

        <div className="px-4 py-3.5">
          <p className="text-[12.5px] leading-relaxed text-muted">
            Get reminders for tasks, follow-ups and meetings, even when Buddie isn't open.
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            {pushState !== 'subscribed' && pushState !== 'unsupported' && pushState !== 'denied' && (
              <button
                type="button"
                onClick={handleEnablePush}
                disabled={pushBusy}
                className="rounded-full bg-ink px-4 py-2 text-[12.5px] font-semibold text-paper active:scale-95 disabled:opacity-50"
              >
                {pushBusy ? 'Working.' : 'Enable notifications'}
              </button>
            )}
            {pushState === 'subscribed' && (
              <>
                {/* Send test hidden for now while we finish push diagnostics.
                <button
                  type="button"
                  onClick={handleTestPush}
                  disabled={pushBusy}
                  className="rounded-full bg-ink px-4 py-2 text-[12.5px] font-semibold text-paper active:scale-95 disabled:opacity-50"
                >
                  Send test
                </button>
                */}
                <button
                  type="button"
                  onClick={handleDisablePush}
                  disabled={pushBusy}
                  className="rounded-full border border-line px-4 py-2 text-[12.5px] font-medium text-muted active:scale-95 disabled:opacity-50"
                >
                  Turn off
                </button>
              </>
            )}
            {(pushState === 'unsupported' || pushState === 'denied') && (
              <button
                type="button"
                onClick={() => setPushInfoOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3.5 py-2 text-[12px] font-medium text-ink active:scale-95"
              >
                <Icon name="info" className="size-3.5" />
                How to turn notifications on
              </button>
            )}
          </div>

          {(pushState === 'unsupported' || pushState === 'denied') && (
            <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted/80">
              {pushState === 'denied'
                ? 'Notifications are blocked for this site. Here is how to allow them again.'
                : 'Push usually works once the app is open in a supported browser. Here’s what to check.'}
            </p>
          )}

          {pushMessage && <p className="mt-2.5 text-[12px] text-ink/70">{pushMessage}</p>}
        </div>
      </div>

      <Sheet
        open={pushInfoOpen}
        onClose={() => setPushInfoOpen(false)}
        title="Getting notifications working"
        description={pushInfo?.headline}
      >
        {pushInfo && (
          <>
            <ol className="space-y-2.5">
              {pushInfo.steps.map((step, index) => (
                <li key={step} className="flex gap-2.5">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-cream text-[11px] font-semibold text-ink">
                    {index + 1}
                  </span>
                  <span className="text-[12.5px] leading-relaxed text-ink/80">{step}</span>
                </li>
              ))}
            </ol>
            <div className="mt-4 rounded-xl border border-line bg-paper px-3.5 py-3">
              <p className="text-[10.5px] font-semibold uppercase tracking-widest text-muted">Supported browsers</p>
              <p className="mt-1 text-[12px] leading-relaxed text-ink/75">{pushInfo.browsers}</p>
            </div>
            <button
              type="button"
              onClick={() => setPushInfoOpen(false)}
              className="mt-4 w-full rounded-full bg-ink px-4 py-3 text-[13px] font-semibold text-paper active:scale-[0.99]"
            >
              Got it
            </button>
          </>
        )}
      </Sheet>

      <div className="mt-4 rounded-2xl border border-line bg-white" data-tour="settings-install">
        <div className="flex items-center justify-between border-b border-line/70 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-cream text-ink">
              <Icon name="download" className="size-4" />
            </span>
            <p className="text-[13.5px] font-semibold">Install Buddie</p>
          </div>
          <div className="flex items-center gap-1.5">
            {installed && <Chip tone="green">Installed</Chip>}
            <button
              type="button"
              onClick={() => setInstallGuideOpen(true)}
              aria-label="How to install Buddie"
              title="How to install Buddie"
              className="grid size-6 place-items-center rounded-full text-muted transition-colors hover:bg-paper hover:text-ink active:scale-95"
            >
              <Icon name="info" className="size-4" />
            </button>
          </div>
        </div>
        <div className="px-4 py-3.5">
          {installed ? (
            <p className="text-[12.5px] text-muted">You're running the installed app. It works offline too.</p>
          ) : (
            <>
              <p className="text-[12.5px] leading-relaxed text-muted">
                Add Buddie to your home screen or desktop for a native-feeling, full-screen experience.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {installEvent ? (
                  <button
                    type="button"
                    onClick={handleInstall}
                    className="rounded-full bg-ink px-4 py-2 text-[12.5px] font-semibold text-paper active:scale-95"
                  >
                    Install app
                  </button>
                ) : (
                  <p className="text-[11.5px] leading-relaxed text-muted/70">
                    Use your browser menu: "Install app" on desktop, "Add to Home Screen" on mobile.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setInstallGuideOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3.5 py-2 text-[12px] font-medium text-ink active:scale-95"
                >
                  <Icon name="info" className="size-3.5" />
                  Step-by-step guide
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <InstallGuideSheet
        open={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
        installed={installed}
      />

      <div className="mt-4 rounded-2xl border border-line bg-white">
        <div className="flex items-center justify-between border-b border-line/70 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-cream text-ink">
              <Icon name="spark" className="size-4" />
            </span>
            <p className="text-[13.5px] font-semibold">Offline mode</p>
          </div>
          <Chip tone={offlineEnabled ? 'green' : 'muted'}>{offlineEnabled ? 'On' : 'Off'}</Chip>
        </div>
        <div className="px-4 py-3.5">
          <p className="text-[12.5px] leading-relaxed text-muted">
            Keep the app and your cached notes/tasks available without internet. Changes you make offline will sync when you're back online.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleOfflineToggle}
              className={`rounded-full px-4 py-2 text-[12.5px] font-semibold active:scale-95 ${
                offlineEnabled ? 'border border-line text-muted' : 'bg-ink text-paper'
              }`}
            >
              {offlineEnabled ? 'Turn off' : 'Enable offline mode'}
            </button>
            {!online && <span className="text-[11.5px] text-muted/70">You're currently offline.</span>}
          </div>
          <p className="mt-2 text-[11px] text-muted/70">
            Turning this off removes the offline app cache (you'll need internet to open Buddie).
          </p>
        </div>
      </div>
      <div className="mt-4 rounded-2xl border border-line bg-white">
        <div className="flex items-center justify-between border-b border-line/70 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-cream text-ink">
              <Icon name="inbox" className="size-4" />
            </span>
            <p className="text-[13.5px] font-semibold">Quick capture</p>
          </div>
          <Chip>Inbox</Chip>
        </div>
        <div className="space-y-2.5 px-4 py-3.5">
          <p className="text-[12.5px] leading-relaxed text-muted">
            Capture from anywhere. Share to Buddie from your phone&apos;s share sheet (after installing the PWA), use voice capture in Inbox, or use a quick link.
          </p>
          <div className="rounded-xl border border-line bg-paper px-3 py-2">
            <p className="text-[10.5px] font-semibold uppercase tracking-widest text-muted">Quick capture link</p>
            <p className="mt-1 break-all text-[12px] text-ink/80">{window.location.origin}/app/inbox?capture=1</p>
          </div>
          <p className="text-[11px] leading-relaxed text-muted/70">
            Tip: on iPhone, create a Siri Shortcut that opens this link for hands-free capture. On desktop, bookmark it or share text/links to the installed PWA.
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-white">
        <div className="flex items-center justify-between border-b border-line/70 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-ember-soft text-ember-deep">
              <Icon name="spark" className="size-4" />
            </span>
            <p className="text-[13.5px] font-semibold">AI credits</p>
          </div>
          <Link to="/app/credits" className="text-[12px] font-medium text-muted hover:text-ink">
            View usage
          </Link>
        </div>
        <div className="px-4 py-3.5">
          {credits ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                    Today&apos;s allowance
                  </p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">
                    {credits.allowanceRemaining}
                    <span className="text-base font-normal text-muted"> / {credits.allowanceLimit}</span>
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                    Purchased
                  </p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{credits.balance}</p>
                </div>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-cream">
                <div
                  className="h-full rounded-full bg-ember"
                  style={{
                    width: `${Math.min(100, (credits.allowanceUsed / Math.max(1, credits.allowanceLimit)) * 100)}%`,
                  }}
                />
              </div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                {credits.allowanceUsed} of {credits.allowanceLimit} used today · {credits.planName ?? credits.plan}{' '}
                plan. After the daily allowance, AI calls come out of your purchased credits. Resets at 00:00 UTC.
              </p>
            </>
          ) : creditsError ? (
            <div>
              <p className="text-[12.5px] text-ember-deep">{creditsError}</p>
              <button
                type="button"
                onClick={() => setCreditsTick((n) => n + 1)}
                className="mt-2 rounded-full border border-line bg-paper px-3 py-1.5 text-[11.5px] font-medium text-ink"
              >
                Try again
              </button>
            </div>
          ) : (
            <p className="text-[12.5px] text-muted">Loading credits…</p>
          )}
          <Link
            to="/app/billing"
            className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-2 text-[12px] font-semibold text-paper active:scale-95"
          >
            <Icon name="spark" className="size-3.5" /> Get more credits
          </Link>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-white">
        <div className="flex items-center justify-between border-b border-line/70 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-cream text-ink">
              <Icon name="transfer" className="size-4" />
            </span>
            <p className="text-[13.5px] font-semibold">Your data</p>
          </div>
          <Link to="/app/data" className="text-[12px] font-medium text-muted hover:text-ink">
            Open
          </Link>
        </div>
        <div className="px-4 py-3.5">
          <p className="text-[12.5px] leading-relaxed text-muted">
            Take everything out as JSON, bring a backlog in, or read what Buddie stores.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              to="/app/data"
              className="rounded-full bg-ink px-4 py-2 text-[12.5px] font-semibold text-paper active:scale-95"
            >
              Import &amp; export
            </Link>
            <Link
              to="/app/privacy"
              className="rounded-full border border-line px-4 py-2 text-[12.5px] font-medium text-muted active:scale-95"
            >
              Privacy
            </Link>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-white px-4 py-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-cream text-ink">
              <Icon name="help" className="size-4" />
            </span>
            <div>
              <p className="text-[13.5px] font-semibold">Getting started</p>
              <p className="text-[11.5px] text-muted">Replay the short tour, or take the guided tour of each section.</p>
            </div>
          </div>
          {/* On mobile the buttons sit below the text; on desktop they sit beside it. */}
          <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-1.5">
            <button
              type="button"
              onClick={() => openOnboarding()}
              className="rounded-full border border-line bg-paper px-3.5 py-2 text-[12px] font-medium text-ink active:scale-95"
            >
              Show tour
            </button>
            <button
              type="button"
              onClick={() => openGuidedTour()}
              className="rounded-full bg-ink px-3.5 py-2 text-[12px] font-semibold text-paper active:scale-95"
            >
              Guided tour
            </button>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-white px-4 py-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-cream text-ink">
              <Icon name="sun" className="size-4" />
            </span>
            <div>
              <p className="text-[13.5px] font-semibold">Appearance</p>
              <p className="text-[11.5px] text-muted">Pick a theme, or let Buddie match your device.</p>
            </div>
          </div>
          <div
            role="group"
            aria-label="Theme"
            className="flex w-full items-center gap-1 rounded-2xl border border-line bg-cream p-1 sm:w-auto"
          >
            {([
              ['light', 'sun', 'Light', 'Always use the light theme'],
              ['dark', 'moon', 'Dark', 'Always use the dark theme'],
              ['system', 'monitor', 'System', 'Match your device’s light or dark setting'],
            ] as const).map(([value, icon, label, hint]) => {
              const active = theme === value
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setThemeMode(value)}
                  aria-pressed={active}
                  title={hint}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[12.5px] font-medium transition-colors sm:flex-initial ${
                    active
                      ? 'bg-paper text-ink shadow-sm'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <Icon name={icon} className="size-4 shrink-0" />
                  <span>{label}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setConfirmSignOut(true)}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl border border-line bg-white px-4 py-3.5 text-[13.5px] font-medium text-muted transition-colors hover:text-ember active:scale-[0.99]"
      >
        <Icon name="logout" className="size-4" />
        Sign out
      </button>

      <Sheet open={confirmSignOut} onClose={() => setConfirmSignOut(false)} title="Sign out?" description="You'll need to sign in again on this device.">
        <div className="rounded-xl border border-line bg-white px-4 py-3">
          <p className="text-[13.5px] font-semibold">{user?.name ?? 'Signed in account'}</p>
          <p className="mt-0.5 text-[12px] text-muted">{user?.email ?? 'Your Buddie account'}</p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setConfirmSignOut(false)} className="rounded-full border border-line bg-white px-4 py-3 text-[13.5px] font-medium">Cancel</button>
          <button type="button" onClick={() => { setConfirmSignOut(false); void handleSignOut(); }} className="rounded-full bg-ink px-4 py-3 text-[13.5px] font-semibold text-paper">Sign out</button>
        </div>
      </Sheet>

      <p className="mt-6 text-center text-[11px] text-muted/60">
        Buddie · v0.2.0 · {typeof __BUILD_ID__ === 'string' ? `build ${__BUILD_ID__.slice(0, 16).replace('T', ' ')}` : 'dev build'}
      </p>
    </div>
  )
}


