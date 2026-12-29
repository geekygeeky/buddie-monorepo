import type { AppEnv } from '../types'
import { sendWebPush, type VapidConfig } from './webpush'

export { MIN_REMINDER_LEAD_MS, sanitizeRemindAt } from './reminder-rules'

export type ReminderMessage = {
  kind: 'task' | 'event'
  id: string
  userId: string
  title: string
  body: string
  url: string
  remindAt: string
}

type DueTaskRow = {
  id: string
  userId: string
  title: string
  project: string
  due: string | null
  priority: string
  remindAt: string
}

type DueEventRow = {
  id: string
  userId: string
  title: string
  date: string
  time: string
  location: string | null
  remindAt: string
}

export function vapidConfig(env: AppEnv['Bindings']): VapidConfig | null {
  const publicKey = env.VAPID_PUBLIC_KEY
  const privateKey = env.VAPID_PRIVATE_KEY
  if (!publicKey || !privateKey) return null
  return {
    publicKey,
    privateKey,
    subject: env.VAPID_SUBJECT ?? 'mailto:hello@buddie.app',
  }
}

function formatTime(time: string): string {
  if (!/^\d{2}:\d{2}$/.test(time)) return time
  const [h, m] = time.split(':').map(Number)
  const suffix = h >= 12 ? 'PM' : 'AM'
  const hour = h % 12 === 0 ? 12 : h % 12
  return `${hour}:${String(m).padStart(2, '0')} ${suffix}`
}

function taskMessage(row: DueTaskRow): ReminderMessage {
  const dueLabel = row.due ? `Due ${row.due}` : 'No due date'
  const parts = [dueLabel, row.project ? `· ${row.project}` : null, row.priority === 'high' ? '· High priority' : null]
    .filter(Boolean)
    .join(' ')
  return {
    kind: 'task',
    id: row.id,
    userId: row.userId,
    title: `Reminder: ${row.title || 'Task'}`,
    body: parts,
    url: `/app/tasks?task=${encodeURIComponent(row.id)}`,
    remindAt: row.remindAt,
  }
}

function eventMessage(row: DueEventRow): ReminderMessage {
  const parts = [row.date, formatTime(row.time), row.location ? `· ${row.location}` : null]
    .filter(Boolean)
    .join(' ')
  return {
    kind: 'event',
    id: row.id,
    userId: row.userId,
    title: `Reminder: ${row.title || 'Event'}`,
    body: parts,
    url: `/app/calendar?event=${encodeURIComponent(row.id)}`,
    remindAt: row.remindAt,
  }
}

/**
 * Finds tasks and events whose remind_at has arrived and haven't been reminded
 * yet, enqueues them on the Cloudflare Queue, and stamps reminded_at.
 * Falls back to direct push delivery when no queue binding is configured
 * (e.g. local dev without queue support).
 */
export async function dispatchDueReminders(
  env: AppEnv['Bindings'],
  now: Date = new Date(),
): Promise<{ tasks: number; events: number; delivered: number }> {
  const nowIso = now.toISOString()

  const [tasksResult, eventsResult] = await Promise.all([
    env.DB.prepare(
      `SELECT id, user_id AS userId, title, project, due, priority, remind_at AS remindAt
       FROM tasks
       WHERE remind_at IS NOT NULL AND reminded_at IS NULL AND done = 0 AND remind_at <= ?
       ORDER BY remind_at ASC LIMIT 100`,
    )
      .bind(nowIso)
      .all<DueTaskRow>(),
    env.DB.prepare(
      `SELECT id, user_id AS userId, title, date, time, location, remind_at AS remindAt
       FROM events
       WHERE remind_at IS NOT NULL AND reminded_at IS NULL AND remind_at <= ?
       ORDER BY remind_at ASC LIMIT 100`,
    )
      .bind(nowIso)
      .all<DueEventRow>(),
  ])

  const taskMessages = tasksResult.results.map(taskMessage)
  const eventMessages = eventsResult.results.map(eventMessage)
  const messages = [...taskMessages, ...eventMessages]

  let delivered = 0
  const queue = env.REMINDER_QUEUE
  const stampIds: { table: 'tasks' | 'events'; id: string; userId: string }[] = []

  for (const [index, message] of messages.entries()) {
    // A single failing reminder must not abort the whole sweep.
    try {
      if (queue) {
        await queue.send(message)
      } else {
        delivered += await deliverReminder(env, message)
      }
      stampIds.push({
        table: message.kind === 'task' ? 'tasks' : 'events',
        id: message.id,
        userId: message.userId,
      })
    } catch (error) {
      // Leave reminded_at NULL so the next cron tick retries this one.
      console.error('reminder dispatch failed', message.kind, message.id, index, error)
    }
  }

  // Stamp only what we actually enqueued/delivered so the next cron tick
  // doesn't pick it up again, and failed ones stay eligible for retry.
  const stampStatements = stampIds.map(({ table, id, userId }) =>
    env.DB.prepare(`UPDATE ${table} SET reminded_at = ? WHERE id = ? AND user_id = ?`).bind(nowIso, id, userId),
  )
  if (stampStatements.length > 0) {
    await env.DB.batch(stampStatements)
  }

  return { tasks: taskMessages.length, events: eventMessages.length, delivered }
}

/**
 * Sends a reminder as a Web Push to every subscription on the user's account.
 * Returns how many pushes were accepted. Throws when a subscription failed for
 * a transient reason (network error / 5xx) so the queue can retry the message;
 * permanently dead subscriptions (404/410) are deleted and treated as handled.
 */
export async function deliverReminder(env: AppEnv['Bindings'], message: ReminderMessage): Promise<number> {
  const vapid = vapidConfig(env)
  if (!vapid) return 0

  // The reminder may have been queued a moment before the user completed the
  // task, deleted the reminder, or moved it to a new time. Re-check the row so
  // stale messages never fire.
  if (message.kind === 'task') {
    const current = await env.DB.prepare(
      'SELECT done, remind_at AS remindAt FROM tasks WHERE id = ? AND user_id = ?',
    )
      .bind(message.id, message.userId)
      .first<{ done: number; remindAt: string | null }>()
    if (!current || current.done === 1 || !current.remindAt || current.remindAt !== message.remindAt) {
      return 0
    }
  } else {
    const current = await env.DB.prepare(
      'SELECT remind_at AS remindAt FROM events WHERE id = ? AND user_id = ?',
    )
      .bind(message.id, message.userId)
      .first<{ remindAt: string | null }>()
    if (!current || !current.remindAt || current.remindAt !== message.remindAt) {
      return 0
    }
  }

  const { results } = await env.DB.prepare(
    'SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?',
  )
    .bind(message.userId)
    .all<{ endpoint: string; p256dh: string; auth: string }>()

  if (results.length === 0) return 0

  const payload = JSON.stringify({
    title: message.title,
    body: message.body,
    url: message.url,
    tag: `${message.kind}-${message.id}`,
  })

  let sent = 0
  let transientFailure: unknown = null
  for (const target of results) {
    try {
      const response = await sendWebPush(target, payload, vapid)
      if (response.ok) {
        sent++
      } else if (response.status === 404 || response.status === 410) {
        await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(target.endpoint).run()
      } else {
        // 429/5xx: the push service may accept the push on a retry.
        transientFailure = new Error(`push service responded ${response.status}`)
        console.error('reminder push rejected', response.status, target.endpoint)
      }
    } catch (error) {
      transientFailure = error
      console.error('reminder push failed', error)
    }
  }

  if (transientFailure) throw transientFailure
  return sent
}
