import { api } from './api'

export type PushState = 'checking' | 'unsupported' | 'subscribed' | 'unsubscribed' | 'denied'

/** Why push can't be used right now, when it can't. */
export type PushBlocker =
  | 'no-service-worker'
  | 'no-push-manager'
  | 'no-notification'
  | 'no-registration'
  | null

export type PushDiagnostics = {
  /** True when the browser exposes everything push needs. */
  supported: boolean
  /** What specifically is missing, if anything. */
  blocker: PushBlocker
  /** Current notification permission, when the browser exposes it. */
  permission: 'default' | 'granted' | 'denied' | 'unknown'
  /** Coarse device class, for tailoring the instructions. */
  platform: 'ios' | 'android' | 'desktop'
  /** True when running as an installed app rather than a browser tab. */
  standalone: boolean
  /** True when the app is being served by Vite dev (no service worker). */
  dev: boolean
}

export function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

/** Works out which push capability is missing and what device the user is on. */
export function pushDiagnostics(): PushDiagnostics {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const isIos = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && 'ontouchend' in document)
  const isAndroid = /Android/.test(ua)
  const standalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as { standalone?: boolean }).standalone === true)

  let blocker: PushBlocker = null
  if (!('serviceWorker' in navigator)) blocker = 'no-service-worker'
  else if (!('PushManager' in window)) blocker = 'no-push-manager'
  else if (!('Notification' in window)) blocker = 'no-notification'

  const permission: PushDiagnostics['permission'] =
    'Notification' in window ? Notification.permission : 'unknown'

  return {
    supported: blocker === null,
    blocker,
    permission,
    platform: isIos ? 'ios' : isAndroid ? 'android' : 'desktop',
    standalone,
    dev: typeof import.meta !== 'undefined' && Boolean(import.meta.env?.DEV),
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const output = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i)
  return output
}

async function activeRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  return (await navigator.serviceWorker.getRegistration()) ?? null
}

export async function readPushState(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'

  const registration = await activeRegistration()
  if (!registration) return 'unsupported'

  const subscription = await registration.pushManager.getSubscription()
  return subscription ? 'subscribed' : 'unsubscribed'
}

export async function enablePush(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported'

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'unsubscribed'

  const registration = await activeRegistration()
  if (!registration) throw new Error('Service worker is not active. Build and preview the app to test push.')

  const { key } = await api<{ key: string | null }>('/api/push/public-key')
  if (!key) throw new Error('Push is not configured on the server yet.')

  let subscription = await registration.pushManager.getSubscription()
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key),
    })
  }

  await api('/api/push/subscribe', {
    method: 'POST',
    body: JSON.stringify(subscription.toJSON()),
  })

  return 'subscribed'
}

export async function disablePush(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported'

  const registration = await activeRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  if (subscription) {
    await api('/api/push/unsubscribe', {
      method: 'POST',
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    }).catch(() => undefined)
    await subscription.unsubscribe()
  }
  return 'unsubscribed'
}

export async function sendTestPush(): Promise<{ sent: number; failed: number }> {
  return api('/api/push/test', { method: 'POST' })
}
