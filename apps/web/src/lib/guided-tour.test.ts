import { describe, expect, it } from 'vitest'
import { GUIDED_TOUR_EVENT, GUIDED_TOUR_STEPS, openGuidedTour } from './guided-tour'

describe('guided tour', () => {
  it('opens via a window event', () => {
    let fired = 0
    const listener = () => {
      fired += 1
    }
    window.addEventListener(GUIDED_TOUR_EVENT, listener)
    try {
      openGuidedTour()
      expect(fired).toBe(1)
    } finally {
      window.removeEventListener(GUIDED_TOUR_EVENT, listener)
    }
  })

  it('has unique step and target ids', () => {
    const ids = GUIDED_TOUR_STEPS.map((step) => step.id)
    const targets = GUIDED_TOUR_STEPS.map((step) => step.target)
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(targets).size).toBe(targets.length)
  })

  it('points at a control in every main section', () => {
    const paths = new Set(GUIDED_TOUR_STEPS.map((step) => step.path))
    expect(paths).toEqual(
      new Set([
        '/app',
        '/app/tasks',
        '/app/inbox',
        '/app/notes',
        '/app/calendar',
        '/app/people',
        '/app/insights',
        '/app/settings',
      ]),
    )
  })

  it('gives each step a title, a body and an icon', () => {
    for (const step of GUIDED_TOUR_STEPS) {
      expect(step.title.length).toBeGreaterThan(0)
      expect(step.body.length).toBeGreaterThan(20)
      expect(step.icon.length).toBeGreaterThan(0)
      expect(step.target.length).toBeGreaterThan(0)
    }
  })
})
