import { Hono } from 'hono'
import type { AppEnv } from '../types'

const ai = new Hono<AppEnv>()

const MODEL = '@cf/mistralai/mistral-small-3.1-24b-instruct'

type Suggestion = {
  title: string
  kind: string
  meta: string
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start === -1 || end === -1) return null
  try {
    const parsed: unknown = JSON.parse(cleaned.slice(start, end + 1))
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

ai.post('/extract', async (c) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'Sign in first.' }, 401)
  if (!c.env.AI) return c.json({ error: 'AI is not available here.' }, 503)

  const input = await c.req.json<{ text?: unknown }>().catch(() => null)
  const text = typeof input?.text === 'string' ? input.text.trim().slice(0, 8000) : ''
  if (!text) return c.json({ error: 'Nothing to extract.' }, 400)

  // Note: AI credits are not metered yet - wire this to the credit ledger before launch.
  let result: unknown
  try {
    result = await c.env.AI.run(MODEL, {
      messages: [
        {
          role: 'system',
          content:
            'You extract actionable items from a captured note. Reply with strict JSON only, no prose: ' +
            '{"actions":[{"title":"short imperative task","kind":"task|event|reminder|follow-up","meta":"date, person or context, or empty"}],"people":["names mentioned"]}. ' +
            'Use at most 6 actions. Never invent details that are not in the note.',
        },
        { role: 'user', content: text },
      ],
      max_tokens: 512,
    })
  } catch (error) {
    console.error('AI inference failed', error)
    return c.json({ error: 'The AI model is unavailable right now. Try again.' }, 502)
  }

  const output = result as {
    response?: unknown
    choices?: Array<{ message?: { content?: unknown } }>
  }
  const raw =
    typeof output.response === 'string'
      ? output.response
      : typeof output.choices?.[0]?.message?.content === 'string'
        ? output.choices[0].message.content
        : ''
  const parsed = parseJsonObject(raw)
  if (!parsed) return c.json({ error: 'The model returned something unreadable. Try again.' }, 502)

  const actions: Suggestion[] = Array.isArray(parsed.actions)
    ? parsed.actions
        .filter((action): action is Record<string, unknown> => Boolean(action) && typeof action === 'object')
        .slice(0, 6)
        .map((action) => ({
          title: typeof action.title === 'string' ? action.title.slice(0, 140) : '',
          kind: typeof action.kind === 'string' ? action.kind.slice(0, 24) : 'task',
          meta: typeof action.meta === 'string' ? action.meta.slice(0, 80) : '',
        }))
        .filter((action) => action.title)
    : []

  const people = Array.isArray(parsed.people)
    ? parsed.people.filter((person): person is string => typeof person === 'string').slice(0, 6)
    : []

  return c.json({ actions, people })
})

export default ai
