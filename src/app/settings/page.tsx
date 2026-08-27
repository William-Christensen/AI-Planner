"use client";

import { useStore } from "@/lib/store";
import { Card, Eyebrow } from "@/components/ui";

const INTEGRATIONS = [
  { name: "Canvas", note: "Needs a Canvas access token and a server route." },
  { name: "Google Calendar", note: "Needs Google OAuth credentials." },
  { name: "Gmail", note: "Needs Google OAuth with the gmail.readonly scope." },
  { name: "Slack", note: "Needs a Slack app installed to the workspace." },
];

const INPUT: React.CSSProperties = {
  background: "var(--color-paper)",
  borderColor: "var(--color-rule)",
  fontFamily: "var(--font-mono)",
};

export default function SettingsPage() {
  const store = useStore();
  if (!store.ready) return <div style={{ color: "var(--color-ink-2)" }}>Loading…</div>;
  const p = store.prefs;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
          Settings
        </h1>
      </header>

      <Card>
        <div className="border-b px-5 py-3" style={{ borderColor: "var(--color-rule)" }}>
          <Eyebrow>How you actually work</Eyebrow>
        </div>
        <div className="flex flex-col gap-4 px-5 py-4">
          <Row label="Focus hours per day">
            <input
              type="number" min={0.5} max={16} step={0.5} value={p.dailyFocusHours}
              onChange={(e) => store.setPrefs({ dailyFocusHours: Number(e.target.value) || 4 })}
              className="tabular w-24 rounded-sm border px-2 py-1 text-center"
              style={INPUT}
            />
          </Row>
          <Row label="Study window">
            <div className="flex items-center gap-2">
              <input
                type="time" value={p.studyWindowStart}
                onChange={(e) => store.setPrefs({ studyWindowStart: e.target.value })}
                className="rounded-sm border px-2 py-1" style={INPUT}
              />
              <span style={{ color: "var(--color-ink-2)" }}>to</span>
              <input
                type="time" value={p.studyWindowEnd}
                onChange={(e) => store.setPrefs({ studyWindowEnd: e.target.value })}
                className="rounded-sm border px-2 py-1" style={INPUT}
              />
            </div>
          </Row>
          <Row label="Longest session (minutes)">
            <input
              type="number" min={15} max={180} step={5} value={p.maxSessionMinutes}
              onChange={(e) => store.setPrefs({ maxSessionMinutes: Number(e.target.value) || 50 })}
              className="tabular w-24 rounded-sm border px-2 py-1 text-center" style={INPUT}
            />
          </Row>
          <Row label="Break (minutes)">
            <input
              type="number" min={0} max={60} step={5} value={p.breakMinutes}
              onChange={(e) => store.setPrefs({ breakMinutes: Number(e.target.value) || 0 })}
              className="tabular w-24 rounded-sm border px-2 py-1 text-center" style={INPUT}
            />
          </Row>
          <Row label="Schedule mornings">
            <input
              type="checkbox" checked={p.scheduleMornings} className="h-4 w-4"
              style={{ accentColor: "var(--color-accent)" }}
              onChange={(e) => store.setPrefs({ scheduleMornings: e.target.checked })}
            />
          </Row>
          <Row label="Schedule evenings">
            <input
              type="checkbox" checked={p.scheduleEvenings} className="h-4 w-4"
              style={{ accentColor: "var(--color-accent)" }}
              onChange={(e) => store.setPrefs({ scheduleEvenings: e.target.checked })}
            />
          </Row>
        </div>
      </Card>

      <Card>
        <div className="border-b px-5 py-3" style={{ borderColor: "var(--color-rule)" }}>
          <Eyebrow>Integrations</Eyebrow>
        </div>
        <ul className="px-5 py-1">
          {INTEGRATIONS.map((i) => (
            <li
              key={i.name}
              className="flex flex-wrap items-center justify-between gap-2 border-b py-3 last:border-b-0"
              style={{ borderColor: "var(--color-rule)" }}
            >
              <div>
                <div className="text-sm font-semibold">{i.name}</div>
                <div className="text-[12px]" style={{ color: "var(--color-ink-2)" }}>{i.note}</div>
              </div>
              <span
                className="rounded-sm px-2 py-0.5 text-[11px] uppercase"
                style={{
                  background: "var(--color-sunk)",
                  color: "var(--color-ink-2)",
                  fontFamily: "var(--font-mono)",
                }}
              >
                Not connected
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <div className="border-b px-5 py-3" style={{ borderColor: "var(--color-rule)" }}>
          <Eyebrow>Data</Eyebrow>
        </div>
        <div className="flex flex-wrap gap-2 px-5 py-4">
          <button
            onClick={() => store.reseed()}
            className="rounded-sm border px-3 py-1.5 text-sm"
            style={{ borderColor: "var(--color-rule)" }}
          >
            Restore sample data
          </button>
          <button
            onClick={() => {
              if (confirm("Delete every task in this browser?")) store.clearAll();
            }}
            className="rounded-sm border px-3 py-1.5 text-sm"
            style={{ borderColor: "var(--color-rule)", color: "var(--color-crit)" }}
          >
            Clear everything
          </button>
        </div>
      </Card>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-sm">{label}</span>
      {children}
    </div>
  );
}
