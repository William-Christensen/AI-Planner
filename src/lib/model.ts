/** The whole data model. No network, no keys — everything lives in the browser. */

export interface Assignment {
  id: string;
  title: string;
  /** Total minutes you think the whole thing takes. */
  estimateMinutes: number;
  /** ISO datetime the work is due. */
  dueAt: string;
  /** 0–100. How much of it is finished. */
  percentDone: number;
  /** Minutes actually spent, summed from work sessions. */
  minutesSpent: number;
  createdAt: string;
  completedAt: string | null;
  note?: string;
}

/** A stretch of a weekday you cannot work. */
export interface BusyBlock {
  id: string;
  /** 0 = Sunday. */
  weekday: number;
  start: string;   // "09:00"
  end: string;     // "15:30"
  label: string;
}

/** A session you started. Saved the moment it begins, so closing the tab and
 *  coming back later still knows what you were doing. */
export interface ActiveSession {
  assignmentId: string;
  startedAt: string;
  plannedMinutes: number;
}

export interface DoneSession {
  id: string;
  assignmentId: string;
  startedAt: string;
  endedAt: string;
  minutes: number;
  percentBefore: number;
  percentAfter: number;
}

export interface Profile {
  name: string;
  /** Not security — a lock on the front of a notebook. Stored locally only. */
  passcode: string;
}

export const WEEKDAYS = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
] as const;

export const MIN = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

/* --------------------------------------------------------------- helpers -- */

export function minutesLeft(a: Assignment): number {
  const remaining = a.estimateMinutes * (1 - a.percentDone / 100);
  return Math.max(0, Math.round(remaining));
}

export function isDone(a: Assignment): boolean {
  return a.percentDone >= 100;
}

export function hoursUntilDue(a: Assignment, now = Date.now()): number {
  return (Date.parse(a.dueAt) - now) / HOUR;
}

export function isOverdue(a: Assignment, now = Date.now()): boolean {
  return !isDone(a) && hoursUntilDue(a, now) < 0;
}

/**
 * 0 = loads of time, 1 = due right now or past due.
 *
 * Deliberately not a straight countdown: a week away with six hours of work
 * left is more urgent than a week away with ten minutes left, and the colour
 * should say so.
 */
export function urgency(a: Assignment, now = Date.now()): number {
  if (isDone(a)) return 0;
  const hours = hoursUntilDue(a, now);
  if (hours <= 0) return 1;

  // How much of the remaining time the remaining work would eat, assuming a
  // realistic few hours of usable time per day.
  const usableHours = Math.max(0.5, (hours / 24) * 4);
  const pressure = Math.min(1, minutesLeft(a) / 60 / usableHours);

  // Plain closeness to the deadline, saturating at about a week out.
  const closeness = Math.max(0, Math.min(1, 1 - hours / (7 * 24)));

  return Math.max(closeness, pressure * 0.9);
}

/** Green when there is time, amber in the middle, red when there is not. */
export function colorFor(a: Assignment, now = Date.now()): string {
  if (isDone(a)) return "hsl(150 30% 45%)";
  const u = urgency(a, now);
  const hue = 140 - 140 * u;          // 140 green -> 0 red
  const sat = 45 + 30 * u;
  const light = 45 - 4 * u;
  return `hsl(${Math.round(hue)} ${Math.round(sat)}% ${Math.round(light)}%)`;
}

export function urgencyLabel(a: Assignment, now = Date.now()): string {
  if (isDone(a)) return "Done";
  if (isOverdue(a, now)) return "Overdue";
  const u = urgency(a, now);
  if (u > 0.75) return "Do this now";
  if (u > 0.45) return "Soon";
  return "Plenty of time";
}

/** Sort so the thing you should worry about is first. */
export function byUrgency(list: Assignment[], now = Date.now()): Assignment[] {
  return [...list].sort((a, b) => {
    if (isDone(a) !== isDone(b)) return isDone(a) ? 1 : -1;
    return urgency(b, now) - urgency(a, now);
  });
}

/* ------------------------------------------------------------ busy times -- */

export function parseClock(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesIntoDay(ts: number): number {
  const d = new Date(ts);
  return d.getHours() * 60 + d.getMinutes();
}

/** Is `ts` inside a block you said you cannot work? */
export function busyAt(blocks: BusyBlock[], ts = Date.now()): BusyBlock | null {
  const weekday = new Date(ts).getDay();
  const mins = minutesIntoDay(ts);
  return blocks.find(
    (b) => b.weekday === weekday && mins >= parseClock(b.start) && mins < parseClock(b.end),
  ) ?? null;
}

/**
 * Minutes free between now and a moment, after removing busy blocks and the
 * hours you are presumably asleep.
 */
export function freeMinutesUntil(
  blocks: BusyBlock[],
  until: number,
  now = Date.now(),
  wakeHour = 8,
  sleepHour = 23,
): number {
  if (until <= now) return 0;
  let free = 0;
  const step = 15;
  for (let t = now; t < until; t += step * MIN) {
    const hour = new Date(t).getHours();
    if (hour < wakeHour || hour >= sleepHour) continue;
    if (busyAt(blocks, t)) continue;
    free += step;
  }
  return free;
}

/** Enough time left to finish, at your own stated estimate? */
export function canStillFinish(
  a: Assignment,
  blocks: BusyBlock[],
  now = Date.now(),
): { ok: boolean; freeMinutes: number; neededMinutes: number } {
  const needed = minutesLeft(a);
  const free = freeMinutesUntil(blocks, Date.parse(a.dueAt), now);
  return { ok: free >= needed, freeMinutes: free, neededMinutes: needed };
}

/* ------------------------------------------------------------- sessions --- */

/** What to suggest working on, and for how long. */
export function suggestSession(
  list: Assignment[],
  blocks: BusyBlock[],
  now = Date.now(),
): { assignment: Assignment; minutes: number; busy: BusyBlock | null } | null {
  const open = byUrgency(list.filter((a) => !isDone(a)), now);
  if (!open.length) return null;
  const assignment = open[0];
  const left = minutesLeft(assignment);
  // A sensible chunk: never longer than what is left, never a marathon.
  const minutes = Math.max(10, Math.min(30, left));
  return { assignment, minutes, busy: busyAt(blocks, now) };
}

export function elapsedMinutes(session: ActiveSession, now = Date.now()): number {
  return Math.max(0, Math.round((now - Date.parse(session.startedAt)) / MIN));
}

/* ------------------------------------------------------------ formatting -- */

export function fmtMinutes(m: number): string {
  if (m <= 0) return "0 min";
  if (m < 60) return `${Math.round(m)} min`;
  const h = Math.floor(m / 60);
  const rest = Math.round(m % 60);
  return rest ? `${h} hr ${rest} min` : `${h} hr`;
}

export function fmtDue(iso: string, now = Date.now()): string {
  const ts = Date.parse(iso);
  const diff = ts - now;
  const time = new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (diff < 0) {
    const late = -diff;
    if (late < HOUR) return `${Math.round(late / MIN)} min ago`;
    if (late < DAY) return `${Math.round(late / HOUR)} hr ago`;
    return `${Math.round(late / DAY)} days ago`;
  }
  const sameDay = new Date(ts).toDateString() === new Date(now).toDateString();
  if (sameDay) return `today ${time}`;
  if (diff < 2 * DAY) return `tomorrow ${time}`;
  if (diff < 7 * DAY) {
    return `${new Date(ts).toLocaleDateString([], { weekday: "long" })} ${time}`;
  }
  return new Date(ts).toLocaleDateString([], { month: "short", day: "numeric" });
}
