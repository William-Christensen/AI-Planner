"use client";

import { useSyncExternalStore } from "react";
import type {
  ActiveSession, Assignment, BusyBlock, DoneSession, Profile,
} from "./model";

/** Everything is kept in this browser's localStorage. Close the tab, come back
 *  next week, it is all still here. Nothing is ever sent anywhere. */

const KEY = "planner.v2";

export interface State {
  profile: Profile | null;
  unlocked: boolean;          // session-only, never persisted
  assignments: Assignment[];
  busy: BusyBlock[];
  active: ActiveSession | null;
  history: DoneSession[];
  ready: boolean;
}

const EMPTY: State = {
  profile: null, unlocked: false, assignments: [], busy: [],
  active: null, history: [], ready: false,
};

let state: State = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function emit() { for (const l of listeners) l(); }

function persist() {
  try {
    // `unlocked` and `ready` are runtime-only: being logged in must not survive
    // a reload, or the passcode would be pointless.
    const { unlocked, ready, ...rest } = state;
    void unlocked; void ready;
    localStorage.setItem(KEY, JSON.stringify(rest));
  } catch { /* private mode or full disk */ }
}

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<State>) : {};
    state = {
      profile: saved.profile ?? null,
      unlocked: false,
      assignments: saved.assignments ?? [],
      busy: saved.busy ?? [],
      active: saved.active ?? null,
      history: saved.history ?? [],
      ready: true,
    };
  } catch {
    state = { ...EMPTY, ready: true };
  }
  emit();
}

function subscribe(l: () => void) {
  listeners.add(l);
  ensureLoaded();
  return () => { listeners.delete(l); };
}

const getSnapshot = () => state;
const getServerSnapshot = () => EMPTY;

function set(next: Partial<State>) {
  state = { ...state, ...next };
  persist();
  emit();
}

export function uid(): string {
  return globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
}

/* ---------------------------------------------------------------- login --- */

export function createProfile(name: string, passcode: string) {
  set({ profile: { name: name.trim(), passcode }, unlocked: true });
}

export function tryUnlock(passcode: string): boolean {
  if (state.profile && state.profile.passcode === passcode) {
    set({ unlocked: true });
    return true;
  }
  return false;
}

export function lock() { set({ unlocked: false }); }

/** Wipes everything, including the passcode. */
export function resetEverything() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  state = { ...EMPTY, ready: true };
  emit();
}

/* ---------------------------------------------------------- assignments --- */

export function addAssignment(input: {
  title: string; estimateMinutes: number; dueAt: string; note?: string;
}) {
  const a: Assignment = {
    id: uid(),
    title: input.title.trim(),
    estimateMinutes: input.estimateMinutes,
    dueAt: input.dueAt,
    percentDone: 0,
    minutesSpent: 0,
    createdAt: new Date().toISOString(),
    completedAt: null,
    note: input.note?.trim() || undefined,
  };
  set({ assignments: [...state.assignments, a] });
  return a;
}

export function updateAssignment(id: string, patch: Partial<Assignment>) {
  set({
    assignments: state.assignments.map((a) => {
      if (a.id !== id) return a;
      const next = { ...a, ...patch };
      if (next.percentDone >= 100 && !next.completedAt) {
        next.percentDone = 100;
        next.completedAt = new Date().toISOString();
      }
      if (next.percentDone < 100) next.completedAt = null;
      return next;
    }),
  });
}

export function deleteAssignment(id: string) {
  set({
    assignments: state.assignments.filter((a) => a.id !== id),
    active: state.active?.assignmentId === id ? null : state.active,
  });
}

/* ------------------------------------------------------------ busy time --- */

export function addBusy(block: Omit<BusyBlock, "id">) {
  set({ busy: [...state.busy, { ...block, id: uid() }] });
}

export function deleteBusy(id: string) {
  set({ busy: state.busy.filter((b) => b.id !== id) });
}

/* ------------------------------------------------------------- sessions --- */

export function startSession(assignmentId: string, plannedMinutes: number) {
  set({
    active: {
      assignmentId,
      plannedMinutes,
      startedAt: new Date().toISOString(),
    },
  });
}

export function cancelSession() { set({ active: null }); }

/** Finish the session you started and record how far along you now are. */
export function finishSession(percentAfter: number, minutesOverride?: number) {
  const active = state.active;
  if (!active) return;
  const a = state.assignments.find((x) => x.id === active.assignmentId);
  const endedAt = new Date();
  const minutes = minutesOverride ?? Math.max(
    1,
    Math.round((endedAt.getTime() - Date.parse(active.startedAt)) / 60_000),
  );

  const done: DoneSession = {
    id: uid(),
    assignmentId: active.assignmentId,
    startedAt: active.startedAt,
    endedAt: endedAt.toISOString(),
    minutes,
    percentBefore: a?.percentDone ?? 0,
    percentAfter,
  };

  const pct = Math.max(0, Math.min(100, Math.round(percentAfter)));
  set({
    active: null,
    history: [...state.history, done],
    assignments: state.assignments.map((x) =>
      x.id === active.assignmentId
        ? {
            ...x,
            percentDone: pct,
            minutesSpent: x.minutesSpent + minutes,
            completedAt: pct >= 100 ? endedAt.toISOString() : null,
          }
        : x),
  });
}

/* ------------------------------------------------------------------ hook -- */

export function useStore(): State {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
