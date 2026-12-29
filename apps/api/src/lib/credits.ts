import type { AppEnv } from '../types'
import { uuidv7 } from './id'

export type Plan = 'free' | 'pro' | 'momentum'

/** Human-facing plan names, kept in one place so the UI matches the billing page. */
export const PLAN_NAMES: Record<Plan, string> = {
  free: 'Free',
  pro: 'Buddie Pro',
  momentum: 'Momentum',
}

/**
 * Maps whatever is stored in `user_credits.plan` to a known plan. Older rows
 * store the single generic 'paid' tier, which is Buddie Pro.
 */
export function normalizePlan(value: unknown): Plan {
  if (value === 'momentum') return 'momentum'
  if (value === 'pro' || value === 'paid') return 'pro'
  return 'free'
}

function intEnv(value: string | undefined, fallback: number): number {
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback
}

/**
 * Daily usage allowance included with the plan.
 * Free: 5, Buddie Pro: 25, Momentum: 50.
 */
export function getDailyAllowance(env: AppEnv['Bindings'], plan: Plan): number {
  if (plan === 'momentum') return intEnv(env.AI_DAILY_ALLOWANCE_MOMENTUM, 50)
  if (plan === 'pro') {
    // `AI_DAILY_ALLOWANCE_PAID` is the older name for the Pro allowance.
    return intEnv(env.AI_DAILY_ALLOWANCE_PRO ?? env.AI_DAILY_ALLOWANCE_PAID, 25)
  }
  return intEnv(env.AI_DAILY_ALLOWANCE_FREE, 5)
}

export function estimateCredits(feature: 'extract' | 'briefing' | 'report', inputChars: number): number {
  // Minimum 1 credit always, no floats. Heavier inputs cost a bit more.
  const base = feature === 'briefing' ? 2 : feature === 'report' ? 3 : 1
  const extra = inputChars > 4000 ? 2 : inputChars > 1500 ? 1 : 0
  return Math.max(1, base + extra)
}

/** UTC day key, e.g. "2026-12-26". Allowance resets at 00:00 UTC. */
export function currentPeriod(): string {
  return new Date().toISOString().slice(0, 10)
}

export async function ensureCreditRow(db: D1Database, userId: string): Promise<void> {
  await db
    .prepare(
      "INSERT OR IGNORE INTO user_credits (user_id, balance, plan, updated_at) VALUES (?, 0, 'free', datetime('now'))",
    )
    .bind(userId)
    .run()
}

async function ensureAllowanceRow(db: D1Database, userId: string, period: string): Promise<void> {
  await db
    .prepare('INSERT OR IGNORE INTO ai_allowance (user_id, period, used) VALUES (?, ?, 0)')
    .bind(userId, period)
    .run()
}

export type CreditState = {
  plan: Plan
  planName: string
  period: string
  allowanceLimit: number
  allowanceUsed: number
  allowanceRemaining: number
  balance: number
  usedToday: number
}

export async function getCreditState(
  db: D1Database,
  env: AppEnv['Bindings'],
  userId: string,
): Promise<CreditState> {
  await ensureCreditRow(db, userId)
  const period = currentPeriod()
  await ensureAllowanceRow(db, userId, period)

  const row = await db
    .prepare('SELECT balance, plan FROM user_credits WHERE user_id = ?')
    .bind(userId)
    .first<{ balance: number; plan: string }>()
  const plan: Plan = normalizePlan(row?.plan)
  const balance = Math.max(0, Math.floor(Number(row?.balance ?? 0)))
  const allowanceLimit = getDailyAllowance(env, plan)

  const allowanceRow = await db
    .prepare('SELECT used FROM ai_allowance WHERE user_id = ? AND period = ?')
    .bind(userId, period)
    .first<{ used: number }>()
  const allowanceUsed = Math.max(0, Math.floor(Number(allowanceRow?.used ?? 0)))
  const allowanceRemaining = Math.max(0, allowanceLimit - allowanceUsed)

  const usedRow = await db
    .prepare(
      "SELECT COALESCE(SUM(credits), 0) AS used FROM ai_usage WHERE user_id = ? AND status IN ('reserved','charged') AND date(created_at) = date('now')",
    )
    .bind(userId)
    .first<{ used: number }>()
  const usedToday = Math.max(0, Math.floor(Number(usedRow?.used ?? 0)))

  return {
    plan,
    planName: PLAN_NAMES[plan],
    period,
    allowanceLimit,
    allowanceUsed,
    allowanceRemaining,
    balance,
    usedToday,
  }
}

export type ReserveResult =
  | {
      ok: true
      usageId: string
      charged: number
      fromAllowance: number
      fromBalance: number
      state: CreditState
    }
  | { ok: false; status: 402; error: string; state: CreditState }

/**
 * Reserves credits for an AI call. Today's plan allowance is consumed first;
 * any excess is deducted from the user's purchased credit balance.
 */
export async function reserveCredits(
  db: D1Database,
  env: AppEnv['Bindings'],
  userId: string,
  feature: 'extract' | 'briefing' | 'report',
  model: string,
  cost: number,
): Promise<ReserveResult> {
  const credits = Math.max(1, Math.floor(cost))
  const before = await getCreditState(db, env, userId)

  const allowancePart = Math.min(credits, before.allowanceRemaining)
  const balancePart = credits - allowancePart

  if (balancePart > before.balance) {
    const msg =
      before.allowanceRemaining === 0 && before.balance === 0
        ? `You've used today's ${before.allowanceLimit}-credit allowance and have no purchased credits left. Your allowance resets at 00:00 UTC, or get more credits in Plan & credits.`
        : `Not enough credits. This action needs ${credits} credit${credits === 1 ? '' : 's'}, and you have ${before.allowanceRemaining} left in today's allowance${before.balance > 0 ? ` plus ${before.balance} purchased credit${before.balance === 1 ? '' : 's'}` : ''}.`
    return { ok: false, status: 402, error: msg, state: before }
  }

  // Use today's allowance first.
  let fromAllowance = 0
  if (allowancePart > 0) {
    const updated = await db
      .prepare(
        'UPDATE ai_allowance SET used = used + ? WHERE user_id = ? AND period = ? AND used + ? <= ?',
      )
      .bind(allowancePart, userId, before.period, allowancePart, before.allowanceLimit)
      .run()
    const changes = Number((updated.meta as { changes?: number } | undefined)?.changes ?? 0)
    if (changes >= 1) fromAllowance = allowancePart
  }

  // Anything beyond the allowance comes from the purchased balance.
  const fromBalance = credits - fromAllowance
  if (fromBalance > 0) {
    const updated = await db
      .prepare(
        "UPDATE user_credits SET balance = balance - ?, updated_at = datetime('now') WHERE user_id = ? AND balance >= ?",
      )
      .bind(fromBalance, userId, fromBalance)
      .run()
    const changes = Number((updated.meta as { changes?: number } | undefined)?.changes ?? 0)
    if (changes < 1) {
      if (fromAllowance > 0) {
        await db
          .prepare(
            'UPDATE ai_allowance SET used = MAX(0, used - ?) WHERE user_id = ? AND period = ?',
          )
          .bind(fromAllowance, userId, before.period)
          .run()
      }
      const state = await getCreditState(db, env, userId)
      return { ok: false, status: 402, error: 'Not enough credits.', state }
    }
  }

  const usageId = uuidv7()
  await db
    .prepare(
      "INSERT INTO ai_usage (id, user_id, feature, model, credits, status, note, allowance_credits, balance_credits) VALUES (?, ?, ?, ?, ?, 'reserved', NULL, ?, ?)",
    )
    .bind(usageId, userId, feature, model, credits, fromAllowance, fromBalance)
    .run()

  const state = await getCreditState(db, env, userId)
  return {
    ok: true,
    usageId,
    charged: credits,
    fromAllowance,
    fromBalance,
    state,
  }
}

export async function finalizeUsage(
  db: D1Database,
  usageId: string,
  status: 'charged' | 'refunded' | 'failed',
  note?: string,
) {
  await db
    .prepare('UPDATE ai_usage SET status = ?, note = ? WHERE id = ?')
    .bind(status, note ?? null, usageId)
    .run()
}

/** Refunds a failed call back to whichever bucket it came from. */
export async function refundCredits(
  db: D1Database,
  userId: string,
  usageId: string,
  note?: string,
) {
  const row = await db
    .prepare(
      'SELECT status, allowance_credits AS allowanceCredits, balance_credits AS balanceCredits, created_at AS createdAt FROM ai_usage WHERE id = ? AND user_id = ?',
    )
    .bind(usageId, userId)
    .first<{
      status: string
      allowanceCredits: number
      balanceCredits: number
      createdAt: string
    }>()
  if (!row || row.status !== 'reserved') return

  const allowancePart = Math.max(0, Math.floor(Number(row.allowanceCredits ?? 0)))
  const balancePart = Math.max(0, Math.floor(Number(row.balanceCredits ?? 0)))
  const period = String(row.createdAt ?? '').slice(0, 10)

  if (allowancePart > 0 && period) {
    await db
      .prepare('UPDATE ai_allowance SET used = MAX(0, used - ?) WHERE user_id = ? AND period = ?')
      .bind(allowancePart, userId, period)
      .run()
  }
  if (balancePart > 0) {
    await db
      .prepare("UPDATE user_credits SET balance = balance + ?, updated_at = datetime('now') WHERE user_id = ?")
      .bind(balancePart, userId)
      .run()
  }
  await finalizeUsage(db, usageId, 'refunded', note)
}

export async function listUsage(db: D1Database, userId: string, limit = 50) {
  const { results } = await db
    .prepare(
      'SELECT id, feature, model, credits, status, note, allowance_credits AS allowanceCredits, balance_credits AS balanceCredits, created_at AS createdAt FROM ai_usage WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
    )
    .bind(userId, Math.max(1, Math.min(200, Math.floor(limit))))
    .all<{
      id: string
      feature: string
      model: string
      credits: number
      status: string
      note: string | null
      allowanceCredits: number
      balanceCredits: number
      createdAt: string
    }>()
  return results
}
