import type { PushDiagnostics } from './push'

export type PushGuidance = {
  /** Short headline explaining the current state. */
  headline: string
  /** Ordered steps the user can follow. */
  steps: string[]
  /** Browsers that are known to work, shown as a hint. */
  browsers: string
}

/**
 * Explains how to get notifications working, tailored to what is actually
 * missing and what device the user is on. Push is widely supported, so the
 * answer is almost always "install the app" or "allow it in settings" rather
 * than "your browser can't do this".
 */
export function pushGuidance(diagnostics: PushDiagnostics): PushGuidance {
  const browsers = 'Chrome, Edge, Firefox, and Safari 16.4+ on desktop; Chrome and Samsung Internet on Android; Safari on iOS 16.4+ (installed to the Home Screen).'

  // Vite dev serves without a service worker, so push can't be exercised there.
  if (diagnostics.dev && diagnostics.supported) {
    return {
      headline: 'Notifications need the built app, not the dev server.',
      steps: [
        'Run the production build and preview it: pnpm build && pnpm preview.',
        'Open the preview URL, then come back to Settings and tap Enable notifications.',
      ],
      browsers,
    }
  }

  // iOS only delivers web push to apps added to the Home Screen.
  if (diagnostics.platform === 'ios' && !diagnostics.standalone) {
    return {
      headline: 'On iPhone and iPad, add Buddie to your Home Screen first.',
      steps: [
        'Open this page in Safari.',
        'Tap the Share button, then choose Add to Home Screen.',
        'Open Buddie from your Home Screen and sign in.',
        'Go to Settings → Notifications and tap Enable notifications.',
      ],
      browsers,
    }
  }

  if (diagnostics.blocker !== null) {
    return {
      headline: 'This browser window can’t receive notifications.',
      steps: [
        'Open Buddie in a current version of a supported browser (see below).',
        'Private/incognito windows block notifications. Use a normal window instead.',
        'If you’re in an in-app browser (Instagram, TikTok, Facebook…), open the link in your real browser instead.',
        'Then return to Settings → Notifications and tap Enable notifications.',
      ],
      browsers,
    }
  }

  // The user previously said no, so the browser won't prompt again. They have
  // to allow notifications for this site in the browser's own site settings.
  if (diagnostics.permission === 'denied') {
    return {
      headline: 'Notifications are blocked for this site.',
      steps: [
        'Open your browser’s site settings for this page (the padlock or “tune” icon in the address bar).',
        'Find Notifications and set it to Allow.',
        'Reload Buddie, then come back to Settings → Notifications and tap Enable notifications.',
        'On iPhone/iPad, this lives in Settings → Notifications → Buddie once the app is on your Home Screen.',
      ],
      browsers,
    }
  }

  return {
    headline: 'Turn on notifications for Buddie.',
    steps: [
      'Tap Enable notifications and allow the browser prompt.',
      'If you already blocked it, open your browser’s site settings for this page and set Notifications to Allow.',
      'On iPhone/iPad, notifications only work after adding Buddie to your Home Screen.',
      'Reminders arrive even when Buddie isn’t open, as long as the device isn’t in a Focus/Do Not Disturb mode.',
    ],
    browsers,
  }
}
