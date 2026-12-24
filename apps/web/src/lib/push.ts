import { api } from './api'

export type PushState = 'checking' | 'unsupported' | 'subscribed' | 'unsubscribed' | 'denied'

export function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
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
