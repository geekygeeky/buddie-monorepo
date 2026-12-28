import { describe, expect, it } from 'vitest'
import {
  MIN_REMINDER_LEAD_MS,
  fromDateTimeLocal,
  minReminderLocal,
  reminderTooSoon,
  toDateTimeLocal,
} from './data'

describe('reminder rules', () => {
  const now = Date.parse('2030-06-01T12:00:00.000Z')

  it('requires reminders to be at least 10 minutes ahead', () => {
    expect(MIN_REMINDER_LEAD_MS).toBe(10 * 60 * 1000)
    expect(reminderTooSoon(null, now)).toBe(false)
    expect(reminderTooSoon(undefined, now)).toBe(false)
    expect(reminderTooSoon('not a date', now)).toBe(true)
    expect(reminderTooSoon(new Date(now - 1000).toISOString(), now)).toBe(true)
    expect(reminderTooSoon(new Date(now + 9 * 60 * 1000).toISOString(), now)).toBe(true)
    expect(reminderTooSoon(new Date(now + 10 * 60 * 1000).toISOString(), now)).toBe(false)
    expect(reminderTooSoon(new Date(now + 60 * 60 * 1000).toISOString(), now)).toBe(false)
  })

  it('computes the minimum datetime-local value as 10 minutes from now', () => {
    const min = minReminderLocal(now)
    expect(fromDateTimeLocal(min)).toBe(new Date(now + MIN_REMINDER_LEAD_MS).toISOString())
    expect(toDateTimeLocal(fromDateTimeLocal(min))).toBe(min)
  })

  it('round-trips local datetime values through ISO', () => {
    const iso = '2030-06-01T12:34:00.000Z'
    const local = toDateTimeLocal(iso)
    expect(fromDateTimeLocal(local)).toBe(iso)
    expect(toDateTimeLocal(null)).toBe('')
    expect(fromDateTimeLocal('')).toBeNull()
  })
})
