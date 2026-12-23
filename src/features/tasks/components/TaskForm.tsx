import { CalendarDays, CalendarOff, Repeat, Sparkles, Wand2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { parseDateForDB, to12Hour, to24Hour } from '@/shared/utils/timeUtils';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import AutocompleteInput from '@/shared/components/modals/AutocompleteInput';
import TimeInput from '@/shared/components/ui/TimeInput';
import DeadlinePicker, { type DeadlineValue } from '@/features/tasks/components/DeadlinePicker';
import WorkspaceDropdown from '@/features/workspaces/components/WorkspaceDropdown';
import BaseModal from '@/shared/components/modals/BaseModal';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { taskFormSchema, type TaskFormValues } from '@/schemas/taskForm';
import { useTaskSubmit } from '@/features/tasks/hooks/useTaskSubmit';
import { useTasks } from '@/store/appStore';

// The Tiptap editor is heavy: load it when the form opens, not with the app (or the landing page)
/** Descriptions used to be rich text (HTML/markdown). The form now edits plain text: turn old HTML
 *  into readable lines (block ends and <br> become line breaks, tags dropped). */
const toPlainText = (value: string): string => {
  if (!value || !/<[a-z][\s\S]*>/i.test(value)) return value || '';
  const html = value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote|pre)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ');
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
};
import { useWorkspace } from '@/store/appStore';

type TaskFormProps = {
  initialWorkspaceId?: string | null;
  initialAssignment?: string | null;
  initialTask?: any | null;
  initialDeadline?: string | Date | null;
  focusOnDate?: boolean;
  onClose: () => void;
  onTaskCreated?: (id: string) => void;
  onSwitchToAI?: () => void;
  instant?: boolean;
};
/** Same fixed height for the Manual and AI forms, so switching tabs doesn't resize the modal */
export const TASK_MODAL_HEIGHT = 'sm:h-[min(46rem,90dvh)]';
const DIFFICULTY_OPTIONS = [{
  value: 'easy',
  label: 'Easy',
  activeClass: 'text-[#00C853]! dark:text-[#00FF41]!'
}, {
  value: 'medium',
  label: 'Medium',
  activeClass: 'text-[#0091EA]! dark:text-[#00BFFF]!'
}, {
  value: 'hard',
  label: 'Hard',
  activeClass: 'text-[#FF003C]!'
}] as const;
const TaskForm = ({
  initialWorkspaceId = null,
  initialAssignment = null,
  initialTask = null,
  initialDeadline = null,
  focusOnDate = false,
  onClose,
  onTaskCreated,
  onSwitchToAI,
  instant = false
}: TaskFormProps) => {
  const {
    saveTask
  } = useTaskSubmit();
  const workspace = useWorkspace();
  const {
    user
  } = useAuth();
  const {
    tasks
  } = useTasks();
  const {
    workspaces,
    currentWorkspace: activeWorkspace
  } = workspace;
  const titleRef = useRef<HTMLTextAreaElement>(null);

  // Local workspace state for this task only
  const [selectedWorkspace, setSelectedWorkspace] = useState(() => {
    // Opened from a workspace header: preselect that workspace
    const requested = initialWorkspaceId ? (workspaces || []).find((w: any) => w.id === initialWorkspaceId) : null;
    if (requested) return requested;
    // If current workspace is "All", select the first available workspace instead
    if (activeWorkspace?.id === 'all' && workspaces && workspaces.length > 0) {
      return workspaces[0];
    }
    return activeWorkspace;
  });

  // Status state
  const [selectedStatus] = useState(initialTask?.status || 'todo');
  const typedUser = user as any;
  const getInitialRecurrence = () => {
    if (initialTask?.recurrence_type === 'weekly' && Array.isArray(initialTask?.recurrence_weekdays)) return initialTask.recurrence_weekdays;

    // For new recurring tasks, pre-select the current day
    if (!initialTask && initialDeadline) {
      const deadlineDate = new Date(initialDeadline);
      const dayOfWeek = deadlineDate.getDay(); // 0 = Sunday, 1 = Monday, etc.
      return [dayOfWeek];
    }
    return [];
  };

  // Form State
  const initialFormState = {
    title: initialTask?.title || '',
    description: toPlainText(initialTask?.description || ''),
    deadline: getInitialDeadline(),
    // New tasks start without a date and must pick one (or explicitly "No deadline")
    noDeadline: initialTask ? !initialTask.deadline : false,
    start_at: getInitialStartTimeForForm(),
    end_at: getInitialEndTimeForForm(),
    difficulty: initialTask?.difficulty || 'medium',
    assignment: initialTask?.assignment || initialAssignment || '',
    isRecurring: !!(initialTask?.recurrence_type === 'weekly'),
    recurrence_weekdays: getInitialRecurrence()
  };
  // react-hook-form + zod (see schemas/taskForm.ts). The adapter below keeps the
  // formData / handleChange / errors shape the JSX already uses.
  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: initialFormState as TaskFormValues,
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });
  const formData = form.watch() as any;
  const hasInteracted = form.formState.isDirty;
  const errors: any = Object.fromEntries(
    Object.entries(form.formState.errors).map(([field, error]) => [field, String((error as { message?: string })?.message ?? '')])
  );
  const handleChange = useCallback((field: string, value: any) => {
    form.setValue(field as keyof TaskFormValues, value, {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    });
  }, [form]);

  // Reset when the task being edited changes (same behavior as the old useFormState)
  const initialFormKey = JSON.stringify(initialFormState);
  const lastInitialFormKey = useRef(initialFormKey);
  useEffect(() => {
    if (lastInitialFormKey.current !== initialFormKey) {
      lastInitialFormKey.current = initialFormKey;
      form.reset(initialFormState as TaskFormValues);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFormKey]);

  const recurrenceError = errors['recurrence'] || null;
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isEditingExistingTask = Boolean(initialTask);
  // Force hasSubmitted to be false initially (debug)
  useEffect(() => {
    if (hasSubmitted) {
      console.warn('hasSubmitted was true initially, forcing to false');
      setHasSubmitted(false);
    }
  }, []);

  // Only show errors after user has interacted with form or attempted to submit
  const displayErrors = hasInteracted || hasSubmitted ? errors : {};

  // Debug: Log the states to understand what's happening

  // Check for AI-generated task data
  useEffect(() => {
    const aiGeneratedTask = sessionStorage.getItem('aiGeneratedTask');
    if (aiGeneratedTask) {
      try {
        const taskData = JSON.parse(aiGeneratedTask);
        Object.entries(taskData).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            handleChange(key, value);
          }
        });
        sessionStorage.removeItem('aiGeneratedTask');
      } catch (error) {
        console.error('Error parsing AI generated task:', error);
      }
    }
  }, []);

  // Effects
  useEffect(() => {
    if (initialAssignment) {
      handleChange('assignment', initialAssignment);
    }
  }, [initialAssignment, handleChange]);

  // Handlers
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasSubmitted(true); // Mark that user has attempted to submit

    if (!(await form.trigger())) {
      return;
    }
    try {
      if (!typedUser) return;

      // Preserve provided times; convert later during saveTask
      const updatedFormData = {
        ...form.getValues()
      };
      const saved = await saveTask({
        formData: {
          ...updatedFormData,
          status: selectedStatus
        },
        userId: typedUser.id,
        initialTask,
        activeWorkspaceId: selectedWorkspace?.id ?? null,
        parseDateForDB: parseDateForDB
      });
      if (!initialTask && saved?.id && onTaskCreated) {
        onTaskCreated(saved.id);
      }

      // Clear calendar hour after successful save
      sessionStorage.removeItem('calendarTaskHour');
      onClose();
    } catch (error) {
      console.error('Error saving task:', error);
    }
  };
  const handleCancel = () => {
    // Blur any active editor to prevent focus issues
    if (document.activeElement instanceof HTMLElement && 'blur' in document.activeElement) {
      document.activeElement.blur();
    }

    // Clear calendar hour when closing
    sessionStorage.removeItem('calendarTaskHour');
    onClose();
  };

  // Helper Functions
  function getInitialDeadline(): string {
    if (initialDeadline) {
      if (typeof initialDeadline === 'string') {
        // If it's already a string, check if it's ISO format (contains 'T')
        // If it is, return date part only. If not (DD/MM/YYYY), return as is
        if (initialDeadline.includes('T')) {
          return initialDeadline.split('T')[0]!; // Return only date part for display
        }
        return initialDeadline;
      } else {
        // If it's a Date object, convert to date string
        const year = initialDeadline.getFullYear();
        const month = String(initialDeadline.getMonth() + 1).padStart(2, '0');
        const day = String(initialDeadline.getDate()).padStart(2, '0');
        return `${day}/${month}/${year}`;
      }
    }
    if (initialTask?.deadline) {
      // Extract date part from ISO string for display
      const taskDeadline = new Date(initialTask.deadline);
      const year = taskDeadline.getFullYear();
      const month = String(taskDeadline.getMonth() + 1).padStart(2, '0');
      const day = String(taskDeadline.getDate()).padStart(2, '0');
      return `${day}/${month}/${year}`;
    }
    // New tasks start without a date: the user has to pick one or choose "No deadline"
    return '';
  }
  function normalizeTaskTime(value: string | null | undefined): string | null {
    if (!value) return null;
    const trimmed = value.trim();
    let timePortion = trimmed;
    const isoMatch = trimmed.match(/^\d{4}-\d{2}-\d{2}T(.+)/);
    if (isoMatch?.[1]) {
      timePortion = isoMatch[1];
    } else {
      const spaceMatch = trimmed.match(/^\d{4}-\d{2}-\d{2}\s(.+)/);
      if (spaceMatch?.[1]) {
        timePortion = spaceMatch[1];
      }
    }

    // Remove timezone suffixes (+00, +00:00, -05, Z, etc.)
    timePortion = timePortion.replace(/[zZ]$/, '').split('+')[0]!.split('-')[0]!;
    const normalized = to24Hour(timePortion);
    if (normalized) {
      return `${normalized}:00`;
    }
    const parts = timePortion.split(':');
    if (parts.length >= 2) {
      const hours = parts[0];
      const minutes = parts[1];
      if (!Number.isNaN(Number(hours)) && !Number.isNaN(Number(minutes))) {
        return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00`;
      }
    }
    return null;
  }
  function getInitialStartTimeForForm(): string | null {
    if (initialTask?.start_at) {
      return normalizeTaskTime(initialTask.start_at);
    }

    // Check if there's a calendar hour set
    const calendarHour = sessionStorage.getItem('calendarTaskHour');
    if (calendarHour && !initialTask) {
      const hour = parseInt(calendarHour);
      return `${hour.toString().padStart(2, '0')}:00:00`;
    }

    // If there's no deadline, return null for new tasks
    if (!getInitialDeadline()) {
      return null;
    }
    return null;
  }
  function getInitialEndTimeForForm(): string | null {
    if (initialTask?.end_at) {
      return normalizeTaskTime(initialTask.end_at);
    }

    // Check if there's a calendar hour set
    const calendarHour = sessionStorage.getItem('calendarTaskHour');
    if (calendarHour && !initialTask) {
      const hour = parseInt(calendarHour) + 1; // End time 1 hour later
      return `${hour.toString().padStart(2, '0')}:00:00`;
    }

    // If there's no deadline, return null for new tasks
    if (!getInitialDeadline()) {
      return null;
    }
    return null;
  }
  // Computed values
  const uniqueAssignments = [...new Set(tasks.map((task: any) => task.assignment || 'No Subject').filter(a => a && a !== 'No Subject'))].sort();
  const selectableWorkspaces = (workspaces || []).filter((w: any) => w.id !== 'all');
  const modalTitle = initialTask ? 'Edit Task' : initialAssignment ? `Add Task for ${initialAssignment}` : 'Add Task';
  // Render Components
  // Manual / AI switch: small segmented control (selected segment = text color, others muted)
  const renderTabSelector = () => <div className="mb-3 flex justify-center">
      <div className="seg">
        <span className="seg-item is-active">
          <Wand2 size={14} />
          Manual
        </span>
        <button type="button" className="seg-item" onClick={() => onSwitchToAI?.()}>
          <Sparkles size={14} />
          Auto (AI)
        </button>
      </div>
    </div>;
  const renderDifficultySelector = () => {
    return <div>
        <div className="seg grid! w-full grid-cols-3">
          {DIFFICULTY_OPTIONS.map(option => {
            const isSelected = option.value === formData.difficulty;
            return <button key={option.value} type="button" aria-pressed={isSelected} onClick={() => handleChange('difficulty', option.value)} className={`seg-item ${isSelected ? option.activeClass : ''}`}>
              {option.label}
            </button>;
          })}
        </div>
        {displayErrors.difficulty && <p className="mt-1 text-sm text-red-500">{displayErrors.difficulty}</p>}
      </div>;
  };
  const handleDeadlineChange = ({ deadline, time, noDeadline }: DeadlineValue) => {
    if (noDeadline !== formData.noDeadline) handleChange('noDeadline', noDeadline);
    if (deadline !== formData.deadline) handleChange('deadline', deadline);
    if (!deadline) {
      handleChange('start_at', null);
      handleChange('end_at', null);
      setDisplayStartTime('');
      setDisplayEndTime('');
      return;
    }
    if (time && time !== formData.end_at) {
      // The due time is the end of the block; the block starts one hour earlier
      const [h = 0, m = 0] = time.split(':').map(Number);
      const startMinutes = Math.max(0, h * 60 + m - 60);
      const start = `${String(Math.floor(startMinutes / 60)).padStart(2, '0')}:${String(startMinutes % 60).padStart(2, '0')}:00`;
      setIsManualTimeUpdate(true);
      handleChange('start_at', start);
      handleChange('end_at', time);
      setTimeout(() => setIsManualTimeUpdate(false), 100);
    }
  };
  const renderDeadlinePicker = () => <DeadlinePicker deadline={formData.deadline || ''} time={formData.end_at || null} noDeadline={!!formData.noDeadline} error={displayErrors.deadline} autoOpen={focusOnDate} excludeTaskId={initialTask?.id} onChange={handleDeadlineChange} />;
  const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const WEEKDAY_VALUES = [1, 2, 3, 4, 5, 6, 0]; // Mon=1 ... Sun=0 (JS getDay())

  // One selector for the kind of date, in the app's segmented style: Deadline · Weekly · None
  const scheduleMode: 'deadline' | 'weekly' | 'none' = formData.isRecurring ? 'weekly' : formData.noDeadline && !formData.deadline ? 'none' : 'deadline';
  const setScheduleMode = (mode: 'deadline' | 'weekly' | 'none') => {
    if (mode === scheduleMode) return;
    form.clearErrors('recurrence' as keyof TaskFormValues);
    if (mode === 'weekly') {
      handleChange('isRecurring', true);
      return;
    }
    if (formData.isRecurring) handleChange('isRecurring', false);
    if (mode === 'none') handleDeadlineChange({ deadline: '', time: null, noDeadline: true });
    else if (formData.noDeadline) handleDeadlineChange({ deadline: formData.deadline || '', time: null, noDeadline: false });
  };
  const renderScheduleToggles = () => <div className="seg grid! w-full grid-cols-3" role="group" aria-label="Date type">
      {([
      ['deadline', <CalendarDays key="i" size={15} />, 'Deadline'],
      ['weekly', <Repeat key="i" size={15} />, 'Weekly'],
      ['none', <CalendarOff key="i" size={15} />, 'No date'],
    ] as const).map(([mode, icon, label]) => <button key={mode} type="button" aria-pressed={scheduleMode === mode} onClick={() => setScheduleMode(mode)} className="seg-item">
          {icon}
          {label}
        </button>)}
    </div>;

  // Local state for time inputs (12h format for display)
  const [, setDisplayStartTime] = useState(() => {
    if (initialFormState.start_at) {
      return to12Hour(initialFormState.start_at);
    }
    return '';
  });
  const [, setDisplayEndTime] = useState(() => {
    if (initialFormState.end_at) {
      return to12Hour(initialFormState.end_at);
    }
    return '';
  });

  // Flag to prevent useEffect from overriding manual adjustments
  const [isManualTimeUpdate, setIsManualTimeUpdate] = useState(false);

  // Sync display times when formData changes externally (but not during manual updates)
  useEffect(() => {
    if (formData.start_at && !isManualTimeUpdate) {
      setDisplayStartTime(to12Hour(formData.start_at));
    } else if (!formData.start_at && !isManualTimeUpdate) {
      setDisplayStartTime('');
    }
  }, [formData.start_at, isManualTimeUpdate]);
  useEffect(() => {
    if (formData.end_at && !isManualTimeUpdate) {
      setDisplayEndTime(to12Hour(formData.end_at));
    } else if (!formData.end_at && !isManualTimeUpdate) {
      setDisplayEndTime('');
    }
  }, [formData.end_at, isManualTimeUpdate]);

  // Update times when deadline changes
  useEffect(() => {
    if (isEditingExistingTask) return;
    if (formData.deadline) {
      // If deadline is set, ensure times are set
      if (!formData.start_at) {
        handleChange('start_at', '12:00:00');
        setDisplayStartTime('12:00 PM');
      }
      if (!formData.end_at) {
        handleChange('end_at', '13:00:00');
        setDisplayEndTime('1:00 PM');
      }
    } else {
      // If deadline is cleared, clear times
      handleChange('start_at', null);
      handleChange('end_at', null);
      setDisplayStartTime('');
      setDisplayEndTime('');
    }
  }, [formData.deadline, handleChange, isEditingExistingTask]);

  // Auto-grow title textarea to fit its content
  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = 'auto';
    // scrollHeight excludes borders; add them back so border-box doesn't squeeze the text
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  }, [formData.title]);

  // Weekly schedule, Apple Reminders/Calendar style: frequency presets, a row of day circles,
  // a grouped list with Starts / Ends, and a one-line summary.
  const renderWeeklySchedule = () => {
    const selected = ((formData.recurrence_weekdays || []) as number[]);
    const has = (d: number) => selected.includes(d);
    const setDays = (days: number[]) => {
      form.clearErrors('recurrence' as keyof TaskFormValues);
      handleChange('recurrence_weekdays', [...days].sort((a, b) => a - b));
    };
    const toggleDay = (d: number) => setDays(has(d) ? selected.filter(x => x !== d) : [...selected, d]);
    const same = (days: number[]) => days.length === selected.length && days.every(has);
    const PRESETS: { label: string; days: number[] }[] = [
      { label: 'Every day', days: [0, 1, 2, 3, 4, 5, 6] },
      { label: 'Weekdays', days: [1, 2, 3, 4, 5] },
      { label: 'Weekends', days: [0, 6] },
    ];
    const activePreset = PRESETS.find(p => same(p.days));
    const FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const orderedNames = WEEKDAY_VALUES.filter(has).map(d => FULL[d]!);
    const dayText = activePreset ? activePreset.label.toLowerCase()
      : orderedNames.length === 0 ? null
      : orderedNames.length === 1 ? `every ${orderedNames[0]}`
      : `every ${orderedNames.slice(0, -1).join(', ')} and ${orderedNames[orderedNames.length - 1]}`;
    const start = formData.start_at ? String(formData.start_at).slice(0, 5) : '';
    const end = formData.end_at ? String(formData.end_at).slice(0, 5) : '';
    const setTime = (field: 'start_at' | 'end_at', v: string) => {
      setIsManualTimeUpdate(true);
      handleChange(field, v ? `${v}:00` : null);
      (field === 'start_at' ? setDisplayStartTime : setDisplayEndTime)(v ? to12Hour(v) : '');
      setTimeout(() => setIsManualTimeUpdate(false), 100);
    };
    const timeClass = 'rounded-lg border-0 bg-(--text-primary)/8 px-2.5 py-1 text-right text-[17px] font-semibold tabular-nums tracking-tight text-(--text-primary) ring-1 ring-transparent transition-colors hover:bg-(--text-primary)/12 focus:outline-none focus:ring-(--accent-primary)/50';

    return <div className="space-y-4">
        {/* Frequency */}
        <div className="seg grid! w-full grid-cols-3">
          {PRESETS.map(p => <button key={p.label} type="button" aria-pressed={activePreset === p} onClick={() => setDays(p.days)} className="seg-item">
              {p.label}
            </button>)}
        </div>

        {/* Days across the full width; on = 2px accent ring + accent text (no fill, no 1px borders) */}
        <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Repeat on">
          {WEEKDAY_VALUES.map((d, i) => <button key={d} type="button" aria-pressed={has(d)} aria-label={FULL[d]} title={FULL[d]} onClick={() => toggleDay(d)} className={`mx-auto flex aspect-square w-full max-w-11 items-center justify-center rounded-full text-[15px] font-semibold leading-none tracking-normal transition-colors ${has(d) ? 'text-(--accent-primary) ring-2 ring-inset ring-(--accent-primary)' : 'text-(--text-secondary) hover:text-(--text-primary)'}`}>
              {WEEKDAY_LABELS[i]!.charAt(0)}
            </button>)}
        </div>

        {/* Times: grouped list, label left, value right */}
        <div className="divide-y divide-(--text-primary)/10 overflow-visible rounded-xl bg-(--text-primary)/5">
          <div className="flex items-center justify-between gap-3 px-3.5 py-2">
            <span className="text-[17px] font-semibold tracking-tight text-(--text-primary)">Starts</span>
            <TimeInput id="weekly-start" value={start} onChange={v => setTime('start_at', v)} className={timeClass} />
          </div>
          <div className="flex items-center justify-between gap-3 px-3.5 py-2">
            <span className="text-[17px] font-semibold tracking-tight text-(--text-primary)">Ends</span>
            <TimeInput id="weekly-end" value={end} onChange={v => setTime('end_at', v)} className={timeClass} />
          </div>
        </div>

        {/* Summary + errors */}
        <p className="px-1 text-[15px] tracking-tight text-(--text-secondary)">
          {dayText ? <>Repeats <span className="font-semibold text-(--text-primary)">{dayText}</span>{start && end ? ` · ${start}–${end}` : ''}</> : 'Pick the days it repeats on'}
        </p>
        {displayErrors.start_at && <p className="text-sm text-red-500">{displayErrors.start_at}</p>}
        {displayErrors.end_at && <p className="text-sm text-red-500">{displayErrors.end_at}</p>}
        {displayErrors.recurrence_weekdays && <p className="text-sm text-red-500">{displayErrors.recurrence_weekdays}</p>}
        {recurrenceError && <p className="text-sm text-red-500">{recurrenceError}</p>}
      </div>;
  };
  // Layout: grouped sections like an iOS sheet — Task (title, subject, workspace), Schedule,
  // Difficulty, Notes — with a footer (Cancel · Add). Logic and fields are unchanged.
  const sectionClass = "rounded-2xl border border-(--text-primary)/12";
  const captionClass = "mb-2 px-1 text-[15px] font-semibold tracking-tight text-(--text-secondary)";
  return <BaseModal isOpen={true} onClose={onClose} title={modalTitle} maxWidth="max-w-6xl" height={TASK_MODAL_HEIGHT} contentClassName="flex flex-col" animate={!instant} showCloseButton={true} footer={<>
          <button type="button" onClick={handleCancel} className="rounded-full px-4 py-2 text-[17px] font-semibold tracking-tight text-(--text-secondary) transition-colors hover:bg-(--text-primary)/8 hover:text-(--text-primary)">
            Cancel
          </button>
          <button type="submit" form="task-form" className="rounded-full px-5 py-2 text-[17px] font-semibold tracking-tight text-(--accent-primary) transition-colors hover:bg-(--accent-primary)/12">
            {initialTask ? 'Save Changes' : 'Add Task'}
          </button>
        </>}>
      {renderTabSelector()}

      <form id="task-form" onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col gap-4" onKeyDown={e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        const activeElement = document.activeElement;

        // Check if focused on text inputs (title, assignment, time inputs)
        const isTextInput = (activeElement instanceof HTMLInputElement && (activeElement.type === 'text' || activeElement.type === 'time')) || activeElement?.id === 'title' || activeElement?.id === 'assignment';
        if (activeElement?.id === 'description') return;

        // Check if focused in description editor (TipTap/ProseMirror)
        const isInDescription = activeElement instanceof HTMLElement && (activeElement.classList?.contains('ProseMirror') || activeElement.closest('.ProseMirror') !== null);

        // Submit form only if in text inputs, not in description editor
        if (isTextInput && !isInDescription) {
          e.preventDefault();
          e.stopPropagation();
          handleSubmit(e as any);
        }
      }
    }}>
        {/* Two balanced columns, no scroll:
            left = what (title, subject, workspace, difficulty) + a short description
            right = when (deadline / weekly schedule) */}
        <div className="grid flex-1 grid-cols-1 items-start gap-x-6 gap-y-4 lg:grid-cols-2 lg:grid-rows-[auto_1fr]">
        {/* Details: title on top, then one aligned row per property */}
        <section className="min-w-0 lg:col-start-1 lg:row-start-1">
          <p className={captionClass}>Task</p>
          <div className={`${sectionClass} divide-y divide-(--text-primary)/10`}>
            <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3 px-4 py-2.5 text-[17px] [&_input]:text-[17px] [&_textarea]:text-[17px] [&_button]:text-[17px]">
              <label htmlFor="title" className="text-[17px] font-semibold tracking-tight text-(--text-primary)">Title</label>
              <div className="min-w-0">
                <textarea id="title" ref={titleRef} rows={1} value={formData.title} onChange={e => handleChange('title', e.target.value)} className="block w-full resize-none overflow-hidden rounded-xl border-0 bg-(--text-primary)/6 px-3 py-2 ring-1 ring-transparent hover:bg-(--text-primary)/9 focus:bg-(--text-primary)/9 focus:outline-none focus:ring-(--accent-primary)/50 leading-6 tracking-tight text-(--text-primary) placeholder-(--text-secondary)/60" required placeholder="e.g. Finish the physics lab report" />
                {displayErrors.title && <p className="mt-1 text-sm text-red-500">{displayErrors.title}</p>}
              </div>
            </div>

            {!initialAssignment && <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3 px-4 py-2.5 text-[17px] [&_input]:text-[17px] [&_textarea]:text-[17px] [&_button]:text-[17px]">
                <label htmlFor="assignment" className="text-[17px] font-semibold tracking-tight text-(--text-primary)">Subject</label>
                <AutocompleteInput id="assignment" value={formData.assignment} onChange={value => handleChange('assignment', value)} error={displayErrors.assignment} required placeholder="e.g. Math" suggestions={uniqueAssignments} />
              </div>}

            {!initialTask && selectableWorkspaces.length > 0 && <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3 px-4 py-2.5 text-[17px] [&_input]:text-[17px] [&_textarea]:text-[17px] [&_button]:text-[17px]">
                <label htmlFor="workspace" className="text-[17px] font-semibold tracking-tight text-(--text-primary)">Workspace</label>
                <WorkspaceDropdown id="workspace" workspaces={selectableWorkspaces} value={selectedWorkspace?.id} onChange={setSelectedWorkspace} />
              </div>}

            <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3 px-4 py-2.5 text-[17px] [&_input]:text-[17px] [&_textarea]:text-[17px] [&_button]:text-[17px]">
              <span className="text-[17px] font-semibold tracking-tight text-(--text-primary)">Difficulty</span>
              {renderDifficultySelector()}
            </div>
          </div>
        </section>

        {/* Right column: when — deadline, or weekly times + weekdays */}
        <section className="flex min-w-0 flex-col self-stretch lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <p className={captionClass}>When</p>
          {/* Full height of the form; the type selector is always on top, its picker right below */}
          <div className={`${sectionClass} flex flex-1 flex-col gap-3 p-4`}>
            {renderScheduleToggles()}
            {/* "No date": nothing to pick, so nothing is shown */}
            {scheduleMode === 'weekly' ? renderWeeklySchedule() : scheduleMode === 'deadline' ? renderDeadlinePicker() : null}
          </div>
        </section>

        {/* Description: grows with its text and, on wide screens, fills the space left under Task */}
        <section className="flex min-w-0 flex-col self-stretch lg:col-start-1 lg:row-start-2">
          <label htmlFor="description" className={`block ${captionClass}`}>Description</label>
          <div className={`${sectionClass} flex flex-1 px-4 py-3`}>
            <textarea id="description" rows={3} value={formData.description || ''} onChange={e => handleChange('description', e.target.value)} placeholder="e.g. Chapters 3–5, exercises 1 to 12. Bring the formula sheet." className="block min-h-21 w-full flex-1 resize-none [field-sizing:content] lg:[field-sizing:fixed] border-0 bg-transparent text-[17px] leading-7 tracking-tight text-(--text-primary) placeholder-(--text-secondary)/60 focus:outline-none" />
          </div>
          {displayErrors.description && <p className="mt-1 text-sm text-red-500">{displayErrors.description}</p>}
        </section>
        </div>

      </form>
    </BaseModal>;
};
export default TaskForm;