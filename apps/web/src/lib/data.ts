export type Priority = 'low' | 'medium' | 'high'

export type Subtask = {
  id: string
  title: string
  done: boolean
}

export type Task = {
  id: string
  title: string
  done: boolean
  project: string
  due?: string
  priority: Priority
  subtasks?: Subtask[]
  remindAt?: string | null
  remindedAt?: string | null
}

export type Note = {
  id: string
  title: string
  body: string
  updatedAt: string
  pinned?: boolean
}

export type InboxItem = {
  id: string
  text: string
  createdAt: string
  status: 'review' | 'processed' | 'archived'
}

export type CalendarEvent = {
  id: string
  title: string
  date: string
  time: string
  duration: string
  location?: string
  note?: string
  link?: string
  remindAt?: string | null
  remindedAt?: string | null
}

export type Person = {
  id: string
  name: string
  email?: string | null
  phone?: string | null
  company?: string | null
  notes?: string | null
  lastContact?: string | null
  nextFollowUp?: string | null
  birthday?: string | null
  timezone?: string | null
  waitingOn: boolean
  updatedAt: string
}

export function isoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function daysFromNow(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return isoDate(date)
}

export function dueLabel(iso?: string): string | null {
  if (!iso) return null
  if (iso === isoDate(new Date())) return 'Today'
  if (iso === daysFromNow(1)) return 'Tomorrow'
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}





/** Formats an absolute ISO reminder timestamp for display. */
export function formatReminder(iso?: string | null): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const today = isoDate(new Date())
  const tomorrow = daysFromNow(1)
  const day = isoDate(date)
  const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  if (day === today) return `Today at ${time}`
  if (day === tomorrow) return `Tomorrow at ${time}`
  return `${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} at ${time}`
}

/** Converts an ISO timestamp to the local value an <input type="datetime-local"> expects. */
export function toDateTimeLocal(iso?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Converts a datetime-local input value (local time) to an absolute ISO timestamp. */
export function fromDateTimeLocal(value: string): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

/** Reminders must be at least this far in the future. */
export const MIN_REMINDER_LEAD_MS = 10 * 60 * 1000

/**
 * True when a reminder timestamp is invalid, in the past, or sooner than
 * MIN_REMINDER_LEAD_MS from now. Empty values are not "too soon" (they mean
 * no reminder is set).
 */
export function reminderTooSoon(iso?: string | null, now: number = Date.now()): boolean {
  if (!iso) return false
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return true
  return time < now + MIN_REMINDER_LEAD_MS
}

/** The earliest local datetime-local value allowed for a reminder. */
export function minReminderLocal(now: number = Date.now()): string {
  return toDateTimeLocal(new Date(now + MIN_REMINDER_LEAD_MS).toISOString())
}

/** Combines an event's date (YYYY-MM-DD) and time (HH:MM) into a local Date. */
export function eventDateTime(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const safeTime = /^\d{2}:\d{2}$/.test(time) ? time : '09:00'
  const result = new Date(`${date}T${safeTime}:00`)
  return Number.isNaN(result.getTime()) ? null : result
}
