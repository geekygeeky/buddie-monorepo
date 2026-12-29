import { Hono } from 'hono'
import type { AppEnv } from '../types'
import { resources, type ResourceName } from './sync'
import { uuidv7 } from '../lib/id'

const data = new Hono<AppEnv>()

type Row = Record<string, unknown>

/** Everything a `GET /api/data/export` includes. */
export const EXPORT_RESOURCES: ResourceName[] = ['tasks', 'notes', 'events', 'inbox', 'people']

const MAX_ITEMS_PER_RESOURCE = 5000

function norm(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase().replace(/\s+/g, ' ') : ''
}

/**
 * Content fingerprints used to skip duplicates on import even when the ids
 * differ (e.g. the same task was re-created by hand before importing).
 */
const fingerprints: Record<ResourceName, (item: Row) => string[]> = {
  tasks: (item) => [`${norm(item.title)}|${norm(item.due)}`],
  notes: (item) => [`${norm(item.title)}|${norm(item.body)}`],
  events: (item) => [`${norm(item.title)}|${norm(item.date)}|${norm(item.time)}`],
  inbox: (item) => [norm(item.text)],
  people: (item) => [`${norm(item.name)}|${norm(item.email)}`, `${norm(item.name)}|${norm(item.phone)}`],
}

/** The field that must be non-empty for an item to be worth importing. */
function labelOf(name: ResourceName, item: Row): string {
  const field = name === 'people' ? 'name' : name === 'inbox' ? 'text' : 'title'
  return norm(item[field])
}

data.get('/export', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Sign in first.' }, 401)

  const collections: Record<string, Row[]> = {}
  for (const name of EXPORT_RESOURCES) {
    const config = resources[name]
    const { results } = await c.env.DB.prepare(
      `SELECT ${config.select} FROM ${config.table} WHERE user_id = ? ORDER BY updated_at DESC`,
    )
      .bind(user.id)
      .all<Row>()
    collections[name] = results.map((row) => config.decode(row))
  }

  const counts = Object.fromEntries(
    Object.entries(collections).map(([name, items]) => [name, items.length]),
  )

  // A dated file name so a browser's download list is readable.
  const stamp = new Date().toISOString().slice(0, 10)
  c.header('Content-Disposition', `attachment; filename="buddie-export-${stamp}.json"`)

  return c.json({
    app: 'buddie',
    version: 1,
    exportedAt: new Date().toISOString(),
    account: { email: user.email, name: user.name },
    counts,
    data: collections,
  })
})

data.post('/import', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Sign in first.' }, 401)

  const body = await c.req.json<Record<string, unknown>>().catch(() => null)
  if (!body || typeof body !== 'object') {
    return c.json({ error: 'That file could not be read as JSON.' }, 400)
  }

  // Accept a full Buddie export (`{ data: {...} }`) or a bare collection map.
  const source = (
    typeof body.data === 'object' && body.data !== null ? body.data : body
  ) as Record<string, unknown>

  const imported: Record<string, number> = {}
  const skipped: Record<string, number> = {}

  for (const name of EXPORT_RESOURCES) {
    const config = resources[name]
    const raw = source[name]
    const incoming = Array.isArray(raw)
      ? raw.filter((value): value is Row => typeof value === 'object' && value !== null)
      : []

    imported[name] = 0
    skipped[name] = 0
    if (incoming.length === 0) continue

    if (incoming.length > MAX_ITEMS_PER_RESOURCE) {
      return c.json({ error: `Too many ${name} in one import (limit ${MAX_ITEMS_PER_RESOURCE}).` }, 413)
    }

    const { results: existingRows } = await c.env.DB.prepare(
      `SELECT ${config.select} FROM ${config.table} WHERE user_id = ?`,
    )
      .bind(user.id)
      .all<Row>()
    const existing = existingRows.map((row) => config.decode(row) as Row)

    const seenIds = new Set(existing.map((row) => String(row.id)))
    const seenPrints = new Set<string>()
    for (const row of existing) for (const print of fingerprints[name](row)) seenPrints.add(print)

    const placeholders = ['?', '?', ...config.columns.map(() => '?'), '?'].join(', ')
    const insertColumns = ['id', 'user_id', ...config.columns, 'updated_at'].join(', ')

    for (const item of incoming) {
      if (!labelOf(name, item)) {
        // No title/name/text at all - nothing useful to import.
        skipped[name]++
        continue
      }

      const prints = fingerprints[name](item)
      const incomingId = typeof item.id === 'string' && item.id.length <= 64 ? item.id : ''
      if ((incomingId && seenIds.has(incomingId)) || prints.some((print) => seenPrints.has(print))) {
        skipped[name]++
        continue
      }

      let id = incomingId || uuidv7()
      let inserted = false
      // The primary key is global, so an id from another account can collide.
      // Fall back to a fresh id rather than silently dropping the row.
      for (let attempt = 0; attempt < 2 && !inserted; attempt++) {
        const updatedAt =
          typeof item.updatedAt === 'string' && item.updatedAt
            ? item.updatedAt
            : new Date().toISOString()
        const result = await c.env.DB.prepare(
          `INSERT OR IGNORE INTO ${config.table} (${insertColumns}) VALUES (${placeholders})`,
        )
          .bind(id, user.id, ...config.encode(item), updatedAt)
          .run()
        if (Number(result.meta.changes ?? 0) > 0) inserted = true
        else id = uuidv7()
      }

      if (inserted) {
        imported[name]++
        seenIds.add(id)
        for (const print of prints) seenPrints.add(print)
      } else {
        skipped[name]++
      }
    }
  }

  const sum = (counts: Record<string, number>) =>
    Object.values(counts).reduce((total, value) => total + value, 0)

  return c.json({
    ok: true,
    imported,
    skipped,
    importedTotal: sum(imported),
    skippedTotal: sum(skipped),
  })
})

export default data
