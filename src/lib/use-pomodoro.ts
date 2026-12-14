import { useCallback, useEffect, useState } from "react";
import type { PublicPomodoroState, PomodoroMode } from "@/lib/pomodoro-store";

const KEY = "pomodoro_iot_v1";

type Stored = {
  status: "idle" | "running" | "paused" | "finished";
  mode: PomodoroMode;
  focusDuration: number;
  breakDuration: number;
  storedRemaining: number;
  startedAt: number | null;
  focusModeDoNotDisturb: boolean;
  sessions: { id: string; mode: PomodoroMode; durationSeconds: number; completedAt: number }[];
};

const DEFAULT_FOCUS = 25 * 60;
const DEFAULT_BREAK = 5 * 60;

function initial(): Stored {
  return {
    status: "idle",
    mode: "focus",
    focusDuration: DEFAULT_FOCUS,
    breakDuration: DEFAULT_BREAK,
    storedRemaining: DEFAULT_FOCUS,
    startedAt: null,
    focusModeDoNotDisturb: false,
    sessions: [],
  };
}

function load(): Stored {
  if (typeof window === "undefined") return initial();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return initial();
    const p = JSON.parse(raw) as Partial<Stored>;
    return { ...initial(), ...p, sessions: Array.isArray(p.sessions) ? p.sessions : [] };
  } catch {
    return initial();
  }
}

function save(s: Stored) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(s));
}

function computeRemaining(s: Stored): number {
  if (s.status !== "running" || s.startedAt === null) return s.storedRemaining;
  const elapsed = Math.floor((Date.now() - s.startedAt) / 1000);
  return Math.max(0, s.storedRemaining - elapsed);
}

function reconcile(s: Stored): Stored {
  if (s.status === "running") {
    const remaining = computeRemaining(s);
    if (remaining <= 0) {
      const duration = s.mode === "focus" ? s.focusDuration : s.breakDuration;
      return {
        ...s,
        status: "finished",
        startedAt: null,
        storedRemaining: 0,
        sessions: [
          { id: String(Date.now()), mode: s.mode, durationSeconds: duration, completedAt: Date.now() },
          ...s.sessions,
        ].slice(0, 50),
      };
    }
  }
  return s;
}

function toPublic(s: Stored): PublicPomodoroState {
  const r = reconcile(s);
  return {
    status: r.status,
    mode: r.mode,
    focusDuration: r.focusDuration,
    breakDuration: r.breakDuration,
    remainingSeconds: computeRemaining(r),
    focusModeDoNotDisturb: r.focusModeDoNotDisturb,
    deviceOnline: false,
    deviceLastSeen: null,
    sessions: r.sessions,
    serverTime: Date.now(),
  };
}

export function usePomodoro() {
  const [stored, setStored] = useState<Stored>(() => load());
  const [localRemaining, setLocalRemaining] = useState<number>(() => computeRemaining(load()));

  // reconcile on mount and tick
  useEffect(() => {
    const tick = () => {
      setStored((prev) => {
        const next = reconcile(prev);
        if (next !== prev) save(next);
        setLocalRemaining(computeRemaining(next));
        return next;
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // sync from other tabs
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) {
        const next = load();
        setStored(next);
        setLocalRemaining(computeRemaining(next));
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const update = useCallback((fn: (s: Stored) => Stored) => {
    setStored((prev) => {
      const next = reconcile(fn(reconcile(prev)));
      save(next);
      setLocalRemaining(computeRemaining(next));
      return next;
    });
  }, []);

  const start = useCallback(() => update((s) => {
    if (s.status === "running") return s;
    const remaining = s.status === "finished" || s.storedRemaining <= 0
      ? (s.mode === "focus" ? s.focusDuration : s.breakDuration)
      : s.storedRemaining;
    return { ...s, status: "running", startedAt: Date.now(), storedRemaining: remaining };
  }), [update]);

  const pause = useCallback(() => update((s) => {
    if (s.status !== "running") return s;
    return { ...s, status: "paused", storedRemaining: computeRemaining(s), startedAt: null };
  }), [update]);

  const stop = useCallback(() => update((s) => ({
    ...s, status: "idle", startedAt: null,
    storedRemaining: s.mode === "focus" ? s.focusDuration : s.breakDuration,
  })), [update]);

  const reset = useCallback(() => update((s) => ({
    ...s, status: "idle", startedAt: null, mode: "focus", storedRemaining: s.focusDuration,
  })), [update]);

  const switchMode = useCallback((mode: PomodoroMode) => update((s) => ({
    ...s, mode, status: "idle", startedAt: null,
    storedRemaining: mode === "focus" ? s.focusDuration : s.breakDuration,
  })), [update]);

  const setDuration = useCallback((mode: PomodoroMode, minutes: number) => update((s) => {
    const seconds = Math.max(1, Math.round(minutes)) * 60;
    const next = { ...s };
    if (mode === "focus") next.focusDuration = seconds; else next.breakDuration = seconds;
    if (next.status !== "running" && next.mode === mode) next.storedRemaining = seconds;
    return next;
  }), [update]);

  const setFocusMode = useCallback((enabled: boolean) => update((s) => ({ ...s, focusModeDoNotDisturb: enabled })), [update]);

  const state = toPublic(stored);
  // keep remainingSeconds live
  state.remainingSeconds = localRemaining;

  return {
    state,
    isLoading: false,
    remainingSeconds: localRemaining,
    start,
    pause,
    stop,
    reset,
    switchMode,
    setDuration,
    setFocusMode,
  };
}
