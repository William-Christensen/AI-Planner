import { DAY, MIN, freeWindows, startOfDay } from "./availability";
import type {
  AvailabilityRule, CalendarEvent, Course, DayPlan,
  Preferences, ScheduleBlock, ScoredTask,
} from "./types";

export interface PlanInput {
  now: number;
  ranked: ScoredTask[];
  events: CalendarEvent[];
  rules: AvailabilityRule[];
  prefs: Preferences;
  courses: Map<string, Course>;
  /** Minutes needed to reach somewhere study-capable. Delays the first block. */
  travelMinutes?: number;
}

/**
 * Build one realistic day.
 *
 * The rule that matters: this never compresses an estimate to make work fit.
 * If five hours of work face three hours of time, three hours get scheduled and
 * the rest is returned as `overflow` for the UI to say out loud. A plan that
 * lies about capacity is worse than no plan.
 */
export function planDay(input: PlanInput): DayPlan {
  const { now, ranked, events, rules, prefs, courses } = input;
  const dayStart = startOfDay(now);
  const dayEnd = dayStart + DAY;

  const windows = freeWindows(now, dayEnd, rules, events, prefs);
  const blocks: ScheduleBlock[] = [];
  const warnings: string[] = [];

  for (const e of events) {
    const s = Date.parse(e.startsAt), en = Date.parse(e.endsAt);
    if (en <= dayStart || s >= dayEnd) continue;
    blocks.push({
      kind: "event",
      start: Math.max(s, dayStart),
      end: Math.min(en, dayEnd),
      label: e.title,
    });
  }

  // Travel eats the front of the first window rather than shifting everything.
  const travel = Math.max(0, input.travelMinutes ?? 0);
  if (travel > 0 && windows.length) {
    const w = windows[0];
    const end = Math.min(w.start + travel * MIN, w.end);
    blocks.push({ kind: "travel", start: w.start, end, label: "Travel" });
    w.start = end;
  }

  const queue = ranked
    .map((s) => ({ scored: s, left: s.minutes }))
    .filter((q) => q.left > 0);

  let scheduledMinutes = 0;
  let sinceBreak = 0;

  for (const w of windows) {
    let cursor = w.start;

    while (cursor < w.end) {
      const next = queue.find((q) => q.left > 0);
      if (!next) break;

      const windowLeft = (w.end - cursor) / MIN;
      if (windowLeft < 5) break;

      if (sinceBreak >= prefs.maxSessionMinutes && prefs.breakMinutes > 0) {
        const b = Math.min(prefs.breakMinutes, windowLeft);
        blocks.push({ kind: "break", start: cursor, end: cursor + b * MIN, label: "Break" });
        cursor += b * MIN;
        sinceBreak = 0;
        continue;
      }

      const chunk = Math.min(next.left, prefs.maxSessionMinutes - sinceBreak, windowLeft);
      if (chunk < 5) break;

      const course = next.scored.task.courseId
        ? courses.get(next.scored.task.courseId) ?? null
        : null;

      blocks.push({
        kind: "task",
        start: cursor,
        end: cursor + chunk * MIN,
        label: next.scored.task.title,
        taskId: next.scored.task.id,
        courseId: course?.id ?? null,
      });

      cursor += chunk * MIN;
      next.left -= chunk;
      sinceBreak += chunk;
      scheduledMinutes += chunk;
    }
  }

  const overflow = queue
    .filter((q) => q.left > 0)
    .map((q) => {
      const due = q.scored.task.dueAt ? Date.parse(q.scored.task.dueAt) : null;
      const dueToday = due !== null && due <= dayEnd;
      return {
        task: q.scored.task,
        minutes: Math.round(q.left),
        reason: q.scored.overdue
          ? "Already overdue and there is no time left today"
          : dueToday
            ? "Due today but there is not enough time left"
            : "Did not fit today — planned for a later day",
      };
    });

  const dueTodayOverflow = overflow.filter(
    (o) => o.task.dueAt && Date.parse(o.task.dueAt) <= dayEnd,
  );
  if (dueTodayOverflow.length) {
    const total = dueTodayOverflow.reduce((s, o) => s + o.minutes, 0);
    warnings.push(
      `${fmt(total)} of work is due today but has nowhere to go. Something needs to move, shrink, or be dropped.`,
    );
  }

  const totalWindow = windows.reduce((s, w) => s + (w.end - w.start) / MIN, 0);

  blocks.sort((a, b) => a.start - b.start);

  return {
    date: new Date(dayStart).toISOString().slice(0, 10),
    blocks,
    scheduledMinutes: Math.round(scheduledMinutes),
    freeMinutes: Math.round(Math.max(0, totalWindow - scheduledMinutes)),
    overflow,
    warnings,
  };
}

function fmt(m: number): string {
  if (m < 60) return `${Math.round(m)} minutes`;
  const h = Math.round((m / 60) * 10) / 10;
  return `${h} hour${h === 1 ? "" : "s"}`;
}
