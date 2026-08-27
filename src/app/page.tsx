"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { rankTasks } from "@/lib/core/priority";
import { planDay } from "@/lib/core/schedule";
import { freeWindows, totalMinutes } from "@/lib/core/availability";
import type { Course } from "@/lib/core/types";
import {
  BandChip, Card, Eyebrow, SourceChip, fmtClock, fmtMinutes, fmtWhen,
} from "@/components/ui";

export default function Dashboard() {
  const store = useStore();
  const [now] = useState(() => Date.now());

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

  const plan = useMemo(
    () => planDay({
      now, ranked, events: store.events, rules: store.availability,
      prefs: store.prefs, courses: courseMap,
    }),
    [ranked, store.events, store.availability, store.prefs, courseMap, now],
  );

  const todayFree = useMemo(
    () => totalMinutes(freeWindows(
      now, new Date(now).setHours(23, 59, 59, 999),
      store.availability, store.events, store.prefs,
    )),
    [now, store.availability, store.events, store.prefs],
  );

  if (!store.ready) return <div style={{ color: "var(--color-ink-2)" }}>Loading…</div>;

  const top = ranked[0];
  const totalWork = ranked.reduce((s, r) => s + r.minutes, 0);
  const doneCount = store.tasks.filter((t) => t.status === "done").length;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1
          className="text-2xl font-bold tracking-tight"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {greeting()}
        </h1>
        <p className="text-sm" style={{ color: "var(--color-ink-2)" }}>
          {ranked.length === 0
            ? "Nothing on your plate."
            : `${ranked.length} open ${ranked.length === 1 ? "task" : "tasks"}, ${fmtMinutes(totalWork)} of work, ${fmtMinutes(todayFree)} free today.`}
        </p>
      </header>

      {/* ---------------------------------------------- the one big answer -- */}
      {top ? (
        <Card className="overflow-hidden">
          <div className="px-5 pt-4 pb-5">
            <Eyebrow>Do this next</Eyebrow>
            <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
              <h2
                className="text-xl font-bold tracking-tight"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {top.task.title}
              </h2>
              <BandChip band={top.band} />
            </div>

            <div
              className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] tabular"
              style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
            >
              <span>{fmtMinutes(top.minutes)}</span>
              <span>due {fmtWhen(top.task.dueAt)}</span>
              {top.task.courseId && <span>{courseMap.get(top.task.courseId)?.name}</span>}
              <SourceChip source={top.task.source} confidence={top.task.dueConfidence} />
            </div>

            {/* Section 7 of the spec: always say WHY. */}
            {top.reasons.length > 0 && (
              <ul className="mt-4 flex flex-col gap-1.5">
                {top.reasons.slice(0, 3).map((r, i) => (
                  <li key={i} className="flex gap-2 text-sm">
                    <span aria-hidden style={{ color: "var(--color-accent)" }}>—</span>
                    <span>{r.text}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-5 flex flex-wrap gap-2">
              <button
                onClick={() => store.completeTask(top.task.id)}
                className="rounded-sm px-4 py-2 text-sm font-semibold"
                style={{ background: "var(--color-accent)", color: "var(--color-accent-ink)" }}
              >
                Mark done
              </button>
              <Link
                href="/tasks"
                className="rounded-sm border px-4 py-2 text-sm"
                style={{ borderColor: "var(--color-rule)" }}
              >
                See all tasks
              </Link>
            </div>
          </div>
        </Card>
      ) : (
        <Card>
          <div className="px-5 py-10 text-center">
            <p className="font-semibold">Nothing to do right now.</p>
            <p className="mt-1 text-sm" style={{ color: "var(--color-ink-2)" }}>
              Add a task, or restore the sample data from Settings.
            </p>
          </div>
        </Card>
      )}

      {/* ------------------------------------------------------- warnings -- */}
      {plan.warnings.map((w, i) => (
        <div
          key={i}
          className="rounded-md border px-4 py-3 text-sm"
          style={{
            background: "var(--color-crit-wash)",
            borderColor: "var(--color-crit)",
            color: "var(--color-crit)",
          }}
        >
          {w}
        </div>
      ))}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* ---------------------------------------------------- today ----- */}
        <Card>
          <div className="border-b px-5 py-3" style={{ borderColor: "var(--color-rule)" }}>
            <Eyebrow>Today&rsquo;s plan</Eyebrow>
          </div>
          <div className="px-5 py-3">
            {plan.blocks.length === 0 ? (
              <p className="py-6 text-center text-sm" style={{ color: "var(--color-ink-2)" }}>
                No free time left today.
              </p>
            ) : (
              <ol className="flex flex-col">
                {plan.blocks.map((b, i) => (
                  <li
                    key={i}
                    className="flex gap-3 border-b py-2 last:border-b-0"
                    style={{ borderColor: "var(--color-rule)" }}
                  >
                    <span
                      className="w-28 shrink-0 text-[12.5px] tabular"
                      style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
                    >
                      {fmtClock(b.start)}–{fmtClock(b.end)}
                    </span>
                    <span
                      className="w-1 shrink-0 rounded-full"
                      style={{
                        background:
                          b.kind === "task" ? "var(--color-accent)"
                          : b.kind === "event" ? "var(--color-ink-3)"
                          : b.kind === "travel" ? "var(--color-warn)"
                          : "var(--color-rule)",
                      }}
                    />
                    <span
                      className="min-w-0 flex-1 text-sm"
                      style={{
                        color: b.kind === "task" ? "var(--color-ink)" : "var(--color-ink-2)",
                        fontWeight: b.kind === "task" ? 600 : 400,
                      }}
                    >
                      {b.label}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            <p
              className="mt-3 text-[12.5px]"
              style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
            >
              {fmtMinutes(plan.scheduledMinutes)} scheduled · {fmtMinutes(plan.freeMinutes)} spare
            </p>
          </div>
        </Card>

        {/* --------------------------------------------------- upcoming --- */}
        <Card>
          <div className="border-b px-5 py-3" style={{ borderColor: "var(--color-rule)" }}>
            <Eyebrow>Up next</Eyebrow>
          </div>
          <ul className="px-5 py-1">
            {ranked.slice(1, 6).map((r) => (
              <li
                key={r.task.id}
                className="flex items-start gap-3 border-b py-2.5 last:border-b-0"
                style={{ borderColor: "var(--color-rule)" }}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{r.task.title}</div>
                  <div
                    className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]"
                    style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
                  >
                    <span>{fmtMinutes(r.minutes)}</span>
                    <span>·</span>
                    <span>{fmtWhen(r.task.dueAt)}</span>
                    <SourceChip source={r.task.source} confidence={r.task.dueConfidence} />
                  </div>
                </div>
                <BandChip band={r.band} />
              </li>
            ))}
            {ranked.length <= 1 && (
              <li className="py-6 text-center text-sm" style={{ color: "var(--color-ink-2)" }}>
                Nothing else queued.
              </li>
            )}
          </ul>
        </Card>
      </div>

      {/* ------------------------------------------------------- overflow -- */}
      {plan.overflow.length > 0 && (
        <Card>
          <div className="border-b px-5 py-3" style={{ borderColor: "var(--color-rule)" }}>
            <Eyebrow>Did not fit today</Eyebrow>
          </div>
          <ul className="px-5 py-1">
            {plan.overflow.map((o) => (
              <li
                key={o.task.id}
                className="flex flex-wrap items-baseline justify-between gap-2 border-b py-2.5 last:border-b-0"
                style={{ borderColor: "var(--color-rule)" }}
              >
                <span className="text-sm font-semibold">{o.task.title}</span>
                <span
                  className="text-[12px]"
                  style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
                >
                  {fmtMinutes(o.minutes)} left · {o.reason}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Open" value={String(ranked.length)} />
        <Stat label="Work left" value={fmtMinutes(totalWork)} />
        <Stat label="Free today" value={fmtMinutes(todayFree)} />
        <Stat label="Finished" value={String(doneCount)} />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card as="div">
      <div className="px-4 py-3">
        <Eyebrow>{label}</Eyebrow>
        <div
          className="mt-1 text-xl font-semibold tabular"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          {value}
        </div>
      </div>
    </Card>
  );
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}
