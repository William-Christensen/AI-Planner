"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import type { Task } from "@/lib/core/types";
import { Card, Eyebrow, SourceChip, fmtMinutes, fmtWhen } from "@/components/ui";

interface Draft extends Omit<Task, "id"> {
  evidence: string;
  courseName: string | null;
}

interface Result {
  documentKind: string;
  summary: string;
  uncertainties: string[];
  drafts: Draft[];
}

type Phase = "idle" | "reading" | "review" | "error";

export default function UploadsPage() {
  const store = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [providerName, setProviderName] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [hint, setHint] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  const [added, setAdded] = useState(0);

  useEffect(() => {
    let alive = true;
    fetch("/api/images/analyze")
      .then((r) => r.json())
      .then((d: { configured: boolean; provider: string | null }) => {
        if (!alive) return;
        setConfigured(d.configured);
        setProviderName(d.provider);
      })
      .catch(() => { if (alive) setConfigured(false); });
    return () => { alive = false; };
  }, []);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function analyze(file: File) {
    setPhase("reading");
    setMessage("");
    setResult(null);
    setAdded(0);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(file));

    const body = new FormData();
    body.append("image", file);
    if (hint.trim()) body.append("hint", hint.trim());

    try {
      const res = await fetch("/api/images/analyze", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) {
        setPhase("error");
        setMessage(data.message ?? "Something went wrong reading that image.");
        return;
      }
      setResult(data as Result);
      setChosen(new Set((data as Result).drafts.map((_, i) => i)));
      setPhase("review");
    } catch {
      setPhase("error");
      setMessage("Could not reach the server. Check that the dev server is still running.");
    }
  }

  function addChosen() {
    if (!result) return;
    let n = 0;
    result.drafts.forEach((d, i) => {
      if (!chosen.has(i)) return;
      // `evidence` is display-only grounding and `courseName` resolves to a
      // courseId, so neither belongs on the stored task.
      const { evidence, courseName, ...task } = d;
      void evidence;
      const course = courseName
        ? store.courses.find((c) => c.name.toLowerCase() === courseName.toLowerCase())
        : undefined;
      store.addTask({ ...task, courseId: course?.id ?? null, userEdited: false });
      n++;
    });
    setAdded(n);
    setPhase("idle");
    setResult(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
          Upload
        </h1>
        <p className="text-sm" style={{ color: "var(--color-ink-2)" }}>
          Photograph a worksheet, a syllabus, or the board. Nothing is added to your list until
          you approve it.{providerName ? ` Reading is done by ${providerName}.` : ""}
        </p>
      </header>

      {configured === false && (
        <div
          className="rounded-md border px-4 py-3 text-sm"
          style={{
            background: "var(--color-warn-wash)",
            borderColor: "var(--color-warn)",
            color: "var(--color-warn)",
          }}
        >
          Image reading is switched off because no AI key is set. Get a free one at{" "}
          <strong>aistudio.google.com</strong>, put it in <code>.env.local</code> as{" "}
          <code>GEMINI_API_KEY=...</code>, and restart the dev server. Everything else here works.
        </div>
      )}

      <Card>
        <div className="flex flex-col gap-4 px-5 py-5">
          <label className="block">
            <span
              className="mb-1.5 block text-[11px] tracking-[0.1em] uppercase"
              style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
            >
              What is this? (optional, helps accuracy)
            </span>
            <input
              value={hint}
              onChange={(e) => setHint(e.target.value)}
              placeholder="Calc homework from today's lecture"
              className="w-full rounded-sm border px-2.5 py-1.5"
              style={{ background: "var(--color-paper)", borderColor: "var(--color-rule)" }}
            />
          </label>

          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void analyze(f);
            }}
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => fileRef.current?.click()}
              disabled={configured === false || phase === "reading"}
              className="rounded-sm px-5 py-2.5 text-sm font-semibold disabled:opacity-45"
              style={{ background: "var(--color-accent)", color: "var(--color-accent-ink)" }}
            >
              {phase === "reading" ? "Reading the image…" : "Upload image"}
            </button>
            {added > 0 && (
              <span className="text-sm" style={{ color: "var(--color-ok)" }}>
                Added {added} {added === 1 ? "task" : "tasks"} to your list.
              </span>
            )}
          </div>

          {preview && (
            /* A blob: URL for a file the user just picked — next/image cannot
               optimize it and would only add a round trip. */
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={preview}
              alt="The image you uploaded"
              className="max-h-64 w-auto self-start rounded-sm border"
              style={{ borderColor: "var(--color-rule)" }}
            />
          )}
        </div>
      </Card>

      {phase === "error" && (
        <div
          className="rounded-md border px-4 py-3 text-sm"
          style={{
            background: "var(--color-crit-wash)",
            borderColor: "var(--color-crit)",
            color: "var(--color-crit)",
          }}
        >
          {message}
        </div>
      )}

      {result && (
        <Card>
          <div className="border-b px-5 py-3" style={{ borderColor: "var(--color-rule)" }}>
            <Eyebrow>Found in this image · {result.documentKind}</Eyebrow>
            <p className="mt-1.5 text-sm">{result.summary}</p>
          </div>

          {result.uncertainties.length > 0 && (
            <div
              className="border-b px-5 py-3"
              style={{ borderColor: "var(--color-rule)", background: "var(--color-warn-wash)" }}
            >
              <Eyebrow>Could not determine</Eyebrow>
              <ul className="mt-1.5 flex flex-col gap-1">
                {result.uncertainties.map((u, i) => (
                  <li key={i} className="text-[13px]" style={{ color: "var(--color-warn)" }}>{u}</li>
                ))}
              </ul>
            </div>
          )}

          {result.drafts.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm" style={{ color: "var(--color-ink-2)" }}>
              No schoolwork could be read from this image with any confidence.
            </p>
          ) : (
            <>
              <ul className="px-5">
                {result.drafts.map((d, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-3 border-b py-3 last:border-b-0"
                    style={{ borderColor: "var(--color-rule)" }}
                  >
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 shrink-0"
                      style={{ accentColor: "var(--color-accent)" }}
                      checked={chosen.has(i)}
                      onChange={(e) => {
                        const next = new Set(chosen);
                        if (e.target.checked) next.add(i); else next.delete(i);
                        setChosen(next);
                      }}
                      aria-label={`Include ${d.title}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold">{d.title}</div>
                      <div
                        className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]"
                        style={{ color: "var(--color-ink-2)", fontFamily: "var(--font-mono)" }}
                      >
                        {d.courseName && <span>{d.courseName}</span>}
                        <span>{fmtMinutes(d.aiEstimatedMinutes ?? 0)} (estimated)</span>
                        <span>due {fmtWhen(d.dueAt)}</span>
                        <SourceChip source="image" confidence={d.dueConfidence} />
                      </div>
                      {d.description && (
                        <p className="mt-1 text-[13px]" style={{ color: "var(--color-ink-2)" }}>
                          {d.description}
                        </p>
                      )}
                      {/* Grounding: what in the picture this came from. */}
                      <p
                        className="mt-1.5 border-l-2 pl-2 text-[12px] italic"
                        style={{ borderColor: "var(--color-rule)", color: "var(--color-ink-3)" }}
                      >
                        read from: &ldquo;{d.evidence}&rdquo;
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
              <div
                className="flex flex-wrap items-center gap-2 border-t px-5 py-4"
                style={{ borderColor: "var(--color-rule)" }}
              >
                <button
                  onClick={addChosen}
                  disabled={chosen.size === 0}
                  className="rounded-sm px-4 py-2 text-sm font-semibold disabled:opacity-45"
                  style={{ background: "var(--color-accent)", color: "var(--color-accent-ink)" }}
                >
                  Add {chosen.size} to my tasks
                </button>
                <button
                  onClick={() => { setResult(null); setPhase("idle"); }}
                  className="rounded-sm border px-4 py-2 text-sm"
                  style={{ borderColor: "var(--color-rule)", color: "var(--color-ink-2)" }}
                >
                  Discard
                </button>
                <span className="text-[12px]" style={{ color: "var(--color-ink-2)" }}>
                  You can edit any of these afterwards on the Tasks page.
                </span>
              </div>
            </>
          )}
        </Card>
      )}
    </div>
  );
}
