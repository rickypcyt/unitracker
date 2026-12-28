import { Clock, Focus, Play, Timer } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import AutocompleteInput from "@/shared/components/modals/AutocompleteInput";
import WorkspaceDropdown from "@/features/workspaces/components/WorkspaceDropdown";
import BaseModal from "@/shared/components/modals/BaseModal";
import { supabase } from "@/lib/supabaseClient";
import { useTranslation } from "react-i18next";
import { useAppStore, useLaps, usePomodoroModes, useTasksOnly, useWorkspace } from "@/store/appStore";
import RotaryDial from "@/features/session/components/RotaryDial";
import { useNavigation } from "@/shared/context/NavigationContext";
import { StudyService } from "@/services/StudyService";
import { ALL_WORKSPACE_ID } from "@/features/tasks/hooks/useTaskBoard";

interface StartSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStart: (params: {
    sessionId?: string;
    tasks?: string[];
    title: string;
    description?: string;
    syncPomo?: boolean;
    syncCountdown?: boolean;
  }) => void;
}
const StartSessionModal = ({
  isOpen,
  onClose,
  onStart
}: StartSessionModalProps) => {
  const { t } = useTranslation();
  const {
    syncSettings
  } = useAppStore();
  const { workspaces, currentWorkspace: activeWorkspace } = useWorkspace();
  const syncPomodoroWithTimer = syncSettings.syncPomodoroWithTimer;
  const syncCountdownWithTimer = syncSettings.syncCountdownWithTimer;
  const [sessionTitle, setSessionTitle] = useState("");
  const [sessionDescription, setSessionDescription] = useState("");
  const [titleError, setTitleError] = useState("");
  const [isFormValid, setIsFormValid] = useState(false);
  const [assignment, setAssignment] = useState("");
  const [syncPomo, setSyncPomo] = useState(syncPomodoroWithTimer);
  const [syncCountdown, setSyncCountdown] = useState(syncCountdownWithTimer);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const { laps } = useLaps();
  const tasks = useTasksOnly();
  const pomodoroModes = usePomodoroModes();
  // Durations (minutes) for the dials, read from the timers' current settings when the modal opens
  const [pomoMinutes, setPomoMinutes] = useState(25);
  const [countdownMinutes, setCountdownMinutes] = useState(60);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [initialDurations, setInitialDurations] = useState({ pomo: 25, brk: 5, countdown: 60 });
  // Step-by-step setup per timer: Pomodoro asks focus length, then break length; Countdown its length
  const [pomoStep, setPomoStep] = useState<"work" | "break" | "done">("work");
  const [countdownStep, setCountdownStep] = useState<"length" | "done">("length");
  // Once a timer has been set up (Apply), remember it: next time it shows the summary + Edit
  // instead of asking again
  const CONFIGURED_KEY = "startSession:configured";
  const readConfigured = (): { pomo?: boolean; countdown?: boolean } => {
    try { return JSON.parse(localStorage.getItem(CONFIGURED_KEY) || "{}"); } catch { return {}; }
  };
  const markConfigured = (key: "pomo" | "countdown") => {
    try { localStorage.setItem(CONFIGURED_KEY, JSON.stringify({ ...readConfigured(), [key]: true })); } catch { /* storage unavailable */ }
  };
  // The minutes chosen on each step are saved as soon as you press Next / Apply, and come back
  // the next time the modal opens (over the timers' own settings)
  const ENABLED_KEY = "startSession:enabled";
  const readEnabled = (): { pomo?: boolean; countdown?: boolean } => {
    try { return JSON.parse(localStorage.getItem(ENABLED_KEY) || "{}"); } catch { return {}; }
  };
  const saveEnabled = (key: "pomo" | "countdown", on: boolean) => {
    try { localStorage.setItem(ENABLED_KEY, JSON.stringify({ ...readEnabled(), [key]: on })); } catch { /* storage unavailable */ }
  };
  // After a session starts: offer focus mode (unless the user said not to ask again)
  const FOCUS_PROMPT_OFF_KEY = "focusPrompt:off";
  const [focusPrompt, setFocusPrompt] = useState(false);
  const { navigateTo } = useNavigation();
  const DURATIONS_KEY = "startSession:durations";
  const readDurations = (): { pomo?: number; brk?: number; countdown?: number } => {
    try { return JSON.parse(localStorage.getItem(DURATIONS_KEY) || "{}"); } catch { return {}; }
  };
  const saveDuration = (key: "pomo" | "brk" | "countdown", minutes: number) => {
    try { localStorage.setItem(DURATIONS_KEY, JSON.stringify({ ...readDurations(), [key]: minutes })); } catch { /* storage unavailable */ }
  };

  // Recent sessions (unique by name + assignment) — feed the assignment suggestions
  const recentSessions = useMemo(() => {
    const seen = new Set<string>();
    const list: { name: string; assignment: string }[] = [];
    [...(laps || [])]
      .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .forEach((lap: any) => {
        const name = (lap.name || "").trim();
        if (!name) return;
        const assignment = (lap.session_assignment || "").trim();
        const key = `${name.toLowerCase()}|${assignment.toLowerCase()}`;
        if (seen.has(key) || list.length >= 4) return;
        seen.add(key);
        list.push({ name, assignment });
      });
    return list;
  }, [laps]);

  // Assignment suggestions: recent session assignments first, then the ones used in tasks
  const assignmentSuggestions = useMemo(() => {
    const ordered: string[] = [];
    const add = (value?: string | null) => {
      const v = (value || "").trim();
      if (v && !ordered.some(o => o.toLowerCase() === v.toLowerCase())) ordered.push(v);
    };
    recentSessions.forEach(r => add(r.assignment));
    [...(laps || [])]
      .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .forEach((lap: any) => add(lap.session_assignment));
    (tasks || []).forEach((task: any) => add(task.assignment));
    return ordered;
  }, [recentSessions, laps, tasks]);

  // Reset to an empty form each time the modal opens (no default title), title focused
  useEffect(() => {
    if (!isOpen) return;
    setSessionTitle("");
    setSessionDescription("");
    setAssignment("");
    setTitleError("");
    // On / off is remembered from last time (falls back to the sync settings)
    const enabled = readEnabled();
    setSyncPomo(enabled.pomo ?? syncPomodoroWithTimer);
    setSyncCountdown(enabled.countdown ?? syncCountdownWithTimer);
    let pomo = 25;
    let brk = 5;
    let countdown = 60;
    try {
      const state = JSON.parse(localStorage.getItem("pomodoroState") || "null");
      const mode = pomodoroModes[state?.modeIndex ?? 0] ?? pomodoroModes[0];
      if (mode?.work) pomo = Math.max(5, Math.round(mode.work / 60));
      if (mode?.break) brk = Math.max(1, Math.round(mode.break / 60));
      const base = JSON.parse(localStorage.getItem("countdownBaseline") || "null");
      if (base) {
        const total = (base.hours || 0) * 60 + (base.minutes || 0) + Math.round((base.seconds || 0) / 60);
        if (total > 0) countdown = total;
      } else {
        countdown = 120;
      }
    } catch { /* keep defaults */ }
    // What the timers have now: on start they're only updated if the chosen values differ
    const timerDurations = { pomo, brk, countdown };
    const saved = readDurations();
    if (saved.pomo) pomo = saved.pomo;
    if (saved.brk) brk = saved.brk;
    if (saved.countdown) countdown = saved.countdown;
    setPomoMinutes(pomo);
    setBreakMinutes(brk);
    // Set up before: straight to the summary; never set up: the steps start from the first one
    const configured = readConfigured();
    setPomoStep(configured.pomo ? "done" : "work");
    setCountdownStep(configured.countdown ? "done" : "length");
    setCountdownMinutes(countdown);
    setInitialDurations(timerDurations);
    const frame = requestAnimationFrame(() => document.getElementById("session-title")?.focus());
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Pre-select current workspace when modal opens (or null if "All" is selected)
  useEffect(() => {
    if (isOpen) {
      setWorkspaceId(activeWorkspace && activeWorkspace.id !== ALL_WORKSPACE_ID ? activeWorkspace.id : null);
    }
  }, [isOpen, activeWorkspace]);
  // The title is optional: an empty one is saved as "Study Session #N"
  const validateForm = useCallback(() => true, []);
  useEffect(() => {
    setIsFormValid(true);
  }, []);
  const handleStart = async () => {
    if (!validateForm()) {
      return;
    }
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const {
        data,
        error: userError
      } = await supabase.auth.getUser();
      if (userError || !data?.user) throw userError || new Error("User not authenticated");
      const nextSessionNumber = await StudyService.getNextSessionNumber();
      const title = sessionTitle.trim() || `${t("session.startSession.defaultTitle", { defaultValue: "Study Session" })} #${nextSessionNumber}`;
      // Apply the durations picked on the dials (only if they changed) before the timers sync
      if (pomoMinutes !== initialDurations.pomo || breakMinutes !== initialDurations.brk) {
        window.dispatchEvent(new CustomEvent("setPomodoroWork", { detail: { seconds: pomoMinutes * 60, breakSeconds: breakMinutes * 60 } }));
      }
      if (countdownMinutes !== initialDurations.countdown) {
        window.dispatchEvent(new CustomEvent("setCountdownDuration", { detail: { seconds: countdownMinutes * 60 } }));
      }

      const session = await StudyService.createLap({
        user_id: data.user.id,
        started_at: new Date().toISOString(),
        duration: "00:00:00",
        tasks_completed: 0,
        name: title,
        description: sessionDescription.trim(),
        session_number: nextSessionNumber,
        created_at: new Date().toISOString(),
        session_assignment: assignment || null,
        workspace_id: workspaceId || null
      });
      // Reset per-session Pomodoro count and set active session id immediately
      try {
        localStorage.setItem('pomodorosThisSession', '0');
        localStorage.setItem('activeSessionId', session.id);
        // Clear last notification timestamp so first completion notifies correctly
        localStorage.removeItem('lastPomoNotifyTs');
      } catch {}
      onStart({
        sessionId: session.id,
        title,
        description: sessionDescription.trim(),
        syncPomo,
        syncCountdown
      });
      onClose();
      let askFocus = true;
      try { askFocus = localStorage.getItem(FOCUS_PROMPT_OFF_KEY) !== "1"; } catch { /* storage unavailable */ }
      if (askFocus) setFocusPrompt(true);
    } catch (error) {
      console.error("Error starting session:", error instanceof Error ? error.message : error);
      toast.error(t("session.startSession.startError", { defaultValue: "Couldn't start the session. Please try again." }));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      // Ctrl/Cmd + Enter to start session
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        if (isFormValid && !isSubmitting) {
          handleStart();
        }
      }

      // Escape to close (unless typing in input)
      if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        onClose();
      }

    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isFormValid, isSubmitting, handleStart, onClose]);

  // Initial data fetch when modal opens is now handled in the main useEffect above

  if (!isOpen) return null;
  // Same layout language as the task form: captions, gray cards with aligned rows, sticky footer
  const sectionClass = "rounded-2xl border border-(--text-primary)/12";
  const captionClass = "mb-2 px-1 text-[15px] font-semibold tracking-tight text-(--text-secondary)";
  const rowClass = "grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3 px-4 py-2.5 text-[17px] [&_input]:text-[17px] [&_textarea]:text-[17px] [&_button]:text-[17px]";
  const labelClass = "text-[17px] font-semibold tracking-tight text-(--text-primary)";
  const workspaceOptions = [{ id: "", name: t("session.startSession.noWorkspace") }, ...workspaces.map(ws => ({ id: ws.id, name: ws.name, icon: (ws as { icon?: string | null }).icon ?? null }))];

  const focusPromptModal = <BaseModal isOpen={focusPrompt} onClose={() => setFocusPrompt(false)} maxWidth="max-w-md" footer={<>
        <button
          type="button"
          onClick={() => {
            try { localStorage.setItem(FOCUS_PROMPT_OFF_KEY, "1"); } catch { /* storage unavailable */ }
            setFocusPrompt(false);
          }}
          className="mr-auto rounded-full px-3 py-2 text-[15px] font-semibold tracking-tight text-(--text-secondary) hover:text-(--text-primary)"
        >
          Don't ask again
        </button>
        <button type="button" onClick={() => setFocusPrompt(false)} className="rounded-full px-4 py-2 text-[17px] font-semibold tracking-tight text-(--text-secondary) hover:text-(--text-primary)">
          Not now
        </button>
        <button
          type="button"
          autoFocus
          onClick={() => { setFocusPrompt(false); navigateTo("focusWidget"); }}
          className="flex items-center gap-2 rounded-full px-5 py-2 text-[17px] font-semibold tracking-tight text-(--accent-primary) ring-2 ring-inset ring-(--accent-primary)"
        >
          <Focus size={17} />
          Enter focus mode
        </button>
      </>}>
      <div className="flex flex-col items-center gap-3 py-4 text-center">
        <span className="flex size-14 items-center justify-center rounded-full text-(--accent-primary) ring-2 ring-inset ring-(--accent-primary)">
          <Focus size={26} />
        </span>
        <p className="text-[22px] font-semibold tracking-tight text-(--text-primary)">Enter focus mode?</p>
        <p className="max-w-xs text-[17px] leading-snug tracking-tight text-(--text-secondary)">
          A full screen with just your session's time: no tasks, no notes, no distractions. Press Esc to leave.
        </p>
      </div>
    </BaseModal>;

  return <>{focusPromptModal}<BaseModal isOpen={isOpen} onClose={onClose} title={t("session.startSession.title")} maxWidth="max-w-6xl" footer={<>
        <button type="button" onClick={onClose} disabled={isSubmitting} className="rounded-full px-4 py-2 text-[17px] font-semibold tracking-tight text-(--text-secondary) hover:text-(--text-primary) disabled:opacity-40">
          {t("common.cancel", { defaultValue: "Cancel" })}
        </button>
        <button type="button" onClick={handleStart} disabled={isSubmitting} className="flex items-center gap-2 rounded-full px-5 py-2 text-[17px] font-semibold tracking-tight text-(--accent-primary) disabled:opacity-40" aria-label={isSubmitting ? t("session.startSession.startingAria") : t("session.startSession.startSessionAria")}>
          <Play size={16} fill="currentColor" />
          {isSubmitting ? t("session.startSession.starting") : t("session.startSession.startSession")}
        </button>
      </>}>
      <div
        className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:p-2"
        onKeyDown={e => {
          if (e.key !== "Enter" || e.shiftKey || e.defaultPrevented) return;
          const target = e.target as HTMLElement;
          // Enter in the title / assignment fields starts the session; the description keeps its newlines
          if (target.id === "session-title" || target.id === "assignment") {
            e.preventDefault();
            if (isFormValid && !isSubmitting) handleStart();
          }
        }}
      >
        {/* Left: details + description */}
        <div className="flex min-w-0 flex-col gap-4">
        {/* Session: big title, then one aligned row per property */}
        <section>
          <p className={captionClass}>{t("session.startSession.details")}</p>
          <div className={`${sectionClass} divide-y divide-(--text-primary)/10`}>
            <div className={rowClass}>
              <label htmlFor="session-title" className={labelClass}>{t("common.title")}</label>
              <div className="min-w-0">
                <input id="session-title" value={sessionTitle} onChange={e => {
                setSessionTitle(e.target.value);
                if (titleError && e.target.value.trim()) setTitleError("");
              }} placeholder={t("session.startSession.titlePlaceholder")} className="block w-full rounded-xl border-0 bg-(--text-primary)/6 px-3 py-2 ring-1 ring-transparent hover:bg-(--text-primary)/9 focus:bg-(--text-primary)/9 focus:outline-none focus:ring-(--accent-primary)/50 tracking-tight text-(--text-primary) placeholder-(--text-secondary)/60" />
                {titleError && <p className="mt-1 text-sm text-red-500">{titleError}</p>}
              </div>
            </div>
            <div className={rowClass}>
              <label htmlFor="assignment" className={labelClass}>{t("session.startSession.assignmentOptional")}</label>
              <AutocompleteInput id="assignment" value={assignment} onChange={setAssignment} placeholder={t("session.startSession.assignmentPlaceholder")} suggestions={assignmentSuggestions} />
            </div>
            <div className={rowClass}>
              <label htmlFor="workspace" className={labelClass}>{t("session.startSession.workspaceOptional")}</label>
              <WorkspaceDropdown id="workspace" workspaces={workspaceOptions} value={workspaceId ?? ""} onChange={ws => setWorkspaceId(ws.id || null)} />
            </div>
          </div>
        </section>

        {/* Description: short, optional */}
        <section>
          <label htmlFor="session-description" className={`block ${captionClass}`}>{t("session.startSession.descriptionOptional")}</label>
          <div className={`${sectionClass} px-4 py-3`}>
            <textarea id="session-description" rows={3} value={sessionDescription} onChange={e => setSessionDescription(e.target.value)} placeholder={t("session.startSession.descriptionPlaceholder")} className="block min-h-21 w-full resize-none border-0 bg-transparent text-[17px] leading-7 tracking-tight text-(--text-primary) placeholder-(--text-secondary)/60 [field-sizing:content] focus:outline-none" />
          </div>
        </section>

        </div>

        {/* Right: one section per timer. The dial sets its length (one full turn = 1 hour; drag,
            scroll or use the arrow keys); the button below runs it together with the session. */}
        <div className="flex min-w-0 flex-col gap-4">
          {([
            { key: "pomo", on: syncPomo, color: "#ef4444", icon: <Timer size={16} />, name: "Pomodoro" },
            { key: "countdown", on: syncCountdown, color: "#22c55e", icon: <Clock size={16} />, name: "Time limit" },
          ] as const).map(timer => {
            const isPomo = timer.key === "pomo";
            const turnOn = () => {
              const configured = readConfigured();
              saveEnabled(timer.key, true);
              if (isPomo) { setSyncPomo(true); setPomoStep(configured.pomo ? "done" : "work"); }
              else { setSyncCountdown(true); setCountdownStep(configured.countdown ? "done" : "length"); }
            };
            const turnOff = () => {
              saveEnabled(timer.key, false);
              if (isPomo) setSyncPomo(false); else setSyncCountdown(false);
            };
            const done = isPomo ? pomoStep === "done" : countdownStep === "done";
            // Current question: dial + its value + the button that moves on
            const step = isPomo
              ? pomoStep === "break"
                ? { q: "How long is the break?", value: breakMinutes, set: setBreakMinutes, max: 60, min: 1, stepMin: 1, marks: [5, 10, 15], next: "Apply", onNext: () => { saveDuration("brk", breakMinutes); setPomoStep("done"); markConfigured("pomo"); }, back: () => setPomoStep("work") }
                : { q: "How long do you want to focus?", value: pomoMinutes, set: setPomoMinutes, max: 240, min: 5, stepMin: 5, marks: [25, 30, 45, 50], next: "Next", onNext: () => { saveDuration("pomo", pomoMinutes); setPomoStep("break"); }, back: null }
              : { q: "How long is the time limit?", value: countdownMinutes, set: setCountdownMinutes, max: 12 * 60, min: 5, stepMin: 5, marks: [15, 30, 45], next: "Apply", onNext: () => { saveDuration("countdown", countdownMinutes); setCountdownStep("done"); markConfigured("countdown"); }, back: null };
            const fmtMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m} min`);
            const actionClass = "flex items-center gap-2 rounded-full px-5 py-2.5 text-[17px] font-semibold tracking-tight text-(--sc) ring-2 ring-inset ring-(--sc)";
            return (
            <section key={timer.key}>
              {/* Caption: name + an on/off switch (always there, one tap; remembered) */}
              <div className="mb-2 flex items-center justify-between px-1">
                <p className="text-[15px] font-semibold tracking-tight text-(--text-secondary)">{timer.name}</p>
                <button
                  type="button"
                  role="switch"
                  aria-checked={timer.on}
                  aria-label={timer.name}
                  onClick={timer.on ? turnOff : turnOn}
                  className="flex items-center gap-2 text-[15px] font-semibold tracking-tight"
                  style={{ "--sc": timer.color } as React.CSSProperties}
                >
                  <span className={timer.on ? "text-(--sc)" : "text-(--text-secondary)"}>{timer.on ? "On" : "Off"}</span>
                  <span className={`flex h-7 w-12 items-center rounded-full p-1 ring-2 ring-inset ${timer.on ? "justify-end ring-(--sc)" : "justify-start ring-(--text-primary)/20"}`}>
                    <span className={`size-5 rounded-full ${timer.on ? "bg-(--sc)" : "bg-(--text-primary)/30"}`} />
                  </span>
                </button>
              </div>
              <div className={`${sectionClass} relative overflow-hidden`} style={{ "--sc": timer.color } as React.CSSProperties}>
                {timer.on && done ? (
                  // Applied (remembered): header with the timer's name, the values as big numbers
                  // side by side (hairline between), a plain sentence, then Edit
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2.5 px-5 pt-4">
                      <span className="flex size-8 items-center justify-center rounded-full text-(--sc) ring-2 ring-inset ring-(--sc)">{timer.icon}</span>
                      <span className="text-[17px] font-semibold tracking-tight text-(--text-primary)">{timer.name}</span>
                      <span className="ml-auto flex items-center gap-1.5 text-[15px] font-semibold tracking-tight text-(--sc)">
                        <span className="size-2 rounded-full bg-(--sc)" aria-hidden />
                        On
                      </span>
                    </div>
                    <div className={`mx-5 mt-4 grid divide-x divide-(--text-primary)/10 ${isPomo ? "grid-cols-2" : "grid-cols-1"}`}>
                      {(isPomo
                        ? [["Work", pomoMinutes], ["Break", breakMinutes]] as const
                        : [["Time limit", countdownMinutes]] as const
                      ).map(([label, minutes], i) => (
                        <div key={label} className={`flex flex-col gap-1 ${i > 0 ? "pl-5" : ""}`}>
                          <span className="text-[13px] font-semibold uppercase tracking-wide text-(--text-secondary)">{label}</span>
                          <span className="flex items-baseline gap-0.5 leading-none tabular-nums">
                            {(minutes >= 60
                              ? [[Math.floor(minutes / 60), "h"], ...(minutes % 60 ? [[minutes % 60, "m"]] : [])]
                              : [[minutes, "min"]]
                            ).map(([n, u]) => (
                              <span key={String(u)} className="mr-1.5 flex items-baseline gap-0.5">
                                <span className="text-[40px] font-semibold tracking-tight text-(--text-primary)">{n}</span>
                                <span className="text-[17px] font-semibold tracking-tight text-(--text-secondary)">{u}</span>
                              </span>
                            ))}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="mx-5 mt-4 text-[15px] leading-snug tracking-tight text-(--text-secondary)">
                      {isPomo
                        ? `Focus for ${fmtMin(pomoMinutes)}, then a ${fmtMin(breakMinutes)} break. Starts with the session.`
                        : `Counts down ${fmtMin(countdownMinutes)} from the moment the session starts.`}
                    </p>
                    <div className="mt-4 flex items-center gap-2 border-t border-(--text-primary)/10 px-3 py-2.5">
                      <button type="button" onClick={() => (isPomo ? setPomoStep("work") : setCountdownStep("length"))} className="rounded-full px-3 py-1.5 text-[17px] font-semibold tracking-tight text-(--sc) hover:bg-(--text-primary)/6">
                        Edit
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* The question: dial on the left, question + Next/Apply on the right (sm–md, where
                        the section is full width); on lg, in the narrow side column, dial on top.
                        Off: blurred and not usable behind the "Turn on" prompt. */}
                    <div
                      aria-hidden={!timer.on}
                      inert={!timer.on}
                      className={`flex flex-col items-center gap-4 p-5 sm:flex-row sm:gap-6 lg:flex-col lg:gap-4 ${timer.on ? "" : "pointer-events-none select-none opacity-60 blur-sm"}`}
                    >
                      <div className="w-full max-w-72 sm:w-56 sm:shrink-0 lg:w-full">
                        <RotaryDial key={step.q} value={step.value} onChange={step.set} color={timer.color} min={step.min} max={step.max} step={step.stepMin} marks={[...step.marks]} label={step.q} disabled={!timer.on} />
                      </div>
                      <div className="flex min-w-0 flex-col items-center gap-2.5 text-center sm:flex-1 sm:items-start sm:text-left lg:flex-none lg:items-center lg:text-center">
                        {isPomo && (
                          <span className="text-[13px] font-semibold tracking-tight text-(--text-secondary)">Step {pomoStep === "break" ? 2 : 1} of 2</span>
                        )}
                        <p className="text-[22px] font-semibold leading-tight tracking-tight text-(--text-primary)">{step.q}</p>
                        <p className="text-[15px] leading-snug tracking-tight text-(--text-secondary)">Drag or scroll the dial (one turn is one hour), or click the number to type it: 50 or 1:20.</p>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={step.onNext} className={actionClass}>{step.next}</button>
                          {step.back && (
                            <button type="button" onClick={step.back} className="rounded-full px-4 py-2.5 text-[17px] font-semibold tracking-tight text-(--text-secondary) hover:text-(--text-primary)">Back</button>
                          )}
                        </div>
                      </div>
                    </div>
                    {/* Off: a prompt over the blurred settings; turning it on reveals them */}
                    {!timer.on && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-(--bg-primary)/40 text-center">
                        <p className="text-[22px] font-semibold tracking-tight text-(--text-primary)">Turn on {timer.name}?</p>
                        <button type="button" onClick={turnOn} className={actionClass}>
                          {timer.icon}
                          Turn on
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </section>
            );
          })}
        </div>
      </div>
    </BaseModal></>;
};
export default StartSessionModal;
