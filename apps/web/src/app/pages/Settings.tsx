import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '../../components/Icon'
import { useAuth } from '../../lib/auth'
import {
  disablePush,
  enablePush,
  pushSupported,
  readPushState,
  sendTestPush,
  type PushState,
} from '../../lib/push'
import { Avatar, Chip, PageHeader } from '../ui'

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const pushLabels: Record<PushState, string> = {
  checking: 'Checking…',
  unsupported: 'Unavailable here',
  subscribed: 'On',
  unsubscribed: 'Off',
  denied: 'Blocked',
}

export default function Settings() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const [pushState, setPushState] = useState<PushState>('checking')
  const [pushBusy, setPushBusy] = useState(false)
  const [pushMessage, setPushMessage] = useState<string | null>(null)

  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(() => window.matchMedia('(display-mode: standalone)').matches)

  useEffect(() => {
    readPushState()
      .then(setPushState)
      .catch(() => setPushState('unsupported'))
  }, [])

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
          </div>
          <Chip tone={pushState === 'subscribed' ? 'green' : pushState === 'denied' ? 'ember' : 'muted'}>
            {pushLabels[pushState]}
          </Chip>
        </div>

        <div className="px-4 py-3.5">
          <p className="text-[12.5px] leading-relaxed text-muted">
            Get reminders for tasks, follow-ups and meetings, even when Buddie isn’t open.
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            {pushState !== 'subscribed' && pushState !== 'unsupported' && pushState !== 'denied' && (
              <button
                type="button"
                onClick={handleEnablePush}
                disabled={pushBusy}
                className="rounded-full bg-ink px-4 py-2 text-[12.5px] font-semibold text-paper active:scale-95 disabled:opacity-50"
              >
                {pushBusy ? 'Working…' : 'Enable notifications'}
              </button>
            )}
            {pushState === 'subscribed' && (
              <>
                <button
                  type="button"
                  onClick={handleTestPush}
                  disabled={pushBusy}
                  className="rounded-full bg-ink px-4 py-2 text-[12.5px] font-semibold text-paper active:scale-95 disabled:opacity-50"
                >
                  Send test
                </button>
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
            {pushState === 'unsupported' && (
              <p className="text-[11.5px] leading-relaxed text-muted/70">
                {pushSupported()
                  ? 'The service worker isn’t active in dev. Use `pnpm build && pnpm preview` to test push.'
                  : 'This browser doesn’t support push notifications.'}
              </p>
            )}
            {pushState === 'denied' && (
              <p className="text-[11.5px] leading-relaxed text-muted/70">
                Notifications are blocked for this site. Re-enable them in your browser settings.
              </p>
            )}
          </div>

          {pushMessage && <p className="mt-2.5 text-[12px] text-ink/70">{pushMessage}</p>}
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-white">
        <div className="flex items-center justify-between border-b border-line/70 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-cream text-ink">
              <Icon name="download" className="size-4" />
            </span>
            <p className="text-[13.5px] font-semibold">Install Buddie</p>
          </div>
          {installed && <Chip tone="green">Installed</Chip>}
        </div>
        <div className="px-4 py-3.5">
          {installed ? (
            <p className="text-[12.5px] text-muted">You’re running the installed app. It works offline too.</p>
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
                    Use your browser menu: “Install app” on desktop, “Add to Home Screen” on mobile.
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-white px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-cream text-ink">
            <Icon name="sun" className="size-4" />
          </span>
          <div>
            <p className="text-[13.5px] font-semibold">Appearance</p>
            <p className="text-[11.5px] text-muted">Follows your system theme for now.</p>
          </div>
        </div>
        <Chip>Auto</Chip>
      </div>

      <button
        type="button"
        onClick={handleSignOut}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl border border-line bg-white px-4 py-3.5 text-[13.5px] font-medium text-muted transition-colors hover:text-ember active:scale-[0.99]"
      >
        <Icon name="logout" className="size-4" />
        Sign out
      </button>

      <p className="mt-6 text-center text-[11px] text-muted/60">
        Buddie · v0.1.0 · {typeof __BUILD_ID__ === 'string' ? `build ${__BUILD_ID__.slice(0, 16).replace('T', ' ')}` : 'dev build'}
      </p>
    </div>
  )
}
