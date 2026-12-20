import { CalendarOff, Repeat, Sparkles, Wand2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { parseDateForDB, to12Hour, to24Hour } from '@/shared/utils/timeUtils';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import AutocompleteInput from '@/shared/components/modals/AutocompleteInput';
import DeadlinePicker, { type DeadlineValue } from '@/features/tasks/components/DeadlinePicker';
import WorkspaceDropdown from '@/features/workspaces/components/WorkspaceDropdown';
import BaseModal from '@/shared/components/modals/BaseModal';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { taskFormSchema, type TaskFormValues } from '@/schemas/taskForm';
import { useTaskSubmit } from '@/features/tasks/hooks/useTaskSubmit';
import { useTasks } from '@/store/appStore';

// The Tiptap editor is heavy: load it when the form opens, not with the app (or the landing page)
const MarkdownWysiwyg = lazy(() => import('@/shared/components/editor/MarkdownWysiwyg'));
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
};
const DIFFICULTY_OPTIONS = [{
  value: 'easy',
  label: 'Easy',
  activeClass: 'bg-[#00FF41]/15 text-[#00FF41]'
}, {
  value: 'medium',
  label: 'Medium',
  activeClass: 'bg-[#00BFFF]/15 text-[#00BFFF]'
}, {
  value: 'hard',
  label: 'Hard',
  activeClass: 'bg-[#FF003C]/15 text-[#FF003C]'
}] as const;
const TaskForm = ({
  initialWorkspaceId = null,
  initialAssignment = null,
  initialTask = null,
  initialDeadline = null,
  focusOnDate = false,
  onClose,
  onTaskCreated,
  onSwitchToAI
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
    description: initialTask?.description || '',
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
  const renderTabSelector = () => <div className="w-full flex justify-center mb-4">
      <div className="flex items-center gap-1 bg-(--bg-secondary) rounded-lg p-1">
        <span className="flex items-center gap-1.5 px-4 py-2 rounded-md text-base font-medium bg-(--bg-primary) text-(--text-primary) shadow-sm">
          <Wand2 size={16} />
          Manual
        </span>
        <button type="button" className="flex items-center gap-1.5 px-4 py-2 rounded-md text-base font-medium text-(--text-secondary) hover:text-(--text-primary) transition-colors" onClick={() => onSwitchToAI?.()}>
          <Sparkles size={16} />
          Auto (AI)
        </button>
      </div>
    </div>;
  const renderDifficultySelector = () => {
    return <div>
        <label className="block text-sm font-medium text-(--text-secondary) mb-1.5">Difficulty</label>
        <div className="flex rounded-lg border-ui border-(--border-primary) overflow-hidden divide-x divide-(--border-primary)">
          {DIFFICULTY_OPTIONS.map(option => {
            const isSelected = option.value === formData.difficulty;
            return <button key={option.value} type="button" onClick={() => handleChange('difficulty', option.value)} className={`flex-1 px-3 py-2 text-sm font-medium transition-all ${isSelected ? `${option.activeClass} font-semibold` : 'text-(--text-secondary) hover:text-(--text-primary) hover:bg-(--bg-secondary)'}`}>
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

  const renderToggleChip = (active: boolean, icon: ReactNode, label: string, onToggle: () => void) => <button type="button" aria-pressed={active} onClick={onToggle} className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border-ui text-sm font-medium whitespace-nowrap transition-colors ${active ? 'border-(--accent-primary) text-(--accent-primary) bg-(--accent-primary)/10' : 'border-(--border-primary) text-(--text-secondary) hover:text-(--text-primary) hover:bg-(--bg-secondary)'}`}>
      {icon}
      {label}
    </button>;

  // "Repeat weekly" and "No deadline" share the same chip style and sit together
  const renderScheduleToggles = () => <div className="flex flex-wrap items-center gap-2">
      {renderToggleChip(!!formData.isRecurring, <Repeat size={16} />, 'Repeat weekly', () => {
      form.clearErrors('recurrence' as keyof TaskFormValues);
      handleChange('isRecurring', !formData.isRecurring);
    })}
      {!formData.isRecurring && renderToggleChip(!!formData.noDeadline && !formData.deadline, <CalendarOff size={16} />, 'No deadline', () => handleDeadlineChange({
      deadline: '',
      time: null,
      noDeadline: !(formData.noDeadline && !formData.deadline)
    }))}
    </div>;

  const renderRecurrenceSection = () => <div>
      {formData.isRecurring && <div>
          <p className="text-sm text-(--text-secondary) mb-2">Repeat on:</p>
          <div className="flex flex-wrap gap-1">
            {WEEKDAY_VALUES.map((d, i) => <label key={d} className={`inline-flex items-center justify-center w-12 h-12 rounded-lg cursor-pointer transition-all text-base font-medium ${(formData.recurrence_weekdays || []).includes(d) ? 'border-ui border-(--accent-primary) text-(--accent-primary) font-semibold bg-transparent' : 'border-ui border-(--border-primary) text-(--text-secondary) hover:bg-(--bg-secondary) hover:text-(--text-primary)'}`}>
                <input type="checkbox" className="sr-only" checked={(formData.recurrence_weekdays || []).includes(d)} onChange={e => {
            form.clearErrors('recurrence' as keyof TaskFormValues);
            const current = (formData.recurrence_weekdays || []) as number[];
            const next = e.target.checked ? [...current, d].sort((a, b) => a - b) : current.filter(x => x !== d);
            handleChange('recurrence_weekdays', next);
          }} />
                {WEEKDAY_LABELS[i]}
              </label>)}
          </div>
          {displayErrors.recurrence_weekdays && <p className="mt-1 text-base text-red-500">{displayErrors.recurrence_weekdays}</p>}
          {recurrenceError && <p className="mt-2 text-base text-red-500">{recurrenceError}</p>}
        </div>}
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

  const renderStartTimeInput = () => {
    return <div className="w-full">
        <label className="block text-sm font-medium text-(--text-secondary) mb-1">Start time</label>
        <div className="relative flex items-center w-full">
          <input type="time" onClick={e => { try { e.currentTarget.showPicker(); } catch { /* picker already open or unsupported */ } }} value={formData.start_at ? formData.start_at.slice(0, 5) : ''} onChange={e => {
          const v = e.target.value; // HH:MM (24h)
          setIsManualTimeUpdate(true);
          handleChange('start_at', v ? `${v}:00` : null);
          setDisplayStartTime(v ? to12Hour(v) : '');
          setTimeout(() => setIsManualTimeUpdate(false), 100);
        }} className="w-full px-3 py-2 bg-(--bg-primary) border-ui border-(--border-primary) rounded-lg text-(--text-primary) focus:outline-none focus:border-(--accent-primary) transition-all leading-6" />
        </div>
        {displayErrors.start_at && <p className="mt-1 text-base text-red-500">{displayErrors.start_at}</p>}
      </div>;
  };
  const renderEndTimeInput = () => {
    return <div className="w-full">
        <label className="block text-sm font-medium text-(--text-secondary) mb-1">{formData.isRecurring ? 'End Time' : 'Deadline'}</label>
        <div className="relative flex items-center w-full">
          <input type="time" onClick={e => { try { e.currentTarget.showPicker(); } catch { /* picker already open or unsupported */ } }} value={formData.end_at ? formData.end_at.slice(0, 5) : ''} onChange={e => {
          const v = e.target.value;
          setIsManualTimeUpdate(true);
          handleChange('end_at', v ? `${v}:00` : null);
          setDisplayEndTime(v ? to12Hour(v) : '');
          setTimeout(() => setIsManualTimeUpdate(false), 100);
        }} className="w-full px-3 py-2 bg-(--bg-primary) border-ui border-(--border-primary) rounded-lg text-(--text-primary) focus:outline-none focus:border-(--accent-primary) transition-all leading-6" />
        </div>
        {displayErrors.end_at && <p className="mt-1 text-base text-red-500">{displayErrors.end_at}</p>}
      </div>;
  };
  return <BaseModal isOpen={true} onClose={onClose} title={modalTitle} maxWidth="max-w-2xl" showCloseButton={true}>
      {renderTabSelector()}

      <form onSubmit={handleSubmit} className="space-y-4" onKeyDown={e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        const activeElement = document.activeElement;

        // Check if focused on text inputs (title, assignment, time inputs)
        const isTextInput = (activeElement instanceof HTMLInputElement && (activeElement.type === 'text' || activeElement.type === 'time')) || activeElement?.id === 'title' || activeElement?.id === 'assignment';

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
        {/* Main Content - Single Column */}
        <div className="max-w-2xl mx-auto space-y-4">
          {/* Title and Subject */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className={initialAssignment ? 'sm:col-span-2' : ''}>
              <label htmlFor="title" className="block text-sm font-medium text-(--text-secondary) mb-1">
                Title:
              </label>
              <textarea id="title" ref={titleRef} rows={1} value={formData.title} onChange={e => handleChange('title', e.target.value)} className={`w-full px-3 py-2 bg-(--bg-primary) border-ui ${displayErrors.title ? 'border-red-500' : 'border-(--border-primary)'} rounded-lg text-(--text-primary) placeholder-(--text-secondary) focus:outline-none focus:border-(--accent-primary) transition-all resize-none overflow-hidden leading-6`} required placeholder="Enter task title" />
              {displayErrors.title && <p className="mt-1 text-base text-red-500">{displayErrors.title}</p>}
            </div>

            {!initialAssignment && <div>
                <label htmlFor="assignment" className="block text-sm font-medium text-(--text-secondary) mb-1">
                  Assignment:
                </label>
                <AutocompleteInput id="assignment" value={formData.assignment} onChange={value => handleChange('assignment', value)} error={displayErrors.assignment} required placeholder="Enter assignment name" suggestions={uniqueAssignments} />
              </div>}
          </div>

          {/* Workspace (new tasks only) */}
          {!initialTask && selectableWorkspaces.length > 0 && <div>
              <label htmlFor="workspace" className="block text-sm font-medium text-(--text-secondary) mb-1">
                Workspace:
              </label>
              <WorkspaceDropdown id="workspace" workspaces={selectableWorkspaces} value={selectedWorkspace?.id} onChange={setSelectedWorkspace} />
            </div>}

          {/* Difficulty and Date */}
          <div className="space-y-4">
            {!formData.isRecurring ? <div className="space-y-4">
                <div>
                  {renderDifficultySelector()}
                </div>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <label className="block text-sm font-medium text-(--text-secondary)">Deadline</label>
                    {renderScheduleToggles()}
                  </div>
                  {renderDeadlinePicker()}
                </div>
              </div> : <div className="space-y-4">
                {renderDifficultySelector()}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="block text-sm font-medium text-(--text-secondary)">Schedule</span>
                  {renderScheduleToggles()}
                </div>
                {/* Recurring tasks always show start/end time */}
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="sm:flex-1">
                    {renderStartTimeInput()}
                  </div>
                  <div className="sm:flex-1">
                    {renderEndTimeInput()}
                  </div>
                </div>
                {/* Weekday selector — full width, right below the time fields */}
                <div className="w-full">
                  {renderRecurrenceSection()}
                </div>
              </div>}

          </div>

          {/* Description — Tab moves focus out of the editor instead of indenting */}
          <div className="min-h-[120px]" onKeyDown={e => {
            if (e.key !== 'Tab') return;
            const target = e.target as HTMLElement;
            if (!target.closest('.ProseMirror')) return;
            e.preventDefault();
            const focusables = Array.from(document.querySelectorAll<HTMLElement>(
              '.BaseModal [role="dialog"] input:not([type="hidden"]):not([disabled]), .BaseModal [role="dialog"] textarea:not([disabled]), .BaseModal [role="dialog"] button:not([disabled]), .BaseModal [role="dialog"] [tabindex="0"]'
            )).filter(el => el.offsetParent !== null);
            const idx = focusables.indexOf(target);
            const next = focusables[idx + (e.shiftKey ? -1 : 1)] ?? focusables[e.shiftKey ? focusables.length - 1 : 0];
            next?.focus();
          }}>
            <label className="block text-sm font-medium text-(--text-secondary) mb-1">
              Description (Supports Markdown)
            </label>
            <Suspense fallback={<div className="min-h-32" />}>
              <MarkdownWysiwyg initialTitle={formData.title} initialBody={formData.description} onChange={({
              body
            }) => handleChange('description', body)} showTitleInput={false} variant="tasks" className="min-h-full" />
            </Suspense>
            {displayErrors.description && <p className="mt-1 text-base text-red-500">{displayErrors.description}</p>}
          </div>

        </div>

        <div className="flex justify-end gap-2 mt-6 mb-4">
          <button type="button" onClick={handleCancel} className="px-4 py-2 rounded-lg text-(--text-secondary) hover:text-(--text-primary) hover:bg-(--bg-secondary) transition-colors text-base font-medium">
            Cancel
          </button>
          <button type="submit" className="px-5 py-2 rounded-lg border-ui border-(--accent-primary) text-(--accent-primary) hover:bg-(--accent-primary)/10 transition-colors text-base font-semibold flex items-center gap-2">
            {initialTask ? 'Save Changes' : 'Add Task'}
          </button>
        </div>
      </form>
    </BaseModal>;
};
export default TaskForm;