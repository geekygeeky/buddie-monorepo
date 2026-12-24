import { useState } from "react";
import Icon from "../../components/Icon";
import Sheet from "../../components/Sheet";
import { RoundCheck } from "../ui";
import { dueLabel, isoDate, type Priority, type Task } from "../../lib/data";
import { uid } from "../../lib/storage";
import { useSyncedCollection } from "../../lib/useSync";
import { EmptyState, PageHeader, ProgressBar } from "../ui";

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
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);

  const today = isoDate(new Date());
  const done = tasks.filter((task) => task.done).length;
  const progress = tasks.length === 0 ? 0 : (done / tasks.length) * 100;
  const selected = tasks.find((task) => task.id === selectedId) ?? null;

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
  }

  function toggleTask(id: string) {
    const task = tasks.find((item) => item.id === id);
    if (task) update(id, { done: !task.done });
  }

  function openTask(id: string) {
    setSubtaskDraft("");
    setSelectedId(id);
  }

  function patchSelected(patch: Partial<Task>) {
    if (selected) update(selected.id, patch);
  }

  function toggleSubtask(subtaskId: string) {
    if (!selected) return;
    update(selected.id, {
      subtasks: (selected.subtasks ?? []).map((subtask) =>
        subtask.id === subtaskId
          ? { ...subtask, done: !subtask.done }
          : subtask,
      ),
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

  function addSubtask() {
    const title = subtaskDraft.trim();
    if (!title || !selected) return;
    update(selected.id, {
      subtasks: [
        ...(selected.subtasks ?? []),
        { id: uid(), title, done: false },
      ],
    });
    setSubtaskDraft("");
  }

  return (
    <div>
      <PageHeader
        title="Tasks"
        subtitle={`${done} of ${tasks.length} done`}
        action={
          <div className="hidden w-40 sm:block">
            <ProgressBar value={progress} />
          </div>
        }
      />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          addTask();
        }}
        className="flex items-center gap-2 rounded-2xl border border-line bg-white p-1.5 pl-4 focus-within:border-ink/25"
      >
        <Icon name="plus" className="size-4 shrink-0 text-muted" />
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Add a task…"
          className="min-w-0 flex-1 bg-transparent py-2 text-[16px] outline-none placeholder:text-muted/60 lg:text-[14px]"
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

      <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-white">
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
                }`}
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
                  onClick={() => openTask(task.id)}
                  className="min-w-0 flex-1 py-0.5 text-left"
                >
                  <p
                    className={`truncate text-[14px] ${task.done ? "text-muted line-through" : ""}`}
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
            <input
              value={selected.title}
              onChange={(event) => patchSelected({ title: event.target.value })}
              placeholder="Task name"
              className="w-full rounded-xl border border-line bg-white px-4 py-3 text-[16px] font-medium outline-none placeholder:text-muted/50 focus:border-ink/20 lg:text-[15px]"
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
              {(selected.subtasks ?? []).map((subtask) => (
                <div
                  key={subtask.id}
                  className="group flex items-center gap-2.5 rounded-lg px-1 py-1.5"
                >
                  <RoundCheck
                    checked={subtask.done}
                    onChange={() => toggleSubtask(subtask.id)}
                  />
                  <span
                    className={`min-w-0 flex-1 truncate text-[13px] ${subtask.done ? "text-muted line-through" : ""}`}
                  >
                    {subtask.title}
                  </span>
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
                className="mt-2 flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-1.5 focus-within:border-ink/25"
              >
                <Icon name="plus" className="size-3.5 shrink-0 text-muted" />
                <input
                  value={subtaskDraft}
                  onChange={(event) => setSubtaskDraft(event.target.value)}
                  placeholder="Add subtask…"
                  className="min-w-0 flex-1 bg-transparent py-1.5 text-[16px] outline-none placeholder:text-muted/50 lg:text-[13.5px]"
                />
                <button
                  type="submit"
                  disabled={!subtaskDraft.trim()}
                  className="text-[11.5px] font-semibold text-ember disabled:opacity-30"
                >
                  Add
                </button>
              </form>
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
                  remove(deleteTarget.id);
                  if (selectedId === deleteTarget.id) setSelectedId(null);
                  setDeleteTarget(null);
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
