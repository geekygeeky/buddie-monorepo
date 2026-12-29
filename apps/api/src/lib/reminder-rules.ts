/**
 * Reminder rules shared by the sync routes and the AI extraction. Kept free of
 * imports so it can be exercised directly by the plain Node test script.
 */

/** Reminders must be at least this far in the future. */
export const MIN_REMINDER_LEAD_MS = 10 * 60 * 1000

/**
 * Normalises an incoming reminder timestamp. Anything that is not a valid
 * timestamp, or is in the past / sooner than MIN_REMINDER_LEAD_MS, is dropped
 * (returns null) unless it matches the reminder already stored for the row
 * (which may have already fired and is kept on unrelated edits).
 */
export function sanitizeRemindAt(value: unknown, existing: string | null = null): string | null {
  const incoming = typeof value === 'string' && value.trim() ? value.trim() : null
  if (!incoming) return null
  const time = Date.parse(incoming)
  if (!Number.isFinite(time)) return null
  if (time >= Date.now() + MIN_REMINDER_LEAD_MS) return new Date(time).toISOString()
  if (existing && Date.parse(existing) === time) return existing
  return null
}
