"use client";

import { useState } from "react";
import { addBusy, deleteBusy, resetEverything, useStore } from "@/lib/store";
import { WEEKDAYS, parseClock } from "@/lib/model";

export default function BusyPage() {
  const s = useStore();
  const [weekday, setWeekday] = useState(new Date().getDay());
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("15:00");
  const [label, setLabel] = useState("");
  const [error, setError] = useState("");

  if (!s.ready) return null;

  const byDay = WEEKDAYS.map((name, i) => ({
    name, i, blocks: s.busy.filter((b) => b.weekday === i)
      .sort((a, b) => parseClock(a.start) - parseClock(b.start)),
  }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
          Times you can&rsquo;t work
        </h1>
        <p className="text-sm" style={{ color: "var(--color-ink-2)" }}>
          Class, shifts, practice, sleep — anything that stops you. These repeat every week,
          and the app uses them to warn you when there is not enough time left before a
          due date.
        </p>
      </div>

      <form
        className="flex flex-col gap-3 rounded-md border px-4 py-4"
        style={{ borderColor: "var(--color-rule)", background: "var(--color-surface)" }}
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          if (parseClock(end) <= parseClock(start)) {
            return setError("The end has to be after the start.");
          }
          addBusy({ weekday, start, end, label: label.trim() });
          setLabel("");
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Day">
            <select
              value={weekday}
              onChange={(e) => setWeekday(Number(e.target.value))}
              className="w-full rounded-sm border px-3 py-2"
              style={{ background: "var(--color-paper)", borderColor: "var(--color-rule)" }}
            >
              {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </Field>
          <Field label="What is it? (optional)">
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Work shift"
              className="w-full rounded-sm border px-3 py-2"
              style={{ background: "var(--color-paper)", borderColor: "var(--color-rule)" }}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">
            <input
              type="time" value={start} onChange={(e) => setStart(e.target.value)}
              className="w-full rounded-sm border px-3 py-2"
              style={{ background: "var(--color-paper)", borderColor: "var(--color-rule)" }}
            />
          </Field>
          <Field label="Until">
            <input
              type="time" value={end} onChange={(e) => setEnd(e.target.value)}
              className="w-full rounded-sm border px-3 py-2"
              style={{ background: "var(--color-paper)", borderColor: "var(--color-rule)" }}
            />
          </Field>
        </div>
        {error && <p className="text-sm" style={{ color: "var(--color-crit)" }}>{error}</p>}
        <button
          type="submit"
          className="self-start rounded-sm px-4 py-2 font-semibold"
          style={{ background: "var(--color-accent)", color: "var(--color-accent-ink)" }}
        >
          Add busy time
        </button>
      </form>

      <div className="flex flex-col gap-2">
        {s.busy.length === 0 && (
          <p className="text-sm" style={{ color: "var(--color-ink-3)" }}>
            Nothing added yet.
          </p>
        )}
        {byDay.filter((d) => d.blocks.length > 0).map((d) => (
          <div key={d.name}>
            <h2
              className="mb-1 text-[11px] tracking-[0.12em] uppercase"
              style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
            >
              {d.name}
            </h2>
            <ul className="flex flex-col gap-1.5">
              {d.blocks.map((b) => (
                <li
                  key={b.id}
                  className="flex items-center justify-between gap-3 rounded-md border px-4 py-2.5"
                  style={{ borderColor: "var(--color-rule)", background: "var(--color-surface)" }}
                >
                  <span className="text-sm">
                    <span style={{ fontFamily: "var(--font-mono)" }}>{b.start}–{b.end}</span>
                    {b.label && <span style={{ color: "var(--color-ink-2)" }}> · {b.label}</span>}
                  </span>
                  <button
                    onClick={() => deleteBusy(b.id)}
                    className="text-[13px] underline"
                    style={{ color: "var(--color-ink-3)" }}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t pt-5" style={{ borderColor: "var(--color-rule)" }}>
        <button
          onClick={() => {
            if (confirm("Erase everything — assignments, busy times, and your code?")) {
              resetEverything();
            }
          }}
          className="text-[13px] underline"
          style={{ color: "var(--color-crit)" }}
        >
          Erase everything and start over
        </button>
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
