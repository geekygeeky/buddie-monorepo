import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { AuthProvider } from './lib/auth'
import { OnlineProvider } from './lib/online'
import { readOfflineEnabled } from './lib/offline'
import './index.css'

if (readOfflineEnabled()) {
  registerSW({ immediate: true })
} else if ('serviceWorker' in navigator) {
  // Respect opt-out: ensure no SW remains.
  void navigator.serviceWorker.getRegistrations().then((regs) => Promise.all(regs.map((r) => r.unregister())))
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
