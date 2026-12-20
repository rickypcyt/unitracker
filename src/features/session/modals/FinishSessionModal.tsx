import { AlertCircle, BookOpen, CheckCircle, CheckCircle2, Clock, Info, Loader2, Pause, Play, Plus, Search, Share2, Target, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { format, isValid, parseISO } from 'date-fns';

import BaseModal from '@/shared/components/modals/BaseModal';
import ShareSessionModal from '@/features/session/modals/ShareSessionModal';
import { Task } from '@/features/tasks/task';
import { durationToSeconds, formatHMS } from '@/shared/utils/timeUtils';
import { getLocalDateString } from '@/shared/utils/dateUtils';
import { toast } from 'sonner';
import { StudyService, SessionTaskService } from '@/services/StudyService';
import { TaskService } from '@/services/TaskService';
import { useAppStore } from '@/store/appStore';

interface FinishSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onFinish: (selectedTasks: string[]) => void;
  sessionId: string;
  onSessionDetailsUpdated?: () => void;
}
interface SessionStats {
  duration: string;
  pomodorosCompleted: number;
  startedAt?: string;
}

/** What happens to each task when the session is finished */
type Outcome = 'done' | 'keep' | 'pause';
interface SessionTaskRow {
  task: Task;
  outcome: Outcome;
  /** Already completed during the session (before opening this modal) */
  alreadyDone: boolean;
}

const OUTCOMES: { id: Outcome; label: string; hint: string; icon: typeof CheckCircle2; active: string }[] = [
  { id: 'done', label: 'Done', hint: 'Mark the task as completed and save it to this session', icon: CheckCircle2, active: 'border-green-500 text-green-500 bg-green-500/10' },
  { id: 'keep', label: 'Keep working', hint: 'Still in progress: it stays as "Working on this" for your next session', icon: Play, active: 'border-(--accent-primary) text-(--accent-primary) bg-(--accent-primary)/10' },
  { id: 'pause', label: 'Pause', hint: 'Stop working on it for now: it stays pending', icon: Pause, active: 'border-amber-500 text-amber-500 bg-amber-500/10' },
];

const getPomodorosToday = () => {
  try {
    return parseInt(localStorage.getItem(`pomodoroDailyCount_${getLocalDateString()}`) || '0', 10) || 0;
  } catch {
    return 0;
  }
};

const FinishSessionModal: React.FC<FinishSessionModalProps> = ({
  isOpen,
  onClose,
  onFinish,
  sessionId,
  onSessionDetailsUpdated
}) => {
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionDescription, setSessionDescription] = useState('');
  const [sessionAssignment, setSessionAssignment] = useState<string | null>(null);
  const [rows, setRows] = useState<SessionTaskRow[]>([]);
  const [pendingTasks, setPendingTasks] = useState<Task[]>([]);
  const [sessionStats, setSessionStats] = useState<SessionStats | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [isShareOpen, setIsShareOpen] = useState(false);

  // Frozen when the modal opens: opening it pauses the clock, and that pause must not keep counting here
  const [pausedSeconds, setPausedSeconds] = useState(0);

  useEffect(() => {
    if (isOpen) setPausedSeconds(getPausedSecondsFromTimer());
    if (isOpen && sessionId) void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, sessionId]);

  const loadAll = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const [session, allTasks, links] = await Promise.all([
        StudyService.getSessionById(sessionId),
        TaskService.fetchTasks(),
        SessionTaskService.getTasksForSession(sessionId).catch(() => [] as any[])
      ]);
      if (!session) {
        setError('Failed to load session');
        return;
      }
      setSessionTitle(session.name || 'Untitled Session');
      setSessionDescription(session.description || '');
      setSessionAssignment(session.session_assignment?.trim() || session.subject_name?.trim() || null);
      setSessionStats({
        duration: session.duration || '00:00:00',
        pomodorosCompleted: getPomodorosToday(),
        startedAt: session.started_at ?? undefined
      });

      // Pre-fill: tasks already linked to this session, tasks marked "Working on this",
      // and tasks completed since the session started
      const startedAt = session.started_at ? new Date(session.started_at).getTime() : null;
      const linked = new Map<string, boolean>(links.map((l: any) => [l.task_id as string, !!l.completed_at]));
      const initial: SessionTaskRow[] = [];
      for (const task of allTasks) {
        const completedHere = !!task.completed && !!task.completed_at && startedAt !== null && new Date(task.completed_at).getTime() >= startedAt;
        if (completedHere) {
          initial.push({ task, outcome: 'done', alreadyDone: true });
        } else if (!task.completed && (task.activetask || linked.has(task.id))) {
          initial.push({ task, outcome: linked.get(task.id) ? 'done' : 'keep', alreadyDone: false });
        }
      }
      setRows(initial);
      setPendingTasks(allTasks.filter(t => !t.completed));
    } catch (e) {
      console.error('Error loading finish-session data:', e);
      setError('Failed to load session data');
    } finally {
      setIsLoading(false);
    }
  };

  const setOutcome = (taskId: string, outcome: Outcome) =>
    setRows(prev => prev.map(r => r.task.id === taskId ? { ...r, outcome } : r));
  const removeRow = (taskId: string) => setRows(prev => prev.filter(r => r.task.id !== taskId));
  const addTask = (task: Task) => {
    // Tasks added by hand are usually ones you finished: default to Done
    setRows(prev => [...prev, { task, outcome: 'done', alreadyDone: false }]);
  };

  const pickerTasks = useMemo(() => {
    const included = new Set(rows.map(r => r.task.id));
    const q = pickerQuery.trim().toLowerCase();
    return pendingTasks
      .filter(t => !included.has(t.id))
      .filter(t => !q || t.title.toLowerCase().includes(q) || (t.assignment ?? '').toLowerCase().includes(q));
  }, [pendingTasks, rows, pickerQuery]);

  const doneCount = rows.filter(r => r.outcome === 'done').length;

  const getDurationFromTimer = (): string => {
    try {
      const savedState = localStorage.getItem('studyTimerState');
      if (savedState) {
        const parsed = JSON.parse(savedState);
        if (parsed.time && typeof parsed.time === 'number') return formatHMS(parsed.time);
      }
    } catch (e) {
      console.warn('Could not get duration from timer:', e);
    }
    return sessionStats?.duration || '00:00:00';
  };
  const getPausedSecondsFromTimer = (): number => {
    try {
      const savedState = localStorage.getItem('studyTimerState');
      if (savedState) {
        const parsed = JSON.parse(savedState);
        const history = Array.isArray(parsed.pauseHistory) ? parsed.pauseHistory : [];
        return history.reduce(
          (sum: number, e: { startedAt: number; endedAt: number | null; durationSeconds: number | null }) =>
            sum + (e.endedAt === null ? (Date.now() - e.startedAt) / 1000 : (e.durationSeconds ?? 0)),
          0
        );
      }
    } catch (e) {
      console.warn('Could not get paused time from timer:', e);
    }
    return 0;
  };
  const startedAtDate = sessionStats?.startedAt ? parseISO(sessionStats.startedAt) : null;
  const startedLabel = startedAtDate && isValid(startedAtDate) ? format(startedAtDate, 'HH:mm') : '—';

  const handleFinish = async () => {
    try {
      setIsFinishing(true);
      setError(null);
      const now = new Date().toISOString();
      const pomodoros = getPomodorosToday();

      // 1. Session row (single writer: StudyTimer only reads it back for the summary)
      await StudyService.updateLap(sessionId, {
        duration: getDurationFromTimer(),
        ended_at: now,
        name: sessionTitle.trim() || 'Untitled Session',
        description: sessionDescription.trim() || null,
        tasks_completed: doneCount,
        pomodoros_completed: pomodoros
      });

      // 2. Which tasks belong to this session (and which were finished in it)
      await SessionTaskService.saveSessionTasks(sessionId, rows.map(r => ({
        taskId: r.task.id,
        completedAt: r.outcome === 'done' ? (r.task.completed_at ?? now) : null
      })));

      // 3. Apply each outcome to the task itself
      const toComplete = rows.filter(r => r.outcome === 'done' && !r.alreadyDone).map(r => r.task.id);
      const toKeep = rows.filter(r => r.outcome === 'keep' && !r.task.activetask).map(r => r.task.id);
      const toPause = rows.filter(r => r.outcome === 'pause').map(r => r.task.id);
      const store = useAppStore.getState();
      if (toComplete.length) {
        const updates = { completed: true, completed_at: now, activetask: false, status: 'completed' };
        await TaskService.batchUpdateTasks(toComplete, updates);
        toComplete.forEach(id => store.updateTask(id, updates as Partial<Task>));
      }
      if (toKeep.length) {
        await TaskService.batchUpdateTasks(toKeep, { activetask: true });
        toKeep.forEach(id => store.updateTask(id, { activetask: true }));
      }
      if (toPause.length) {
        const updates = { activetask: false, status: 'todo' };
        await TaskService.batchUpdateTasks(toPause, updates);
        toPause.forEach(id => store.updateTask(id, updates as Partial<Task>));
      }

      onSessionDetailsUpdated?.();
      onFinish(toComplete);
      onClose();
    } catch (e) {
      console.error('Error finishing session:', e);
      setError('Failed to finish session. Please try again.');
      toast.error('Failed to finish session');
    } finally {
      setIsFinishing(false);
    }
  };

  if (!isOpen) return null;
  return <BaseModal isOpen={isOpen} onClose={onClose} title="Finish Session" closeOnEsc={false} closeOnOverlayClick={false} maxWidth="max-w-3xl">
      {/* Session Statistics */}
      <div className="mb-6 p-4 bg-(--bg-secondary) rounded-lg border-ui border-(--border-primary)">
        <h3 className="text-lg font-medium text-(--text-primary) mb-3 flex items-center gap-2">
          <Target size={18} />
          Session Statistics
        </h3>
        {isLoading ? <div className="flex items-center justify-center py-4">
            <Loader2 className="animate-spin text-(--accent-primary)" size={20} />
            <span className="ml-2 text-(--text-secondary)">Loading session data...</span>
          </div> : sessionStats ? <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <Stat icon={<Play size={16} />} color="text-emerald-500" value={startedLabel} label="Started" />
            <Stat icon={<Clock size={16} />} color="text-blue-500" value={getDurationFromTimer()} label="Duration" />
            <Stat icon={<Pause size={16} />} color="text-amber-500" value={formatHMS(pausedSeconds)} label="Time Paused" />
            <Stat icon={<CheckCircle size={16} />} color="text-green-500" value={String(doneCount)} label="Tasks Done" />
            <Stat icon={<Target size={16} />} color="text-(--accent-primary)" value={String(sessionStats.pomodorosCompleted)} label="Pomodoros" />
          </div> : null}
      </div>

      {/* Title + notes */}
      <div className="mb-6 space-y-4">
        <div>
          <label htmlFor="sessionTitle" className="block text-base font-medium text-(--text-secondary) mb-2">Session Title</label>
          <div className="flex items-center gap-2">
            <input type="text" id="sessionTitle" value={sessionTitle} onChange={e => setSessionTitle(e.target.value)} className="flex-1 min-w-0 px-3 py-2 bg-(--bg-secondary) border-ui border-(--border-primary) rounded-lg text-(--text-primary) focus:outline-none focus:border-(--accent-primary) transition-colors" placeholder="Session title" maxLength={100} />
            {sessionAssignment && <span className="inline-flex max-w-[45%] shrink-0 items-center gap-2 px-3 py-2 rounded-lg border-ui border-(--accent-primary)/40 bg-(--accent-primary)/10 text-(--accent-primary) font-medium" title={`Assignment: ${sessionAssignment}`}>
                <BookOpen size={16} className="shrink-0" />
                <span className="truncate">{sessionAssignment}</span>
              </span>}
          </div>
        </div>
        <div>
          <label htmlFor="sessionDescription" className="block text-base font-medium text-(--text-secondary) mb-2">Session Notes</label>
          <textarea id="sessionDescription" value={sessionDescription} onChange={e => setSessionDescription(e.target.value)} className="w-full px-3 py-2 bg-(--bg-secondary) border-ui border-(--border-primary) rounded-lg text-(--text-primary) focus:outline-none focus:border-(--accent-primary) transition-colors" rows={3} placeholder="Add notes about this session..." />
        </div>
      </div>

      {/* Tasks this session */}
      <div className="mb-6">
        <div className="flex justify-between items-center gap-3 mb-1">
          <h3 className="text-lg font-medium text-(--text-primary) flex items-center gap-2">
            <CheckCircle size={18} />
            Tasks this session
          </h3>
          <button onClick={() => { setPickerQuery(''); setShowPicker(true); }} className="shrink-0 px-3 py-1 text-sm border-ui border-(--accent-primary) text-(--accent-primary) rounded-lg hover:bg-(--accent-primary)/10 transition-colors flex items-center gap-1">
            <Plus size={14} />
            Add task
          </button>
        </div>
        <p className="mb-3 flex items-start gap-1.5 text-sm text-(--text-secondary)">
          <Info size={14} className="mt-0.5 shrink-0" />
          <span>Choose what happened with each task. Tasks marked <span className="font-semibold text-green-500">Done</span> are completed, saved to this session and counted in your stats.</span>
        </p>

        {rows.length === 0 ? <div className="text-center py-6 px-4 bg-(--bg-secondary) rounded-lg border-ui border-dashed border-(--border-primary)">
            <p className="text-base font-medium text-(--text-primary)">No tasks linked to this session yet</p>
            <p className="text-sm mt-1 text-(--text-secondary)">
              Click <span className="font-semibold">Add task</span> to log what you worked on. Tip: right-click a task and choose
              <span className="font-semibold"> Working on this</span> before studying and it will show up here automatically.
            </p>
          </div> : <ul className="space-y-2">
            {rows.map(({ task, outcome, alreadyDone }) => <li key={task.id} className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 bg-(--bg-secondary) rounded-lg border-ui border-(--border-primary)">
                <div className="min-w-0 flex-1">
                  <div className={`truncate font-medium ${outcome === 'done' ? 'text-(--text-secondary) line-through' : 'text-(--text-primary)'}`}>{task.title}</div>
                  <div className="text-xs text-(--text-secondary) truncate">
                    {task.assignment}{alreadyDone && <span className="text-green-500"> · completed during this session</span>}
                  </div>
                </div>
                {alreadyDone ? <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border-ui border-green-500 text-green-500 bg-green-500/10 text-sm font-medium">
                    <CheckCircle2 size={14} /> Done
                  </span> : <div role="radiogroup" aria-label={`What happened with ${task.title}`} className="shrink-0 flex gap-1">
                    {OUTCOMES.map(o => {
                const Icon = o.icon;
                const selected = outcome === o.id;
                return <button key={o.id} type="button" role="radio" aria-checked={selected} title={o.hint} onClick={() => setOutcome(task.id, o.id)} className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border-ui text-sm font-medium transition-colors ${selected ? o.active : 'border-(--border-primary) text-(--text-secondary) hover:text-(--text-primary)'}`}>
                          <Icon size={14} /> {o.label}
                        </button>;
              })}
                  </div>}
                <button onClick={() => removeRow(task.id)} className="shrink-0 self-end sm:self-auto p-1 text-(--text-secondary) hover:text-red-500 transition-colors" title="Don't link this task to the session" aria-label={`Remove ${task.title} from this session`}>
                  <X size={16} />
                </button>
              </li>)}
          </ul>}
      </div>

      {/* Task picker */}
      {showPicker && <BaseModal isOpen onClose={() => setShowPicker(false)} title="Add task to this session" maxWidth="max-w-xl" maxHeight="max-h-[80vh]">
          <div className="relative mb-3">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-(--text-secondary)" />
            <input autoFocus value={pickerQuery} onChange={e => setPickerQuery(e.target.value)} placeholder="Search pending tasks…" className="w-full pl-9 pr-3 py-2 bg-(--bg-primary) border-ui border-(--border-primary) rounded-lg text-(--text-primary) focus:outline-none focus:border-(--accent-primary)" />
          </div>
          {pickerTasks.length === 0 ? <div className="text-center py-8 text-(--text-secondary)">No pending tasks to add.</div> : <ul className="space-y-2 max-h-[50vh] overflow-y-auto pr-1">
              {pickerTasks.map(task => <li key={task.id}>
                  <button onClick={() => addTask(task)} className="w-full flex items-center gap-3 p-3 text-left bg-(--bg-secondary) rounded-lg border-ui border-(--border-primary) hover:border-(--accent-primary) transition-colors">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-(--text-primary)">{task.title}</span>
                      {task.assignment && <span className="block truncate text-xs text-(--text-secondary)">{task.assignment}</span>}
                    </span>
                    <Plus size={16} className="shrink-0 text-(--accent-primary)" />
                  </button>
                </li>)}
            </ul>}
          <div className="mt-4 flex justify-end">
            <button onClick={() => setShowPicker(false)} className="px-4 py-2 border-ui border-(--border-primary) rounded-lg hover:bg-(--bg-secondary) transition-colors">Done</button>
          </div>
        </BaseModal>}

      {error && <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 border-ui border-red-200 dark:border-red-800 rounded-lg">
          <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
            <AlertCircle size={16} />
            <span className="text-sm">{error}</span>
          </div>
        </div>}

      <div className="mt-6 flex justify-end gap-3">
        <button onClick={onClose} disabled={isFinishing} className="cancel-button border-ui disabled:opacity-50 disabled:cursor-not-allowed">Cancel</button>
        <button onClick={() => setIsShareOpen(true)} disabled={isLoading || !sessionStats} className="cancel-button border-ui disabled:opacity-50 disabled:cursor-not-allowed" title="Share this session as an image">
          <Share2 size={16} /> Share
        </button>
        <button onClick={handleFinish} disabled={isFinishing || isLoading} className="px-4 py-2 rounded-lg font-medium transition-colors duration-200 flex items-center justify-center gap-2 border-ui border-(--accent-primary) bg-transparent text-(--accent-primary) hover:bg-(--accent-primary)/10 disabled:opacity-50 disabled:cursor-not-allowed">
          {isFinishing ? <><Loader2 size={16} className="animate-spin" /> Finishing...</> : <span>Finish Session</span>}
        </button>
      </div>

      {isShareOpen && <ShareSessionModal
          isOpen
          onClose={() => setIsShareOpen(false)}
          sessionTitle={sessionTitle.trim() || 'Untitled Session'}
          durationSeconds={durationToSeconds(getDurationFromTimer())}
          pomodoros={sessionStats?.pomodorosCompleted ?? 0}
          tasksDone={doneCount}
        />}
    </BaseModal>;
};

const Stat = ({ icon, color, value, label }: { icon: React.ReactNode; color: string; value: string; label: string }) => <div className="text-center">
    <div className={`flex items-center justify-center gap-2 mb-1 ${color}`}>
      {icon}
      <span className="text-2xl font-bold">{value}</span>
    </div>
    <div className="text-sm text-(--text-secondary)">{label}</div>
  </div>;

export default FinishSessionModal;
