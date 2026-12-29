import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";
import Icon from "../../components/Icon";
import Sheet from "../../components/Sheet";
import { RoundCheck } from "../ui";
import {
  dueLabel,
  formatReminder,
  fromDateTimeLocal,
  isoDate,
  minReminderLocal,
  reminderTooSoon,
  toDateTimeLocal,
  type Priority,
  type Task,
} from "../../lib/data";
import { uid } from "../../lib/storage";
import { useSyncedCollection } from "../../lib/useSync";
import { useVanish } from "../../lib/useVanish";
import { EmptyState, PageHeader, ProgressBar } from "../ui";
import { toast } from "../../components/Toast";

type PomodoroMode = "focus" | "short" | "long";

const POMODORO_PRESETS: Record<PomodoroMode, { label: string; minutes: number }> = {
  focus: { label: "Focus", minutes: 25 },
  short: { label: "Short break", minutes: 5 },
  long: { label: "Long break", minutes: 15 },
};

const POMODORO_KEY = "buddie.pomodoro";

type PomodoroState = {
  mode: PomodoroMode;
  running: boolean;
  secondsLeft: number;
  endsAt: number | null;
};

function readPomodoro(): PomodoroState {
  try {
    const raw = localStorage.getItem(POMODORO_KEY);
    if (!raw) throw new Error("empty");
    const parsed = JSON.parse(raw) as Partial<PomodoroState>;
    const mode: PomodoroMode =
      parsed.mode === "short" || parsed.mode === "long" ? parsed.mode : "focus";
    const total = POMODORO_PRESETS[mode].minutes * 60;
    let secondsLeft =
      typeof parsed.secondsLeft === "number" && Number.isFinite(parsed.secondsLeft)
        ? Math.max(0, Math.min(total, Math.round(parsed.secondsLeft)))
        : total;
    let running = Boolean(parsed.running);
    const endsAt = typeof parsed.endsAt === "number" ? parsed.endsAt : null;
    if (running && endsAt) {
      secondsLeft = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
      if (secondsLeft === 0) running = false;
    }
    return { mode, running, secondsLeft, endsAt: running && endsAt ? endsAt : null };
  } catch {
    return { mode: "focus", running: false, secondsLeft: 25 * 60, endsAt: null };
  }
}

function writePomodoro(state: PomodoroState) {
  try {
    localStorage.setItem(POMODORO_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(Math.max(0, totalSeconds) / 60);
  const seconds = Math.max(0, totalSeconds) % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

type Filter = "all" | "today" | "upcoming" | "done";

const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "today", label: "Today" },
  { id: "upcoming", label: "Upcoming" },
  { id: "done", label: "Done" },
];

const priorityOptions: { id: Priority; label: string }[] = [
  { id: "low", label: "Low" },
  { id: "medium", label: "Medium" },
  { id: "high", label: "High" },
];

const priorityDot: Record<Priority, string> = {
  high: "bg-ember",
  medium: "bg-[#d9a441]",
  low: "bg-[#8ea88f]",
};

export default function Tasks() {
  const {
    items: tasks,
    create,
    update,
    remove,
  } = useSyncedCollection<Task>("tasks", "buddie.tasks");
  const [filter, setFilter] = useState<Filter>("all");
  const [draft, setDraft] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [subtaskDraft, setSubtaskDraft] = useState("");
  const [expandedTaskIds, setExpandedTaskIds] = useState<Record<string, true>>({});
  const [expandedSubtaskIds, setExpandedSubtaskIds] = useState<Record<string, true>>({});
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const [pomodoroOpen, setPomodoroOpen] = useState(false);
  const [pomodoroFocus, setPomodoroFocus] = useState(false);
  const [keepAwake, setKeepAwake] = useState(true);
  const [wakeActive, setWakeActive] = useState(false);
  const [pomodoro, setPomodoro] = useState<PomodoroState>(() => readPomodoro());
  const { isVanishing, vanish } = useVanish(remove);
  const [searchParams, setSearchParams] = useSearchParams();
  const draftRef = useRef<HTMLTextAreaElement | null>(null);
  const subtaskDraftRef = useRef<HTMLTextAreaElement | null>(null);
  const pomodoroRef = useRef(pomodoro);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  pomodoroRef.current = pomodoro;

  const today = isoDate(new Date());
  const done = tasks.filter((task) => task.done).length;
  const progress = tasks.length === 0 ? 0 : (done / tasks.length) * 100;
  const selected = tasks.find((task) => task.id === selectedId) ?? null;

  useEffect(() => {
    writePomodoro(pomodoro);
  }, [pomodoro]);

  useEffect(() => {
    if (!pomodoroFocus) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPomodoroFocus(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [pomodoroFocus]);

  useEffect(() => {
    let cancelled = false;

    async function releaseWakeLock() {
      const lock = wakeLockRef.current;
      wakeLockRef.current = null;
      if (!lock) return;
      try {
        await lock.release();
      } catch {
        // ignore
      }
      if (!cancelled) setWakeActive(false);
    }

    async function requestWakeLock() {
      if (!pomodoroFocus || !keepAwake) {
        await releaseWakeLock();
        return;
      }
      if (document.visibilityState !== "visible") return;
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void>; addEventListener?: (type: string, cb: () => void) => void }> };
      };
      if (!nav.wakeLock?.request) {
        if (!cancelled) setWakeActive(false);
        return;
      }
      try {
        const lock = await nav.wakeLock.request("screen");
        if (cancelled) {
          await lock.release().catch(() => {});
          return;
        }
        wakeLockRef.current = lock;
        setWakeActive(true);
        lock.addEventListener?.("release", () => {
          if (wakeLockRef.current === lock) wakeLockRef.current = null;
          if (!cancelled) setWakeActive(false);
        });
      } catch {
        if (!cancelled) setWakeActive(false);
      }
    }

    void requestWakeLock();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void requestWakeLock();
      else void releaseWakeLock();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      void releaseWakeLock();
    };
  }, [pomodoroFocus, keepAwake]);

  useEffect(() => {
    if (!pomodoro.running) return;
    const tick = () => {
      const current = pomodoroRef.current;
      if (!current.running || !current.endsAt) return;
      const secondsLeft = Math.max(0, Math.round((current.endsAt - Date.now()) / 1000));
      if (secondsLeft <= 0) {
        const nextMode: PomodoroMode = current.mode === "focus" ? "short" : "focus";
        const nextSeconds = POMODORO_PRESETS[nextMode].minutes * 60;
        setPomodoro({ mode: nextMode, running: false, secondsLeft: nextSeconds, endsAt: null });
        toast({
          title: current.mode === "focus" ? "Focus complete" : "Break complete",
          description:
            current.mode === "focus"
              ? "Nice work. Take a short break."
              : "Ready when you are. Start another focus round.",
          variant: "success",
        });
        return;
      }
      if (secondsLeft !== current.secondsLeft) {
        setPomodoro((prev) => (prev.secondsLeft === secondsLeft ? prev : { ...prev, secondsLeft }));
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [pomodoro.running, pomodoro.endsAt, pomodoro.mode]);

  function setPomodoroMode(mode: PomodoroMode) {
    const secondsLeft = POMODORO_PRESETS[mode].minutes * 60;
    setPomodoro({ mode, running: false, secondsLeft, endsAt: null });
  }

  function togglePomodoro() {
    setPomodoro((prev) => {
      if (prev.running) {
        const secondsLeft = prev.endsAt
          ? Math.max(0, Math.round((prev.endsAt - Date.now()) / 1000))
          : Math.max(0, prev.secondsLeft);
        return { ...prev, running: false, endsAt: null, secondsLeft };
      }
      const secondsLeft = prev.secondsLeft > 0 ? prev.secondsLeft : POMODORO_PRESETS[prev.mode].minutes * 60;
      return { ...prev, running: true, secondsLeft, endsAt: Date.now() + secondsLeft * 1000 };
    });
  }

  function resetPomodoro() {
    setPomodoro((prev) => ({
      ...prev,
      running: false,
      endsAt: null,
      secondsLeft: POMODORO_PRESETS[prev.mode].minutes * 60,
    }));
  }

  function vanishAndRemoveTask(task: Task) {
    setDeleteTarget(null);
    if (selectedId === task.id) setSelectedId(null);
    vanish(task.id);
  }

  const visible = tasks
    .filter((task) => {
      if (filter === "today") return !task.done && task.due === today;
      if (filter === "upcoming")
        return !task.done && Boolean(task.due) && task.due! > today;
      if (filter === "done") return task.done;
      return true;
    })
    .sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return (a.due ?? "9999").localeCompare(b.due ?? "9999");
    });

  function addTask() {
    const title = draft.trim();
    if (!title) return;
    create({
      id: uid(),
      title,
      done: false,
      project: "Personal",
      due: today,
      priority: "medium",
    });
    setDraft("");
    if (draftRef.current) draftRef.current.style.height = "auto";
  }

  function toggleTask(id: string) {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;
    const hasSubtasks = (task.subtasks?.length ?? 0) > 0;
    // When completing a task that has subtasks, open the sheet so the user can
    // review/check subtasks first (prevents accidentally closing unfinished work).
    if (!task.done && hasSubtasks) {
      openTask(id);
      return;
    }
    // Unchecking a completed parent also unchecks its subtasks.
    if (task.done && hasSubtasks) {
      update(id, {
        done: false,
        subtasks: (task.subtasks ?? []).map((s) => ({ ...s, done: false })),
      });
      return;
    }
    // Completing a task clears its reminder so nothing fires for finished work.
    update(
      id,
      task.done
        ? { done: false }
        : { done: true, remindAt: null, remindedAt: null },
    );
  }

  function toggleSelectedDone() {
    if (!selected) return;
    const nextDone = !selected.done;
    const subtasks = selected.subtasks ?? [];
    // Completing clears the reminder: a done task should never fire one.
    const reminder = nextDone ? { remindAt: null, remindedAt: null } : {};
    if (subtasks.length > 0) {
      update(selected.id, {
        done: nextDone,
        subtasks: subtasks.map((s) => ({ ...s, done: nextDone })),
        ...reminder,
      });
    } else {
      update(selected.id, { done: nextDone, ...reminder });
    }
  }

  function openTask(id: string) {
    setSubtaskDraft("");
    setReminderError(null);
    setSelectedId(id);
  }

  // Deep link from reminder notifications: /app/tasks?task=<id>
  const deepLinkTaskId = searchParams.get("task");
  useEffect(() => {
    if (!deepLinkTaskId) return;
    if (!tasks.some((task) => task.id === deepLinkTaskId)) return;
    setSubtaskDraft("");
    setSelectedId(deepLinkTaskId);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("task");
        return next;
      },
      { replace: true },
    );
  }, [deepLinkTaskId, tasks, setSearchParams]);

  function patchSelected(patch: Partial<Task>) {
    if (selected) update(selected.id, patch);
  }

  function toggleSubtask(subtaskId: string) {
    if (!selected) return;
    const subtasks = (selected.subtasks ?? []).map((subtask) =>
      subtask.id === subtaskId ? { ...subtask, done: !subtask.done } : subtask,
    );
    const allDone = subtasks.length > 0 && subtasks.every((s) => s.done);
    update(selected.id, {
      subtasks,
      done: allDone
        ? true
        : subtasks.some((s) => !s.done)
          ? false
          : selected.done,
      // Completing via subtasks clears the reminder too.
      ...(allDone ? { remindAt: null, remindedAt: null } : {}),
    });
  }

  function removeSubtask(subtaskId: string) {
    if (!selected) return;
    update(selected.id, {
      subtasks: (selected.subtasks ?? []).filter(
        (subtask) => subtask.id !== subtaskId,
      ),
    });
  }

  const MAX_SUBTASKS = 10;

  function addSubtask() {
    const title = subtaskDraft.trim();
    if (!title || !selected) return;
    const existing = selected.subtasks ?? [];
    if (existing.length >= MAX_SUBTASKS) {
      toast({
        title: `Subtasks are limited to ${MAX_SUBTASKS} per task`,
        variant: "error",
      });
      return;
    }
    update(selected.id, {
      subtasks: [...existing, { id: uid(), title, done: false }],
    });
    setSubtaskDraft("");
    if (subtaskDraftRef.current) subtaskDraftRef.current.style.height = "auto";
  }

  return (
    <div>
      <PageHeader
        title="Tasks"
        subtitle={`${done} of ${tasks.length} done`}
        action={
          <div className="flex shrink-0 items-center gap-3">
            <div className="hidden w-32 lg:block">
              <ProgressBar value={progress} />
            </div>
            <button
              type="button"
              onClick={() => setPomodoroOpen((value) => !value)}
              aria-expanded={pomodoroOpen}
              aria-label="Pomodoro timer"
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-[12.5px] font-medium transition-all active:scale-95 soft-float ${
                pomodoro.running
                  ? "border-ember/30 bg-ember-soft text-ember-deep"
                  : "border-line bg-white text-ink hover:bg-cream"
              }`}
            >
              <Icon name="timer" className="size-4 shrink-0" />
              <span className="tabular-nums">{formatClock(pomodoro.secondsLeft)}</span>
              {pomodoro.running && (
                <span className="size-1.5 rounded-full bg-ember animate-pulse" aria-hidden="true" />
              )}
            </button>
          </div>
        }
      />

      {pomodoroOpen && (
        <div className="pomodoro-pop mb-5 rounded-2xl border border-line bg-white p-5">
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-7">
            <div
              className={`relative grid size-32 shrink-0 place-items-center rounded-full ${
                pomodoro.running ? "pomodoro-running" : ""
              }`}
            >
              <svg viewBox="0 0 120 120" className="absolute inset-0 size-full -rotate-90">
                <circle cx="60" cy="60" r="52" fill="none" stroke="var(--color-cream)" strokeWidth="8" />
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke="var(--color-ember)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 52}
                  strokeDashoffset={
                    2 *
                    Math.PI *
                    52 *
                    (1 - pomodoro.secondsLeft / (POMODORO_PRESETS[pomodoro.mode].minutes * 60))
                  }
                  className="transition-[stroke-dashoffset] duration-500 ease-linear"
                />
              </svg>
              <div className="text-center">
                <p className="text-[27px] font-semibold tabular-nums tracking-tight">
                  {formatClock(pomodoro.secondsLeft)}
                </p>
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
                  {POMODORO_PRESETS[pomodoro.mode].label}
                </p>
              </div>
            </div>

            <div className="min-w-0 flex-1 text-center sm:text-left">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[14px] font-semibold">Pomodoro</p>
                  <p className="mt-1 text-[12.5px] text-muted">
                    Focus for 25 minutes, then take a breather. The timer keeps running while you move around the app.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPomodoroFocus(true)}
                  aria-label="Open focus view"
                  title="Focus view"
                  className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-white text-muted transition-colors hover:text-ink active:scale-95"
                >
                  <Icon name="expand" className="size-4" />
                </button>
              </div>

              <div className="mt-3.5 flex flex-wrap justify-center gap-1.5 sm:justify-start">
                {(Object.keys(POMODORO_PRESETS) as PomodoroMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPomodoroMode(mode)}
                    className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors ${
                      pomodoro.mode === mode
                        ? "bg-ink text-paper"
                        : "bg-cream text-muted hover:text-ink"
                    }`}
                  >
                    {POMODORO_PRESETS[mode].label}
                  </button>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-center gap-2 sm:justify-start">
                <button
                  type="button"
                  onClick={togglePomodoro}
                  className="inline-flex items-center gap-1.5 rounded-full bg-ember px-5 py-2.5 text-[12.5px] font-semibold text-paper transition-transform active:scale-95"
                >
                  <Icon name={pomodoro.running ? "pause" : "play"} className="size-3.5" />
                  {pomodoro.running ? "Pause" : pomodoro.secondsLeft < POMODORO_PRESETS[pomodoro.mode].minutes * 60 ? "Resume" : "Start"}
                </button>
                <button
                  type="button"
                  onClick={resetPomodoro}
                  aria-label="Reset timer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-2.5 text-[12.5px] font-medium text-muted transition-colors hover:text-ink active:scale-95"
                >
                  <Icon name="reset" className="size-3.5" />
                  Reset
                </button>
              </div>
              <p className="mt-3 text-[11px] text-muted sm:hidden">
                Tip: use Focus view to go full screen and keep your screen awake.
              </p>
            </div>
          </div>
        </div>
      )}

      {pomodoroFocus && createPortal(
        <div
          className="fixed inset-0 z-[80] flex flex-col bg-paper"
          role="dialog"
          aria-label="Pomodoro focus view"
          data-no-pull
        >
          <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-[max(env(safe-area-inset-top),16px)] sm:px-6">
            <button
              type="button"
              onClick={() => setPomodoroFocus(false)}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3.5 py-2 text-[12.5px] font-medium text-muted transition-colors hover:text-ink active:scale-95"
            >
              <Icon name="collapse" className="size-4" />
              Close
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setKeepAwake((value) => !value)}
                className={`rounded-full px-3.5 py-2 text-[12px] font-medium transition-colors active:scale-95 ${
                  keepAwake ? "bg-ink text-paper" : "border border-line bg-white text-muted"
                }`}
                aria-pressed={keepAwake}
                title="Keep screen awake while this focus view is open"
              >
                {keepAwake ? "Screen awake on" : "Keep screen awake"}
              </button>
            </div>
          </div>

          <div className="flex flex-1 flex-col items-center justify-center px-6 pb-[max(env(safe-area-inset-bottom),24px)] text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
              {POMODORO_PRESETS[pomodoro.mode].label}
            </p>

            <div
              className={`relative mt-6 grid size-64 place-items-center rounded-full sm:size-72 ${
                pomodoro.running ? "pomodoro-running" : ""
              }`}
            >
              <svg viewBox="0 0 120 120" className="absolute inset-0 size-full -rotate-90">
                <circle cx="60" cy="60" r="52" fill="none" stroke="var(--color-cream)" strokeWidth="7" />
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke="var(--color-ember)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 52}
                  strokeDashoffset={
                    2 *
                    Math.PI *
                    52 *
                    (1 - pomodoro.secondsLeft / (POMODORO_PRESETS[pomodoro.mode].minutes * 60))
                  }
                  className="transition-[stroke-dashoffset] duration-500 ease-linear"
                />
              </svg>
              <div>
                <p className="text-[56px] font-semibold leading-none tabular-nums tracking-[-0.04em] sm:text-[64px]">
                  {formatClock(pomodoro.secondsLeft)}
                </p>
                <p className="mt-3 text-[13px] text-muted">
                  {pomodoro.running ? "Stay with it." : pomodoro.secondsLeft < POMODORO_PRESETS[pomodoro.mode].minutes * 60 ? "Paused" : "Ready when you are."}
                </p>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap justify-center gap-2">
              {(Object.keys(POMODORO_PRESETS) as PomodoroMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPomodoroMode(mode)}
                  className={`rounded-full px-4 py-2 text-[13px] font-medium transition-colors ${
                    pomodoro.mode === mode ? "bg-ink text-paper" : "bg-cream text-muted hover:text-ink"
                  }`}
                >
                  {POMODORO_PRESETS[mode].label}
                </button>
              ))}
            </div>

            <div className="mt-8 flex items-center gap-3">
              <button
                type="button"
                onClick={togglePomodoro}
                className="inline-flex items-center gap-2 rounded-full bg-ember px-8 py-3.5 text-[14px] font-semibold text-paper transition-transform active:scale-95"
              >
                <Icon name={pomodoro.running ? "pause" : "play"} className="size-4" />
                {pomodoro.running ? "Pause" : pomodoro.secondsLeft < POMODORO_PRESETS[pomodoro.mode].minutes * 60 ? "Resume" : "Start focus"}
              </button>
              <button
                type="button"
                onClick={resetPomodoro}
                aria-label="Reset timer"
                className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-5 py-3.5 text-[14px] font-medium text-muted transition-colors hover:text-ink active:scale-95"
              >
                <Icon name="reset" className="size-4" />
                Reset
              </button>
            </div>

            <p className="mt-6 max-w-sm text-[12px] leading-relaxed text-muted">
              {keepAwake
                ? wakeActive
                  ? "Screen wake lock is active while this view stays open."
                  : "Screen wake lock is not available on this device/browser. Your screen may still sleep."
                : "Screen wake lock is off."}
            </p>
          </div>
        </div>,
        document.body,
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          addTask();
        }}
        data-tour="tasks-add"
        className="flex items-end gap-2 rounded-2xl border border-line bg-white p-1.5 pl-4 focus-within:border-ink/25"
      >
        <Icon name="plus" className="mb-2.5 size-4 shrink-0 text-muted" />
        <textarea
          ref={draftRef}
          value={draft}
          rows={1}
          onChange={(event) => {
            setDraft(event.target.value);
            const el = event.currentTarget;
            el.style.height = "auto";
            el.style.height = Math.min(el.scrollHeight, 60) + "px";
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey) return;
            // On mobile (coarse pointer) the Return key inserts a newline;
            // submission is via the Add button.
            if (window.matchMedia("(pointer: coarse)").matches) return;
            event.preventDefault();
            addTask();
          }}
          placeholder="Add a task…"
          className="min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-2 text-[16px] leading-[22px] outline-none placeholder:text-muted/60 max-h-[60px] lg:text-[14px]"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="shrink-0 rounded-xl bg-ink px-3.5 py-2 text-[12.5px] font-semibold text-paper transition-opacity active:scale-95 disabled:opacity-30"
        >
          Add
        </button>
      </form>

      <div className="no-scrollbar mt-4 flex gap-1.5 overflow-x-auto">
        {filters.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
              filter === item.id
                ? "bg-ink text-paper"
                : "bg-cream text-muted hover:text-ink"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-white" data-tour="tasks-list">
        {visible.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon="check"
              title="Nothing here"
              body="Add a task above or switch filters."
            />
          </div>
        ) : (
          visible.map((task, index) => {
            const subtasks = task.subtasks ?? [];
            const subtasksDone = subtasks.filter(
              (subtask) => subtask.done,
            ).length;
            return (
              <div
                key={task.id}
                className={`group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-paper ${
                  index > 0 ? "border-t border-line/70" : ""
                } item-enter ${isVanishing(task.id) ? "vanish-away" : ""}`}
              >
                <RoundCheck
                  checked={task.done}
                  onChange={() => toggleTask(task.id)}
                />
                <span
                  className={`size-1.5 shrink-0 rounded-full ${priorityDot[task.priority]}`}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!expandedTaskIds[task.id] && (task.title?.length ?? 0) > 42) {
                      setExpandedTaskIds((prev) => ({ ...prev, [task.id]: true }))
                      return
                    }
                    openTask(task.id)
                  }}
                  className="min-w-0 flex-1 py-0.5 text-left"
                >
                  <p
                    className={`${expandedTaskIds[task.id] ? "whitespace-normal break-words" : "truncate"} text-[14px] ${task.done ? "text-muted line-through" : ""}`}
                  >
                    {task.title}
                  </p>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted">
                    <span>{task.project}</span>
                    {task.due && (
                      <>
                        <span className="text-line">·</span>
                        <span
                          className={
                            task.due < today && !task.done
                              ? "font-medium text-ember"
                              : ""
                          }
                        >
                          {dueLabel(task.due)}
                        </span>
                      </>
                    )}
                    {subtasks.length > 0 && (
                      <>
                        <span className="text-line">·</span>
                        <span>
                          {subtasksDone}/{subtasks.length} subtasks
                        </span>
                      </>
                    )}
                    {task.remindAt && !task.done && (
                      <>
                        <span className="text-line">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Icon name="bell" className="size-3" />
                          {formatReminder(task.remindAt)}
                        </span>
                      </>
                    )}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(task)}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-muted/40 transition-all hover:bg-ember-soft hover:text-ember active:scale-90 sm:opacity-0 sm:group-hover:opacity-100"
                  aria-label={`Delete ${task.title}`}
                >
                  <Icon name="trash" className="size-4" />
                </button>
              </div>
            );
          })
        )}
      </div>

      <Sheet
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        title="Edit task"
        description="Changes save as you type."
      >
        {selected && (
          <div className="flex flex-col gap-4">
            <textarea
              value={selected.title}
              rows={2}
              onChange={(event) => patchSelected({ title: event.target.value })}
              placeholder="Task name"
              className="min-h-[52px] w-full resize-y rounded-xl border border-line bg-white px-4 py-3 text-[16px] font-medium leading-relaxed outline-none placeholder:text-muted/50 focus:border-ink/20 lg:text-[15px]"
            />

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                  Project
                </span>
                <input
                  value={selected.project}
                  onChange={(event) =>
                    patchSelected({ project: event.target.value })
                  }
                  className="rounded-xl border border-line bg-white px-3 py-2.5 text-[16px] outline-none focus:border-ink/20 lg:text-[13.5px]"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                  Due date
                </span>
                <input
                  type="date"
                  value={selected.due ?? ""}
                  onChange={(event) =>
                    patchSelected({ due: event.target.value || undefined })
                  }
                  className="rounded-xl border border-line bg-white px-3 py-2.5 text-[16px] outline-none focus:border-ink/20 lg:text-[13.5px]"
                />
              </label>
            </div>

            <div className="flex flex-col gap-1.5">
              <span
                id="task-reminder-label"
                className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted"
              >
                Remind me
              </span>
              {/* Not a <label>: tapping the clear button inside a label would
                  re-activate the date input and reopen the picker on iOS. */}
              <div className="flex items-center gap-2">
                <input
                  type="datetime-local"
                  aria-labelledby="task-reminder-label"
                  min={minReminderLocal()}
                  value={toDateTimeLocal(selected.remindAt)}
                  onChange={(event) => {
                    const remindAt = fromDateTimeLocal(event.target.value);
                    if (reminderTooSoon(remindAt)) {
                      setReminderError("Pick a time at least 10 minutes from now.");
                      return;
                    }
                    setReminderError(null);
                    patchSelected({ remindAt, remindedAt: null });
                  }}
                  className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-2.5 text-[16px] outline-none focus:border-ink/20 lg:text-[13.5px]"
                />
                {selected.remindAt && (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      setReminderError(null);
                      patchSelected({ remindAt: null, remindedAt: null });
                    }}
                    aria-label="Clear reminder"
                    className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-white text-muted hover:text-ink active:scale-95"
                  >
                    <Icon name="trash" className="size-4" />
                  </button>
                )}
              </div>
              {reminderError ? (
                <span className="text-[11px] font-medium text-ember-deep">
                  {reminderError}
                </span>
              ) : selected.remindAt ? (
                <span className="text-[11px] text-muted">
                  {selected.remindedAt
                    ? "Reminder already sent."
                    : `Push notification ${formatReminder(selected.remindAt)} (needs notifications enabled in Settings).`}
                </span>
              ) : (
                <span className="text-[11px] text-muted">
                  At least 10 minutes from now.
                </span>
              )}
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                Priority
              </p>
              <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-xl bg-cream p-1">
                {priorityOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => patchSelected({ priority: option.id })}
                    className={`rounded-lg py-1.5 text-[12px] font-medium transition-colors ${
                      selected.priority === option.id
                        ? "bg-ink text-paper shadow-sm"
                        : "text-ink/60 hover:text-ink"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                Subtasks
              </p>

              <div className="my-2 flex items-center gap-2.5 rounded-xl border border-line bg-paper px-3 py-2.5">
                <RoundCheck
                  checked={selected.done}
                  onChange={toggleSelectedDone}
                />
                <div className="min-w-0 flex-1">
                  <p
                    className={`truncate text-[13px] font-medium ${selected.done ? "text-muted line-through" : ""}`}
                  >
                    Mark task as done
                  </p>
                  {(selected.subtasks?.length ?? 0) > 0 && (
                    <p className="text-[11px] text-muted">
                      Checks all subtasks too
                    </p>
                  )}
                </div>
              </div>

              {(selected.subtasks ?? []).map((subtask) => (
                <div
                  key={subtask.id}
                  className="group flex items-center gap-2.5 rounded-lg px-1 py-1.5"
                >
                  <RoundCheck
                    checked={subtask.done}
                    onChange={() => toggleSubtask(subtask.id)}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSubtaskIds((prev) => {
                        const next = { ...prev }
                        if (next[subtask.id]) delete next[subtask.id]
                        else next[subtask.id] = true
                        return next
                      })
                    }
                    className={`min-w-0 flex-1 text-left text-[13px] ${expandedSubtaskIds[subtask.id] ? "whitespace-normal break-words" : "truncate"} ${subtask.done ? "text-muted line-through" : ""}`}
                    title="Tap to show full subtask"
                  >
                    {subtask.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSubtask(subtask.id)}
                    aria-label={`Delete subtask ${subtask.title}`}
                    className="grid size-7 place-items-center rounded-lg text-muted/40 hover:bg-ember-soft hover:text-ember"
                  >
                    <Icon name="trash" className="size-3.5" />
                  </button>
                </div>
              ))}

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  addSubtask();
                }}
                className="flex items-end gap-2 rounded-2xl border border-line bg-white p-1.5 pl-4 focus-within:border-ink/25"
              >
                <Icon
                  name="plus"
                  className="mb-2.5 size-4 shrink-0 text-muted"
                />
                <textarea
                  ref={subtaskDraftRef}
                  value={subtaskDraft}
                  rows={1}
                  onChange={(event) => {
                    setSubtaskDraft(event.target.value);
                    const el = event.currentTarget;
                    el.style.height = "auto";
                    el.style.height = Math.min(el.scrollHeight, 60) + "px";
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" || event.shiftKey) return;
                    // On mobile (coarse pointer) the Return key inserts a newline;
                    // submission is via the Add button.
                    if (window.matchMedia("(pointer: coarse)").matches) return;
                    event.preventDefault();
                    addSubtask();
                  }}
                  placeholder="Add a subtask…"
                  className="min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-2 text-[16px] leading-[22px] outline-none placeholder:text-muted/60 max-h-[60px] lg:text-[14px]"
                />
                <button
                  type="submit"
                  disabled={
                    !subtaskDraft.trim() ||
                    (selected.subtasks?.length ?? 0) >= MAX_SUBTASKS
                  }
                  className="shrink-0 rounded-xl bg-ink px-3.5 py-2 text-[12.5px] font-semibold text-paper transition-opacity active:scale-95 disabled:opacity-30"
                >
                  Add
                </button>
              </form>
              {(selected.subtasks?.length ?? 0) >= MAX_SUBTASKS && (
                <p className="mt-1.5 text-[11px] text-muted">
                  Maximum of {MAX_SUBTASKS} subtasks per task.
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setDeleteTarget(selected)}
              className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl border border-ember/20 bg-ember-soft px-4 py-3 text-[13px] font-medium text-ember-deep active:scale-[0.99]"
            >
              <Icon name="trash" className="size-4" />
              Delete task
            </button>
          </div>
        )}
      </Sheet>

      <Sheet
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete task?"
        description="This can't be undone."
      >
        {deleteTarget && (
          <div>
            <div className="rounded-xl border border-line bg-white px-4 py-3">
              <p className="truncate text-[13.5px] font-semibold">
                {deleteTarget.title || "Untitled task"}
              </p>
              <p className="mt-0.5 text-[12px] text-muted">
                {deleteTarget.project}
                {deleteTarget.subtasks?.length
                  ? ` · ${deleteTarget.subtasks.length} subtasks`
                  : ""}
              </p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-full border border-line bg-white px-4 py-3 text-[13.5px] font-medium active:scale-[0.99]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  vanishAndRemoveTask(deleteTarget);
                }}
                className="rounded-full bg-ember px-4 py-3 text-[13.5px] font-semibold text-paper active:scale-[0.99]"
              >
                Delete
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
