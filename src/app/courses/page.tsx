"use client";

import { useStore } from "@/lib/store";
import { Card, Eyebrow, fmtMinutes } from "@/components/ui";

export default function CoursesPage() {
  const store = useStore();
  if (!store.ready) return <div style={{ color: "var(--color-ink-2)" }}>Loading…</div>;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
          Courses
        </h1>
        <p className="text-sm" style={{ color: "var(--color-ink-2)" }}>
          Importance and typical duration feed the estimator. These get learned from your real
          completion times once history builds up.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        {store.courses.map((c) => {
          const open = store.tasks.filter((t) => t.courseId === c.id && t.status !== "done");
          return (
            <Card key={c.id} as="div">
              <div className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.color }} />
                  <span className="font-semibold">{c.name}</span>
                </div>
                <div
                  className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px]"
                  style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
                >
                  <span>importance {c.importance}/5</span>
                  {c.typicalDurationMinutes ? (
                    <span>usually {fmtMinutes(c.typicalDurationMinutes)}</span>
                  ) : null}
                  <span>{open.length} open</span>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Card>
        <div className="px-5 py-4">
          <Eyebrow>Not built yet</Eyebrow>
          <p className="mt-2 text-sm" style={{ color: "var(--color-ink-2)" }}>
            Creating and editing courses by hand arrives with the Supabase data layer. For now the
            course list comes from the sample set so the estimator has something to work with.
          </p>
        </div>
      </Card>
    </div>
  );
}
