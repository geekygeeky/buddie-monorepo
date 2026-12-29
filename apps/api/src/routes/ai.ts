import { Hono } from "hono";
import type { AppEnv } from "../types";
import {
  estimateCredits,
  finalizeUsage,
  getCreditState,
  listUsage,
  refundCredits,
  reserveCredits,
} from "../lib/credits";
import { sanitizeRemindAt } from "../lib/reminders";
import { listActivity, loadWeeklyReport, saveWeeklyReport, weeklyReportPrompt, weekStart, getWeekActivity, dailyActivity } from "../lib/insights";

const ai = new Hono<AppEnv>();

const MODEL = "@cf/mistralai/mistral-small-3.1-24b-instruct";

type ExtractedTask = {
  title: string;
  kind: "task" | "follow_up" | "deadline";
  due: string | null;
  remindAt: string | null;
  priority: "low" | "medium" | "high";
  meta: string;
};

type ExtractedEvent = {
  title: string;
  date: string | null;
  time: string | null;
  duration: string | null;
  location: string | null;
  remindAt: string | null;
  meta: string;
};

type ExtractedNote = {
  title: string;
  body: string;
};

type Extraction = {
  summary: string;
  tasks: ExtractedTask[];
  events: ExtractedEvent[];
  notes: ExtractedNote[];
  people: string[];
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

function asString(value: unknown, max = 200): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

/** Accepts YYYY-MM-DD and returns it if it's a real date, otherwise null. */
function asDate(value: unknown): string | null {
  const raw = asString(value, 10);
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const parsed = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10) === raw ? raw : null;
}

/** Accepts HH:MM (24h) and returns it, otherwise null. */
function asTime(value: unknown): string | null {
  const raw = asString(value, 5);
  if (!raw || !/^([01]\d|2[0-3]):[0-5]\d$/.test(raw)) return null;
  return raw;
}

/** Milliseconds that the given timezone is offset from UTC at a specific instant. */
function tzOffsetMs(date: Date, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(date);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    const asUtc = Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour") % 24,
      get("minute"),
      get("second"),
    );
    return asUtc - date.getTime();
  } catch {
    return 0;
  }
}

/**
 * Converts a reminder timestamp into an absolute UTC ISO timestamp.
 *
 * The model is asked for a wall-clock time in the user's timezone
 * ("YYYY-MM-DDTHH:MM"). Anything with a trailing timezone designator is
 * stripped first so the result is always interpreted in the user's timezone.
 * The model is unreliable at computing UTC offsets itself.
 */
function localToUtcIso(value: unknown, timeZone: string): string | null {
  const raw = asString(value, 40);
  if (!raw) return null;

  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(raw);
  if (!match) return null;
  const [y, mo, d, h, mi] = match.slice(1).map(Number);
  const utcGuess = Date.UTC(y, mo - 1, d, h, mi);
  if (Number.isNaN(utcGuess)) return null;

  // Apply the zone offset, then refine once so DST boundaries resolve correctly.
  let instant = utcGuess - tzOffsetMs(new Date(utcGuess), timeZone);
  const refined = utcGuess - tzOffsetMs(new Date(instant), timeZone);
  if (refined !== instant) instant = refined;
  return new Date(instant).toISOString();
}

function asPriority(value: unknown): "low" | "medium" | "high" {
  return value === "low" || value === "high" ? value : "medium";
}

function normalizeExtraction(parsed: Record<string, unknown> | null, timeZone: string): Extraction {
  const rawTasks = Array.isArray(parsed?.tasks) ? parsed.tasks : [];
  const rawEvents = Array.isArray(parsed?.events) ? parsed.events : [];
  const rawNotes = Array.isArray(parsed?.notes) ? parsed.notes : [];
  const rawPeople = Array.isArray(parsed?.people) ? parsed.people : [];

  const tasks: ExtractedTask[] = rawTasks
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .slice(0, 8)
    .map((item) => {
      const kind: ExtractedTask["kind"] =
        item.kind === "follow_up" || item.kind === "deadline"
          ? item.kind
          : "task";
      return {
        title: asString(item.title, 140) ?? "",
        kind,
        due: asDate(item.due),
        remindAt: sanitizeRemindAt(localToUtcIso(item.remindAt, timeZone)),
        priority: asPriority(item.priority),
        meta: asString(item.meta, 80) ?? "",
      };
    })
    .filter((task) => task.title);

  const events: ExtractedEvent[] = rawEvents
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .slice(0, 6)
    .map((item) => ({
      title: asString(item.title, 140) ?? "",
      date: asDate(item.date),
      time: asTime(item.time),
      duration: asString(item.duration, 24),
      location: asString(item.location, 120),
      remindAt: sanitizeRemindAt(localToUtcIso(item.remindAt, timeZone)),
      meta: asString(item.meta, 80) ?? "",
    }))
    .filter((event) => event.title);

  const notes: ExtractedNote[] = rawNotes
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .slice(0, 3)
    .map((item) => ({
      title: asString(item.title, 80) ?? "Captured note",
      body: asString(item.body, 4000) ?? "",
    }))
    .filter((note) => note.body);

  const people = rawPeople
    .filter((person): person is string => typeof person === "string")
    .map((person) => person.trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 8);

  return {
    summary: asString(parsed?.summary, 200) ?? "",
    tasks,
    events,
    notes,
    people,
  };
}

/** Formats a YYYY-MM-DD date in a timezone. */
function dateInTimeZone(date: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    return `${get("year")}-${get("month")}-${get("day")}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

type DayAnchor = { weekday: string; ymd: string };

/** Next 8 calendar days in the user's timezone, with weekday names. */
function dayAnchors(now: Date, timeZone: string): DayAnchor[] {
  const out: DayAnchor[] = [];
  for (let offset = 0; offset < 8; offset++) {
    const day = new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);
    const ymd = dateInTimeZone(day, timeZone);
    const weekday = new Intl.DateTimeFormat("en-GB", {
      weekday: "long",
      timeZone: "UTC",
    }).format(new Date(`${ymd}T12:00:00Z`));
    out.push({ weekday, ymd });
  }
  return out;
}

/**
 * Rewrites relative date words in the capture into explicit ISO dates before
 * the model sees them, so weekday/relative math never depends on the model.
 * Example: "pay rent by Friday" -> "pay rent by Friday (2027-01-01)".
 */
function annotateRelativeDates(text: string, now: Date, timeZone: string): string {
  const anchors = dayAnchors(now, timeZone);
  const today = anchors[0]?.ymd;
  const tomorrow = anchors[1]?.ymd;

  const weekdayToDate = new Map<string, string>();
  for (const anchor of anchors) {
    const key = anchor.weekday.toLowerCase();
    if (!weekdayToDate.has(key)) weekdayToDate.set(key, anchor.ymd);
  }
  // Also map common 3-letter abbreviations (Mon, Tue, ...).
  for (const [name, ymd] of [...weekdayToDate]) {
    const short = name.slice(0, 3);
    if (!weekdayToDate.has(short)) weekdayToDate.set(short, ymd);
  }

  let out = text;

  // Longest phrases first, otherwise "tomorrow" inside "day after tomorrow"
  // would be annotated twice with two different dates.
  if (anchors[2]?.ymd) {
    out = out.replace(/\bday after tomorrow\b/gi, (match) => `${match} (${anchors[2].ymd})`);
  }
  if (tomorrow) {
    out = out.replace(/(?<!day after )\btomorrow\b/gi, (match) => `${match} (${tomorrow})`);
  }
  if (today) {
    out = out.replace(/\b(today|tonight|this evening|this afternoon|this morning)\b/gi, (match) => `${match} (${today})`);
  }

  // Weekday names (optionally prefixed by "next"/"this"/"on"). Skip ones that
  // already carry an explicit date in parentheses right after.
  out = out.replace(
    /\b(?:(next|this|coming|on)\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b(\s*\((\d{4}-\d{2}-\d{2})\))?/gi,
    (match, prefix: string | undefined, name: string, paren: string | undefined, existing: string | undefined) => {
      if (existing) return match;
      const key = name.toLowerCase();
      const base = weekdayToDate.get(key) ?? weekdayToDate.get(key.slice(0, 3));
      if (!base) return match;
      // "next Friday" means the occurrence in the following week when today is
      // not that weekday yet; keep it simple: next occurrence strictly after today.
      let resolved = base;
      if (prefix && /^next$/i.test(prefix)) {
        const index = anchors.findIndex((a) => a.ymd === base);
        const later = anchors.slice(index + 1).find((a) => a.weekday.toLowerCase().startsWith(key.slice(0, 3)));
        if (later) resolved = later.ymd;
      }
      return `${match} (${resolved})`;
    },
  );

  return out;
}

/** Builds a lookup of the next 8 days (weekday + date) in the user's timezone. */
function calendarAnchors(now: Date, timeZone: string): string {
  const lines: string[] = [];
  for (let offset = 0; offset < 8; offset++) {
    const day = new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);
    const ymd = dateInTimeZone(day, timeZone);
    // Weekday of the calendar date (noon UTC avoids DST edge cases).
    const weekday = new Intl.DateTimeFormat("en-GB", {
      weekday: "long",
      timeZone: "UTC",
    }).format(new Date(`${ymd}T12:00:00Z`));
    const label = offset === 0 ? "today" : offset === 1 ? "tomorrow" : offset === 2 ? "day after tomorrow" : "";
    lines.push(`- ${label ? `${label}: ` : ""}${weekday} ${ymd}`);
  }
  return lines.join("\n");
}

function systemPrompt(nowIso: string, timezone: string, localNow: string, anchors: string): string {
  return `You are Buddie's capture parser. You turn messy, multi-topic notes into clean, separate items. Return strict JSON only. No markdown fences, no commentary.

Current moment: ${nowIso} (user timezone: ${timezone}; local time: ${localNow}).
Use this exact calendar when resolving relative dates (do not calculate weekdays yourself):
${anchors}
Resolve every relative date against the calendar above in the user's timezone. Output dates as YYYY-MM-DD and times as 24-hour HH:MM.
- "today" = first line, "tomorrow" = second line.
- A bare weekday name ("Friday", "on Monday") = the FIRST line above whose weekday matches that name. Never guess the date for a weekday; copy it from the calendar.
- A date must be on or after the first line (today).

Return exactly this JSON shape:
{
  "summary": "one short sentence describing what the capture is about",
  "tasks": [{"title":"...","kind":"task|follow_up|deadline","due":"YYYY-MM-DD or null","remindAt":"YYYY-MM-DDTHH:MM or null","priority":"low|medium|high","meta":"short context"}],
  "events": [{"title":"...","date":"YYYY-MM-DD or null","time":"HH:MM or null","duration":"30 min or null","location":"... or null","remindAt":"YYYY-MM-DDTHH:MM or null","meta":"short context"}],
  "notes": [{"title":"...","body":"..."}],
  "people": ["Name"]
}

Classification rules. This is the most important part:
- An EVENT is a scheduled occurrence with a date and/or a clock time that the user attends or that happens to them: meetings, appointments, dinners, flights, birthdays, "standup tomorrow 9:30", "lunch with Ada at noon", "dentist at 3pm". Events belong ONLY in "events", never in "tasks" or "notes".
- A TASK is something the user must DO. If the phrasing is an imperative aimed at the user ("call mum", "email Sarah", "send the invoice", "follow up with the landlord", "renew passport"), it is a TASK, even when it mentions a day or time ("call mum tonight" is a task due today, not an event). Tasks go ONLY in "tasks".
  - If a task has a deadline or due date, set "due" to that date. "kind" is "deadline" when there is a hard due date, "follow_up" when it is waiting on someone else, otherwise "task".
  - Put high priority only when the text signals urgency (ASAP, urgent, important, today).
- A NOTE is information with no action and no time: reference details, ideas, summaries, links, numbers, passwords. Notes go ONLY in "notes". Do not duplicate a task/event into notes.
- "people" lists distinct human names mentioned anywhere (first names are fine), excluding the user.

Date handling:
- "next week" = the same weekday 7 days from today. "next month" = the same day-of-month one calendar month from today. "in N days" = today + N days.
- Never output a date before today.

Reminder rules:
- "remindAt" is a local wall-clock date and time in the user's timezone, formatted exactly "YYYY-MM-DDTHH:MM". Never add "Z" or a UTC offset; the server converts it.
- When a task has a due date and time in the text (e.g. "by 5pm"), or the text says "remind me", set "remindAt" to that date/time.
- When an event has a date and time and the user says "remind me" or it is clearly an appointment/meeting, set "remindAt" to 10 minutes before the start.
- Use null when there is no reminder intent and no time to anchor it.

Complex-sentence handling:
- A single sentence can contain several items. Split them into the right buckets ("Lunch with Ada at noon tomorrow, and send her the deck before then" -> one event + one task).
- Keep titles short and concrete (imperative for tasks, plain noun phrase for events). Do not include the date/time words in the title; put them in the date/time fields.
- Do not invent details. Use null for unknown fields.
- If the text contains nothing actionable, return empty arrays and a summary.

Respond with JSON only.`;
}

ai.post("/extract", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "Sign in first." }, 401);
  if (!c.env.AI) return c.json({ error: "AI is not available here." }, 503);

  const input = await c.req
    .json<{ text?: unknown; timezone?: unknown }>()
    .catch(() => null);
  const text =
    typeof input?.text === "string" ? input.text.trim().slice(0, 8000) : "";
  if (!text) return c.json({ error: "Nothing to extract." }, 400);

  const timezone =
    typeof input?.timezone === "string" && input.timezone.length <= 80
      ? input.timezone
      : "UTC";

  const now = new Date();
  let localNow = now.toISOString();
  try {
    localNow = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(now);
  } catch {
    localNow = now.toISOString();
  }

  const cost = estimateCredits("extract", text.length);
  const reservation = await reserveCredits(
    c.env.DB,
    c.env,
    user.id,
    "extract",
    MODEL,
    cost,
  );
  if (!reservation.ok) {
    return c.json(
      { error: reservation.error, credits: reservation.state },
      reservation.status,
    );
  }

  let result: unknown;
  try {
    result = await c.env.AI.run(MODEL, {
      messages: [
        {
          role: "system",
          content: systemPrompt(now.toISOString(), timezone, localNow, calendarAnchors(now, timezone)),
        },
        {
          role: "user",
          content: `Parse this capture into tasks, events, notes and people.\nAny date written in parentheses right after a date word is the resolved date. Use it verbatim.\n\nCapture:\n${annotateRelativeDates(text, now, timezone)}`,
        },
      ],
      max_tokens: 900,
      temperature: 0.1,
    });
  } catch (err) {
    console.error(err);
    await refundCredits(c.env.DB, user.id, reservation.usageId, "ai_error");
    return c.json(
      { error: "Couldn't reach the AI service. Try again in a moment." },
      502,
    );
  }

  await finalizeUsage(c.env.DB, reservation.usageId, "charged");

  const responseText =
    typeof result === "object" &&
    result &&
    "response" in result &&
    typeof (result as { response: unknown }).response === "string"
      ? (result as { response: string }).response
      : "";

  const parsed = parseJsonObject(responseText);
  const extraction = normalizeExtraction(parsed, timezone);

  // Backwards-compatible flat list of suggested actions for older clients.
  const actions = [
    ...extraction.tasks.map((task) => ({
      title: task.title,
      kind: task.kind,
      meta: task.meta || (task.due ? `Due ${task.due}` : ""),
    })),
    ...extraction.events.map((event) => ({
      title: event.title,
      kind: "event",
      meta: event.meta || [event.date, event.time].filter(Boolean).join(" "),
    })),
  ];

  return c.json({
    summary: extraction.summary,
    tasks: extraction.tasks,
    events: extraction.events,
    notes: extraction.notes,
    people: extraction.people,
    actions,
  });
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

  const cost = estimateCredits("briefing", prompt.length);
  const reservation = await reserveCredits(
    c.env.DB,
    c.env,
    user.id,
    "briefing",
    MODEL,
    cost,
  );
  if (!reservation.ok) {
    return c.json(
      { error: reservation.error, credits: reservation.state },
      reservation.status,
    );
  }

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
    await refundCredits(c.env.DB, user.id, reservation.usageId, "ai_error");
    return c.json({ error: "Couldn't generate a briefing right now." }, 502);
  }

  await finalizeUsage(c.env.DB, reservation.usageId, "charged");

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

ai.get("/credits", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "Sign in first." }, 401);
  const state = await getCreditState(c.env.DB, c.env, user.id);
  return c.json(state);
});

/** Activity history + the saved weekly report for Insights. */
ai.get("/insights", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "Sign in first." }, 401);
  const requested = Number(c.req.query("days") ?? 84);
  const days = Number.isFinite(requested) ? Math.max(7, Math.min(365, Math.floor(requested))) : 84;
  const [activity, daily, weekCounts, report] = await Promise.all([
    listActivity(c.env.DB, user.id, days, 120),
    dailyActivity(c.env.DB, user.id, days),
    getWeekActivity(c.env.DB, user.id, weekStart()),
    loadWeeklyReport(c.env.DB, user.id),
  ]);
  return c.json({ daily, activity, weekCounts, report, weekStart: weekStart() });
});

/** Generates (or regenerates) this week's AI review and saves it. */
ai.post("/report", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "Sign in first." }, 401);
  if (!c.env.AI) return c.json({ error: "AI is not available here." }, 503);

  const input = await c.req
    .json<{ name?: unknown; week?: unknown }>()
    .catch(() => null);
  const name =
    typeof input?.name === "string" && input.name.trim()
      ? input.name.trim().slice(0, 80)
      : "there";
  const week =
    typeof input?.week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.week)
      ? input.week
      : weekStart();

  const today = new Date().toISOString().slice(0, 10);
  const [tasksResult, weekCounts, activity] = await Promise.all([
    c.env.DB.prepare(
      "SELECT title, project, done, due FROM tasks WHERE user_id = ? LIMIT 500",
    )
      .bind(user.id)
      .all<{ title: string; project: string; done: number; due: string | null }>(),
    getWeekActivity(c.env.DB, user.id, week),
    listActivity(c.env.DB, user.id, 7, 30),
  ]);

  const tasks = tasksResult.results;
  const done = tasks.filter((task) => Boolean(task.done)).length;
  const open = tasks.length - done;
  const overdue = tasks.filter(
    (task) => !task.done && task.due && task.due < today,
  ).length;
  const projectMap = new Map<string, { done: number; total: number }>();
  for (const task of tasks) {
    const key = task.project || "Personal";
    const entry = projectMap.get(key) ?? { done: 0, total: 0 };
    entry.total += 1;
    if (task.done) entry.done += 1;
    projectMap.set(key, entry);
  }
  const stats = {
    done,
    open,
    overdue,
    completion: tasks.length === 0 ? 0 : Math.round((done / tasks.length) * 100),
    weekActivity: weekCounts,
    projects: [...projectMap.entries()]
      .map(([projectName, value]) => ({ name: projectName, ...value }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 6),
    recent: activity.slice(0, 12).map((item) => ({
      kind: item.kind,
      title: item.title ?? "",
      date: item.createdAt.slice(0, 10),
    })),
  };

  const prompt = weeklyReportPrompt(name, week, stats);
  const cost = estimateCredits("report", prompt.length);
  const reservation = await reserveCredits(
    c.env.DB,
    c.env,
    user.id,
    "report",
    MODEL,
    cost,
  );
  if (!reservation.ok) {
    return c.json(
      { error: reservation.error, credits: reservation.state },
      reservation.status,
    );
  }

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
      max_tokens: 500,
      temperature: 0.3,
    });
  } catch (err) {
    console.error(err);
    await refundCredits(c.env.DB, user.id, reservation.usageId, "ai_error");
    return c.json(
      { error: "Couldn't generate your weekly report right now." },
      502,
    );
  }

  await finalizeUsage(c.env.DB, reservation.usageId, "charged");

  const responseText =
    typeof result === "object" &&
    result &&
    "response" in result &&
    typeof (result as { response: unknown }).response === "string"
      ? (result as { response: string }).response
      : "";
  const parsed = parseJsonObject(responseText);

  const asList = (value: unknown, max: number): string[] =>
    Array.isArray(value)
      ? value
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, max)
      : [];

  const report = await saveWeeklyReport(c.env.DB, user.id, {
    weekStart: week,
    headline:
      asString(parsed?.headline, 90) ?? "A steady week. Keep going.",
    summary:
      asString(parsed?.summary, 400) ??
      "Keep ticking off what matters and the rest will follow.",
    wins: asList(parsed?.wins, 3),
    recommendations: asList(parsed?.recommendations, 3),
    focus: asString(parsed?.focus, 80) ?? "",
    model: MODEL,
  });

  return c.json({ report, stats });
});

ai.get("/credits/usage", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "Sign in first." }, 401);
  const limit = Number(c.req.query("limit") ?? 50);
  const [state, usage] = await Promise.all([
    getCreditState(c.env.DB, c.env, user.id),
    listUsage(c.env.DB, user.id, Number.isFinite(limit) ? limit : 50),
  ]);
  return c.json({ ...state, usage });
});

export default ai;
