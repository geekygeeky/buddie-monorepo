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

