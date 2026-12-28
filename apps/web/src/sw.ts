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
  tag?: string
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
  const tag = payload.tag ?? 'buddie-reminder'
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body ?? 'You have something new.',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag,
      renotify: true,
      data: { url: payload.url ?? '/app' },
    } as NotificationOptions),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data as { url?: string } | undefined)?.url ?? '/app'
  const target = new URL(url, self.location.origin)

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of windows) {
        // Reuse the open tab and jump straight to the item the reminder is about.
        try {
          const clientUrl = new URL(client.url)
          if (clientUrl.origin === target.origin) {
            if (clientUrl.pathname + clientUrl.search !== target.pathname + target.search) {
              await client.navigate(target.href)
            }
            await client.focus()
            return
          }
        } catch {
          // Ignore malformed client URLs and fall through to focusing.
        }
        await client.focus()
        return
      }
      await self.clients.openWindow(target.href)
    })(),
  )
})

