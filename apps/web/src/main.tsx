import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { AuthProvider } from './lib/auth'
import { OnlineProvider } from './lib/online'
import { readOfflineEnabled } from './lib/offline'
import { initTheme } from './lib/theme'
import './index.css'

initTheme()

function scheduleServiceWorker() {
  if (readOfflineEnabled()) {
    registerSW({ immediate: true })
  } else if ('serviceWorker' in navigator) {
    // Respect opt-out: ensure no SW remains.
    void navigator.serviceWorker.getRegistrations().then((regs) => Promise.all(regs.map((r) => r.unregister())))
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <OnlineProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </OnlineProvider>
    </BrowserRouter>
  </StrictMode>,
)

// Registering the service worker downloads and parses sw.js plus its precache
// manifest. Doing that before the first paint competes with the app's own
// startup work on a cold launch, so wait until the browser is idle (or after
// the first frame at the latest).
const idleWindow = window as Window & {
  requestIdleCallback?: (cb: () => void, options?: { timeout?: number }) => number
}
if (typeof idleWindow.requestIdleCallback === 'function') {
  idleWindow.requestIdleCallback(() => scheduleServiceWorker(), { timeout: 1500 })
} else {
  window.setTimeout(scheduleServiceWorker, 0)
}

