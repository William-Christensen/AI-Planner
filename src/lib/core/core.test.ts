import { describe, expect, it } from "vitest";
import {
  DAY, HOUR, MIN, dayWindows, freeWindows, mergeIntervals,
  parseClock, startOfDay, subtract, totalMinutes, usableMinutesBefore,
} from "./availability";
import { difficultyFactor, estimateMinutes, rankTasks } from "./priority";
import { planDay } from "./schedule";
import { DEFAULT_PREFERENCES } from "./types";
import type {
  AvailabilityRule, CalendarEvent, Course, Preferences, Task,
} from "./types";

/* A fixed clock so nothing depends on when the suite runs.
   Monday 2026-03-02, 08:00 local. */
const NOW = new Date(2026, 2, 2, 8, 0, 0, 0).getTime();

const prefs: Preferences = { ...DEFAULT_PREFERENCES, dailyFocusHours: 8 };

function task(over: Partial<Task> & { id: string; title: string }): Task {
  return {
    description: null, courseId: null, dueAt: null, status: "todo",
    estimatedMinutes: null, aiEstimatedMinutes: null, actualMinutes: null,
    difficulty: null, importance: null, userPriority: null,
    blockedByTaskId: null, requiresPrep: false, isExamPrep: false,
    source: "user", sourceRef: null, dueConfidence: "verified", userEdited: false,
    createdAt: new Date(NOW).toISOString(), updatedAt: new Date(NOW).toISOString(),
    completedAt: null,
    ...over,
  };
}

function event(title: string, startHour: number, endHour: number, dayOffset = 0): CalendarEvent {
  const base = startOfDay(NOW) + dayOffset * DAY;
  return {
    id: `${title}-${startHour}`,
    title,
    startsAt: new Date(base + startHour * HOUR).toISOString(),
    endsAt: new Date(base + endHour * HOUR).toISOString(),
    busy: true,
    source: "user",
  };
}

const noRules: AvailabilityRule[] = [];
const noEvents: CalendarEvent[] = [];
const noCourses = new Map<string, Course>();

/* ------------------------------------------------------------ intervals -- */

describe("interval maths", () => {
  it("merges overlapping and touching ranges", () => {
    expect(mergeIntervals([
      { start: 10, end: 20 }, { start: 15, end: 25 }, { start: 25, end: 30 },
      { start: 50, end: 60 },
    ])).toEqual([{ start: 10, end: 30 }, { start: 50, end: 60 }]);
  });

  it("splits a window when a busy block lands in the middle", () => {
    expect(subtract([{ start: 0, end: 100 }], [{ start: 40, end: 60 }]))
      .toEqual([{ start: 0, end: 40 }, { start: 60, end: 100 }]);
  });

  it("removes a window entirely when fully covered", () => {
    expect(subtract([{ start: 10, end: 20 }], [{ start: 0, end: 100 }])).toEqual([]);
  });

  it("parses clock strings", () => {
    expect(parseClock("08:00")).toBe(480);
    expect(parseClock("18:30")).toBe(1110);
  });
});

/* --------------------------------------------------------- availability -- */

describe("availability", () => {
  it("uses the study window when there is nothing else", () => {
    const w = dayWindows(startOfDay(NOW), noRules, noEvents, DEFAULT_PREFERENCES);
    expect(totalMinutes(w)).toBe(14 * 60);   // 08:00 -> 22:00
  });

  it("carves calendar events out of the day", () => {
    const w = dayWindows(startOfDay(NOW), noRules, [event("Class", 9, 11)], DEFAULT_PREFERENCES);
    expect(totalMinutes(w)).toBe(12 * 60);
    expect(w).toHaveLength(2);
  });

  it("respects an explicit unavailable rule", () => {
    const rules: AvailabilityRule[] = [
      { id: "r", weekday: 1, startsAt: "12:00", endsAt: "17:00", kind: "unavailable" },
    ];
    const w = dayWindows(startOfDay(NOW), rules, noEvents, DEFAULT_PREFERENCES);
    expect(totalMinutes(w)).toBe(9 * 60);
  });

  it("treats an available rule as the only permitted time that day", () => {
    const rules: AvailabilityRule[] = [
      { id: "r", weekday: 1, startsAt: "18:00", endsAt: "20:00", kind: "available" },
    ];
    const w = dayWindows(startOfDay(NOW), rules, noEvents, DEFAULT_PREFERENCES);
    expect(totalMinutes(w)).toBe(120);
  });

  it("caps a day at the user's realistic focus hours", () => {
    // 14 hours are technically free, but the user says they manage 4.
    const w = freeWindows(startOfDay(NOW), startOfDay(NOW) + DAY, noRules, noEvents,
      DEFAULT_PREFERENCES);
    expect(totalMinutes(w)).toBe(4 * 60);
  });

  it("does not count time before now", () => {
    const lateMorning = startOfDay(NOW) + 20 * HOUR;   // 20:00
    const w = freeWindows(lateMorning, lateMorning + 4 * HOUR, noRules, noEvents,
      DEFAULT_PREFERENCES);
    expect(totalMinutes(w)).toBe(120);   // only 20:00-22:00 is inside the window
  });
});

/* ------------------------------------------------------------ estimates -- */

describe("estimation", () => {
  it("trusts an explicit user estimate exactly", () => {
    expect(estimateMinutes(task({ id: "a", title: "A", estimatedMinutes: 90, difficulty: 5 })))
      .toBe(90);
  });

  it("stretches softer estimates by difficulty", () => {
    const easy = estimateMinutes(task({ id: "a", title: "A", aiEstimatedMinutes: 60, difficulty: 1 }));
    const hard = estimateMinutes(task({ id: "b", title: "B", aiEstimatedMinutes: 60, difficulty: 5 }));
    expect(hard).toBeGreaterThan(easy);
    expect(difficultyFactor(5)).toBeGreaterThan(difficultyFactor(1));
  });

  it("falls back to what the course usually takes", () => {
    const course: Course = {
      id: "c", name: "Calculus", color: "#000", importance: 3,
      typicalDurationMinutes: 75, typicalDifficulty: 3,
    };
    expect(estimateMinutes(task({ id: "a", title: "A" }), course)).toBe(Math.round(75 * 1.15));
  });
});

/* ------------------------------------------------------------- priority -- */

describe("priority engine", () => {
  const ctx = { now: NOW, courses: noCourses, rules: noRules, events: noEvents, prefs };

  it("ranks a long task due tomorrow above a short task due tonight", () => {
    // The headline requirement from the spec.
    const long = task({
      id: "long", title: "Essay", estimatedMinutes: 180,
      dueAt: new Date(NOW + 26 * HOUR).toISOString(),
    });
    const short = task({
      id: "short", title: "Discussion post", estimatedMinutes: 10,
      dueAt: new Date(NOW + 14 * HOUR).toISOString(),
    });
    const ranked = rankTasks([short, long], ctx);
    expect(ranked[0].task.id).toBe("long");
  });

  it("clears a trivial imminent task first when the big one still fits", () => {
    // Correct triage: five minutes now costs nothing and saves a missed deadline.
    const soonTiny = task({
      id: "tiny", title: "Tiny", estimatedMinutes: 5,
      dueAt: new Date(NOW + 3 * HOUR).toISOString(),
    });
    const laterBig = task({
      id: "big", title: "Big", estimatedMinutes: 600,
      dueAt: new Date(NOW + 2 * DAY).toISOString(),
    });
    expect(rankTasks([soonTiny, laterBig], ctx)[0].task.id).toBe("tiny");
  });

  it("promotes the big task over a trivial imminent one once it stops fitting", () => {
    // Same trivial task, but now the big one cannot be finished in the time left.
    const soonTiny = task({
      id: "tiny", title: "Tiny", estimatedMinutes: 5,
      dueAt: new Date(NOW + 3 * HOUR).toISOString(),
    });
    const impossible = task({
      id: "big", title: "Big", estimatedMinutes: 600,
      dueAt: new Date(NOW + 8 * HOUR).toISOString(),
    });
    const ranked = rankTasks([soonTiny, impossible], ctx);
    expect(ranked[0].task.id).toBe("big");
    expect(ranked[0].pressure).toBeGreaterThan(1);
  });

  it("puts overdue work first", () => {
    const late = task({
      id: "late", title: "Late lab", estimatedMinutes: 30,
      dueAt: new Date(NOW - 2 * DAY).toISOString(),
    });
    const soon = task({
      id: "soon", title: "Soon", estimatedMinutes: 120,
      dueAt: new Date(NOW + 5 * HOUR).toISOString(),
    });
    expect(rankTasks([soon, late], ctx)[0].task.id).toBe("late");
  });

  it("flags a task that cannot be finished in the time left", () => {
    const impossible = task({
      id: "imp", title: "Impossible", estimatedMinutes: 900,
      dueAt: new Date(NOW + 6 * HOUR).toISOString(),
    });
    const [scored] = rankTasks([impossible], ctx);
    expect(scored.pressure).toBeGreaterThan(1);
    expect(scored.band).toBe("critical");
    expect(scored.reasons.some((r) => r.code === "pressure")).toBe(true);
  });

  it("lifts a task that is blocking another", () => {
    const blocker = task({
      id: "read", title: "Read chapter", estimatedMinutes: 45,
      dueAt: new Date(NOW + 3 * DAY).toISOString(),
    });
    const dependant = task({
      id: "quiz", title: "Chapter quiz", estimatedMinutes: 30,
      dueAt: new Date(NOW + 30 * HOUR).toISOString(), blockedByTaskId: "read",
    });
    const [top] = rankTasks([blocker, dependant], ctx);
    expect(top.task.id).toBe("read");
    expect(top.reasons.some((r) => r.code === "blocking")).toBe(true);
  });

  it("always produces a human-readable reason for urgent work", () => {
    const t = task({
      id: "x", title: "X", estimatedMinutes: 120,
      dueAt: new Date(NOW + 8 * HOUR).toISOString(),
    });
    const [scored] = rankTasks([t], ctx);
    expect(scored.reasons.length).toBeGreaterThan(0);
    expect(scored.reasons[0].text.length).toBeGreaterThan(0);
  });

  it("ignores completed and dismissed tasks", () => {
    const done = task({ id: "d", title: "Done", status: "done" });
    const dropped = task({ id: "x", title: "Dropped", status: "dismissed" });
    expect(rankTasks([done, dropped], ctx)).toHaveLength(0);
  });

  it("accounts for calendar events when working out remaining time", () => {
    const busy = [event("Work", 9, 20)];
    const t = task({
      id: "t", title: "T", estimatedMinutes: 120,
      dueAt: new Date(NOW + 14 * HOUR).toISOString(),
    });
    const free = rankTasks([t], ctx)[0];
    const blocked = rankTasks([t], { ...ctx, events: busy })[0];
    expect(blocked.usableMinutes!).toBeLessThan(free.usableMinutes!);
    expect(blocked.score).toBeGreaterThan(free.score);
  });
});

/* ------------------------------------------------------------ scheduler -- */

describe("scheduler", () => {
  const ctx = { now: NOW, courses: noCourses, rules: noRules, events: noEvents, prefs };

  it("never schedules more work than the window holds", () => {
    // Spec's worked example: 3h + 30m of work, 2h available.
    const twoHourDay: Preferences = { ...DEFAULT_PREFERENCES, dailyFocusHours: 2 };
    const a = task({
      id: "a", title: "Task A", estimatedMinutes: 180, importance: 5,
      dueAt: new Date(NOW + 20 * HOUR).toISOString(),
    });
    const b = task({
      id: "b", title: "Task B", estimatedMinutes: 30, importance: 1,
      dueAt: new Date(NOW + 3 * DAY).toISOString(),
    });
    const ranked = rankTasks([a, b], { ...ctx, prefs: twoHourDay });
    const plan = planDay({
      now: NOW, ranked, events: noEvents, rules: noRules,
      prefs: twoHourDay, courses: noCourses,
    });

    expect(plan.scheduledMinutes).toBeLessThanOrEqual(120);
    expect(plan.overflow.length).toBeGreaterThan(0);
    // The urgent, important one gets the time; the low-priority one waits.
    const taskMinutes = plan.blocks
      .filter((bl) => bl.kind === "task" && bl.taskId === "a")
      .reduce((s, bl) => s + (bl.end - bl.start) / MIN, 0);
    expect(taskMinutes).toBeGreaterThan(0);
  });

  it("warns out loud when work due today cannot fit", () => {
    const tiny: Preferences = { ...DEFAULT_PREFERENCES, dailyFocusHours: 1 };
    const t = task({
      id: "t", title: "Big paper", estimatedMinutes: 300,
      dueAt: new Date(startOfDay(NOW) + 23 * HOUR).toISOString(),
    });
    const ranked = rankTasks([t], { ...ctx, prefs: tiny });
    const plan = planDay({
      now: NOW, ranked, events: noEvents, rules: noRules, prefs: tiny, courses: noCourses,
    });
    expect(plan.warnings.length).toBeGreaterThan(0);
    expect(plan.warnings[0]).toMatch(/due today/i);
  });

  it("does not overlap study blocks with calendar events", () => {
    const events = [event("Class", 9, 11)];
    const t = task({
      id: "t", title: "Homework", estimatedMinutes: 240,
      dueAt: new Date(NOW + 20 * HOUR).toISOString(),
    });
    const ranked = rankTasks([t], { ...ctx, events });
    const plan = planDay({
      now: NOW, ranked, events, rules: noRules, prefs, courses: noCourses,
    });

    const classStart = startOfDay(NOW) + 9 * HOUR;
    const classEnd = startOfDay(NOW) + 11 * HOUR;
    const clash = plan.blocks.some(
      (b) => b.kind === "task" && b.start < classEnd && b.end > classStart,
    );
    expect(clash).toBe(false);
  });

  it("inserts breaks between long stretches", () => {
    const t = task({
      id: "t", title: "Marathon", estimatedMinutes: 240,
      dueAt: new Date(NOW + 20 * HOUR).toISOString(),
    });
    const ranked = rankTasks([t], ctx);
    const plan = planDay({
      now: NOW, ranked, events: noEvents, rules: noRules, prefs, courses: noCourses,
    });
    expect(plan.blocks.some((b) => b.kind === "break")).toBe(true);
    const longest = Math.max(
      ...plan.blocks.filter((b) => b.kind === "task").map((b) => (b.end - b.start) / MIN),
    );
    expect(longest).toBeLessThanOrEqual(prefs.maxSessionMinutes);
  });

  it("puts travel at the front and does not study during it", () => {
    const t = task({
      id: "t", title: "Reading", estimatedMinutes: 60,
      dueAt: new Date(NOW + 20 * HOUR).toISOString(),
    });
    const ranked = rankTasks([t], ctx);
    const plan = planDay({
      now: NOW, ranked, events: noEvents, rules: noRules,
      prefs, courses: noCourses, travelMinutes: 35,
    });
    const travel = plan.blocks.find((b) => b.kind === "travel");
    expect(travel).toBeDefined();
    const firstTask = plan.blocks.find((b) => b.kind === "task")!;
    expect(firstTask.start).toBeGreaterThanOrEqual(travel!.end);
  });

  it("produces a plan with no blocks when there is no free time", () => {
    const events = [event("Work", 0, 23.9)];
    const t = task({
      id: "t", title: "Anything", estimatedMinutes: 60,
      dueAt: new Date(NOW + 30 * HOUR).toISOString(),
    });
    const ranked = rankTasks([t], { ...ctx, events });
    const plan = planDay({
      now: NOW, ranked, events, rules: noRules, prefs, courses: noCourses,
    });
    expect(plan.blocks.filter((b) => b.kind === "task")).toHaveLength(0);
    expect(plan.overflow).toHaveLength(1);
  });
});

/* ------------------------------------------------------- usable minutes -- */

describe("usableMinutesBefore", () => {
  it("returns zero once the deadline has passed", () => {
    expect(usableMinutesBefore(NOW, NOW - HOUR, noRules, noEvents, prefs)).toBe(0);
  });

  it("shrinks as the calendar fills up", () => {
    const deadline = NOW + 12 * HOUR;
    const open = usableMinutesBefore(NOW, deadline, noRules, noEvents, prefs);
    const busy = usableMinutesBefore(NOW, deadline, noRules, [event("Work", 9, 17)], prefs);
    expect(busy).toBeLessThan(open);
  });
});
