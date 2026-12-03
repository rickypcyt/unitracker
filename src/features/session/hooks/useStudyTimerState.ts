import { pauseEntrySchema, type PauseEntry } from "@/schemas/timer";
import { useAppStore } from "@/store/appStore";
import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";

export const STORAGE_KEYS = {
  STUDY_TIMER_STATE: "studyTimerState",
  ACTIVE_SESSION_ID: "activeSessionId",
  STUDY_TIMER_STARTED_AT: "studyTimerStartedAt"
};

/** Session id handed from another page (e.g. the focus widget) for StudyTimer to resume on mount */
export const PENDING_RESUME_SESSION_KEY = "pendingResumeSessionId";

const safeNumber =(value: unknown, defaultValue = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : defaultValue;

const parsePauseHistory = (raw: unknown): PauseEntry[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(entry => {
      const parsed = pauseEntrySchema.safeParse(entry);
      return parsed.success ? parsed.data : null;
    })
    .filter((entry): entry is PauseEntry => entry !== null);
};

const parseStoredState = (savedState: string | null, defaultState: any) => {
  // If there's no active session, always return the default state
  const hasActiveSession = typeof window !== 'undefined' && 
    (localStorage.getItem('activeSessionId') || 
     localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION_ID));
     
  if (!savedState || !hasActiveSession) return defaultState;
  
  try {
    const parsed = JSON.parse(savedState);
    // Only use saved state if there's an active session
    if (hasActiveSession) {
      return {
        ...defaultState,
        time: safeNumber(Number(parsed.time)),
        isRunning: typeof parsed.isRunning === "boolean" ? parsed.isRunning : false,
        lastStart: parsed.lastStart ? safeNumber(Number(parsed.lastStart)) : null,
        timeAtStart: safeNumber(Number(parsed.timeAtStart)),
        sessionStatus: ["inactive", "active", "paused"].includes(
          parsed.sessionStatus
        )
          ? parsed.sessionStatus
          : "inactive",
        sessionTitle:
          typeof parsed.sessionTitle === "string" ? parsed.sessionTitle : "",
        sessionDescription:
          typeof parsed.sessionDescription === "string"
            ? parsed.sessionDescription
            : "",
        lastPausedAt: parsed.lastPausedAt ? safeNumber(Number(parsed.lastPausedAt)) : null,
        pauseHistory: parsePauseHistory(parsed.pauseHistory),
      };
    }
    return defaultState;
  } catch {
    return defaultState;
  }
};

const saveToLocalStorage = (key: string, value: any) => {
  try {
    localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  } catch {}
};

export type StudyState = {
  time: number;
  isRunning: boolean;
  lastStart: number | null;
  timeAtStart: number;
  sessionStatus: "inactive" | "active" | "paused";
  sessionTitle?: string;
  sessionDescription?: string;
  lastPausedAt: number | null;
  pauseHistory: PauseEntry[];
};

export function useStudyTimerState(): [StudyState, (updates: Partial<StudyState>) => void, Dispatch<SetStateAction<StudyState>>] {
  const defaultState: StudyState = {
    time: 0,
    isRunning: false,
    lastStart: null,
    timeAtStart: 0,
    sessionStatus: "inactive",
    sessionTitle: "",
    sessionDescription: "",
    lastPausedAt: null,
    pauseHistory: [],
  };

  const [studyState, setStudyState] = useState<StudyState>(() => {
    const savedState = typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEYS.STUDY_TIMER_STATE) : null;
    return parseStoredState(savedState, defaultState);
  });

  const updateStudyState = useCallback((updates: Partial<StudyState>) => {
    setStudyState((prev) => ({ ...prev, ...updates }));
  }, []);

  // ── Cross-tab sync ────────────────────────────────────────────────────────
  // When another tab writes `studyTimerState`, rehydrate from it and mirror the
  // running flag into Zustand so this tab's interval + UI follow. The guard on
  // `time` avoids echo loops between two tabs that are both ticking.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEYS.STUDY_TIMER_STATE) return;
      const incoming = parseStoredState(e.newValue, defaultState);
      setStudyState(prev => {
        const changed =
          prev.isRunning !== incoming.isRunning ||
          prev.sessionStatus !== incoming.sessionStatus ||
          prev.lastStart !== incoming.lastStart ||
          prev.timeAtStart !== incoming.timeAtStart ||
          prev.lastPausedAt !== incoming.lastPausedAt ||
          prev.sessionTitle !== incoming.sessionTitle ||
          prev.sessionDescription !== incoming.sessionDescription ||
          prev.pauseHistory.length !== incoming.pauseHistory.length ||
          Math.abs(prev.time - incoming.time) > 1;
        return changed ? incoming : prev;
      });
      const store = useAppStore.getState();
      if (store.ui.isStudyRunning !== incoming.isRunning) {
        store.setStudyRunning(incoming.isRunning);
      }
      const timerState: "running" | "paused" | "stopped" = incoming.isRunning
        ? "running"
        : incoming.sessionStatus === "paused"
          ? "paused"
          : "stopped";
      if (store.studyTimerState !== timerState) {
        store.setStudyTimerState(timerState);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // persist minimal state whenever it changes (call this from caller to avoid extra effect in hook)
  const persist = (state: StudyState) => {
    const stateToSave = {
      time: state.time,
      isRunning: state.isRunning,
      lastStart: state.lastStart,
      timeAtStart: state.timeAtStart,
      sessionStatus: state.sessionStatus,
      sessionTitle: state.sessionTitle || "",
      sessionDescription: state.sessionDescription || "",
      lastPausedAt: state.lastPausedAt,
      pauseHistory: state.pauseHistory,
    };
    saveToLocalStorage(STORAGE_KEYS.STUDY_TIMER_STATE, stateToSave);
  };

  // expose persist via function property to avoid additional return item
  // @ts-ignore attach for consumers who import module directly
  (updateStudyState as any).persist = persist;

  return [studyState, updateStudyState, setStudyState];
}


