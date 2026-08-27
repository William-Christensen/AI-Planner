/** Domain types for the planning core.
 *
 * Nothing in `lib/core` may import a framework, a client, or an env var. These
 * types describe data after normalization, whatever produced it.
 */

export type TaskSource =
  | "user" | "canvas" | "gmail" | "slack" | "calendar" | "image" | "ai";

/** Whether a fact is known or guessed. The UI must never blur these. */
export type Confidence = "verified" | "estimated" | "unverified";

export type TaskStatus = "todo" | "in_progress" | "done" | "dismissed";

export interface Course {
  id: string;
  name: string;
  color: string;
  /** 1 = elective I coast in, 5 = the one that decides my GPA. */
  importance: number;
  typicalDurationMinutes?: number | null;
  typicalDifficulty?: number | null;
}

export interface Task {
  id: string;
  title: string;
  description?: string | null;
  courseId?: string | null;
  dueAt?: string | null;            // ISO
  status: TaskStatus;

  estimatedMinutes?: number | null;
  aiEstimatedMinutes?: number | null;
  actualMinutes?: number | null;
  difficulty?: number | null;        // 1..5
  importance?: number | null;        // 1..5
  userPriority?: number | null;      // 1..5

  blockedByTaskId?: string | null;
  requiresPrep: boolean;
  isExamPrep: boolean;

  source: TaskSource;
  sourceRef?: string | null;
  dueConfidence: Confidence;
  userEdited: boolean;

  createdAt: string;
  updatedAt: string;
  completedAt?: string | null;
}

export interface CalendarEvent {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  busy: boolean;
  source: TaskSource;
  locationText?: string | null;
}

export type AvailabilityKind = "available" | "unavailable" | "study_only" | "flexible";

export interface AvailabilityRule {
  id: string;
  weekday: number;          // 0 = Sunday
  startsAt: string;         // "18:30"
  endsAt: string;           // "22:00"
  kind: AvailabilityKind;
}

export interface Preferences {
  dailyFocusHours: number;
  studyWindowStart: string;      // "08:00"
  studyWindowEnd: string;        // "22:00"
  scheduleMornings: boolean;
  scheduleEvenings: boolean;
  maxSessionMinutes: number;
  breakMinutes: number;
  timezone: string;
}

export const DEFAULT_PREFERENCES: Preferences = {
  dailyFocusHours: 4,
  studyWindowStart: "08:00",
  studyWindowEnd: "22:00",
  scheduleMornings: true,
  scheduleEvenings: true,
  maxSessionMinutes: 50,
  breakMinutes: 10,
  timezone: "America/Chicago",
};

/** A contiguous stretch of time the user could actually work in. */
export interface FreeWindow {
  start: number;   // epoch ms
  end: number;
  /** Minutes lost getting somewhere study-capable before this window is usable. */
  travelMinutes?: number;
}

/** One reason a task scored the way it did, in words the user can read. */
export interface PriorityReason {
  code:
    | "overdue" | "pressure" | "urgency" | "importance"
    | "difficulty" | "blocking" | "exam" | "prep" | "user";
  text: string;
  weight: number;
}

export interface ScoredTask {
  task: Task;
  score: number;
  /** Minutes of work left, after difficulty and history adjustment. */
  minutes: number;
  /** Usable study minutes between now and the deadline. */
  usableMinutes: number | null;
  /** minutes / usableMinutes. Above 1 means it cannot be finished in time. */
  pressure: number;
  /** Latest moment work must begin to still finish by the deadline. */
  startBy: number | null;
  overdue: boolean;
  band: "critical" | "high" | "medium" | "low";
  reasons: PriorityReason[];
}

export type BlockKind = "task" | "event" | "break" | "travel";

export interface ScheduleBlock {
  kind: BlockKind;
  start: number;
  end: number;
  label: string;
  taskId?: string;
  courseId?: string | null;
}

export interface DayPlan {
  date: string;
  blocks: ScheduleBlock[];
  /** Scheduled study minutes. */
  scheduledMinutes: number;
  /** Study minutes available but unfilled. */
  freeMinutes: number;
  /** Tasks that could not fit before their deadline. */
  overflow: { task: Task; minutes: number; reason: string }[];
  warnings: string[];
}
