"use client";

import { useSyncExternalStore } from "react";
import type {
  AvailabilityRule, CalendarEvent, Course, Preferences, Task,
} from "./core/types";
import { DEFAULT_PREFERENCES } from "./core/types";
import {
  sampleAvailability, sampleCourses, sampleEvents, sampleTasks,
} from "./sample";

/** Local-mode store.
 *
 * A real adapter, not a mock: the priority engine and scheduler run against
 * exactly this data in exactly the same way they will run against Supabase
 * rows. What it does not do is persist beyond this browser or authenticate
 * anyone — which is why the UI says so, loudly, at all times.
 *
 * Kept outside React and read through useSyncExternalStore so the localStorage
 * load happens on subscribe rather than in an effect, which would cascade an
 * extra render on every mount.
 */

const KEY = "planner.local.v1";

export interface StoreState {
  tasks: Task[];
  courses: Course[];
  events: CalendarEvent[];
  availability: AvailabilityRule[];
  prefs: Preferences;
  ready: boolean;
}

function seed(ready: boolean): StoreState {
  return {
    tasks: sampleTasks,
    courses: sampleCourses,
    events: sampleEvents,
    availability: sampleAvailability,
    prefs: DEFAULT_PREFERENCES,
    ready,
  };
}

/* The server has no storage to read, so it renders the not-ready shell. This
   snapshot must be referentially stable or React will loop. */
const SERVER_SNAPSHOT: StoreState = seed(false);

let state: StoreState = SERVER_SNAPSHOT;
let loaded = false;
const listeners = new Set<() => void>();

function emit() { for (const l of listeners) l(); }

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { /* quota, private mode, or storage disabled */ }
}

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<StoreState>;
      state = {
        tasks: saved.tasks ?? [],
        courses: saved.courses ?? sampleCourses,
        events: saved.events ?? [],
        availability: saved.availability ?? [],
        prefs: { ...DEFAULT_PREFERENCES, ...(saved.prefs ?? {}) },
        ready: true,
      };
    } else {
      state = seed(true);
    }
  } catch {
    state = seed(true);
  }
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  ensureLoaded();
  return () => { listeners.delete(listener); };
}

function getSnapshot(): StoreState { return state; }
function getServerSnapshot(): StoreState { return SERVER_SNAPSHOT; }

function commit(next: Omit<StoreState, "ready">) {
  state = { ...next, ready: true };
  persist();
  emit();
}

function uid(): string {
  return globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
}

/* ------------------------------------------------------------- mutations -- */

export function addTask(t: Partial<Task> & { title: string }) {
  const now = new Date().toISOString();
  const task: Task = {
    id: uid(), description: null, courseId: null, dueAt: null, status: "todo",
    estimatedMinutes: null, aiEstimatedMinutes: null, actualMinutes: null,
    difficulty: 3, importance: 3, userPriority: null,
    blockedByTaskId: null, requiresPrep: false, isExamPrep: false,
    source: "user", sourceRef: null, dueConfidence: "verified", userEdited: true,
    createdAt: now, updatedAt: now, completedAt: null,
    ...t,
  };
  commit({ ...state, tasks: [...state.tasks, task] });
}

export function updateTask(id: string, patch: Partial<Task>) {
  commit({
    ...state,
    tasks: state.tasks.map((t) =>
      t.id === id
        ? { ...t, ...patch, userEdited: true, updatedAt: new Date().toISOString() }
        : t),
  });
}

export function deleteTask(id: string) {
  commit({ ...state, tasks: state.tasks.filter((t) => t.id !== id) });
}

export function completeTask(id: string, actualMinutes?: number) {
  const now = new Date().toISOString();
  commit({
    ...state,
    tasks: state.tasks.map((t) =>
      t.id === id
        ? {
            ...t,
            status: t.status === "done" ? "todo" : "done",
            completedAt: t.status === "done" ? null : now,
            actualMinutes: actualMinutes ?? t.actualMinutes,
            updatedAt: now,
          }
        : t),
  });
}

export function setPrefs(patch: Partial<Preferences>) {
  commit({ ...state, prefs: { ...state.prefs, ...patch } });
}

export function reseed() { commit(seed(true)); }

export function clearAll() {
  commit({
    tasks: [], courses: sampleCourses, events: [], availability: [],
    prefs: DEFAULT_PREFERENCES,
  });
}

/* ------------------------------------------------------------------ hook -- */

export interface StoreApi extends StoreState {
  addTask: typeof addTask;
  updateTask: typeof updateTask;
  deleteTask: typeof deleteTask;
  completeTask: typeof completeTask;
  setPrefs: typeof setPrefs;
  reseed: typeof reseed;
  clearAll: typeof clearAll;
}

export function useStore(): StoreApi {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return {
    ...snap,
    addTask, updateTask, deleteTask, completeTask, setPrefs, reseed, clearAll,
  };
}

/** Kept so the layout has one obvious place to swap in a Supabase-backed
 *  provider later. Deliberately does no work today. */
export function StoreProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
