import { api } from './api'

export type FeedbackKind = 'bug' | 'complaint' | 'question'

export type FeedbackMeta = {
  browser: string
  platform: string
  locale: string
  timezone: string
  viewport: string
  appVersion: string
  url: string
}

/** In-app browsers (Instagram, TikTok…) don't behave like real browsers, which is worth flagging. */
function inAppBrowser(ua: string): string | null {
  if (/Instagram/i.test(ua)) return 'Instagram in-app'
  if (/FBAN|FBAV/i.test(ua)) return 'Facebook in-app'
  if (/TikTok|BytedanceWebview/i.test(ua)) return 'TikTok in-app'
  if (/Snapchat/i.test(ua)) return 'Snapchat in-app'
  if (/Line\//i.test(ua)) return 'LINE in-app'
  return null
}

/** Friendly "Chrome 131" style label rather than a raw user-agent string. */
export function browserLabel(ua: string): string {
  const inApp = inAppBrowser(ua)
  if (inApp) return inApp

  const edge = /Edg\/(\d+)/.exec(ua)
  if (edge) return `Edge ${edge[1]}`

  const opera = /OPR\/(\d+)/.exec(ua)
  if (opera) return `Opera ${opera[1]}`

  const samsung = /SamsungBrowser\/(\d+)/.exec(ua)
  if (samsung) return `Samsung Internet ${samsung[1]}`

  const firefox = /Firefox\/(\d+)/.exec(ua)
  if (firefox) return `Firefox ${firefox[1]}`

  const chrome = /Chrome\/(\d+)/.exec(ua)
  if (chrome) return `Chrome ${chrome[1]}`

  const safari = /Version\/(\d+(?:\.\d+)?).*Safari/.exec(ua)
  if (safari) return `Safari ${safari[1]}`

  return 'Unknown browser'
}

export function platformLabel(ua: string): string {
  if (/iPad|iPhone|iPod/.test(ua)) return 'iOS'
  if (/Android/.test(ua)) return 'Android'
  if (/Windows/.test(ua)) return 'Windows'
  if (/Macintosh|Mac OS X/.test(ua)) return 'macOS'
  if (/CrOS/.test(ua)) return 'ChromeOS'
  if (/Linux/.test(ua)) return 'Linux'
  return 'Unknown platform'
}

function safeTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown'
  } catch {
    return 'unknown'
  }
}

/**
 * The context attached to every report so we don't have to ask the user what
 * they were using. Kept small and non-identifying (no cookies, no device IDs).
 * `page` comes from the router rather than `location`, which is only reliable
 * for browser-history navigations.
 */
export function collectFeedbackMeta(page?: string): FeedbackMeta {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const standalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as { standalone?: boolean }).standalone === true)

  return {
    browser: browserLabel(ua),
    platform: platformLabel(ua),
    locale: typeof navigator !== 'undefined' ? navigator.language || 'unknown' : 'unknown',
    timezone: safeTimezone(),
    viewport:
      typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown',
    appVersion:
      typeof __BUILD_ID__ === 'string'
        ? `${standalone ? 'installed app' : 'browser tab'} · ${__BUILD_ID__.slice(0, 16)}`
        : standalone
          ? 'installed app'
          : 'browser tab',
    url: page ?? (typeof location !== 'undefined' ? location.pathname : '/'),
  }
}

export async function submitFeedback(input: {
  kind: FeedbackKind
  message: string
  page?: string
}): Promise<{ ok: true; id: string }> {
  return api<{ ok: true; id: string }>('/api/feedback', {
    method: 'POST',
    body: JSON.stringify({
      kind: input.kind,
      message: input.message,
      page: input.page ?? (typeof location !== 'undefined' ? location.pathname : null),
      meta: collectFeedbackMeta(input.page),
    }),
  })
}
