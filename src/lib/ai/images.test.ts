import { describe, expect, it } from "vitest";
import {
  MAX_BYTES, checkImage, resolveDue, toDraftTasks,
} from "./images";
import type { Extraction } from "./images";

/* These fixtures are hand-written model-shaped responses. They test our
   handling of what the model returns — they are never shown to a user and
   never stand in for a real call. */

const NOW = new Date("2026-03-02T12:00:00.000Z");

function extraction(over: Partial<Extraction> = {}): Extraction {
  return {
    documentKind: "worksheet",
    summary: "A calculus worksheet.",
    uncertainties: [],
    tasks: [],
    ...over,
  };
}

function task(over: Partial<Extraction["tasks"][number]> = {}) {
  return {
    title: "Problems 1-20",
    detail: null,
    courseName: null,
    dueDateText: null,
    dueDateIso: null,
    dueConfidence: "unverified" as const,
    estimatedMinutes: 45,
    difficulty: 3,
    evidence: "Complete problems 1-20",
    ...over,
  };
}

describe("image validation", () => {
  it("accepts the supported types", () => {
    for (const t of ["image/png", "image/jpeg", "image/webp", "image/gif"]) {
      expect(checkImage(t, 1000).ok).toBe(true);
    }
  });

  it("rejects a PDF or anything else", () => {
    expect(checkImage("application/pdf", 1000).ok).toBe(false);
    expect(checkImage("text/plain", 10).ok).toBe(false);
  });

  it("rejects an empty file", () => {
    expect(checkImage("image/png", 0).ok).toBe(false);
  });

  it("rejects an oversized image and says how big it was", () => {
    const r = checkImage("image/png", MAX_BYTES + 1);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/limit/i);
  });
});

describe("due date resolution", () => {
  it("keeps a real date and its confidence", () => {
    const r = resolveDue({ dueDateIso: "2026-10-14T23:59:00.000Z", dueConfidence: "verified" });
    expect(r.dueAt).toBe("2026-10-14T23:59:00.000Z");
    expect(r.confidence).toBe("verified");
  });

  it("never reports a missing date as verified", () => {
    // The model claiming "verified" with no parsable date must not be trusted.
    const r = resolveDue({ dueDateIso: null, dueConfidence: "verified" });
    expect(r.dueAt).toBeNull();
    expect(r.confidence).toBe("unverified");
  });

  it("drops a date string that will not parse", () => {
    const r = resolveDue({ dueDateIso: "next Friday-ish", dueConfidence: "verified" });
    expect(r.dueAt).toBeNull();
    expect(r.confidence).toBe("unverified");
  });

  it("preserves an estimated date as estimated", () => {
    const r = resolveDue({ dueDateIso: "2026-03-06T23:59:00.000Z", dueConfidence: "estimated" });
    expect(r.confidence).toBe("estimated");
  });
});

describe("draft mapping", () => {
  it("marks everything as coming from an image", () => {
    const [d] = toDraftTasks(extraction({ tasks: [task()] }), NOW);
    expect(d.source).toBe("image");
  });

  it("puts the model's guess in aiEstimatedMinutes, not estimatedMinutes", () => {
    // estimatedMinutes is the user's own number. An AI guess must never occupy it.
    const [d] = toDraftTasks(extraction({ tasks: [task({ estimatedMinutes: 90 })] }), NOW);
    expect(d.aiEstimatedMinutes).toBe(90);
    expect(d.estimatedMinutes).toBeNull();
  });

  it("keeps the evidence so the UI can show where it came from", () => {
    const [d] = toDraftTasks(
      extraction({ tasks: [task({ evidence: "Due Fri 10/14 — ch. 4 review" })] }), NOW);
    expect(d.evidence).toBe("Due Fri 10/14 — ch. 4 review");
  });

  it("does not mark drafts as user-edited", () => {
    const [d] = toDraftTasks(extraction({ tasks: [task()] }), NOW);
    expect(d.userEdited).toBe(false);
  });

  it("carries an unverified due date through as unverified", () => {
    const [d] = toDraftTasks(extraction({ tasks: [task()] }), NOW);
    expect(d.dueAt).toBeNull();
    expect(d.dueConfidence).toBe("unverified");
  });

  it("returns nothing when the model read nothing", () => {
    expect(toDraftTasks(extraction({ documentKind: "unreadable", tasks: [] }), NOW)).toHaveLength(0);
  });

  it("truncates an absurdly long title rather than storing it whole", () => {
    const [d] = toDraftTasks(extraction({ tasks: [task({ title: "x".repeat(500) })] }), NOW);
    expect(d.title.length).toBe(200);
  });

  it("maps several tasks independently", () => {
    const drafts = toDraftTasks(extraction({
      tasks: [
        task({ title: "Reading", difficulty: 1, estimatedMinutes: 20 }),
        task({ title: "Lab writeup", difficulty: 5, estimatedMinutes: 120 }),
      ],
    }), NOW);
    expect(drafts).toHaveLength(2);
    expect(drafts[0].difficulty).toBe(1);
    expect(drafts[1].aiEstimatedMinutes).toBe(120);
  });
});
