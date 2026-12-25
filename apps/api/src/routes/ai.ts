import { Hono } from "hono";
import type { AppEnv } from "../types";

const ai = new Hono<AppEnv>();

const MODEL = "@cf/mistralai/mistral-small-3.1-24b-instruct";

type Suggestion = {
  title: string;
  kind: string;
  meta: string;
};

function parseJsonObject(text: string): Record<string, unknown> | null {
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) return null;
  try {
    const parsed: unknown = JSON.parse(cleaned.slice(start, end + 1));
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

ai.post("/extract", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "Sign in first." }, 401);
  if (!c.env.AI) return c.json({ error: "AI is not available here." }, 503);

  const input = await c.req.json<{ text?: unknown }>().catch(() => null);
  const text =
    typeof input?.text === "string" ? input.text.trim().slice(0, 8000) : "";
  if (!text) return c.json({ error: "Nothing to extract." }, 400);

  // Note: AI credits are not metered yet - wire this to the credit ledger before launch.
  let result: unknown;
  try {
    result = await c.env.AI.run(MODEL, {
      messages: [
        {
          role: "system",
          content:
            "You turn messy notes into structured next steps. Return strict JSON only. No markdown fences.",
        },
        {
          role: "user",
          content: `Extract action items and people from this text.
Return JSON with this shape:
{"actions":[{"title":"...","kind":"task|follow_up|deadline|event","meta":"short context"}],"people":["Name"]}
Rules: max 6 actions, max 6 people. Keep titles short and concrete. If nothing is found, return empty arrays.

Text:
${text}`,
        },
      ],
      max_tokens: 500,
      temperature: 0.2,
    });
  } catch (err) {
    console.error(err);
    return c.json(
      { error: "Couldn't reach the AI service. Try again in a moment." },
      502,
    );
  }

  const responseText =
    typeof result === "object" &&
    result &&
    "response" in result &&
    typeof (result as { response: unknown }).response === "string"
      ? (result as { response: string }).response
      : "";

  const parsed = parseJsonObject(responseText);
  const actions: Suggestion[] = Array.isArray(parsed?.actions)
    ? parsed.actions
        .filter(
          (action): action is Record<string, unknown> =>
            Boolean(action) && typeof action === "object",
        )
        .slice(0, 6)
        .map((action) => ({
          title:
            typeof action.title === "string" ? action.title.slice(0, 140) : "",
          kind:
            typeof action.kind === "string" ? action.kind.slice(0, 24) : "task",
          meta: typeof action.meta === "string" ? action.meta.slice(0, 80) : "",
        }))
        .filter((action) => action.title)
    : [];

  const people = Array.isArray(parsed?.people)
    ? parsed.people
        .filter((person): person is string => typeof person === "string")
        .slice(0, 6)
    : [];

  return c.json({ actions, people });
});

ai.post("/briefing", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "Sign in first." }, 401);
  if (!c.env.AI) return c.json({ error: "AI is not available here." }, 503);

  const input = await c.req
    .json<{
      name?: unknown;
      tasks?: unknown;
      events?: unknown;
      inbox?: unknown;
    }>()
    .catch(() => null);
  const name =
    typeof input?.name === "string" ? input.name.slice(0, 80) : "there";
  const tasks = Array.isArray(input?.tasks) ? input.tasks.slice(0, 20) : [];
  const events = Array.isArray(input?.events) ? input.events.slice(0, 20) : [];
  const inbox = Array.isArray(input?.inbox) ? input.inbox.slice(0, 20) : [];

  const prompt = `Create a short daily briefing for ${name}.
Return JSON only: {"briefing":"...","focus":["..."],"nudge":"..."}
Rules:
- briefing: 1-2 short sentences, practical and calm.
- focus: up to 3 concrete next actions, short.
- nudge: one gentle helpful suggestion, short.
No markdown fences.

Tasks: ${JSON.stringify(tasks)}
Events: ${JSON.stringify(events)}
Inbox: ${JSON.stringify(inbox)}`;

  let result: unknown;
  try {
    result = await c.env.AI.run(MODEL, {
      messages: [
        {
          role: "system",
          content:
            "You are Buddie, a calm personal assistant. Return strict JSON only.",
        },
        { role: "user", content: prompt },
      ],
      max_tokens: 400,
      temperature: 0.2,
    });
  } catch (err) {
    console.error(err);
    return c.json({ error: "Couldn't generate a briefing right now." }, 502);
  }

  const responseText =
    typeof result === "object" &&
    result &&
    "response" in result &&
    typeof (result as { response: unknown }).response === "string"
      ? (result as { response: string }).response
      : "";

  const parsed = parseJsonObject(responseText);
  const focus = Array.isArray(parsed?.focus)
    ? parsed.focus
        .filter((v): v is string => typeof v === "string")
        .map((v) => v.trim())
        .filter(Boolean)
        .slice(0, 3)
    : [];

  return c.json({
    briefing:
      typeof parsed?.briefing === "string" ? parsed.briefing.trim() : "",
    focus,
    nudge: typeof parsed?.nudge === "string" ? parsed.nudge.trim() : "",
  });
});

export default ai;
