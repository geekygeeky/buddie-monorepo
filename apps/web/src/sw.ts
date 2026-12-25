/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute, type PrecacheEntry } from 'workbox-precaching'

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: (PrecacheEntry | string)[]
}

self.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

// SPA navigation fallback: serve the cached app shell when offline.
// Never intercept API requests or non-navigation requests.
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.mode !== 'navigate') return
  const url = new URL(req.url)
  if (url.pathname.startsWith('/api')) return

  event.respondWith(
    (async () => {
      try {
        return await fetch(req)
      } catch {
        const cached = await matchPrecache('/index.html')
        if (cached) return cached
        return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } })
      }
    })(),
  )
})

type PushPayload = {
  title?: string
  body?: string
  url?: string
}

self.addEventListener('push', (event) => {
  let payload: PushPayload = {}
  if (event.data) {
    try {
      payload = event.data.json() as PushPayload
    } catch {
      payload = { body: event.data.text() }
    }
  }

  const title = payload.title ?? 'Buddie'
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body ?? 'You have something new.',
      icon: '/icons/icon-192.png',
      data: { url: payload.url ?? '/app' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data as { url?: string } | undefined)?.url ?? '/app'

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of windows) {
        await client.focus()
        await client.navigate(url)
        return
      }
      await self.clients.openWindow(url)
    })(),
  )
})
