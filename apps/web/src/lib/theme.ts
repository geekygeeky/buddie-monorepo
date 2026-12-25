export type Theme = 'light' | 'dark' | 'system'
const KEY = 'buddie.theme'
const PAPER = { light: '#faf9f5', dark: '#12110f' } as const

export function readTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'light' || v === 'dark' || v === 'system') return v
  } catch {}
  return 'system'
}

function syncThemeColor(dark: boolean) {
  // Keep the browser/PWA chrome colour in step with the active theme.
  const color = dark ? PAPER.dark : PAPER.light
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    meta.setAttribute('content', color)
  })
}

export function isDark(theme: Theme = readTheme()): boolean {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  return theme === 'dark' || (theme === 'system' && prefersDark)
}

export function applyTheme(theme: Theme) {
  const root = document.documentElement
  const dark = isDark(theme)
  root.classList.toggle('dark', dark)
  root.dataset.theme = theme
  root.style.colorScheme = dark ? 'dark' : 'light'
  root.style.backgroundColor = dark ? PAPER.dark : PAPER.light
  syncThemeColor(dark)
  try { localStorage.setItem(KEY, theme) } catch {}
}

export function initTheme() {
  const theme = readTheme()
  applyTheme(theme)
  // keep system in sync
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  const handler = () => { if (readTheme() === 'system') applyTheme('system') }
  mq.addEventListener?.('change', handler)
}
