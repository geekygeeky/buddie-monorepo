import { Hono } from 'hono'
import type { AppEnv } from '../types'
import { uuidv7 } from '../lib/id'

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
}

const resources = {
  notes: {
    table: 'notes',
    select: 'id, title, body, pinned, updated_at AS updatedAt',
    columns: ['title', 'body', 'pinned'],
    encode: (input) => [text(input.title), text(input.body), input.pinned ? 1 : 0],
    decode: (row) => ({ ...row, pinned: Boolean(row.pinned) }),
  },
  tasks: {
    table: 'tasks',
    select: 'id, title, done, project, due, priority, subtasks, updated_at AS updatedAt',
    columns: ['title', 'done', 'project', 'due', 'priority', 'subtasks'],
    encode: (input) => [
      text(input.title),
      input.done ? 1 : 0,
      text(input.project, 'Personal'),
      optionalText(input.due),
      text(input.priority, 'medium'),
      JSON.stringify(Array.isArray(input.subtasks) ? input.subtasks : []),
    ],
    decode: (row) => ({ ...row, done: Boolean(row.done), subtasks: parseJsonArray(row.subtasks) }),
  },
  events: {
    table: 'events',
    select: 'id, title, date, time, duration, location, note, link, updated_at AS updatedAt',
    columns: ['title', 'date', 'time', 'duration', 'location', 'note', 'link'],
    encode: (input) => [
      text(input.title),
      text(input.date),
      text(input.time),
      text(input.duration),
      optionalText(input.location),
      optionalText(input.note),
      optionalText(input.link),
    ],
    decode: (row) => row,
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
  const config = resources[name]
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

    const id = typeof input.id === 'string' && input.id.length <= 64 ? input.id : uuidv7()
    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO ${config.table} (${insertColumns}) VALUES (${placeholders})`,
    )
      .bind(id, user.id, ...config.encode(input), new Date().toISOString())
      .run()

    return c.json({ ok: true, id })
  })

  app.put('/:id', async (c) => {
    const user = c.get('user')
    if (!user) return c.json({ error: 'Sign in first.' }, 401)

    const input = await c.req.json<Row>().catch(() => null)
    if (!input) return c.json({ error: 'Invalid payload.' }, 400)

    const result = await c.env.DB.prepare(
      `UPDATE ${config.table} SET ${updateSet} WHERE id = ? AND user_id = ?`,
    )
      .bind(...config.encode(input), new Date().toISOString(), c.req.param('id'), user.id)
      .run()

    if (result.meta.changes === 0) return c.json({ error: 'Not found.' }, 404)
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

