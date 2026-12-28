export type InstallPlatform = 'ios' | 'android' | 'desktop'

export type InstallGuide = {
  platform: InstallPlatform
  /** Tab label. */
  label: string
  /** One-line summary shown under the tabs. */
  intro: string
  /** Ordered, plain-language steps. */
  steps: string[]
  /** Extra notes worth knowing after installing. */
  notes: string[]
}

export const INSTALL_PLATFORMS: InstallPlatform[] = ['ios', 'android', 'desktop']

const GUIDES: Record<InstallPlatform, InstallGuide> = {
  ios: {
    platform: 'ios',
    label: 'iPhone & iPad',
    intro: 'On iPhone and iPad, install Buddie from Safari.',
    steps: [
      'Open Buddie in Safari. (If you’re in another browser or an app’s in-app browser, copy the link into Safari first.)',
      'Tap the Share button in the toolbar (the square with an arrow pointing up).',
      'Scroll down the share sheet and tap “Add to Home Screen”.',
      'Tap “Add” in the top-right corner.',
      'Open Buddie from your Home Screen. It launches full-screen, works offline, and can receive reminders.',
    ],
    notes: [
      'On iOS, push notifications only work once Buddie is on your Home Screen.',
      'To remove it later, touch and hold the Buddie icon and choose “Remove App” (or “Delete Bookmark”).',
    ],
  },
  android: {
    platform: 'android',
    label: 'Android',
    intro: 'On Android, install Buddie from Chrome or Samsung Internet.',
    steps: [
      'Open Buddie in Chrome (or Samsung Internet).',
      'Tap the three-dot menu (⋮) in the top-right corner.',
      'Tap “Install app”, or “Add to Home screen” if you don’t see Install.',
      'Confirm by tapping “Install” (or “Add”).',
      'Open Buddie from your Home screen or app drawer. It launches full-screen and works offline.',
    ],
    notes: [
      'If an “Install Buddie” banner appears at the bottom of the screen, you can tap Install right there.',
      'You can also install from Chrome’s address bar: tap the install icon that appears on the right.',
    ],
  },
  desktop: {
    platform: 'desktop',
    label: 'Desktop',
    intro: 'Install Buddie as a desktop app from Chrome or Edge.',
    steps: [
      'Open Buddie in Chrome or Edge.',
      'Click the install icon in the address bar (a small monitor with a down arrow), or open the browser menu and choose “Install Buddie”.',
      'Click “Install” in the prompt.',
      'Buddie opens in its own window. Find it in your apps, Launchpad, or Start menu like any other app.',
    ],
    notes: [
      'Firefox and Safari on desktop don’t offer app installation; you can still use Buddie in a tab or pin it.',
      'To uninstall, open Buddie in its own window and choose “Uninstall Buddie” from the browser menu.',
    ],
  },
}

export function installGuide(platform: InstallPlatform): InstallGuide {
  return GUIDES[platform]
}

/**
 * Where the optional walkthrough media lives. Drop files with these names into
 * `apps/web/public/install/` and they appear inside the guide automatically;
 * missing files are simply not shown.
 */
export function stepScreenshotPath(platform: InstallPlatform, stepNumber: number): string {
  return `/install/${platform}-step-${stepNumber}.png`
}

export function walkthroughVideoPath(platform: InstallPlatform): string {
  return `/install/walkthrough-${platform}.mp4`
}

/** Optional overrides if you'd rather point a slot at a different file. */
export const INSTALL_MEDIA: Partial<
  Record<InstallPlatform, { screenshots?: Partial<Record<number, string>>; video?: string }>
> = {}

export function screenshotFor(platform: InstallPlatform, stepNumber: number): string {
  return INSTALL_MEDIA[platform]?.screenshots?.[stepNumber] ?? stepScreenshotPath(platform, stepNumber)
}

export function videoFor(platform: InstallPlatform): string {
  return INSTALL_MEDIA[platform]?.video ?? walkthroughVideoPath(platform)
}
