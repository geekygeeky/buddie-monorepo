import { uuidv7 } from './id'
import { addDays, weekStart, weeklyReportPrompt, type ReportStats } from './insights-prompt'

export { addDays, weekStart, weeklyReportPrompt, type ReportStats } from './insights-prompt'

export type ActivityKind =
  | 'task_created'
  | 'task_completed'
  | 'note_created'
  | 'inbox_processed'
  | 'event_created'
  | 'person_created'

export type ActivityRow = {
  id: string
  kind: string
  entityId: string | null
  title: string | null
  createdAt: string
}

export type WeeklyReport = {
  weekStart: string
  headline: string
  summary: string
  wins: string[]
  recommendations: string[]
  focus: string
  model: string
  createdAt: string
}

function parseJsonStringArray(value: unknown): string[] {
  if (typeof value !== 'string' || !value) return []
  try {
    const parsed: unknown = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : []
  } catch {
    return []
  }
}

export async function listActivity(
  db: D1Database,
  userId: string,
  days = 84,
  limit = 200,
): Promise<ActivityRow[]> {
  const since = addDays(new Date().toISOString().slice(0, 10), -(Math.max(1, Math.min(days, 365)) - 1))
  const { results } = await db
    .prepare(
      'SELECT id, kind, entity_id AS entityId, title, created_at AS createdAt FROM activity WHERE user_id = ? AND substr(created_at, 1, 10) >= ? ORDER BY created_at DESC LIMIT ?',
    )
    .bind(userId, since, Math.max(1, Math.min(limit, 500)))
    .all<ActivityRow>()
  return results
}

/** Daily activity counts for the last `days` days, keyed by YYYY-MM-DD. */
export async function dailyActivity(
  db: D1Database,
  userId: string,
  days = 84,
): Promise<{ date: string; count: number }[]> {
  const today = new Date().toISOString().slice(0, 10)
  const span = Math.max(1, Math.min(days, 365))
  const since = addDays(today, -(span - 1))
  const { results } = await db
    .prepare(
      'SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count FROM activity WHERE user_id = ? AND substr(created_at, 1, 10) >= ? GROUP BY day',
    )
    .bind(userId, since)
    .all<{ day: string; count: number }>()
  const byDay = new Map(results.map((row) => [row.day, Number(row.count)]))

  const out: { date: string; count: number }[] = []
  for (let i = span - 1; i >= 0; i--) {
    const date = addDays(today, -i)
    out.push({ date, count: byDay.get(date) ?? 0 })
  }
  return out
}

/** Counts per activity kind for the current week (Monday to today, UTC). */
export async function getWeekActivity(
  db: D1Database,
  userId: string,
  week: string = weekStart(),
): Promise<Record<string, number>> {
  const end = addDays(week, 6)
  const { results } = await db
    .prepare(
      'SELECT kind, COUNT(*) AS count FROM activity WHERE user_id = ? AND substr(created_at, 1, 10) >= ? AND substr(created_at, 1, 10) <= ? GROUP BY kind',
    )
    .bind(userId, week, end)
    .all<{ kind: string; count: number }>()
  const counts: Record<string, number> = {}
  for (const row of results) counts[row.kind] = Number(row.count)
  return counts
}

function rowToReport(row: Record<string, unknown>): WeeklyReport {
  return {
    weekStart: String(row.weekStart ?? row.week_start ?? ''),
    headline: String(row.headline ?? ''),
    summary: String(row.summary ?? ''),
    wins: parseJsonStringArray(row.wins),
    recommendations: parseJsonStringArray(row.recommendations),
    focus: String(row.focus ?? ''),
    model: String(row.model ?? ''),
    createdAt: String(row.createdAt ?? row.created_at ?? ''),
  }
}

export async function loadWeeklyReport(
  db: D1Database,
  userId: string,
  week: string = weekStart(),
): Promise<WeeklyReport | null> {
  const row = await db
    .prepare(
      'SELECT week_start AS weekStart, headline, summary, wins, recommendations, focus, model, created_at AS createdAt FROM ai_reports WHERE user_id = ? AND week_start = ?',
    )
    .bind(userId, week)
    .first<Record<string, unknown>>()
  return row ? rowToReport(row) : null
}

export async function saveWeeklyReport(
  db: D1Database,
  userId: string,
  report: Omit<WeeklyReport, 'weekStart' | 'createdAt'> & { weekStart?: string },
): Promise<WeeklyReport> {
  const week = report.weekStart ?? weekStart()
  const createdAt = new Date().toISOString()
  await db
    .prepare(
      `INSERT INTO ai_reports (id, user_id, week_start, headline, summary, wins, recommendations, focus, model, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, week_start) DO UPDATE SET
         headline = excluded.headline,
         summary = excluded.summary,
         wins = excluded.wins,
         recommendations = excluded.recommendations,
         focus = excluded.focus,
         model = excluded.model,
         created_at = excluded.created_at`,
    )
    .bind(
      uuidv7(),
      userId,
      week,
      report.headline,
      report.summary,
      JSON.stringify(report.wins),
      JSON.stringify(report.recommendations),
      report.focus,
      report.model,
      createdAt,
    )
    .run()
  return { ...report, weekStart: week, createdAt }
}

