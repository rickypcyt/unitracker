import { AudioLines, Check, ChevronUp, Cloud, CloudRain, ListTodo, Pause, Play, VolumeX, Waves, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { useAppStore, useTasks, useWorkspace } from "@/store/appStore";
import { getPendingTasks } from "@/features/session/components/PendingTasks";
import { useSessionTaskActions } from "@/features/session/hooks/useSessionTaskActions";
import { useNavigation } from "@/shared/context/NavigationContext";
import { useNoise } from "@/features/session/NoiseContext";
import {
  adjustStudyTime,
  getElapsedSeconds,
  isExtraTimerRunning,
  readExtraTimerSeconds,
  readStudyTimerSnapshot,
  readSyncedTimerSeconds,
  requestToggleStudyTimer,
} from "@/features/session/studyTimerRemote";

const pad = (n: number) => String(n).padStart(2, "0");
/** Always HH:MM:SS: 4521 → "01:15:21", 754 → "00:12:34" */
const fmt = (total: number) => {
  const s = Math.max(0, Math.floor(total));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
};

// ── Session clock, Apple StandBy / flip-clock style ───────────────────────────────────────────
// Every digit on its own frosted tile (the two of each unit close together), all the same size,
// with a fine split line across the middle and two dots between HH, MM and SS. Static.
const FlipClock = ({ value, running }: { value: string; running: boolean }) => (
  <div className={`flex items-center gap-[clamp(0.25rem,1vw,0.75rem)] text-[clamp(2.5rem,11vw,8.5rem)] leading-none tabular-nums [text-shadow:none] ${running ? "" : "opacity-60"}`}>
    {value.split(":").map((unit, i) => (
      <div key={i} className="contents">
        {i > 0 && (
          <span aria-hidden className="flex flex-col gap-[0.18em] px-[0.04em]">
            <span className="size-[0.1em] rounded-full bg-white/60" />
            <span className="size-[0.1em] rounded-full bg-white/60" />
          </span>
        )}
        {/* One tile per digit; the two digits of a unit sit close together */}
        <span className="flex gap-[0.06em]">
          {unit.split("").map((digit, di) => (
            <span
              key={di}
              className="relative flex w-[0.78em] justify-center rounded-[0.14em] border border-white/10 bg-white/6 py-[0.1em] font-semibold text-white shadow-[0_24px_60px_-24px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.08)]"
            >
              {digit}
              {/* Split line across the middle, like a flip clock */}
              <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/60" />
            </span>
          ))}
        </span>
      </div>
    ))}
  </div>
);



/**
 * Focus mode: an almost black backdrop with a few faint touches of colour, the date and time as
 * the header, and in the exact vertical centre "today's focus" (the session's name) over its
 * time on flip-clock tiles; play / pause below; Pomodoro / time limit as two small cards top left. A sounds menu and the
 * pending tasks menu along the bottom. Reads the timer state on its own (StudyTimer isn't mounted here)
 * and drives it through the study timer remote. Esc or Exit goes back; Space pauses / resumes.
 */
const FocusWidgetPage = () => {
  const { navigateTo } = useNavigation();
  const { syncSettings } = useAppStore();
  const { toggleAllSounds, sounds, startSound, stopSound, setVolume, isInitialized, initializeAudio } = useNoise();
  const [snap, setSnap] = useState(readStudyTimerSnapshot);
  const [now, setNow] = useState(() => new Date());
  const [tasksOpen, setTasksOpen] = useState(false);
  const tasksRef = useRef<HTMLDivElement>(null);
  // Pending tasks of the current workspace (same list as the session page's Pending tasks)
  const { tasks } = useTasks();
  const { currentWorkspace } = useWorkspace();
  const pendingTasks = useMemo(() => getPendingTasks((tasks ?? []).filter((task) =>
    currentWorkspace ? currentWorkspace.isAll || currentWorkspace.id === "all" || task.workspace_id === currentWorkspace.id : !task.workspace_id
  )), [tasks, currentWorkspace]);
  const { busy: taskBusy, toggleTask, modals: taskModals } = useSessionTaskActions("pending");
  const [soundsOpen, setSoundsOpen] = useState(false);
  const soundsRef = useRef<HTMLDivElement>(null);

  // Tick: re-read the timer state a few times a second
  useEffect(() => {
    const tick = () => {
      setSnap(readStudyTimerSnapshot());
      setNow(new Date());
    };
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, []);

  // Close the sounds / tasks menus on a click outside them
  useEffect(() => {
    if (!soundsOpen && !tasksOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!soundsRef.current?.contains(e.target as Node)) setSoundsOpen(false);
      if (!tasksRef.current?.contains(e.target as Node)) setTasksOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [soundsOpen, tasksOpen]);


  const exit = () => navigateTo("session");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") exit();
      if (e.key === " " && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        requestToggleStudyTimer();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasSession = snap.sessionStatus === "active" || snap.sessionStatus === "paused";
  const elapsed = Math.floor(getElapsedSeconds(snap));
  const running = snap.isRunning;

  // Pomodoro / time limit: shown when they run with the session (synced) or on their own
  const extras = ([
    ["pomodoro", "Pomodoro", syncSettings.syncPomodoroWithTimer, "#ef4444"],
    ["countdown", "Time limit", syncSettings.syncCountdownWithTimer, "#22c55e"],
  ] as const)
    .map(([id, label, synced, color]) => {
      if (!synced && !isExtraTimerRunning(id)) return null;
      const seconds = synced ? readSyncedTimerSeconds(id, elapsed) : readExtraTimerSeconds(id);
      return seconds === null ? null : { id, label, color, seconds };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const playingCount = sounds.filter((s) => s.isPlaying).length;
  const soundsOn = playingCount > 0;

  // Current time for the header: 12-hour HH:MM (no seconds) + AM / PM
  const hours12 = now.getHours() % 12 || 12;
  const clockUnits = [pad(hours12), pad(now.getMinutes())];
  const dayPeriod = now.getHours() < 12 ? "AM" : "PM";

  return (
    <div
      className="relative flex h-dvh w-screen select-none flex-col overflow-hidden text-white [text-shadow:0_1px_16px_rgba(0,0,0,0.25)]"
      // Dark backdrop, almost black, with just a few faint touches of colour (your accent low on
      // the left, a hint of violet top right). Static, no animation.
      style={{
        background: [
          "radial-gradient(45% 40% at 12% 92%, color-mix(in srgb, var(--accent-primary) 13%, transparent), transparent 70%)",
          "radial-gradient(40% 35% at 90% 8%, rgba(139,92,246,0.10), transparent 70%)",
          "#050507",
        ].join(", "),
      }}
    >
      {/* Top: exit on the left; date and time side by side, centered, as the header */}
      <div className="relative z-10 grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 px-5 pt-5 sm:px-8 sm:pt-7">
        <button
          type="button"
          onClick={exit}
          className="flex items-center gap-1.5 justify-self-start rounded-full px-3 py-2 text-[15px] font-semibold tracking-tight text-white/70 hover:text-white"
          aria-label="Exit focus mode"
          title="Exit (Esc)"
        >
          <X size={18} />
          Exit
        </button>
        <p className="flex items-center gap-2.5 whitespace-nowrap text-center text-[clamp(1rem,1.6vw,1.25rem)] font-semibold tracking-tight text-white/80">
          <span>{now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</span>
          <span aria-hidden className="text-white/30">·</span>
          <span className="tabular-nums text-white">
            {clockUnits.join(":")} <span className="text-white/60">{dayPeriod}</span>
          </span>
        </p>
        <span aria-hidden />
      </div>

      {/* Middle, laid over the whole screen and centred as one block (horizontally and
          vertically): "today's focus", the session's name, its clock and play / pause.
          Header and footer stay on top. */}
      <div className="min-h-0 flex-1" aria-hidden />
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
        {hasSession ? (
          <>
            <p className="text-[13px] font-semibold uppercase tracking-[0.18em] text-white/55">
              {running ? "Today's focus" : "Paused"}
            </p>
            <p className="max-w-[40rem] truncate text-[clamp(1.25rem,2.2vw,1.75rem)] font-semibold tracking-tight text-white/90">
              {snap.sessionTitle || "Focusing"}
            </p>
            {/* Session time: one flip-clock tile per digit */}
            <div className="my-[clamp(0.5rem,2vh,1.25rem)]" role="timer" aria-label={`Session time ${fmt(elapsed)}`}>
              <FlipClock value={fmt(elapsed)} running={running} />
            </div>
            {/* -10 -5 · play / pause · +5 +10 */}
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => adjustStudyTime(-600)} className="pointer-events-auto flex h-10 min-w-12 items-center justify-center rounded-full px-3 text-[15px] font-semibold tabular-nums tracking-tight text-white/60 hover:bg-white/10 hover:text-white" aria-label="Subtract 10 minutes">-10</button>
              <button type="button" onClick={() => adjustStudyTime(-300)} className="pointer-events-auto flex h-10 min-w-12 items-center justify-center rounded-full px-3 text-[15px] font-semibold tabular-nums tracking-tight text-white/60 hover:bg-white/10 hover:text-white" aria-label="Subtract 5 minutes">-5</button>
              <button
                type="button"
                onClick={() => requestToggleStudyTimer()}
                className="pointer-events-auto flex size-14 items-center justify-center rounded-full text-white/90 hover:bg-white/10 hover:text-white"
                aria-label={running ? "Pause" : "Resume"}
                title={`${running ? "Pause" : "Resume"} (Space)`}
              >
                {running ? <Pause size={32} strokeWidth={1.5} /> : <Play size={32} strokeWidth={1.5} className="ml-1" />}
              </button>
              <button type="button" onClick={() => adjustStudyTime(300)} className="pointer-events-auto flex h-10 min-w-12 items-center justify-center rounded-full px-3 text-[15px] font-semibold tabular-nums tracking-tight text-white/60 hover:bg-white/10 hover:text-white" aria-label="Add 5 minutes">+5</button>
              <button type="button" onClick={() => adjustStudyTime(600)} className="pointer-events-auto flex h-10 min-w-12 items-center justify-center rounded-full px-3 text-[15px] font-semibold tabular-nums tracking-tight text-white/60 hover:bg-white/10 hover:text-white" aria-label="Add 10 minutes">+10</button>
            </div>
          </>
        ) : (
          <>
            <p className="text-[17px] tracking-tight text-white/75">No session running.</p>
            <button
              type="button"
              onClick={exit}
              className="pointer-events-auto mt-1 rounded-full px-5 py-2.5 text-[17px] font-semibold tracking-tight text-white ring-2 ring-inset ring-white/70 hover:bg-white/10"
            >
              Back to session
            </button>
          </>
        )}
      </div>

      {/* Top left, under Exit: Pomodoro and time limit as two rectangular cards (only the ones
          that run with the session or on their own) */}
      {hasSession && extras.length > 0 && (
        <div className="absolute left-5 top-20 z-10 flex w-[clamp(11rem,18vw,14rem)] flex-col gap-2.5 sm:left-8 sm:top-24">
          {extras.map((x) => (
            <div key={x.id} className="flex flex-col gap-1 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              <span className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.14em] text-white/60">
                <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: x.color }} />
                {x.label}
              </span>
              <span className="text-[clamp(1.5rem,2.4vw,2rem)] font-semibold leading-tight tabular-nums tracking-tight">
                {fmt(x.seconds)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Bottom: sounds menu on the left, pending tasks menu on the right */}
      <div className="relative z-10 grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 px-5 pb-5 sm:px-8 sm:pb-7">
        {/* Noise generator in a dropdown that opens upwards: one minimal row per sound (volume
            line, %, play / stop), Stop all at the end while any plays */}
        <div ref={soundsRef} className="relative justify-self-start">
          <button
            type="button"
            onClick={() => setSoundsOpen((o) => !o)}
            aria-expanded={soundsOpen}
            aria-haspopup="menu"
            className={`flex items-center gap-2 rounded-full px-3 py-2 text-[15px] font-semibold tracking-tight ${soundsOn ? "text-white" : "text-white/70 hover:text-white"}`}
          >
            <AudioLines size={18} />
            Sounds{playingCount > 0 ? ` · ${playingCount}` : ""}
            <ChevronUp size={16} className={soundsOpen ? "" : "rotate-180"} />
          </button>
          {soundsOpen && (
            <div role="menu" className="absolute bottom-full left-0 z-20 mb-2 w-72 rounded-2xl border border-white/15 bg-black/35 p-1.5 shadow-2xl shadow-black/30 backdrop-blur-xl [text-shadow:none]">
              {sounds.map((sound, idx) => {
                const Icon = sound.icon === "Cloud" ? Cloud : sound.icon === "CloudRain" ? CloudRain : Waves;
                const pct = sound.max > 0 ? Math.round((sound.volume / sound.max) * 100) : 0;
                const fill = sound.max > 0 ? (sound.volume / sound.max) * 100 : 0;
                // Minimal row: name on top; icon, a thin volume line, % and play / stop below
                return (
                  <div key={sound.key} className={`flex flex-col gap-1.5 rounded-xl px-3 py-2.5 ${sound.isPlaying ? "text-white" : "text-white/70"}`}>
                    <span className="truncate text-[15px] font-semibold tracking-tight">{sound.label}</span>
                    <div className="flex items-center gap-3">
                      <Icon size={18} className="shrink-0" />
                      <input
                        type="range"
                        min={0}
                        max={sound.max}
                        step={0.01}
                        value={sound.volume}
                        onChange={(e) => { void setVolume(idx, Number(e.target.value)); }}
                        aria-label={`${sound.label} volume`}
                        className="focus-range h-1 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-white/15"
                        style={{ background: `linear-gradient(to right, rgba(255,255,255,0.9) ${fill}%, rgba(255,255,255,0.15) ${fill}%)` }}
                      />
                      <span className="w-[4ch] shrink-0 text-right text-[13px] font-semibold tabular-nums tracking-tight text-white/60">{pct}%</span>
                      <button
                        type="button"
                        aria-pressed={sound.isPlaying}
                        aria-label={sound.isPlaying ? `Stop ${sound.label}` : `Play ${sound.label}`}
                        onClick={async () => {
                          if (sound.isPlaying) { stopSound(idx); return; }
                          if (!isInitialized) await initializeAudio();
                          void startSound(idx);
                        }}
                        className="flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
                      >
                        {sound.isPlaying ? <Pause size={16} strokeWidth={1.75} /> : <Play size={16} strokeWidth={1.75} className="ml-0.5" />}
                      </button>
                    </div>
                  </div>
                );
              })}
              {soundsOn && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { void toggleAllSounds(); }}
                  className="mt-1 flex w-full items-center gap-3 rounded-xl border-t border-white/10 px-3 py-2.5 text-left text-[15px] font-semibold tracking-tight text-white/70 hover:bg-white/10 hover:text-white"
                >
                  <VolumeX size={18} className="shrink-0" />
                  Stop all
                </button>
              )}
            </div>
          )}
        </div>
        <span aria-hidden />
        {/* Pending tasks in a dropdown that opens upwards (right-aligned): tap the ring to
            complete a task, same as the session page's Pending tasks */}
        <div ref={tasksRef} className="relative justify-self-end">
          <button
            type="button"
            onClick={() => setTasksOpen((o) => !o)}
            aria-expanded={tasksOpen}
            aria-haspopup="menu"
            className={`flex items-center gap-2 rounded-full px-3 py-2 text-[15px] font-semibold tracking-tight ${tasksOpen ? "text-white" : "text-white/70 hover:text-white"}`}
          >
            <ListTodo size={18} />
            Tasks{pendingTasks.length > 0 ? ` · ${pendingTasks.length}` : ""}
            <ChevronUp size={16} className={tasksOpen ? "" : "rotate-180"} />
          </button>
          {tasksOpen && (
            <div role="menu" className="absolute bottom-full right-0 z-20 mb-2 flex max-h-[60vh] w-80 flex-col overflow-y-auto rounded-2xl border border-white/15 bg-black/35 p-1.5 shadow-2xl shadow-black/30 backdrop-blur-xl [text-shadow:none]">
              {pendingTasks.length === 0 ? (
                <p className="px-3 py-3 text-[15px] font-semibold tracking-tight text-white/60">Nothing pending.</p>
              ) : (
                pendingTasks.map((task) => {
                  const done = !!task.completed;
                  return (
                    <div key={task.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-white/8">
                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={done}
                        aria-label={`Complete ${task.title}`}
                        disabled={taskBusy === task.id}
                        onClick={() => void toggleTask(task)}
                        className="flex size-5 shrink-0 items-center justify-center rounded-full text-white ring-2 ring-white/50 hover:ring-white disabled:opacity-50"
                      >
                        {done && <Check size={12} strokeWidth={3} />}
                      </button>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-[15px] font-semibold tracking-tight text-white">{task.title}</span>
                        {task.assignment && <span className="truncate text-[13px] font-semibold tracking-tight text-white/50">{task.assignment}</span>}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
      {taskModals}
    </div>
  );
};

export default FocusWidgetPage;
