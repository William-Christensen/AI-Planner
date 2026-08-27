"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { deleteAssignment, useStore } from "@/lib/store";
import {
  byUrgency, colorFor, fmtDue, fmtMinutes, isDone, isOverdue,
  minutesLeft, urgencyLabel,
} from "@/lib/model";

export default function Home() {
  const s = useStore();
  const [now, setNow] = useState(() => Date.now());

  // Colours are time-based, so keep them honest while the page sits open.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  if (!s.ready) return null;

  const open = byUrgency(s.assignments.filter((a) => !isDone(a)), now);
  const done = s.assignments.filter(isDone);
  const totalLeft = open.reduce((sum, a) => sum + minutesLeft(a), 0);
  const activeAssignment = s.active
    ? s.assignments.find((a) => a.id === s.active!.assignmentId)
    : null;

  return (
    <div className="flex flex-col gap-6">
      {/* You closed the tab mid-session. Pick it back up. */}
      {activeAssignment && (
        <div
          className="rounded-md border px-4 py-4"
          style={{ borderColor: "var(--color-accent)", background: "var(--color-accent-wash)" }}
        >
          <p className="text-sm font-semibold">
            You were working on “{activeAssignment.title}”.
          </p>
          <p className="mt-1 text-[13px]" style={{ color: "var(--color-ink-2)" }}>
            Started {fmtDue(s.active!.startedAt, now)}. Tell me how far you got.
          </p>
          <Link
            href="/work"
            className="mt-3 inline-block rounded-sm px-4 py-2 text-sm font-semibold"
            style={{ background: "var(--color-accent)", color: "var(--color-accent-ink)" }}
          >
            Finish that session
          </Link>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1
            className="text-2xl font-bold tracking-tight"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {open.length === 0 ? "Nothing due" : `${open.length} to do`}
          </h1>
          <p className="text-sm" style={{ color: "var(--color-ink-2)" }}>
            {open.length === 0
              ? "Add an assignment to get started."
              : `About ${fmtMinutes(totalLeft)} of work left.`}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/add"
            className="rounded-sm border px-4 py-2 text-sm"
            style={{ borderColor: "var(--color-rule)" }}
          >
            Add assignment
          </Link>
          {open.length > 0 && (
            <Link
              href="/work"
              className="rounded-sm px-4 py-2 text-sm font-semibold"
              style={{ background: "var(--color-accent)", color: "var(--color-accent-ink)" }}
            >
              Get to work
            </Link>
          )}
        </div>
      </div>

      {open.length === 0 && done.length === 0 && (
        <div
          className="rounded-md border border-dashed px-6 py-12 text-center"
          style={{ borderColor: "var(--color-rule)" }}
        >
          <p className="font-semibold">Your list is empty.</p>
          <p className="mt-1 text-sm" style={{ color: "var(--color-ink-2)" }}>
            Add your first assignment and it will show up here, colour-coded by how soon
            it is due.
          </p>
        </div>
      )}

      <ul className="flex flex-col gap-3">
        {open.map((a) => (
          <Card key={a.id} id={a.id} now={now} />
        ))}
      </ul>

      {done.length > 0 && (
        <section>
          <h2
            className="mb-2 text-[11px] tracking-[0.12em] uppercase"
            style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
          >
            Finished ({done.length})
          </h2>
          <ul className="flex flex-col gap-2">
            {done.map((a) => (
              <li
                key={a.id}
                className="flex items-center justify-between gap-3 rounded-md border px-4 py-2.5"
                style={{ borderColor: "var(--color-rule)", background: "var(--color-surface)" }}
              >
                <span className="text-sm line-through" style={{ color: "var(--color-ink-2)" }}>
                  {a.title}
                </span>
                <span
                  className="text-[12px]"
                  style={{ color: "var(--color-ink-3)", fontFamily: "var(--font-mono)" }}
                >
                  {fmtMinutes(a.minutesSpent)} spent
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );

  function Card({ id, now }: { id: string; now: number }) {
    const a = s.assignments.find((x) => x.id === id)!;
    const color = colorFor(a, now);
    const overdue = isOverdue(a, now);

    return (
      <li
        className="overflow-hidden rounded-md border"
        style={{ borderColor: "var(--color-rule)", background: "var(--color-surface)" }}
      >
        {/* The colour bar is the whole point: red = soon, green = time to spare. */}
        <div style={{ background: color, height: 6 }} />
        <div className="px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-semibold break-words">{a.title}</h3>
              <p
                className="mt-0.5 text-[12.5px]"
                style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
              >
                due {fmtDue(a.dueAt, now)} · {fmtMinutes(minutesLeft(a))} left
              </p>
            </div>
            <span
              className="rounded-sm px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase"
              style={{ background: color, color: "#fff" }}
            >
              {overdue ? "Overdue" : urgencyLabel(a, now)}
            </span>
          </div>

          <div className="mt-3 flex items-center gap-3">
            <div
              className="h-2.5 flex-1 overflow-hidden rounded-full"
              style={{ background: "var(--color-sunk)" }}
              role="progressbar"
              aria-valuenow={a.percentDone}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${a.title} progress`}
            >
              <div
                style={{
                  width: `${a.percentDone}%`, height: "100%",
                  background: color, transition: "width .3s ease",
                }}
              />
            </div>
            <span
              className="tabular w-12 text-right text-[13px] font-semibold"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              {a.percentDone}%
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Link
              href={`/work?id=${a.id}`}
              className="text-[13px] font-semibold underline"
              style={{ color: "var(--color-accent)" }}
            >
              Work on this
            </Link>
            <button
              onClick={() => {
                if (confirm(`Delete “${a.title}”?`)) deleteAssignment(a.id);
              }}
              className="text-[13px] underline"
              style={{ color: "var(--color-ink-3)" }}
            >
              Delete
            </button>
          </div>
        </div>
      </li>
    );
  }
}
