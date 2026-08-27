"use client";

import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { rankTasks } from "@/lib/core/priority";
import { planDay } from "@/lib/core/schedule";
import type { Course } from "@/lib/core/types";
import { Card, Eyebrow, fmtClock, fmtMinutes } from "@/components/ui";

export default function SchedulePage() {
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

  if (!store.ready) return <div style={{ color: "var(--color-ink-2)" }}>Loading…</div>;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
          Schedule
        </h1>
        <p className="text-sm" style={{ color: "var(--color-ink-2)" }}>
          Built from your free time, not from wishful thinking. {fmtMinutes(plan.scheduledMinutes)} scheduled,
          {" "}{fmtMinutes(plan.freeMinutes)} spare.
        </p>
      </header>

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

      <Card>
        <div className="border-b px-5 py-3" style={{ borderColor: "var(--color-rule)" }}>
          <Eyebrow>{new Date(now).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</Eyebrow>
        </div>
        <div className="px-5 py-3">
          {plan.blocks.length === 0 ? (
            <p className="py-8 text-center text-sm" style={{ color: "var(--color-ink-2)" }}>
              Nothing schedulable left today.
            </p>
          ) : (
            <ol className="flex flex-col">
              {plan.blocks.map((b, i) => (
                <li
                  key={i}
                  className="flex gap-3 border-b py-2.5 last:border-b-0"
                  style={{ borderColor: "var(--color-rule)" }}
                >
                  <span
                    className="w-28 shrink-0 text-[12.5px] tabular"
                    style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
                  >
                    {fmtClock(b.start)}&ndash;{fmtClock(b.end)}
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
                  <span className="min-w-0 flex-1">
                    <span
                      className="text-sm"
                      style={{
                        fontWeight: b.kind === "task" ? 600 : 400,
                        color: b.kind === "task" ? "var(--color-ink)" : "var(--color-ink-2)",
                      }}
                    >
                      {b.label}
                    </span>
                    <span
                      className="ml-2 text-[11px] uppercase"
                      style={{ color: "var(--color-ink-3)", fontFamily: "var(--font-mono)" }}
                    >
                      {b.kind}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </Card>

      {plan.overflow.length > 0 && (
        <Card>
          <div className="border-b px-5 py-3" style={{ borderColor: "var(--color-rule)" }}>
            <Eyebrow>Could not be scheduled</Eyebrow>
          </div>
          <ul className="px-5 py-1">
            {plan.overflow.map((o) => (
              <li
                key={o.task.id}
                className="border-b py-2.5 last:border-b-0"
                style={{ borderColor: "var(--color-rule)" }}
              >
                <div className="text-sm font-semibold">{o.task.title}</div>
                <div
                  className="text-[12px]"
                  style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
                >
                  {fmtMinutes(o.minutes)} remaining &middot; {o.reason}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
