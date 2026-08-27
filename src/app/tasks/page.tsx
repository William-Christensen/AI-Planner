"use client";

import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { rankTasks } from "@/lib/core/priority";
import type { Course, Task } from "@/lib/core/types";
import {
  BandChip, Card, Eyebrow, SourceChip, fmtMinutes, fmtWhen,
} from "@/components/ui";

export default function TasksPage() {
  const store = useStore();
  const [now] = useState(() => Date.now());
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [adding, setAdding] = useState(false);

  const courseMap = useMemo(
    () => new Map<string, Course>(store.courses.map((c) => [c.id, c])),
    [store.courses],
  );

  const ranked = useMemo(
    () => rankTasks(store.tasks, {
      now, courses: courseMap, rules: store.availability,
      events: store.events, prefs: store.prefs,
    }),
    [store.tasks, store.availability, store.events, store.prefs, courseMap, now],
  );

  const done = store.tasks.filter((t) => t.status === "done");

  if (!store.ready) return <div style={{ color: "var(--color-ink-2)" }}>Loading…</div>;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
          Tasks
        </h1>
        <div className="flex gap-2">
          <button
            onClick={() => setShowDone((v) => !v)}
            className="rounded-sm border px-3 py-1.5 text-sm"
            style={{ borderColor: "var(--color-rule)", color: "var(--color-ink-2)" }}
          >
            {showDone ? "Hide" : "Show"} finished ({done.length})
          </button>
          <button
            onClick={() => { setEditing(null); setAdding(true); }}
            className="rounded-sm px-3 py-1.5 text-sm font-semibold"
            style={{ background: "var(--color-accent)", color: "var(--color-accent-ink)" }}
          >
            Add task
          </button>
        </div>
      </header>

      <Card>
        <ul className="px-4">
          {ranked.length === 0 && (
            <li className="py-10 text-center text-sm" style={{ color: "var(--color-ink-2)" }}>
              No open tasks.
            </li>
          )}
          {ranked.map((r) => (
            <li
              key={r.task.id}
              className="flex items-start gap-3 border-b py-3 last:border-b-0"
              style={{ borderColor: "var(--color-rule)" }}
            >
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 shrink-0"
                style={{ accentColor: "var(--color-accent)" }}
                checked={false}
                onChange={() => store.completeTask(r.task.id)}
                aria-label={`Mark ${r.task.title} done`}
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">{r.task.title}</div>
                <div
                  className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]"
                  style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
                >
                  {r.task.courseId && <span>{courseMap.get(r.task.courseId)?.name}</span>}
                  <span>·</span>
                  <span>{fmtMinutes(r.minutes)}</span>
                  <span>·</span>
                  <span>due {fmtWhen(r.task.dueAt)}</span>
                  <SourceChip source={r.task.source} confidence={r.task.dueConfidence} />
                </div>
                {r.reasons[0] && (
                  <div className="mt-1 text-[12.5px]" style={{ color: "var(--color-ink-2)" }}>
                    {r.reasons[0].text}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <BandChip band={r.band} />
                <button
                  onClick={() => { setEditing(r.task); setAdding(true); }}
                  className="text-[12px] underline"
                  style={{ color: "var(--color-ink-2)" }}
                >
                  Edit
                </button>
                <button
                  onClick={() => store.deleteTask(r.task.id)}
                  className="text-[12px] underline"
                  style={{ color: "var(--color-ink-2)" }}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      {showDone && done.length > 0 && (
        <Card>
          <div className="border-b px-5 py-3" style={{ borderColor: "var(--color-rule)" }}>
            <Eyebrow>Finished</Eyebrow>
          </div>
          <ul className="px-5 py-1">
            {done.map((t) => (
              <li
                key={t.id}
                className="flex items-center gap-3 border-b py-2.5 last:border-b-0"
                style={{ borderColor: "var(--color-rule)" }}
              >
                <input
                  type="checkbox"
                  checked
                  onChange={() => store.completeTask(t.id)}
                  className="h-4 w-4"
                  style={{ accentColor: "var(--color-accent)" }}
                  aria-label={`Reopen ${t.title}`}
                />
                <span className="flex-1 text-sm line-through" style={{ color: "var(--color-ink-2)" }}>
                  {t.title}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {adding && (
        <TaskDialog
          task={editing}
          courses={store.courses}
          onClose={() => { setAdding(false); setEditing(null); }}
          onSave={(patch) => {
            if (editing) store.updateTask(editing.id, patch);
            else store.addTask(patch);
            setAdding(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function TaskDialog({
  task, courses, onClose, onSave,
}: {
  task: Task | null;
  courses: Course[];
  onClose: () => void;
  onSave: (patch: Partial<Task> & { title: string }) => void;
}) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [courseId, setCourseId] = useState(task?.courseId ?? "");
  const [dueAt, setDueAt] = useState(task?.dueAt ? toLocal(task.dueAt) : "");
  const [minutes, setMinutes] = useState(task?.estimatedMinutes?.toString() ?? "");
  const [difficulty, setDifficulty] = useState(task?.difficulty ?? 3);
  const [importance, setImportance] = useState(task?.importance ?? 3);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(8,14,13,0.6)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-md border"
        style={{ background: "var(--color-surface)", borderColor: "var(--color-ink)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-4 text-lg font-bold" style={{ fontFamily: "var(--font-display)" }}>
          {task ? "Edit task" : "Add task"}
        </div>
        <form
          className="flex flex-col gap-3 px-5 py-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            onSave({
              title: title.trim(),
              courseId: courseId || null,
              dueAt: dueAt ? new Date(dueAt).toISOString() : null,
              estimatedMinutes: minutes ? Number(minutes) : null,
              difficulty, importance,
            });
          }}
        >
          <Field label="Task">
            <input
              type="text" autoFocus required value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-sm border px-2.5 py-1.5"
              style={{ background: "var(--color-paper)", borderColor: "var(--color-rule)" }}
            />
          </Field>
          <Field label="Course">
            <select
              value={courseId} onChange={(e) => setCourseId(e.target.value)}
              className="w-full rounded-sm border px-2.5 py-1.5"
              style={{ background: "var(--color-paper)", borderColor: "var(--color-rule)" }}
            >
              <option value="">None</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Due">
              <input
                type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)}
                className="w-full rounded-sm border px-2.5 py-1.5"
                style={{ background: "var(--color-paper)", borderColor: "var(--color-rule)" }}
              />
            </Field>
            <Field label="Minutes">
              <input
                type="number" min={5} step={5} value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
                placeholder="auto"
                className="w-full rounded-sm border px-2.5 py-1.5"
                style={{ background: "var(--color-paper)", borderColor: "var(--color-rule)" }}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Difficulty ${difficulty}`}>
              <input
                type="range" min={1} max={5} value={difficulty}
                onChange={(e) => setDifficulty(Number(e.target.value))}
                className="w-full" style={{ accentColor: "var(--color-accent)" }}
              />
            </Field>
            <Field label={`Importance ${importance}`}>
              <input
                type="range" min={1} max={5} value={importance}
                onChange={(e) => setImportance(Number(e.target.value))}
                className="w-full" style={{ accentColor: "var(--color-accent)" }}
              />
            </Field>
          </div>
          <div className="mt-1 flex justify-end gap-2">
            <button
              type="button" onClick={onClose}
              className="rounded-sm px-3 py-1.5 text-sm"
              style={{ color: "var(--color-ink-2)" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-sm px-4 py-1.5 text-sm font-semibold"
              style={{ background: "var(--color-accent)", color: "var(--color-accent-ink)" }}
            >
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span
        className="mb-1 block text-[11px] tracking-[0.1em] uppercase"
        style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
      >
        {label}
      </span>
      {children}
    </label>
  );
}

function toLocal(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
