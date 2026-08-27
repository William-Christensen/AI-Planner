"use client";

import type { Confidence, ScoredTask, TaskSource } from "@/lib/core/types";

export function Card({
  children, className = "", as: Tag = "section",
}: { children: React.ReactNode; className?: string; as?: "section" | "div" }) {
  return (
    <Tag
      className={`rounded-md border ${className}`}
      style={{ background: "var(--color-surface)", borderColor: "var(--color-rule)" }}
    >
      {children}
    </Tag>
  );
}

export function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="text-[11px] tracking-[0.12em] uppercase"
      style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)", fontWeight: 500 }}
    >
      {children}
    </div>
  );
}

const BAND_STYLE: Record<ScoredTask["band"], { bg: string; fg: string; label: string }> = {
  critical: { bg: "var(--color-crit-wash)", fg: "var(--color-crit)", label: "Critical" },
  high:     { bg: "var(--color-warn-wash)", fg: "var(--color-warn)", label: "High" },
  medium:   { bg: "var(--color-accent-wash)", fg: "var(--color-accent)", label: "Medium" },
  low:      { bg: "var(--color-sunk)", fg: "var(--color-ink-2)", label: "Low" },
};

export function BandChip({ band }: { band: ScoredTask["band"] }) {
  const s = BAND_STYLE[band];
  return (
    <span
      className="rounded-sm px-1.5 py-0.5 text-[11px] tracking-[0.05em] uppercase"
      style={{ background: s.bg, color: s.fg, fontFamily: "var(--font-mono)", fontWeight: 600 }}
    >
      {s.label}
    </span>
  );
}

const SOURCE_LABEL: Record<TaskSource, string> = {
  user: "Manual", canvas: "Canvas", gmail: "Gmail", slack: "Slack",
  calendar: "Calendar", image: "Image", ai: "AI",
};

/** Provenance is a product feature, not a debug detail — always visible. */
export function SourceChip({
  source, confidence,
}: { source: TaskSource; confidence: Confidence }) {
  const unsure = confidence !== "verified";
  return (
    <span
      className="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[11px]"
      style={{
        background: "var(--color-sunk)",
        color: unsure ? "var(--color-warn)" : "var(--color-ink-2)",
        fontFamily: "var(--font-mono)",
      }}
      title={
        confidence === "verified" ? `Confirmed by ${SOURCE_LABEL[source]}`
        : confidence === "estimated" ? "Due date inferred, not confirmed"
        : "Due date could not be verified"
      }
    >
      {SOURCE_LABEL[source]}
      {unsure && <span aria-hidden>?</span>}
    </span>
  );
}

export function fmtMinutes(m: number): string {
  if (m < 60) return `${Math.round(m)} min`;
  const h = Math.round((m / 60) * 10) / 10;
  return `${h} hr${h === 1 ? "" : "s"}`;
}

export function fmtWhen(iso: string | null | undefined): string {
  if (!iso) return "no deadline";
  const ts = Date.parse(iso);
  const now = Date.now();
  const diff = (ts - now) / 86_400_000;
  const time = new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (diff < 0) {
    const late = -diff;
    return late < 1 ? `${Math.round(late * 24)} hr ago` : `${Math.round(late)} days ago`;
  }
  if (diff < 1 && new Date(ts).getDate() === new Date(now).getDate()) return `today ${time}`;
  if (diff < 2) return `tomorrow ${time}`;
  if (diff < 7) return `${new Date(ts).toLocaleDateString([], { weekday: "long" })} ${time}`;
  return new Date(ts).toLocaleDateString([], { month: "short", day: "numeric" });
}

export function fmtClock(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
