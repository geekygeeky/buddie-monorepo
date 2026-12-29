import { Hono } from 'hono'
import type { AppEnv } from '../types'
import { uuidv7 } from '../lib/id'
import { sanitizeRemindAt } from '../lib/reminders'

const MAX_STRING = 500_000

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.slice(0, MAX_STRING) : fallback
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' ? value.slice(0, MAX_STRING) : null
}

function parseJsonArray(value: unknown): unknown[] {
  if (typeof value !== 'string' || !value) return []
  try {
    const parsed: unknown = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

type Row = Record<string, unknown>

type ResourceConfig = {
  table: string
  select: string
  columns: string[]
  encode: (input: Row) => unknown[]
  decode: (row: Row) => Row
  /** Resource has remind_at / reminded_at columns that need validation. */
  reminders?: boolean
  /** Activity history entries logged for Insights. */
  activity?: {
    created?: { kind: string; title: (row: Row) => string }
    updated?: { kind: string; title: (row: Row) => string; when: (before: Row, after: Row) => boolean }
  }
}

function firstLine(value: unknown, max = 90): string {
  return text(value).split('\n')[0].slice(0, max)
}

function plainText(value: unknown, max = 90): string {
  return text(value)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

async function logActivity(
  db: D1Database,
  userId: string,
  kind: string,
  entityId: string,
  title: string,
): Promise<void> {
  try {
    await db
      .prepare('INSERT INTO activity (id, user_id, kind, entity_id, title) VALUES (?, ?, ?, ?, ?)')
      .bind(uuidv7(), userId, kind, entityId, title.slice(0, 160))
      .run()
  } catch (error) {
    // Activity history is best-effort; never fail the user's save over it.
    console.error('activity log failed', kind, error)
  }
}

export const resources = {
  notes: {
    table: 'notes',
    select: 'id, title, body, pinned, updated_at AS updatedAt',
    columns: ['title', 'body', 'pinned'],
    encode: (input) => [text(input.title), text(input.body), input.pinned ? 1 : 0],
    decode: (row) => ({ ...row, pinned: Boolean(row.pinned) }),
    activity: {
      created: { kind: 'note_created', title: (row) => plainText(row.title) || 'New note' },
    },
  },
  tasks: {
    table: 'tasks',
    select: 'id, title, done, project, due, priority, subtasks, remind_at AS remindAt, reminded_at AS remindedAt, updated_at AS updatedAt',
    columns: ['title', 'done', 'project', 'due', 'priority', 'subtasks', 'remind_at', 'reminded_at'],
    encode: (input) => [
      text(input.title),
      input.done ? 1 : 0,
      text(input.project, 'Personal'),
      optionalText(input.due),
      text(input.priority, 'medium'),
      JSON.stringify(Array.isArray(input.subtasks) ? input.subtasks : []),
      optionalText(input.remindAt),
      optionalText(input.remindedAt),
    ],
    decode: (row) => ({
      ...row,
      done: Boolean(row.done),
      subtasks: parseJsonArray(row.subtasks),
      remindAt: row.remindAt ?? null,
      remindedAt: row.remindedAt ?? null,
    }),
    reminders: true,
    activity: {
      created: { kind: 'task_created', title: (row) => firstLine(row.title) || 'Untitled task' },
      updated: {
        kind: 'task_completed',
        title: (row) => firstLine(row.title) || 'Untitled task',
        when: (before, after) => !before.done && Boolean(after.done),
      },
    },
  },
  events: {
    table: 'events',
    select: 'id, title, date, time, duration, location, note, link, remind_at AS remindAt, reminded_at AS remindedAt, updated_at AS updatedAt',
    columns: ['title', 'date', 'time', 'duration', 'location', 'note', 'link', 'remind_at', 'reminded_at'],
    encode: (input) => [
      text(input.title),
      text(input.date),
      text(input.time),
      text(input.duration),
      optionalText(input.location),
      optionalText(input.note),
      optionalText(input.link),
      optionalText(input.remindAt),
      optionalText(input.remindedAt),
    ],
    decode: (row) => ({
      ...row,
      remindAt: row.remindAt ?? null,
      remindedAt: row.remindedAt ?? null,
    }),
    reminders: true,
    activity: {
      created: { kind: 'event_created', title: (row) => firstLine(row.title) || 'Untitled event' },
    },
  },
  inbox: {
    table: 'inbox_items',
    select: 'id, text, status, created_at AS createdAt, updated_at AS updatedAt',
    columns: ['text', 'status', 'created_at'],
    encode: (input) => [
      text(input.text),
      text(input.status, 'review'),
      text(input.createdAt, new Date().toISOString()),
    ],
    decode: (row) => row,
    activity: {
      updated: {
        kind: 'inbox_processed',
        title: (row) => firstLine(row.text) || 'Captured item',
        when: (before, after) => before.status === 'review' && after.status !== 'review',
      },
    },
  },
  people: {
    table: 'people',
    select: 'id, name, email, phone, company, notes, last_contact AS lastContact, next_follow_up AS nextFollowUp, birthday, timezone, waiting_on AS waitingOn, updated_at AS updatedAt',
    columns: ['name', 'email', 'phone', 'company', 'notes', 'last_contact', 'next_follow_up', 'birthday', 'timezone', 'waiting_on'],
    encode: (input) => [
      text(input.name),
      optionalText(input.email),
      optionalText(input.phone),
      optionalText(input.company),
      optionalText(input.notes),
      optionalText(input.lastContact),
      optionalText(input.nextFollowUp),
      optionalText(input.birthday),
      optionalText(input.timezone),
      input.waitingOn ? 1 : 0,
    ],
    decode: (row) => ({ ...row, waitingOn: Boolean(row.waitingOn) }),
    activity: {
      created: { kind: 'person_created', title: (row) => firstLine(row.name) || 'New person' },
    },
  },
} satisfies Record<string, ResourceConfig>

export type ResourceName = keyof typeof resources

function requireUser(c: { get: (key: 'user') => { id: string } | null }) {
  return c.get('user')
}

/**
 * Standard pull/push routes for a user-owned resource:
 * GET / list, POST / create, PUT /:id update, DELETE /:id remove.
 */
export function createSyncRoutes(name: ResourceName): Hono<AppEnv> {
  const config: ResourceConfig = resources[name]
  const app = new Hono<AppEnv>()

  const columnList = config.columns.join(', ')
  const placeholders = ['?', '?', ...config.columns.map(() => '?'), '?'].join(', ')
  const insertColumns = ['id', 'user_id', ...config.columns, 'updated_at'].join(', ')
  const updateSet = [...config.columns.map((column) => `${column} = ?`), 'updated_at = ?'].join(', ')

  app.get('/', async (c) => {
    const user = c.get('user')
    if (!user) return c.json({ error: 'Sign in first.' }, 401)

    const { results } = await c.env.DB.prepare(
      `SELECT ${config.select} FROM ${config.table} WHERE user_id = ? ORDER BY updated_at DESC`,
    )
      .bind(user.id)
      .all<Row>()

    return c.json({ items: results.map((row) => config.decode(row)) })
  })

  app.post('/', async (c) => {
    const user = c.get('user')
    if (!user) return c.json({ error: 'Sign in first.' }, 401)

    const input = await c.req.json<Row>().catch(() => null)
    if (!input) return c.json({ error: 'Invalid payload.' }, 400)

    // Reminders must be in the future (at least 10 minutes ahead). Anything
    // else is dropped so a stale client or the AI cannot schedule a past one.
    if (config.reminders) {
      const remindAt = sanitizeRemindAt(input.remindAt)
      input.remindAt = remindAt
      input.remindedAt = remindAt ? null : null
    }

    const id = typeof input.id === 'string' && input.id.length <= 64 ? input.id : uuidv7()
    const result = await c.env.DB.prepare(
      `INSERT OR IGNORE INTO ${config.table} (${insertColumns}) VALUES (${placeholders})`,
    )
      .bind(id, user.id, ...config.encode(input), new Date().toISOString())
      .run()

    const created = config.activity?.created
    if (created && Number(result.meta.changes ?? 0) > 0) {
      await logActivity(c.env.DB, user.id, created.kind, id, created.title(input))
    }

    return c.json({ ok: true, id })
  })

  app.put('/:id', async (c) => {
    const user = c.get('user')
    if (!user) return c.json({ error: 'Sign in first.' }, 401)

    const input = await c.req.json<Row>().catch(() => null)
    if (!input) return c.json({ error: 'Invalid payload.' }, 400)

    const id = c.req.param('id')
    const needsExisting = Boolean(config.reminders || config.activity?.updated)
    const existing = needsExisting
      ? await c.env.DB.prepare(
          `SELECT ${config.select} FROM ${config.table} WHERE id = ? AND user_id = ?`,
        )
          .bind(id, user.id)
          .first<Row>()
      : null

    if (config.reminders) {
      const before = existing ? config.decode(existing) : {}
      const previous = typeof before.remindAt === 'string' ? before.remindAt : null
      const next = sanitizeRemindAt(input.remindAt, previous)
      input.remindAt = next
      if (!next) {
        // Clearing the reminder also forgets that it ever fired, so a new one
        // set later will fire normally.
        input.remindedAt = null
      } else if (next !== previous) {
        // A new or moved reminder has not been sent yet.
        input.remindedAt = null
      } else {
        // Unchanged reminder: keep the existing sent marker even if the client
        // sent a stale copy.
        input.remindedAt = before.remindedAt ?? null
      }
    }

    const result = await c.env.DB.prepare(
      `UPDATE ${config.table} SET ${updateSet} WHERE id = ? AND user_id = ?`,
    )
      .bind(...config.encode(input), new Date().toISOString(), id, user.id)
      .run()

    if (result.meta.changes === 0) return c.json({ error: 'Not found.' }, 404)

    const updated = config.activity?.updated
    if (updated && existing) {
      const before = config.decode(existing)
      const after = config.decode({ ...existing, ...input })
      if (updated.when(before, after)) {
        await logActivity(c.env.DB, user.id, updated.kind, id, updated.title(after))
      }
    }

    return c.json({ ok: true })
  })

  app.delete('/:id', async (c) => {
    const user = c.get('user')
    if (!user) return c.json({ error: 'Sign in first.' }, 401)

    const result = await c.env.DB.prepare(`DELETE FROM ${config.table} WHERE id = ? AND user_id = ?`)
      .bind(c.req.param('id'), user.id)
      .run()

    if (result.meta.changes === 0) return c.json({ error: 'Not found.' }, 404)
    return c.json({ ok: true })
  })

  // Keep the column list referenced so the template above stays in sync.
  void columnList

  return app
}

