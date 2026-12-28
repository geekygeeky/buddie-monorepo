import { describe, expect, it, beforeEach } from 'vitest'
import {
  ONBOARDED_KEY,
  ONBOARDING_EVENT,
  ONBOARDING_STEPS,
  hasOnboarded,
  markOnboarded,
  openOnboarding,
} from './onboarding'

beforeEach(() => {
  localStorage.clear()
})

describe('onboarding helpers', () => {
  it('reports new users as not onboarded', () => {
    expect(hasOnboarded()).toBe(false)
  })

  it('remembers when the tour has been seen', () => {
    markOnboarded()
    expect(localStorage.getItem(ONBOARDED_KEY)).toBe('true')
    expect(hasOnboarded()).toBe(true)
  })

  it('opens the tour via a window event', () => {
    let fired = 0
    const listener = () => {
      fired += 1
    }
    window.addEventListener(ONBOARDING_EVENT, listener)
    try {
      openOnboarding()
      expect(fired).toBe(1)
    } finally {
      window.removeEventListener(ONBOARDING_EVENT, listener)
    }
  })
})

describe('onboarding steps', () => {
  it('covers every main section in a short, ordered tour', () => {
    const ids = ONBOARDING_STEPS.map((step) => step.id)
    expect(ids).toEqual(['my-day', 'inbox', 'tasks', 'notes', 'calendar', 'people', 'insights', 'install'])
  })

  it('gives each step a title, a body and an icon', () => {
    for (const step of ONBOARDING_STEPS) {
      expect(step.title.length).toBeGreaterThan(0)
      expect(step.body.length).toBeGreaterThan(20)
      expect(step.icon.length).toBeGreaterThan(0)
    }
  })

  it('has unique ids', () => {
    const ids = ONBOARDING_STEPS.map((step) => step.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
