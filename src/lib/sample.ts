import type { AvailabilityRule, CalendarEvent, Course, Task } from "./core/types";

/** Seed data for local mode, so the planner has something real to reason about
 *  before any integration is connected. Dates are relative to now, so the
 *  dashboard is never showing a stale week. */
function iso(offsetHours: number): string {
  return new Date(Date.now() + offsetHours * 3_600_000).toISOString();
}
function todayAt(hour: number, minute = 0): string {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}
function id(n: string) { return `sample-${n}`; }

export const sampleCourses: Course[] = [
  { id: id("calc"), name: "Calculus I", color: "#0e6b63", importance: 5,
    typicalDurationMinutes: 75, typicalDifficulty: 4 },
  { id: id("bio"), name: "Biology 110", color: "#7c5cbf", importance: 4,
    typicalDurationMinutes: 60, typicalDifficulty: 3 },
  { id: id("hist"), name: "US History", color: "#b26a0b", importance: 3,
    typicalDurationMinutes: 90, typicalDifficulty: 2 },
  { id: id("work"), name: "Work", color: "#5a6764", importance: 3,
    typicalDurationMinutes: 30, typicalDifficulty: 2 },
];

const base = {
  status: "todo" as const,
  actualMinutes: null, userPriority: null, blockedByTaskId: null,
  requiresPrep: false, isExamPrep: false, sourceRef: null,
  userEdited: false, completedAt: null,
  createdAt: iso(-72), updatedAt: iso(-72),
  description: null, aiEstimatedMinutes: null,
};

export const sampleTasks: Task[] = [
  {
    ...base, id: id("t1"), title: "Calculus problem set 7",
    courseId: id("calc"), dueAt: iso(14),
    estimatedMinutes: 90, difficulty: 4, importance: 5,
    source: "canvas", dueConfidence: "verified",
    description: "Sections 4.1–4.3, twenty problems.",
  },
  {
    ...base, id: id("t2"), title: "Biology exam — cell respiration",
    courseId: id("bio"), dueAt: iso(30),
    estimatedMinutes: 150, difficulty: 4, importance: 5,
    isExamPrep: true, source: "canvas", dueConfidence: "verified",
    // The exam cannot be revised for until the chapter has been read.
    blockedByTaskId: id("t3"),
  },
  {
    ...base, id: id("t3"), title: "Read chapter 12 before the exam",
    courseId: id("bio"), dueAt: iso(26),
    estimatedMinutes: 45, difficulty: 2, importance: 3,
    source: "user", dueConfidence: "verified",
  },
  {
    ...base, id: id("t4"), title: "History essay draft — the Dust Bowl",
    courseId: id("hist"), dueAt: iso(80),
    estimatedMinutes: 180, difficulty: 3, importance: 4,
    source: "canvas", dueConfidence: "verified",
  },
  {
    ...base, id: id("t5"), title: "Reply to Professor Han about the lab slot",
    courseId: id("bio"), dueAt: iso(6),
    estimatedMinutes: 10, difficulty: 1, importance: 3,
    source: "gmail", dueConfidence: "estimated",
    description: "Deadline inferred from the message — not confirmed.",
  },
  {
    ...base, id: id("t6"), title: "Submit availability for next week",
    courseId: id("work"), dueAt: iso(-20),
    estimatedMinutes: 15, difficulty: 1, importance: 3,
    source: "slack", dueConfidence: "verified",
  },
  {
    ...base, id: id("t7"), title: "Worksheet from the photo — problems 1–20",
    courseId: id("calc"), dueAt: iso(54),
    estimatedMinutes: 60, difficulty: 4, importance: 3,
    source: "image", dueConfidence: "unverified",
    description: "Read from an uploaded photo. Due date could not be verified.",
  },
];

export const sampleEvents: CalendarEvent[] = [
  { id: id("e1"), title: "Calculus lecture", startsAt: todayAt(9), endsAt: todayAt(10, 15),
    busy: true, source: "calendar", locationText: "Hale 204" },
  { id: id("e2"), title: "Shift at the library", startsAt: todayAt(13), endsAt: todayAt(17),
    busy: true, source: "calendar" },
  { id: id("e3"), title: "Dinner", startsAt: todayAt(18), endsAt: todayAt(19),
    busy: true, source: "user" },
];

export const sampleAvailability: AvailabilityRule[] = [];
