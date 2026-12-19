import { useEffect } from "react";

import { supabase } from "@/lib/supabaseClient";
import { useAppStore } from "@/store/appStore";
import { STORAGE_KEYS } from "@/features/session/hooks/useStudyTimerState";

/**
 * One study session, live on every device.
 *
 * The timer's state lives in localStorage (`studyTimerState` + `activeSessionId`), and the app
 * already follows external changes to those keys through `storage` events (that is how other
 * tabs stay in step: see useStudyTimerState / useSessionId). This module extends that to other
 * devices:
 *
 * - Push: whenever the timer changes in a way that matters (start, pause, resume, rename, finish,
 *   switching sessions), its state is written to the session's row as `study_laps.live_state`.
 *   Ticking is not pushed: elapsed time is derived from `lastStart` + `timeAtStart`.
 * - Pull: rows changed on another device arrive over Realtime (and are re-checked when the app
 *   comes back to the foreground). The incoming state is written to localStorage and announced
 *   with the same `storage` events another tab would produce, so the timer UI follows as is.
 * - Finishing a session (or leaving it) marks it as no longer live (`state: null`); every device
 *   then drops it. Rows that were never synced have no `live_state` and are left alone.
 *
 * Only one session is live at a time: the newest change wins, and a device that switches to
 * another session marks the old one as no longer live.
 *
 * Needs the `live_state jsonb` column on `study_laps`
 * (supabase/migrations/20261210_study_laps_live_state.sql). Without it the module switches
 * itself off and the app keeps working per device, as before.
 */

const POLL_MS = 1000;
const DEVICE_KEY = "liveSync:deviceId";
/** Shared by the tabs of this browser, so a change is pushed once, not once per tab */
const LAST_SIG_KEY = "liveSync:lastSignature";
const LAST_SESSION_KEY = "liveSync:lastSessionId";
const LAST_UPDATED_KEY = "liveSync:lastUpdatedAt";

interface StoredTimerState {
  time?: number;
  isRunning?: boolean;
  lastStart?: number | null;
  timeAtStart?: number;
  sessionStatus?: string;
  sessionTitle?: string;
  sessionDescription?: string;
  lastPausedAt?: number | null;
  pauseHistory?: unknown[];
}

export interface LiveState {
  v: 1;
  /** null: the session was finished or left, and is live nowhere */
  state: StoredTimerState | null;
  /** ms since epoch on the device that made the change */
  updatedAt: number;
  device: string;
}

interface LiveRow {
  id: string;
  ended_at: string | null;
  live_state: LiveState | null;
}

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {}
};

const deviceId = (): string => {
  let id = read(DEVICE_KEY);
  if (!id) {
    id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2);
    write(DEVICE_KEY, id);
  }
  return id;
};

const parseState = (raw: string | null): StoredTimerState | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as StoredTimerState) : null;
  } catch {
    return null;
  }
};

/**
 * What identifies a change worth syncing. While running, `time` ticks locally and is left out
 * (it follows from lastStart/timeAtStart); while paused it is the session's frozen total.
 */
const signature = (sessionId: string | null, s: StoredTimerState | null): string =>
  JSON.stringify(
    sessionId && s
      ? [
          sessionId,
          s.isRunning === true,
          s.lastStart ?? null,
          Math.round(s.timeAtStart ?? 0),
          s.sessionStatus ?? "inactive",
          s.isRunning ? null : Math.round(s.time ?? 0),
          s.lastPausedAt ?? null,
          Array.isArray(s.pauseHistory) ? s.pauseHistory.length : 0,
          s.sessionTitle ?? "",
          s.sessionDescription ?? "",
        ]
      : [sessionId]
  );

/** Tell this tab's timer hooks about a change, exactly like a write from another tab would */
const announce = (key: string, oldValue: string | null, newValue: string | null) => {
  window.dispatchEvent(new StorageEvent("storage", { key, oldValue, newValue }));
};

const mirrorRunningFlags = (s: StoredTimerState | null) => {
  const store = useAppStore.getState();
  const running = s?.isRunning === true;
  if (store.ui.isStudyRunning !== running) store.setStudyRunning(running);
  const timerState = running ? "running" : s?.sessionStatus === "paused" ? "paused" : "stopped";
  if (store.studyTimerState !== timerState) store.setStudyTimerState(timerState);
};

let disabled = false;
const isMissingColumn = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === "PGRST204" || error.code === "42703" || /live_state|schema cache/i.test(error.message ?? ""));

const disable = (error: unknown) => {
  if (disabled) return;
  disabled = true;
  console.warn("[liveSync] study_laps.live_state is missing: cross-device session sync is off.", error);
};

// ── Push ────────────────────────────────────────────────────────────────────

const pushLiveState = async (sessionId: string, live: LiveState | null) => {
  const { error } = await supabase.from("study_laps").update({ live_state: live }).eq("id", sessionId);
  if (isMissingColumn(error)) disable(error);
  else if (error) console.warn("[liveSync] push failed", error);
};

export const checkLocalChange = () => {
  if (disabled) return;
  const sessionId = read(STORAGE_KEYS.ACTIVE_SESSION_ID);
  const state = parseState(read(STORAGE_KEYS.STUDY_TIMER_STATE));
  const sig = signature(sessionId, state);
  if (sig === read(LAST_SIG_KEY)) return;

  const previousSession = read(LAST_SESSION_KEY);
  const updatedAt = Date.now();
  write(LAST_SIG_KEY, sig);
  write(LAST_SESSION_KEY, sessionId);
  write(LAST_UPDATED_KEY, String(updatedAt));

  // Switched session, finished or left: the old one is no longer live anywhere
  if (previousSession && previousSession !== sessionId) {
    void pushLiveState(previousSession, { v: 1, state: null, updatedAt, device: deviceId() });
  }
  if (sessionId && state) {
    void pushLiveState(sessionId, { v: 1, state, updatedAt, device: deviceId() });
  }
};

// ── Pull ────────────────────────────────────────────────────────────────────

const clearLocalSession = () => {
  const oldState = read(STORAGE_KEYS.STUDY_TIMER_STATE);
  const oldId = read(STORAGE_KEYS.ACTIVE_SESSION_ID);
  write(STORAGE_KEYS.STUDY_TIMER_STATE, null);
  write(STORAGE_KEYS.ACTIVE_SESSION_ID, null);
  write(STORAGE_KEYS.STUDY_TIMER_STARTED_AT, null);
  write(LAST_SIG_KEY, signature(null, null));
  write(LAST_SESSION_KEY, null);
  mirrorRunningFlags(null);
  announce(STORAGE_KEYS.ACTIVE_SESSION_ID, oldId, null);
  announce(STORAGE_KEYS.STUDY_TIMER_STATE, oldState, null);
  window.dispatchEvent(new CustomEvent("activeSessionIdChanged", { detail: null }));
};

const applyRemoteState = (sessionId: string, live: LiveState & { state: StoredTimerState }) => {
  const raw = JSON.stringify(live.state);
  const oldState = read(STORAGE_KEYS.STUDY_TIMER_STATE);
  const oldId = read(STORAGE_KEYS.ACTIVE_SESSION_ID);
  // Record it as already synced first, so the poller doesn't push it straight back
  write(LAST_SIG_KEY, signature(sessionId, live.state));
  write(LAST_SESSION_KEY, sessionId);
  write(LAST_UPDATED_KEY, String(live.updatedAt));
  write(STORAGE_KEYS.ACTIVE_SESSION_ID, sessionId);
  write(STORAGE_KEYS.STUDY_TIMER_STATE, raw);
  mirrorRunningFlags(live.state);
  if (oldId !== sessionId) {
    announce(STORAGE_KEYS.ACTIVE_SESSION_ID, oldId, sessionId);
    window.dispatchEvent(new CustomEvent("activeSessionIdChanged", { detail: sessionId }));
  }
  announce(STORAGE_KEYS.STUDY_TIMER_STATE, oldState, raw);
};

export const handleRemoteLap = (row: Partial<LiveRow> & { id: string }) => {
  if (disabled) return;
  const localId = read(STORAGE_KEYS.ACTIVE_SESSION_ID);

  // Finished, on any device: it is over here too
  if (row.ended_at) {
    if (localId === row.id) clearLocalSession();
    return;
  }
  const live = row.live_state ?? null;
  // Never synced (or an older client wrote it): nothing to follow
  if (!live || live.device === deviceId()) return;

  // Older than what this device last did: ignore (the newest change wins)
  const localUpdatedAt = Number(read(LAST_UPDATED_KEY) ?? 0);
  if (live.updatedAt <= localUpdatedAt) return;

  if (!live.state) {
    // Left on another device
    if (localId === row.id) clearLocalSession();
    return;
  }
  if (signature(row.id, live.state) === signature(localId, parseState(read(STORAGE_KEYS.STUDY_TIMER_STATE)))) {
    write(LAST_UPDATED_KEY, String(live.updatedAt));
    return;
  }
  applyRemoteState(row.id, { ...live, state: live.state });
};

/** Catch up with the server: on start, and when the app returns to the foreground */
const reconcile = async (userId: string) => {
  if (disabled) return;
  const { data, error } = await supabase
    .from("study_laps")
    .select("id, ended_at, live_state")
    .eq("user_id", userId)
    .not("live_state", "is", null);
  if (isMissingColumn(error)) return disable(error);
  if (error || !data) return;

  const rows = data as LiveRow[];
  const live = rows
    .filter(r => !r.ended_at && r.live_state?.state)
    .sort((a, b) => (b.live_state!.updatedAt ?? 0) - (a.live_state!.updatedAt ?? 0));
  if (live[0]) handleRemoteLap(live[0]);

  // The session this device thinks is running may have been finished elsewhere meanwhile
  const localId = read(STORAGE_KEYS.ACTIVE_SESSION_ID);
  if (localId && !live.some(r => r.id === localId)) {
    const { data: own, error: ownError } = await supabase
      .from("study_laps")
      .select("id, ended_at, live_state")
      .eq("id", localId)
      .maybeSingle();
    if (ownError) return;
    // Deleted elsewhere: nothing left to run here
    if (!own) clearLocalSession();
    else handleRemoteLap(own as LiveRow);
  }
};

/** Mount once inside the signed-in app. */
export function useRemoteSessionSync(userId: string | null | undefined) {
  useEffect(() => {
    if (!userId) return;
    disabled = false;

    void reconcile(userId).then(checkLocalChange);
    const poll = window.setInterval(checkLocalChange, POLL_MS);

    const channel = supabase
      .channel(`live_session_${userId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "study_laps", filter: `user_id=eq.${userId}` },
        (payload: { new: LiveRow }) => handleRemoteLap(payload.new)
      )
      .subscribe();

    const onVisible = () => {
      if (document.visibilityState === "visible") void reconcile(userId);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);

    return () => {
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [userId]);
}
