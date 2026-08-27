import type {
  AvailabilityRule, CalendarEvent, FreeWindow, Preferences,
} from "./types";

export const MIN = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

/** "18:30" -> minutes past midnight. */
export function parseClock(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function atMinutes(dayStart: number, minutes: number): number {
  return dayStart + minutes * MIN;
}

/** Merge overlapping or touching intervals. Input need not be sorted. */
export function mergeIntervals(
  list: { start: number; end: number }[],
): { start: number; end: number }[] {
  const sorted = [...list]
    .filter((i) => i.end > i.start)
    .sort((a, b) => a.start - b.start);
  const out: { start: number; end: number }[] = [];
  for (const cur of sorted) {
    const last = out[out.length - 1];
    if (last && cur.start <= last.end) last.end = Math.max(last.end, cur.end);
    else out.push({ ...cur });
  }
  return out;
}

/** Remove `busy` from `base`, returning what is left. */
export function subtract(
  base: { start: number; end: number }[],
  busy: { start: number; end: number }[],
): { start: number; end: number }[] {
  const blocks = mergeIntervals(busy);
  let out = mergeIntervals(base);
  for (const b of blocks) {
    const next: { start: number; end: number }[] = [];
    for (const w of out) {
      if (b.end <= w.start || b.start >= w.end) { next.push(w); continue; }
      if (b.start > w.start) next.push({ start: w.start, end: b.start });
      if (b.end < w.end) next.push({ start: b.end, end: w.end });
    }
    out = next;
  }
  return out.filter((w) => w.end > w.start);
}

/**
 * The stretches of a single day the user could plausibly study in.
 *
 * Order matters: the study window is the outer bound, weekly rules carve it up,
 * then real calendar events win over everything because they are facts.
 */
export function dayWindows(
  dayStart: number,
  rules: AvailabilityRule[],
  events: CalendarEvent[],
  prefs: Preferences,
): FreeWindow[] {
  const weekday = new Date(dayStart).getDay();

  let windowStart = parseClock(prefs.studyWindowStart);
  let windowEnd = parseClock(prefs.studyWindowEnd);
  if (!prefs.scheduleMornings) windowStart = Math.max(windowStart, 12 * 60);
  if (!prefs.scheduleEvenings) windowEnd = Math.min(windowEnd, 18 * 60);
  if (windowEnd <= windowStart) return [];

  let base = [{ start: atMinutes(dayStart, windowStart), end: atMinutes(dayStart, windowEnd) }];

  const todays = rules.filter((r) => r.weekday === weekday);

  // An explicit "available" rule means: study only inside these, on this day.
  const positives = todays.filter((r) => r.kind === "available" || r.kind === "study_only");
  if (positives.length) {
    const allowed = positives.map((r) => ({
      start: atMinutes(dayStart, parseClock(r.startsAt)),
      end: atMinutes(dayStart, parseClock(r.endsAt)),
    }));
    base = mergeIntervals(
      allowed.flatMap((a) =>
        base.map((b) => ({ start: Math.max(a.start, b.start), end: Math.min(a.end, b.end) })),
      ),
    ).filter((w) => w.end > w.start);
  }

  const blocked = [
    ...todays
      .filter((r) => r.kind === "unavailable")
      .map((r) => ({
        start: atMinutes(dayStart, parseClock(r.startsAt)),
        end: atMinutes(dayStart, parseClock(r.endsAt)),
      })),
    ...events
      .filter((e) => e.busy)
      .map((e) => ({ start: Date.parse(e.startsAt), end: Date.parse(e.endsAt) }))
      .filter((e) => e.end > dayStart && e.start < dayStart + DAY),
  ];

  return subtract(base, blocked).map((w) => ({ start: w.start, end: w.end }));
}

/**
 * Free windows across a span, clipped to start at `from`.
 * Capped per day by the user's stated realistic focus hours — having eight free
 * hours on the calendar does not mean eight hours of studying will happen.
 */
export function freeWindows(
  from: number,
  until: number,
  rules: AvailabilityRule[],
  events: CalendarEvent[],
  prefs: Preferences,
): FreeWindow[] {
  if (until <= from) return [];
  const out: FreeWindow[] = [];
  const cap = Math.round(prefs.dailyFocusHours * 60);

  for (let day = startOfDay(from); day <= until; day += DAY) {
    let budget = cap;
    for (const w of dayWindows(day, rules, events, prefs)) {
      if (budget <= 0) break;
      const start = Math.max(w.start, from);
      const end = Math.min(w.end, until);
      if (end <= start) continue;
      const minutes = Math.min((end - start) / MIN, budget);
      budget -= minutes;
      out.push({ start, end: start + minutes * MIN });
    }
  }
  return out;
}

export function totalMinutes(windows: { start: number; end: number }[]): number {
  return windows.reduce((sum, w) => sum + (w.end - w.start) / MIN, 0);
}

/** Usable study minutes between now and a deadline. */
export function usableMinutesBefore(
  now: number,
  deadline: number,
  rules: AvailabilityRule[],
  events: CalendarEvent[],
  prefs: Preferences,
): number {
  if (deadline <= now) return 0;
  return totalMinutes(freeWindows(now, deadline, rules, events, prefs));
}
