"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { addAssignment } from "@/lib/store";
import { fmtMinutes } from "@/lib/model";

/** Slider stops. Even spacing on the bar, uneven in time, so the short end is
 *  as easy to hit as the long end. */
const STOPS = [10, 15, 20, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 480];

function defaultDue(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(23, 59, 0, 0);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function AddPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [stop, setStop] = useState(4);            // 45 minutes
  const [due, setDue] = useState(defaultDue);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  const minutes = STOPS[stop];

  function save(thenGo: "home" | "again") {
    setError("");
    if (!title.trim()) return setError("Give it a name.");
    const ts = Date.parse(due);
    if (Number.isNaN(ts)) return setError("That due date does not look right.");

    addAssignment({
      title, estimateMinutes: minutes, dueAt: new Date(ts).toISOString(), note,
    });

    if (thenGo === "home") {
      router.push("/");
    } else {
      setSavedMsg(`Saved “${title.trim()}”.`);
      setTitle("");
      setNote("");
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
        Add an assignment
      </h1>

      {savedMsg && (
        <p
          className="rounded-md border px-4 py-2.5 text-sm"
          style={{
            borderColor: "var(--color-ok)", background: "var(--color-ok-wash)",
            color: "var(--color-ok)",
          }}
        >
          {savedMsg} Add another below.
        </p>
      )}

      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => { e.preventDefault(); save("home"); }}
      >
        <Field label="What is it?">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
            placeholder="Chem lab report"
            className="w-full rounded-sm border px-3 py-2"
            style={{ background: "var(--color-paper)", borderColor: "var(--color-rule)" }}
          />
        </Field>

        <Field label="How long will it take?">
          <div
            className="rounded-md border px-4 py-4"
            style={{ borderColor: "var(--color-rule)", background: "var(--color-surface)" }}
          >
            <div
              className="mb-3 text-center text-3xl font-bold"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              {fmtMinutes(minutes)}
            </div>
            <input
              type="range"
              min={0}
              max={STOPS.length - 1}
              step={1}
              value={stop}
              onChange={(e) => setStop(Number(e.target.value))}
              className="w-full"
              style={{ accentColor: "var(--color-accent)" }}
              aria-label="Estimated time"
            />
            <div
              className="mt-1 flex justify-between text-[11px]"
              style={{ color: "var(--color-ink-3)", fontFamily: "var(--font-mono)" }}
            >
              <span>10 min</span>
              <span>8 hrs</span>
            </div>
            <p className="mt-3 text-[12.5px]" style={{ color: "var(--color-ink-2)" }}>
              A rough guess is fine. You can say how far you actually got after each
              session, and the bar on the home page follows that instead.
            </p>
          </div>
        </Field>

        <Field label="When is it due?">
          <input
            type="datetime-local"
            value={due}
            onChange={(e) => setDue(e.target.value)}
            className="w-full rounded-sm border px-3 py-2"
            style={{ background: "var(--color-paper)", borderColor: "var(--color-rule)" }}
          />
        </Field>

        <Field label="Note (optional)">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Chapters 4 and 5, cite three sources"
            className="w-full rounded-sm border px-3 py-2"
            style={{ background: "var(--color-paper)", borderColor: "var(--color-rule)" }}
          />
        </Field>

        {error && <p className="text-sm" style={{ color: "var(--color-crit)" }}>{error}</p>}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="rounded-sm px-5 py-2.5 font-semibold"
            style={{ background: "var(--color-accent)", color: "var(--color-accent-ink)" }}
          >
            Enter
          </button>
          <button
            type="button"
            onClick={() => save("again")}
            className="rounded-sm border px-5 py-2.5"
            style={{ borderColor: "var(--color-rule)" }}
          >
            Save and add another
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span
        className="mb-1.5 block text-[11px] tracking-[0.1em] uppercase"
        style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
      >
        {label}
      </span>
      {children}
    </label>
  );
}
