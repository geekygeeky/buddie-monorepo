/**
 * Week math and the weekly-report prompt. Kept free of imports so it can be
 * exercised directly by the plain Node test script.
 */

export type ReportStats = {
  done: number
  open: number
  overdue: number
  completion: number
  weekActivity: Record<string, number>
  projects: Array<{ name: string; done: number; total: number }>
  recent: Array<{ kind: string; title: string; date: string }>
}

/** Monday of the week containing `date`, as YYYY-MM-DD (UTC). */
export function weekStart(date: Date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  const day = d.getUTCDay() // 0 = Sunday
  const diff = (day + 6) % 7 // days since Monday
  d.setUTCDate(d.getUTCDate() - diff)
  return d.toISOString().slice(0, 10)
}

/** Adds `days` to a YYYY-MM-DD string. */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Builds the prompt for the weekly AI report from real stats and activity. */
export function weeklyReportPrompt(name: string, week: string, stats: ReportStats): string {
  return `Write a short weekly review for ${name} for the week starting ${week} (Monday, UTC).
Return JSON only with this exact shape:
{"headline":"...","summary":"...","wins":["..."],"recommendations":["..."],"focus":"..."}
Rules:
- headline: one short encouraging sentence (max 70 characters).
- summary: 2-3 calm, practical sentences about the week's activity.
- wins: up to 3 concrete wins from the activity counts.
- recommendations: up to 3 specific, actionable suggestions for next week based on open/overdue tasks and activity.
- focus: one short priority for next week (max 60 characters).
- Use only the data below. Do not invent numbers. No markdown fences.

Stats: ${JSON.stringify(stats)}`
}
