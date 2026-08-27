"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  cancelSession, finishSession, startSession, useStore,
} from "@/lib/store";
import {
  busyAt, byUrgency, canStillFinish, colorFor, elapsedMinutes, fmtDue,
  fmtMinutes, isDone, minutesLeft,
} from "@/lib/model";
import type { Assignment } from "@/lib/model";

export default function WorkPage() {
  return (
    <Suspense fallback={null}>
      <Work />
    </Suspense>
  );
}

function Work() {
  const s = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const wanted = params.get("id");

  const [now, setNow] = useState(() => Date.now());
  const [minutes, setMinutes] = useState(25);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (!s.ready) return null;

  const open = byUrgency(s.assignments.filter((a) => !isDone(a)), now);

  /* ---------------------------------------------- finishing a session ---- */
  if (s.active) {
    const a = s.assignments.find((x) => x.id === s.active!.assignmentId);
    if (!a) {
      cancelSession();
      return null;
    }
    return (
      <Session
        assignment={a}
        startedAt={s.active.startedAt}
        planned={s.active.plannedMinutes}
        now={now}
        percent={percent}
        setPercent={setPercent}
        onDone={(pct, mins) => { finishSession(pct, mins); setPercent(0); router.push("/"); }}
        onCancel={() => { cancelSession(); router.push("/"); }}
      />
    );
  }

  /* ------------------------------------------------- nothing to do ------- */
  if (open.length === 0) {
    return (
      <Empty
        title="Nothing left to work on"
        body="Everything on your list is finished. Add something new when you are ready."
      />
    );
  }

  /* ------------------------------------------------- pick a candidate ---- */
  const explicit = wanted ? open.find((a) => a.id === wanted) : undefined;
  const candidate =
    explicit ?? open.find((a) => !skipped.includes(a.id)) ?? open[0];

  const busy = busyAt(s.busy, now);
  const left = minutesLeft(candidate);
  const suggested = Math.max(10, Math.min(minutes, left));
  const check = canStillFinish(candidate, s.busy, now);

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
        Ready to work?
      </h1>

      {busy && (
        <p
          className="rounded-md border px-4 py-3 text-sm"
          style={{
            borderColor: "var(--color-warn)", background: "var(--color-warn-wash)",
            color: "var(--color-warn)",
          }}
        >
          You marked this time as busy ({busy.label || "unavailable"}). You can still work
          if that has changed.
        </p>
      )}

      {!check.ok && (
        <p
          className="rounded-md border px-4 py-3 text-sm"
          style={{
            borderColor: "var(--color-crit)", background: "var(--color-crit-wash)",
            color: "var(--color-crit)",
          }}
        >
          Heads up: this needs {fmtMinutes(check.neededMinutes)} but you only have about{" "}
          {fmtMinutes(check.freeMinutes)} free before it is due.
        </p>
      )}

      <div
        className="overflow-hidden rounded-md border"
        style={{ borderColor: "var(--color-rule)", background: "var(--color-surface)" }}
      >
        <div style={{ background: colorFor(candidate, now), height: 6 }} />
        <div className="px-5 py-5">
          <p
            className="text-[11px] tracking-[0.12em] uppercase"
            style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
          >
            Suggested
          </p>
          <h2 className="mt-1 text-xl font-bold" style={{ fontFamily: "var(--font-display)" }}>
            {candidate.title}
          </h2>
          <p className="mt-1 text-sm" style={{ color: "var(--color-ink-2)" }}>
            Due {fmtDue(candidate.dueAt, now)} · {fmtMinutes(left)} left · {candidate.percentDone}% done
          </p>

          <p className="mt-4 text-lg">
            Does <strong>{fmtMinutes(suggested)}</strong> on this, starting now, work for you?
          </p>

          <div className="mt-3">
            <label
              className="mb-1 block text-[11px] tracking-[0.1em] uppercase"
              style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
            >
              Change how long
            </label>
            <input
              type="range"
              min={5}
              max={Math.max(15, Math.min(120, left))}
              step={5}
              value={suggested}
              onChange={(e) => setMinutes(Number(e.target.value))}
              className="w-full"
              style={{ accentColor: "var(--color-accent)" }}
            />
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              onClick={() => startSession(candidate.id, suggested)}
              className="rounded-sm px-5 py-2.5 font-semibold"
              style={{ background: "var(--color-accent)", color: "var(--color-accent-ink)" }}
            >
              Yes, start now
            </button>
            {open.length > 1 && (
              <button
                onClick={() => {
                  setSkipped((k) => [...k, candidate.id]);
                  if (wanted) router.replace("/work");
                }}
                className="rounded-sm border px-5 py-2.5"
                style={{ borderColor: "var(--color-rule)" }}
              >
                Something else
              </button>
            )}
            <Link
              href="/"
              className="rounded-sm px-5 py-2.5"
              style={{ color: "var(--color-ink-2)" }}
            >
              Not right now
            </Link>
          </div>
        </div>
      </div>

      {open.length > 1 && (
        <p className="text-[13px]" style={{ color: "var(--color-ink-3)" }}>
          {open.length - 1} other {open.length === 2 ? "assignment" : "assignments"} waiting.
        </p>
      )}
    </div>
  );
}

/* -------------------------------------------------------------- session --- */

function Session({
  assignment, startedAt, planned, now, percent, setPercent, onDone, onCancel,
}: {
  assignment: Assignment;
  startedAt: string;
  planned: number;
  now: number;
  percent: number;
  setPercent: (n: number) => void;
  onDone: (percent: number, minutes: number) => void;
  onCancel: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const elapsed = elapsedMinutes({ assignmentId: assignment.id, startedAt, plannedMinutes: planned }, now);
  const remainingMs = Date.parse(startedAt) + planned * 60_000 - now;
  const over = remainingMs <= 0;

  // Start the "how far did you get" slider above where they already were.
  useEffect(() => {
    if (asking && percent === 0) setPercent(Math.min(100, assignment.percentDone + 10));
  }, [asking, percent, assignment.percentDone, setPercent]);

  if (asking) {
    return (
      <div className="flex flex-col gap-5">
        <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
          How did it go?
        </h1>
        <p className="text-sm" style={{ color: "var(--color-ink-2)" }}>
          You spent {fmtMinutes(elapsed)} on “{assignment.title}”.
        </p>

        <button
          onClick={() => onDone(100, elapsed)}
          className="rounded-md px-5 py-4 text-left font-semibold"
          style={{ background: "var(--color-ok)", color: "#fff" }}
        >
          I finished the whole thing
          <span className="block text-[13px] font-normal opacity-90">
            Marks it 100% done and takes it off your list.
          </span>
        </button>

        <div
          className="rounded-md border px-5 py-5"
          style={{ borderColor: "var(--color-rule)", background: "var(--color-surface)" }}
        >
          <p className="font-semibold">Not all of it — how much is done now?</p>
          <div
            className="my-3 text-center text-4xl font-bold"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {percent}%
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={percent}
            onChange={(e) => setPercent(Number(e.target.value))}
            className="w-full"
            style={{ accentColor: "var(--color-accent)" }}
            aria-label="Percent complete"
          />
          <p className="mt-2 text-[13px]" style={{ color: "var(--color-ink-2)" }}>
            That leaves about{" "}
            {fmtMinutes(Math.round(assignment.estimateMinutes * (1 - percent / 100)))} to go.
          </p>
          <button
            onClick={() => onDone(percent, elapsed)}
            className="mt-4 w-full rounded-sm px-5 py-2.5 font-semibold"
            style={{ background: "var(--color-accent)", color: "var(--color-accent-ink)" }}
          >
            Save my progress
          </button>
        </div>

        <button
          onClick={() => setAsking(false)}
          className="self-start text-sm underline"
          style={{ color: "var(--color-ink-2)" }}
        >
          Back to the timer
        </button>
      </div>
    );
  }

  const mins = Math.max(0, Math.floor(remainingMs / 60_000));
  const secs = Math.max(0, Math.floor((remainingMs % 60_000) / 1000));

  return (
    <div className="flex flex-col items-center gap-5 py-6 text-center">
      <p
        className="text-[11px] tracking-[0.12em] uppercase"
        style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
      >
        Working on
      </p>
      <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
        {assignment.title}
      </h1>

      <div
        className="tabular text-6xl font-bold"
        style={{
          fontFamily: "var(--font-mono)",
          color: over ? "var(--color-ok)" : "var(--color-ink)",
        }}
      >
        {over ? "Time!" : `${mins}:${String(secs).padStart(2, "0")}`}
      </div>

      <p className="text-sm" style={{ color: "var(--color-ink-2)" }}>
        {over
          ? `You planned ${fmtMinutes(planned)} and have done ${fmtMinutes(elapsed)}. Keep going or stop here.`
          : `${fmtMinutes(planned)} session · ${fmtMinutes(elapsed)} so far`}
      </p>

      <button
        onClick={() => setAsking(true)}
        className="rounded-sm px-6 py-3 font-semibold"
        style={{ background: "var(--color-accent)", color: "var(--color-accent-ink)" }}
      >
        I&rsquo;m done for now
      </button>

      <button
        onClick={onCancel}
        className="text-sm underline"
        style={{ color: "var(--color-ink-3)" }}
      >
        Cancel this session without saving
      </button>

      <p className="max-w-sm text-[12.5px]" style={{ color: "var(--color-ink-3)" }}>
        You can close this tab. When you come back it will still know you were working on
        this and ask how far you got.
      </p>
    </div>
  );
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div
      className="rounded-md border border-dashed px-6 py-12 text-center"
      style={{ borderColor: "var(--color-rule)" }}
    >
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm" style={{ color: "var(--color-ink-2)" }}>{body}</p>
      <Link
        href="/add"
        className="mt-4 inline-block rounded-sm px-4 py-2 text-sm font-semibold"
        style={{ background: "var(--color-accent)", color: "var(--color-accent-ink)" }}
      >
        Add an assignment
      </Link>
    </div>
  );
}
