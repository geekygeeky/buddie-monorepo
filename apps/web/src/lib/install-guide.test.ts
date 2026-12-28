import { describe, expect, it } from 'vitest'
import {
  INSTALL_PLATFORMS,
  installGuide,
  screenshotFor,
  stepScreenshotPath,
  videoFor,
  walkthroughVideoPath,
} from './install-guide'

describe('installGuide', () => {
  it('has a guide for every platform with steps and notes', () => {
    for (const platform of INSTALL_PLATFORMS) {
      const guide = installGuide(platform)
      expect(guide.platform).toBe(platform)
      expect(guide.label.length).toBeGreaterThan(0)
      expect(guide.intro.length).toBeGreaterThan(0)
      expect(guide.steps.length).toBeGreaterThanOrEqual(4)
      expect(guide.notes.length).toBeGreaterThan(0)
    }
  })

  it('gives iPhone/iPad users the Safari Share → Add to Home Screen path', () => {
    const guide = installGuide('ios')
    expect(guide.steps.join(' ')).toMatch(/Safari/)
    expect(guide.steps.join(' ')).toMatch(/Share button/i)
    expect(guide.steps.join(' ')).toMatch(/Add to Home Screen/i)
    // Push only works from the Home Screen on iOS.
    expect(guide.notes.join(' ')).toMatch(/Home Screen/i)
  })

  it('gives Android users the Chrome menu install path', () => {
    const guide = installGuide('android')
    expect(guide.steps.join(' ')).toMatch(/three-dot menu/i)
    expect(guide.steps.join(' ')).toMatch(/Install app/i)
  })

  it('gives desktop users the address-bar install path', () => {
    const guide = installGuide('desktop')
    expect(guide.steps.join(' ')).toMatch(/address bar/i)
    expect(guide.steps.join(' ')).toMatch(/Install Buddie/i)
  })
})

describe('install guide media paths', () => {
  it('names screenshots and videos predictably per platform', () => {
    expect(stepScreenshotPath('ios', 1)).toBe('/install/ios-step-1.png')
    expect(stepScreenshotPath('android', 3)).toBe('/install/android-step-3.png')
    expect(walkthroughVideoPath('desktop')).toBe('/install/walkthrough-desktop.mp4')
  })

  it('falls back to the default path when no override is configured', () => {
    expect(screenshotFor('ios', 2)).toBe('/install/ios-step-2.png')
    expect(videoFor('android')).toBe('/install/walkthrough-android.mp4')
  })
})
