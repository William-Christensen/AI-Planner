import { describe, expect, it } from "vitest";
import {
  DAY, HOUR, busyAt, byUrgency, canStillFinish, colorFor, fmtMinutes,
  freeMinutesUntil, isOverdue, minutesLeft, parseClock, suggestSession, urgency,
} from "./model";
import type { Assignment, BusyBlock } from "./model";

/** Fixed clock: Monday 2026-03-02, 09:00 local. */
const NOW = new Date(2026, 2, 2, 9, 0, 0, 0).getTime();

function make(over: Partial<Assignment> & { id: string; title: string }): Assignment {
  return {
    estimateMinutes: 60,
    dueAt: new Date(NOW + 2 * DAY).toISOString(),
    percentDone: 0,
    minutesSpent: 0,
    createdAt: new Date(NOW).toISOString(),
    completedAt: null,
    ...over,
  };
}

function hue(color: string): number {
  return Number(/hsl\((\d+)/.exec(color)![1]);
}

describe("time left", () => {
  it("shrinks as the percentage goes up", () => {
    expect(minutesLeft(make({ id: "a", title: "A", estimateMinutes: 100, percentDone: 0 }))).toBe(100);
    expect(minutesLeft(make({ id: "a", title: "A", estimateMinutes: 100, percentDone: 40 }))).toBe(60);
    expect(minutesLeft(make({ id: "a", title: "A", estimateMinutes: 100, percentDone: 100 }))).toBe(0);
  });

  it("never goes negative", () => {
    expect(minutesLeft(make({ id: "a", title: "A", percentDone: 150 }))).toBe(0);
  });
});

describe("colour coding", () => {
  it("is green when the deadline is far away", () => {
    const far = make({ id: "a", title: "A", dueAt: new Date(NOW + 20 * DAY).toISOString() });
    expect(hue(colorFor(far, NOW))).toBeGreaterThan(100);
  });

  it("is red when it is due within hours", () => {
    const soon = make({ id: "a", title: "A", dueAt: new Date(NOW + 2 * HOUR).toISOString() });
    expect(hue(colorFor(soon, NOW))).toBeLessThan(30);
  });

  it("is in between a few days out", () => {
    const mid = make({ id: "a", title: "A", dueAt: new Date(NOW + 3 * DAY).toISOString() });
    const h = hue(colorFor(mid, NOW));
    expect(h).toBeGreaterThan(25);
    expect(h).toBeLessThan(120);
  });

  it("moves toward red as the deadline approaches", () => {
    const week = make({ id: "a", title: "A", dueAt: new Date(NOW + 7 * DAY).toISOString() });
    const days = make({ id: "b", title: "B", dueAt: new Date(NOW + 2 * DAY).toISOString() });
    const hours = make({ id: "c", title: "C", dueAt: new Date(NOW + 4 * HOUR).toISOString() });
    expect(hue(colorFor(week, NOW))).toBeGreaterThan(hue(colorFor(days, NOW)));
    expect(hue(colorFor(days, NOW))).toBeGreaterThan(hue(colorFor(hours, NOW)));
  });

  it("treats a big unstarted job as more urgent than a small one due the same day", () => {
    const small = make({ id: "s", title: "S", estimateMinutes: 15,
      dueAt: new Date(NOW + 2 * DAY).toISOString() });
    const big = make({ id: "b", title: "B", estimateMinutes: 600,
      dueAt: new Date(NOW + 2 * DAY).toISOString() });
    expect(urgency(big, NOW)).toBeGreaterThan(urgency(small, NOW));
  });

  it("goes calm once something is finished", () => {
    const done = make({ id: "a", title: "A", percentDone: 100,
      dueAt: new Date(NOW - DAY).toISOString() });
    expect(urgency(done, NOW)).toBe(0);
    expect(isOverdue(done, NOW)).toBe(false);
  });
});

describe("ordering", () => {
  it("puts the most urgent first and finished work last", () => {
    const list = [
      make({ id: "far", title: "Far", dueAt: new Date(NOW + 10 * DAY).toISOString() }),
      make({ id: "done", title: "Done", percentDone: 100,
        dueAt: new Date(NOW + HOUR).toISOString() }),
      make({ id: "soon", title: "Soon", dueAt: new Date(NOW + 3 * HOUR).toISOString() }),
    ];
    const order = byUrgency(list, NOW).map((a) => a.id);
    expect(order[0]).toBe("soon");
    expect(order[order.length - 1]).toBe("done");
  });
});

describe("busy times", () => {
  const blocks: BusyBlock[] = [
    { id: "1", weekday: 1, start: "08:00", end: "12:00", label: "Class" },
  ];

  it("knows when you are busy right now", () => {
    expect(busyAt(blocks, NOW)?.label).toBe("Class");
  });

  it("knows when you are free", () => {
    const afternoon = new Date(2026, 2, 2, 14, 0).getTime();
    expect(busyAt(blocks, afternoon)).toBeNull();
  });

  it("does not apply a Monday block on a Tuesday", () => {
    const tuesday = new Date(2026, 2, 3, 9, 0).getTime();
    expect(busyAt(blocks, tuesday)).toBeNull();
  });

  it("parses clock strings", () => {
    expect(parseClock("09:30")).toBe(570);
  });

  it("removes busy time from what is free", () => {
    const until = new Date(2026, 2, 2, 20, 0).getTime();
    const withBlock = freeMinutesUntil(blocks, until, NOW);
    const without = freeMinutesUntil([], until, NOW);
    expect(withBlock).toBeLessThan(without);
  });

  it("counts no free time once the deadline has passed", () => {
    expect(freeMinutesUntil([], NOW - HOUR, NOW)).toBe(0);
  });

  it("ignores the middle of the night", () => {
    const overnight = new Date(2026, 2, 3, 6, 0).getTime();   // 21 hours later
    expect(freeMinutesUntil([], overnight, NOW)).toBeLessThan(21 * 60);
  });
});

describe("can it still be finished", () => {
  it("says yes with room to spare", () => {
    const a = make({ id: "a", title: "A", estimateMinutes: 60,
      dueAt: new Date(NOW + 3 * DAY).toISOString() });
    expect(canStillFinish(a, [], NOW).ok).toBe(true);
  });

  it("says no when the work will not fit", () => {
    const a = make({ id: "a", title: "A", estimateMinutes: 600,
      dueAt: new Date(NOW + 3 * HOUR).toISOString() });
    const r = canStillFinish(a, [], NOW);
    expect(r.ok).toBe(false);
    expect(r.neededMinutes).toBeGreaterThan(r.freeMinutes);
  });
});

describe("session suggestions", () => {
  it("suggests the most urgent thing", () => {
    const list = [
      make({ id: "far", title: "Far", dueAt: new Date(NOW + 9 * DAY).toISOString() }),
      make({ id: "soon", title: "Soon", dueAt: new Date(NOW + 4 * HOUR).toISOString() }),
    ];
    expect(suggestSession(list, [], NOW)!.assignment.id).toBe("soon");
  });

  it("never suggests more time than the work needs", () => {
    const list = [make({ id: "a", title: "A", estimateMinutes: 12 })];
    expect(suggestSession(list, [], NOW)!.minutes).toBeLessThanOrEqual(12);
  });

  it("keeps sessions to a sensible length", () => {
    const list = [make({ id: "a", title: "A", estimateMinutes: 600 })];
    expect(suggestSession(list, [], NOW)!.minutes).toBeLessThanOrEqual(30);
  });

  it("tells you when the suggested time is one you marked busy", () => {
    const blocks: BusyBlock[] = [
      { id: "1", weekday: 1, start: "08:00", end: "12:00", label: "Class" },
    ];
    expect(suggestSession([make({ id: "a", title: "A" })], blocks, NOW)!.busy).not.toBeNull();
  });

  it("returns nothing when everything is finished", () => {
    expect(suggestSession([make({ id: "a", title: "A", percentDone: 100 })], [], NOW)).toBeNull();
  });
});

describe("formatting", () => {
  it("reads naturally", () => {
    expect(fmtMinutes(45)).toBe("45 min");
    expect(fmtMinutes(60)).toBe("1 hr");
    expect(fmtMinutes(90)).toBe("1 hr 30 min");
    expect(fmtMinutes(0)).toBe("0 min");
  });
});
