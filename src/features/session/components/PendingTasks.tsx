import { CalendarDays, CheckCircle2, ChevronDown, Plus, ChevronRight, EyeOff, Layers, ListTodo, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { addWeeks, differenceInCalendarDays, endOfWeek, format, isBefore, isToday, isTomorrow, isValid, parseISO, startOfDay } from 'date-fns';
import { track } from '@vercel/analytics';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useNavigation } from '@/shared/context/NavigationContext';
import { useLocalStorage } from '@/shared/hooks/useLocalStorage';
import { useSessionTaskActions } from '@/features/session/hooks/useSessionTaskActions';
import { useFetchTasks, useTasks, useWorkspace } from '@/store/appStore';
import { getDemoTasks } from '@/features/demo/demoData';
import ActionTooltip from '@/shared/components/ui/ActionTooltip';
import type { Task } from '@/schemas/task';
import { useTranslation } from 'react-i18next';
import { useSubjectColorStore } from '@/features/tasks/subjectColors';

const getDueDate = (task: Task) => {
  const value = task.deadline || task.due_date;
  const date = value ? parseISO(value) : null;
  return date && isValid(date) ? date : null;
};

export const getPendingTasks = (tasks: Task[]) => tasks
  .filter(task => !task.completed && task.status !== 'completed')
  .sort((a, b) => (getDueDate(a)?.getTime() ?? Infinity) - (getDueDate(b)?.getTime() ?? Infinity)
    || a.title.localeCompare(b.title));

const groupByAssignment = (tasks: Task[]) => {
  const groups = new Map<string, Task[]>();
  tasks.forEach(task => {
    const assignment = task.assignment || 'Unassigned';
    if (!groups.has(assignment)) {
      groups.set(assignment, []);
    }
    groups.get(assignment)!.push(task);
  });
  return Array.from(groups.entries());
};

type BucketId = 'overdue' | 'today' | 'tomorrow' | 'thisWeek' | 'nextWeek' | 'later' | 'none';

const BUCKETS: { id: BucketId; label: string; tone: string }[] = [
  { id: 'overdue', label: 'Overdue', tone: 'text-red-400' },
  { id: 'today', label: 'Today', tone: 'text-green-500' },
  { id: 'tomorrow', label: 'Tomorrow', tone: 'text-(--accent-primary)' },
  { id: 'thisWeek', label: 'This week', tone: 'text-green-500' },
  { id: 'nextWeek', label: 'Next week', tone: 'text-(--accent-primary)' },
  { id: 'later', label: 'Later', tone: 'text-(--text-secondary)' },
  { id: 'none', label: 'No date', tone: 'text-(--text-secondary)' },
];

const PendingTasks = ({ fillHeight = false }: { fillHeight?: boolean }) => {
  const { isLoggedIn, isAuthLoading, user } = useAuth();
  const { t } = useTranslation();
  const subjectColors = useSubjectColorStore(state => state.colors);
  const { navigateTo } = useNavigation();
  const { busy, editTask, toggleTask, requestDelete, openContextMenu, modals } = useSessionTaskActions('pending');
  const [ignoredByUser, setIgnoredByUser] = useLocalStorage<Record<string, string[]>>('session.pendingTasks.ignored', {});
  const userKey = user?.id || 'demo';
  const ignored = Array.isArray(ignoredByUser?.[userKey]) ? ignoredByUser[userKey]! : [];
  const { tasks, loading, error } = useTasks();
  const { currentWorkspace, workspaces } = useWorkspace();
  const [collapsedByUser, setCollapsedByUser] = useLocalStorage<Record<string, string[]>>('session.pendingTasks.collapsed', {});
  const collapsed = Array.isArray(collapsedByUser?.[userKey]) ? collapsedByUser[userKey]! : [];
  const toggleCollapsed = (key: string) => {
    setCollapsedByUser(previous => {
      const current = Array.isArray(previous?.[userKey]) ? previous[userKey]! : [];
      return { ...previous, [userKey]: current.includes(key) ? current.filter(k => k !== key) : [...current, key] };
    });
  };
  // Grouping by workspace/course was removed from the UI: always group by date
  const groupBy = 'date' as 'date' | 'workspace';
  const showWorkspace =!!currentWorkspace && (currentWorkspace.isAll || currentWorkspace.id === 'all');
  const workspaceNames = useMemo(() => new Map((workspaces || []).map((w: any) => [w.id, w.name as string])), [workspaces]);
  const fetchTasks = useFetchTasks();
  // "+" opens the new-task form right here, same as the floating island's quick add
  const goAddTask = () => editTask(null);
  const workspacePending = useMemo(() => getPendingTasks((isLoggedIn ? tasks : getDemoTasks()).filter(task =>
    currentWorkspace ? currentWorkspace.isAll || currentWorkspace.id === 'all' || task.workspace_id === currentWorkspace.id : !task.workspace_id
  )), [isLoggedIn, tasks, currentWorkspace]);
  const pending = workspacePending.filter(task => !ignored.includes(task.id));
  const hiddenCount = workspacePending.length - pending.length;
  const sections = useMemo(() => {
    if (!showWorkspace) return [{ id: 'current', name: '', tasks: pending }];
    const map = new Map<string, Task[]>();
    pending.forEach(task => {
      const key = task.workspace_id || 'none';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(task);
    });
    return Array.from(map.entries()).map(([id, list]) => ({
      id,
      name: workspaceNames.get(id) || t('session.pendingTasks.noWorkspace', { defaultValue: 'No workspace' }),
      tasks: list,
    }));
  }, [pending, showWorkspace, workspaceNames, t]);

  // Date mode: Overdue / Today / Tomorrow / This week / Next week / Later / No date
  const dateBuckets = useMemo(() => {
    const now = new Date();
    const todayStart = startOfDay(now);
    const endThisWeek = endOfWeek(now, { weekStartsOn: 1 });
    const endNextWeek = endOfWeek(addWeeks(now, 1), { weekStartsOn: 1 });
    const map = new Map<BucketId, Task[]>();
    pending.forEach(task => {
      const due = getDueDate(task);
      let id: BucketId;
      if (!due) id = 'none';
      else if (isBefore(startOfDay(due), todayStart)) id = 'overdue';
      else if (isToday(due)) id = 'today';
      else if (isTomorrow(due)) id = 'tomorrow';
      else if (due <= endThisWeek) id = 'thisWeek';
      else if (due <= endNextWeek) id = 'nextWeek';
      else id = 'later';
      if (!map.has(id)) map.set(id, []);
      map.get(id)!.push(task);
    });
    return BUCKETS.filter(bucket => map.has(bucket.id)).map(bucket => ({ ...bucket, tasks: map.get(bucket.id)! }));
  }, [pending]);

  const ignoreTask = (task: Task) => {
    setIgnoredByUser(previous => ({ ...previous, [userKey]: [...ignored, task.id] }));
    track('session_pending_task_ignore');
  };

  const restoreIgnored = () => {
    const ids = new Set(workspacePending.map(task => task.id));
    setIgnoredByUser(previous => ({ ...previous, [userKey]: ignored.filter(id => !ids.has(id)) }));
    track('session_pending_task_restore');
  };

  useEffect(() => {
    if (isLoggedIn && !isAuthLoading) void fetchTasks(undefined, true);
  }, [isLoggedIn, isAuthLoading, fetchTasks, currentWorkspace?.id]);

  // One task row. In date mode it also shows which assignment / workspace the task belongs to.
  const renderTask = (task: Task, showContext = false) => {
    const due = getDueDate(task);
    const overdue = due && isBefore(startOfDay(due), startOfDay(new Date()));
    // Days until the due date (negative = overdue), counted in calendar days
    const daysLeft = due ? differenceInCalendarDays(startOfDay(due), startOfDay(new Date())) : null;
    const remaining = daysLeft === null
      ? null
      : daysLeft < 0
        ? t('session.pendingTasks.overdueBy', { count: -daysLeft })
        : daysLeft === 0
          ? t('session.pendingTasks.dueToday')
          : daysLeft === 1
            ? t('session.pendingTasks.dueTomorrow')
            : t('session.pendingTasks.daysLeft', { count: daysLeft });
    const urgency = daysLeft === null
      ? 'text-(--text-secondary)'
      : daysLeft < 0
        ? 'text-red-400'
        : daysLeft <= 1
          ? 'text-amber-400'
          : 'text-(--text-secondary)';
    const subjectColor = task.assignment ? subjectColors[task.assignment] : undefined;
    // Boxed row like the Tasks page items: ring checkbox · title over due date · subject on the right
    return (
      <li key={task.id} onContextMenu={e => openContextMenu(e, task)} className="group relative shrink-0 flex items-center gap-3 rounded-2xl border border-(--text-primary)/12 bg-(--text-primary)/6 px-3.5 py-3 hover:bg-(--text-primary)/10">
        <button
          onClick={() => void toggleTask(task)}
          disabled={busy !== null}
          aria-label={t('session.pendingTasks.completeAria', { title: task.title })}
          className={`flex size-6 shrink-0 items-center justify-center rounded-full ring-2 ring-inset disabled:opacity-50 ${
            overdue ? 'ring-red-400/80 hover:ring-red-400' : 'ring-(--text-secondary)/50 hover:ring-(--accent-primary)'
          }`}
        />
        <div className="min-w-0 flex-1">
          <button onClick={() => editTask(task)} className="block w-full truncate text-left text-[17px] font-semibold leading-snug tracking-tight text-(--text-primary)" title={task.title}>
            {task.title}
          </button>
          <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[14px] font-semibold leading-tight tracking-tight">
            <CalendarDays size={14} className="shrink-0 text-(--text-secondary)" />
            <span className="text-(--text-secondary)">{due ? format(due, 'EEE d MMM') : t('common.noDueDate')}</span>
            {remaining && (
              <>
                <span className="text-(--text-secondary)/50" aria-hidden="true">·</span>
                <span className={urgency}>{remaining}</span>
              </>
            )}
          </p>
        </div>
        {task.assignment && (
          <div className="flex max-w-[40%] shrink-0 flex-col items-end text-right">
            <span
              className="max-w-full truncate text-[14px] font-semibold tracking-tight text-(--accent-primary)"
              style={subjectColor ? { color: subjectColor } : undefined}
              title={task.assignment}
            >
              {task.assignment}
            </span>
            {showContext && showWorkspace && task.workspace_id && workspaceNames.get(task.workspace_id) && (
              <span className="max-w-full truncate text-[12px] font-semibold tracking-tight text-(--text-secondary)">{workspaceNames.get(task.workspace_id)}</span>
            )}
          </div>
        )}
        {/* Actions: always visible on touch, revealed on hover/focus with a mouse */}
        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5 rounded-full bg-[color-mix(in_srgb,var(--text-primary)_16%,var(--bg-primary))] p-0.5 shadow-md [@media(hover:hover)]:pointer-events-none [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:pointer-events-auto [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:pointer-events-auto [@media(hover:hover)]:group-focus-within:opacity-100">
          <button onClick={() => editTask(task)} disabled={busy !== null} aria-label={t('session.pendingTasks.editAria', { title: task.title })} className="flex h-7 w-7 items-center justify-center rounded-full text-(--text-secondary) hover:bg-(--text-primary)/10 hover:text-(--text-primary) disabled:opacity-50"><Pencil size={14} /></button>
          <button onClick={() => ignoreTask(task)} disabled={busy !== null} aria-label={t('session.pendingTasks.ignoreAria', { title: task.title })} className="flex h-7 w-7 items-center justify-center rounded-full text-(--text-secondary) hover:bg-(--text-primary)/10 hover:text-(--text-primary) disabled:opacity-50"><EyeOff size={14} /></button>
          <button onClick={() => requestDelete(task)} disabled={busy !== null} aria-label={t('session.pendingTasks.deleteAria', { title: task.title })} className="flex h-7 w-7 items-center justify-center rounded-full text-red-400 hover:bg-red-400/15 disabled:opacity-50"><Trash2 size={14} /></button>
        </div>
      </li>
    );
  };

  return (
    <section aria-labelledby="pending-tasks-title" className={`w-full h-full min-h-0 ${fillHeight ? 'max-h-[700px] xl:max-h-none' : 'max-h-[700px]'} overflow-hidden flex flex-col border border-(--text-primary)/15 rounded-3xl p-5`}>
      {/* No header: the card is just the list, with an "Add task" row pinned to its bottom */}
      <h3 id="pending-tasks-title" className="sr-only">{t('session.pendingTasks.title')}</h3>
      {hiddenCount > 0 && (
        <ActionTooltip content={t('session.pendingTasks.restoreIgnoredTooltip')}>
          <button onClick={restoreIgnored} className="mb-3 min-h-11 text-xs text-(--accent-primary)">{t('session.pendingTasks.restoreIgnored', { count: hiddenCount })}</button>
        </ActionTooltip>
      )}
      {isLoggedIn && error && (
        <div role="alert" className="flex items-center justify-between gap-2 text-sm text-(--text-secondary) mb-3">
          <span>{t('session.pendingTasks.error')}</span>
          <ActionTooltip content={t('session.pendingTasks.retryTooltip')}>
            <button onClick={() => void fetchTasks(undefined, true)} aria-label={t('session.pendingTasks.retry')} className="p-3 shrink-0"><RefreshCw size={16} /></button>
          </ActionTooltip>
        </div>
      )}
      {(isAuthLoading || (isLoggedIn && loading)) && pending.length === 0 ? (
        <p role="status" className="flex-1 py-6 flex items-center justify-center text-sm text-(--text-secondary)">{t('session.pendingTasks.loading')}</p>
      ) : isLoggedIn && tasks.length === 0 ? (
        <div className="flex-1 py-6 flex flex-col items-center justify-center gap-4 text-center text-(--text-secondary)">
          <ListTodo size={28} className="text-(--accent-primary)" />
          <p className="max-w-xs text-sm">{t('session.pendingTasks.emptyFirst', { defaultValue: 'No tasks yet. Go to the Tasks page to create your first task.' })}</p>
          <button
            type="button"
            onClick={() => navigateTo('tasks')}
            className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-(--accent-primary) transition-colors hover:bg-(--accent-primary)/15"
          >
            {t('session.pendingTasks.goToTasks', { defaultValue: 'Go to Tasks' })}
          </button>
        </div>
      ) : pending.length === 0 ? (
        <div className="flex-1 py-6 flex flex-col items-center justify-center gap-2 text-(--text-secondary)">
          <CheckCircle2 size={24} className="text-(--accent-primary)" />
          <p className="text-sm">{hiddenCount ? t('session.pendingTasks.allIgnored') : t('session.pendingTasks.allCaughtUp')}</p>
        </div>
      ) : (
        <div className="hide-scrollbar flex-1 min-h-0 overflow-y-auto flex flex-col gap-3">
          {groupBy === 'date' ? dateBuckets.map(bucket => {
            const bucketKey = `dt:${bucket.id}`;
            const bucketCollapsed = collapsed.includes(bucketKey);
            return (
              <div key={bucket.id} className="flex shrink-0 flex-col gap-2">
                <button
                  type="button"
                  onClick={() => toggleCollapsed(bucketKey)}
                  aria-expanded={!bucketCollapsed}
                  className="flex h-7 w-full items-center gap-2 px-1.5 text-left"
                >
                  {bucketCollapsed ? <ChevronRight size={14} className="shrink-0 text-(--text-secondary)" /> : <ChevronDown size={14} className="shrink-0 text-(--text-secondary)" />}
                  <span className={`truncate text-xs font-bold uppercase tracking-wider ${bucket.tone}`}>
                    {t(`session.pendingTasks.bucket.${bucket.id}`, { defaultValue: bucket.label })}
                  </span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-(--text-secondary)">{bucket.tasks.length}</span>
                </button>
                <ul className={`flex flex-col space-y-2.5 ${bucketCollapsed ? 'hidden' : ''}`}>
                  {bucket.tasks.map(task => renderTask(task, true))}
                </ul>
              </div>
            );
          }) : sections.map(section => (
            <div key={section.id} className={showWorkspace ? 'flex shrink-0 flex-col gap-2 rounded-2xl bg-(--bg-primary)/25 p-2' : 'flex shrink-0 flex-col gap-3'}>
              {showWorkspace && (
                <button
                  type="button"
                  onClick={() => toggleCollapsed(`ws:${section.id}`)}
                  aria-expanded={!collapsed.includes(`ws:${section.id}`)}
                  className="flex h-8 w-full items-center gap-2 px-1.5 text-left"
                >
                  {collapsed.includes(`ws:${section.id}`) ? <ChevronRight size={16} className="shrink-0 text-(--text-secondary)" /> : <ChevronDown size={16} className="shrink-0 text-(--text-secondary)" />}
                  <Layers size={16} className="shrink-0 text-(--accent-primary)" />
                  <h4 className="truncate text-sm font-bold text-(--text-primary)">{section.name}</h4>
                  <span className="shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold bg-(--accent-primary)/15 text-(--accent-primary)">{section.tasks.length}</span>
                </button>
              )}
              {!(showWorkspace && collapsed.includes(`ws:${section.id}`)) && groupByAssignment(section.tasks).map(([assignment, tasks]) => {
                const assignmentKey = `as:${section.id}:${assignment}`;
                const assignmentCollapsed = collapsed.includes(assignmentKey);
                return (
            <div key={assignment} className={`flex flex-col gap-2 ${showWorkspace ? 'pb-1' : ''}`}>
              {/* Assignment Header */}
              <button
                type="button"
                onClick={() => toggleCollapsed(assignmentKey)}
                aria-expanded={!assignmentCollapsed}
                className="flex h-7 w-full items-center gap-2 px-1.5 text-left"
              >
                {assignmentCollapsed ? <ChevronRight size={14} className="shrink-0 text-(--text-secondary)" /> : <ChevronDown size={14} className="shrink-0 text-(--text-secondary)" />}
                <span
                  className="text-xs font-bold uppercase tracking-wider text-(--accent-primary) truncate"
                  style={subjectColors[assignment] ? { color: subjectColors[assignment] } : undefined}
                >
                  {assignment}
                </span>
                <span className="shrink-0 text-xs font-semibold tabular-nums text-(--text-secondary)">{tasks.length}</span>
              </button>
              {/* Tasks List */}
              <ul className={`flex flex-col space-y-2.5 ${assignmentCollapsed ? 'hidden' : ''}`}>
                {tasks.map(task => renderTask(task))}
              </ul>
            </div>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {/* Add task: flush with the bottom of the card, separated from the list by a top border */}
      <button
        type="button"
        onClick={goAddTask}
        className="-mx-5 -mb-5 mt-3 flex shrink-0 items-center gap-3.5 border-t border-(--text-primary)/15 px-5 py-4 text-left text-[16px] font-medium text-(--text-secondary) transition-colors hover:text-(--accent-primary)"
      >
        <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center">
          <Plus size={20} />
        </span>
        {t('session.pendingTasks.addTask', { defaultValue: 'Add task' })}
      </button>

      {modals}
    </section>
  );
};

export default PendingTasks;
