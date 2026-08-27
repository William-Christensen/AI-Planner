import {
  DAY, HOUR, MIN, usableMinutesBefore,
} from "./availability";
import type {
  AvailabilityRule, CalendarEvent, Course, Preferences,
  PriorityReason, ScoredTask, Task,
} from "./types";

/** Fallback estimates by task shape, in minutes, when nothing better is known. */
const DEFAULT_MINUTES = 60;

/**
 * Difficulty stretches the clock. A 3 is neutral; a 5 takes half again as long
 * as the raw estimate, a 1 rather less.
 */
export function difficultyFactor(difficulty?: number | null): number {
  const d = clamp(difficulty ?? 3, 1, 5);
  return 0.8 + (d - 1) * 0.175;   // 1 -> 0.80, 3 -> 1.15, 5 -> 1.50
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/**
 * Minutes of work a task still needs.
 *
 * Precedence: the user's own number, then the AI's, then what this course has
 * historically taken, then a flat default. Difficulty is applied only to the
 * softer sources — if a human typed "90 minutes" they meant 90 minutes.
 */
export function estimateMinutes(task: Task, course?: Course | null): number {
  if (task.estimatedMinutes && task.estimatedMinutes > 0) return task.estimatedMinutes;

  const base =
    (task.aiEstimatedMinutes && task.aiEstimatedMinutes > 0 ? task.aiEstimatedMinutes : null) ??
    (course?.typicalDurationMinutes && course.typicalDurationMinutes > 0
      ? course.typicalDurationMinutes
      : null) ??
    DEFAULT_MINUTES;

  return Math.round(base * difficultyFactor(task.difficulty ?? course?.typicalDifficulty));
}

function fmtMinutes(m: number): string {
  if (m < 60) return `${Math.round(m)} min`;
  const h = m / 60;
  return `${Math.round(h * 10) / 10} hr${Math.round(h * 10) / 10 === 1 ? "" : "s"}`;
}

function plural(n: number, unit: string): string {
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

function fmtGap(ms: number): string {
  if (ms < HOUR) return plural(Math.round(ms / MIN), "minute");
  if (ms < DAY) return plural(Math.round(ms / HOUR), "hour");
  return plural(Math.round(ms / DAY), "day");
}

export interface ScoreContext {
  now: number;
  courses: Map<string, Course>;
  rules: AvailabilityRule[];
  events: CalendarEvent[];
  prefs: Preferences;
  /** Ids of tasks that are blocked by this one, for dependency lift. */
  blockedBy: Map<string, Task[]>;
}

/**
 * Score one task.
 *
 * The headline behaviour this exists for: a long task due tomorrow can and
 * should outrank a short task due tonight, because what matters is whether the
 * work still *fits* in the time that is actually left, not which clock runs out
 * first. That is the `pressure` term.
 */
export function scoreTask(task: Task, ctx: ScoreContext): ScoredTask {
  const course = task.courseId ? ctx.courses.get(task.courseId) ?? null : null;
  const minutes = estimateMinutes(task, course);
  const reasons: PriorityReason[] = [];

  const due = task.dueAt ? Date.parse(task.dueAt) : null;
  const overdue = due !== null && due < ctx.now;

  const usableMinutes =
    due !== null && !overdue
      ? usableMinutesBefore(ctx.now, due, ctx.rules, ctx.events, ctx.prefs)
      : due !== null
        ? 0
        : null;

  const pressure =
    usableMinutes === null ? 0
    : usableMinutes <= 0 ? Number.POSITIVE_INFINITY
    : minutes / usableMinutes;

  let score = 0;

  if (overdue) {
    // Overdue dominates, but shorter overdue work first so the user can dig out.
    score += 10_000 + Math.max(0, 600 - minutes);
    reasons.push({
      code: "overdue",
      text: `Overdue by ${fmtGap(ctx.now - due!)}`,
      weight: 10_000,
    });
  }

  if (usableMinutes !== null && !overdue) {
    const p = pressure === Number.POSITIVE_INFINITY ? 4 : Math.min(pressure, 4);
    const w = p * 900;
    score += w;
    if (pressure >= 1) {
      reasons.push({
        code: "pressure",
        text: `Needs ${fmtMinutes(minutes)} but only ${fmtMinutes(usableMinutes)} of study time is left before it is due`,
        weight: w,
      });
    } else if (pressure > 0.55) {
      reasons.push({
        code: "pressure",
        text: `Takes ${fmtMinutes(minutes)} of the ${fmtMinutes(usableMinutes)} you have before the deadline`,
        weight: w,
      });
    }
  }

  if (due !== null && !overdue) {
    // Urgency rises sharply inside the last day and is mild beyond a week.
    const hoursLeft = (due - ctx.now) / HOUR;
    const w = 1400 / (1 + hoursLeft / 12);
    score += w;
    if (hoursLeft <= 36) {
      reasons.push({ code: "urgency", text: `Due in ${fmtGap(due - ctx.now)}`, weight: w });
    }
  }

  const importance = task.importance ?? 3;
  const courseWeight = course?.importance ?? 3;
  const impW = (importance - 3) * 120 + (courseWeight - 3) * 100;
  score += impW;
  if (importance >= 4 || courseWeight >= 4) {
    reasons.push({
      code: "importance",
      text: courseWeight >= 4 && course
        ? `${course.name} is a high-importance course`
        : "Marked as high importance",
      weight: impW,
    });
  }

  const difficulty = task.difficulty ?? 3;
  if (difficulty >= 4) {
    const w = (difficulty - 3) * 90;
    score += w;
    reasons.push({
      code: "difficulty",
      text: "Hard work — worth starting while you are fresh",
      weight: w,
    });
  }

  // A task other tasks wait on inherits their urgency.
  const dependants = ctx.blockedBy.get(task.id) ?? [];
  if (dependants.length) {
    const soonest = dependants
      .map((d) => (d.dueAt ? Date.parse(d.dueAt) : Infinity))
      .sort((a, b) => a - b)[0];
    const w = soonest === Infinity ? 200 : 1200 / (1 + (soonest - ctx.now) / HOUR / 12);
    score += w;
    reasons.push({
      code: "blocking",
      text: `${dependants.length} other task${dependants.length === 1 ? "" : "s"} cannot start until this is done`,
      weight: w,
    });
  }

  if (task.isExamPrep) {
    score += 500;
    reasons.push({
      code: "exam",
      text: "Exam preparation — cramming this late does not work",
      weight: 500,
    });
  }

  if (task.requiresPrep) {
    score += 260;
    reasons.push({
      code: "prep",
      text: "You need to learn this before you can do it, so it needs a head start",
      weight: 260,
    });
  }

  if (task.userPriority && task.userPriority !== 3) {
    const w = (task.userPriority - 3) * 350;
    score += w;
    if (task.userPriority >= 4) {
      reasons.push({ code: "user", text: "You marked this as a priority", weight: w });
    }
  }

  const startBy = due !== null ? due - minutes * MIN : null;

  const band: ScoredTask["band"] =
    overdue || pressure >= 1 ? "critical"
    : score >= 1200 ? "high"
    : score >= 500 ? "medium"
    : "low";

  reasons.sort((a, b) => b.weight - a.weight);

  return {
    task, score, minutes,
    usableMinutes: usableMinutes === null ? null : Math.round(usableMinutes),
    pressure, startBy, overdue, band,
    reasons,
  };
}

export function rankTasks(tasks: Task[], ctx: Omit<ScoreContext, "blockedBy">): ScoredTask[] {
  const open = tasks.filter((t) => t.status !== "done" && t.status !== "dismissed");

  const blockedBy = new Map<string, Task[]>();
  for (const t of open) {
    if (!t.blockedByTaskId) continue;
    const list = blockedBy.get(t.blockedByTaskId) ?? [];
    list.push(t);
    blockedBy.set(t.blockedByTaskId, list);
  }

  const full: ScoreContext = { ...ctx, blockedBy };
  return open
    .map((t) => scoreTask(t, full))
    .sort((a, b) => b.score - a.score);
}

/** One sentence explaining why this is the top recommendation. */
export function explain(scored: ScoredTask): string {
  const top = scored.reasons.slice(0, 2).map((r) => r.text);
  if (!top.length) return "Nothing else is competing for your time right now.";
  return top.join(". ") + ".";
}
