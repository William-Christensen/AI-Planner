"use client";

import { useState } from "react";
import { createProfile, tryUnlock, useStore } from "@/lib/store";

/** The front door. Honest about what it is: a lock on a notebook, not real
 *  security — everything is stored in this browser and nothing is encrypted. */
export function Lock({ children }: { children: React.ReactNode }) {
  const s = useStore();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");

  if (!s.ready) {
    return <div className="p-10 text-center" style={{ color: "var(--color-ink-2)" }}>Loading…</div>;
  }
  if (s.unlocked) return <>{children}</>;

  const firstTime = s.profile === null;

  return (
    <div className="mx-auto flex min-h-[80vh] max-w-sm flex-col justify-center px-5">
      <h1
        className="text-3xl font-bold tracking-tight"
        style={{ fontFamily: "var(--font-display)" }}
      >
        {firstTime ? "Set up" : `Hi, ${s.profile!.name}`}
      </h1>
      <p className="mt-1 mb-6 text-sm" style={{ color: "var(--color-ink-2)" }}>
        {firstTime
          ? "Pick a name and a 4-digit code. It keeps your list to yourself on this computer."
          : "Enter your code to get in."}
      </p>

      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          if (firstTime) {
            if (!name.trim()) return setError("Put a name in.");
            if (!/^\d{4}$/.test(code)) return setError("The code has to be 4 digits.");
            if (code !== confirm) return setError("The two codes are not the same.");
            createProfile(name, code);
          } else if (!tryUnlock(code)) {
            setError("That code is not right.");
            setCode("");
          }
        }}
      >
        {firstTime && (
          <Field label="Your name">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              className="w-full rounded-sm border px-3 py-2"
              style={{ background: "var(--color-paper)", borderColor: "var(--color-rule)" }}
            />
          </Field>
        )}

        <Field label={firstTime ? "4-digit code" : "Code"}>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
            inputMode="numeric"
            autoFocus={!firstTime}
            placeholder="0000"
            className="tabular w-full rounded-sm border px-3 py-2 text-center text-2xl tracking-[0.4em]"
            style={{
              background: "var(--color-paper)", borderColor: "var(--color-rule)",
              fontFamily: "var(--font-mono)",
            }}
          />
        </Field>

        {firstTime && (
          <Field label="Type it again">
            <input
              value={confirm}
              onChange={(e) => setConfirm(e.target.value.replace(/\D/g, "").slice(0, 4))}
              inputMode="numeric"
              placeholder="0000"
              className="tabular w-full rounded-sm border px-3 py-2 text-center text-2xl tracking-[0.4em]"
              style={{
                background: "var(--color-paper)", borderColor: "var(--color-rule)",
                fontFamily: "var(--font-mono)",
              }}
            />
          </Field>
        )}

        {error && (
          <p className="text-sm" style={{ color: "var(--color-crit)" }}>{error}</p>
        )}

        <button
          type="submit"
          className="mt-1 rounded-sm px-4 py-2.5 font-semibold"
          style={{ background: "var(--color-accent)", color: "var(--color-accent-ink)" }}
        >
          {firstTime ? "Start" : "Unlock"}
        </button>
      </form>

      <p className="mt-6 text-[12px] leading-relaxed" style={{ color: "var(--color-ink-3)" }}>
        This code keeps other people out of your list on this computer. It is not real
        security and your work is not encrypted — do not use a code you use anywhere else.
      </p>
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
