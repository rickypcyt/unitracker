import { Check, Pencil, Repeat, Trash2 } from "lucide-react";
import { formatDateShort, getTimeRemainingString, parseDateFromString } from '@/shared/utils/dateUtils';

import React from 'react';
import { Task } from '@/types/taskStorage';
import ActiveTaskPill from '@/features/tasks/components/ActiveTaskPill';
import { useSubjectColor } from '@/features/tasks/subjectColors';
import { to12Hour } from '@/shared/utils/timeUtils';

// Helper para formatear días de recurrencia
const formatRecurrenceText = (weekdays: number[]) => {
    const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const selectedDays = weekdays.map(day => weekdayNames[day]);
    
    if (selectedDays.length === 0) return '';
    if (selectedDays.length === 1) return `Every ${selectedDays[0]}`;
    if (selectedDays.length === 7) return 'Every day';
    
    // Para múltiples días, mostrarlos separados por comas
    return `Every ${selectedDays.join(', ')}`;
};

// Helper para formatear rangos de tiempo de forma compacta: "8–9 AM" en vez de "08:00 AM - 09:00 AM"
const formatTimeRange = (startStr: string | undefined | null, endStr: string | undefined | null) => {
    if (!startStr) return '';
    const start12 = to12Hour(startStr);
    if (!endStr) return start12;
    const end12 = to12Hour(endStr);
    const startPeriod = start12.split(' ')[1] || '';
    const endPeriod = end12.split(' ')[1] || '';
    const startHM = start12.split(' ')[0] || '';
    const endHM = end12.split(' ')[0] || '';
    const startHour = startHM.split(':')[0] || '';
    const startMin = startHM.split(':')[1] || '';
    const endHour = endHM.split(':')[0] || '';
    const endMin = endHM.split(':')[1] || '';
    if (startPeriod === endPeriod) {
        const startLabel = startMin === '00' ? startHour : `${startHour}:${startMin}`;
        const endLabel = endMin === '00' ? endHour : `${endHour}:${endMin}`;
        return `${startLabel}\u2013${endLabel} ${startPeriod}`;
    }
    const startLabel = startMin === '00' ? `${startHour} ${startPeriod}` : `${startHM} ${startPeriod}`;
    const endLabel = endMin === '00' ? `${endHour} ${endPeriod}` : `${endHM} ${endPeriod}`;
    return `${startLabel} \u2013 ${endLabel}`;
};

// Helper para determinar el color del deadline
const getDeadlineColor = (dateStr: string) => {
    if (!dateStr) return 'text-(--text-secondary)'; // No deadline

    const date = parseDateFromString(dateStr);
    if (!date) return 'text-(--text-secondary)';
    const now = new Date();
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);

    // Get start of current week (Monday)
    const startOfWeek = new Date(today);
    const dayOfWeek = today.getDay();
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Sunday = 0, Monday = 1
    startOfWeek.setDate(today.getDate() - diffToMonday);

    // Get end of current week (Sunday)
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);

    // Get start of next week (Monday)
    const startOfNextWeek = new Date(startOfWeek);
    startOfNextWeek.setDate(startOfWeek.getDate() + 7);

    if (date < today) {
        // Overdue - Red
        return 'text-red-500';
    } else if (date >= startOfWeek && date <= endOfWeek) {
        // This week (Monday-Sunday) - Yellow
        return 'text-yellow-500';
    } else if (date >= startOfNextWeek) {
        // Next week or later - Secondary text color
        return 'text-(--text-secondary)';
    } else {
        // Between end of this week and start of next week (shouldn't happen but fallback)
        return 'text-(--text-secondary)';
    }
};

interface TaskItemProps {
    task: Task;
    onToggleCompletion: (id: string) => void;
    onDelete?: (id: string) => void;
    onEditTask: (task: Task) => void;
    onContextMenu: (e: React.MouseEvent, task: Task) => void;
    showAssignment?: boolean;
    assignmentLeftOfDate?: boolean;
    active?: boolean;
}

export const TaskItem: React.FC<TaskItemProps> = ({
    task,
    onToggleCompletion,
    onDelete,
    onEditTask,
    onContextMenu,
    showAssignment = false
}) => {
    const subjectColor = useSubjectColor(task.assignment);
    const getDifficultyColor = (difficulty: string, type: 'text' | 'bg' | 'border' = 'text') => {
        // type: 'text' | 'bg' | 'border'
        switch (difficulty?.toLowerCase()) {
            case 'easy':
                if (type === 'bg') return 'bg-green-500/15';
                if (type === 'border') return 'border-green-500';
                return 'text-green-500';
            case 'medium':
                if (type === 'bg') return 'bg-blue-500/15';
                if (type === 'border') return 'border-blue-500';
                return 'text-blue-500';
            case 'hard':
                if (type === 'bg') return 'bg-red-500/15';
                if (type === 'border') return 'border-red-500';
                return 'text-red-500';
            default:
                if (type === 'bg') return 'bg-(--bg-secondary)';
                if (type === 'border') return 'border-(--border-primary)';
                return 'text-(--text-secondary)';
        }
    };

    const handleToggleClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        e.preventDefault();
        onToggleCompletion(task.id);
    };


    const handleDoubleClick = (e: React.MouseEvent) => {
        e.stopPropagation(); // Prevent event from bubbling to parent
        onEditTask(task);
    };

    // Helper para extraer YYYY-MM-DD de un date string sin conversión de zona horaria
    const getDateOnlyString = (dateStr: string): string | null => {
        if (!dateStr) return null;
        const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match) return `${match[1]}-${match[2]}-${match[3]}`;
        // DD/MM/YYYY format
        const slashMatch = dateStr.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
        if (slashMatch && slashMatch[1] && slashMatch[2] && slashMatch[3]) {
            return `${slashMatch[3]}-${slashMatch[2].padStart(2, '0')}-${slashMatch[1].padStart(2, '0')}`;
        }
        return null;
    };

    // Helper para verificar si la tarea es para hoy (sin importar la hora)
    const isTaskForToday = (dateStr: string) => {
        if (!dateStr) return false;
        const dateOnly = getDateOnlyString(dateStr);
        if (!dateOnly) return false;
        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        return dateOnly === todayStr;
    };

    
    const hasDeadline = !!task.deadline && task.deadline !== '';
    const isWeekly = task.recurrence_type === 'weekly' && !!task.recurrence_weekdays?.length;
    const showSubject = !!(showAssignment && task.assignment);
    const hasMeta = showSubject || isWeekly || hasDeadline || (!task.completed && !!task.activetask);

    const deadlineColor = hasDeadline
        ? (isTaskForToday(task.deadline) ? 'text-green-500' : getDeadlineColor(task.deadline))
        : 'text-(--text-secondary)';
    const dot = <span aria-hidden className="text-(--text-secondary)/50">·</span>;

    return (
        <div
            // Its own box on the column card: soft gray fill + thin border, a touch lighter on hover (no motion)
            className={`group relative flex cursor-pointer items-center gap-3 rounded-2xl border border-(--text-primary)/12 bg-(--text-primary)/6 px-3.5 py-3 hover:bg-(--text-primary)/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--accent-primary)/60 ${task.completed ? 'opacity-55' : ''}`}
            onDoubleClick={handleDoubleClick}
            onContextMenu={(e) => onContextMenu(e, task)}
            tabIndex={0}
            role="listitem"
        >
            {/* Complete toggle: a 2px ring in the difficulty color; done = accent ring + check (no fill) */}
            <button
                onClick={handleToggleClick}
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                className={`flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border-none bg-transparent ring-2 ring-inset ring-current focus:outline-none ${
                    task.completed ? 'text-(--accent-primary)' : getDifficultyColor(task.difficulty || 'medium')
                }`}
                aria-label={task.completed ? "Mark as incomplete" : "Mark as complete"}
            >
                {task.completed && <Check size={14} strokeWidth={3.5} />}
            </button>

            {/* Title, then one quiet meta line: subject · when · time */}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span
                    className={`line-clamp-2 text-[17px] font-semibold leading-snug tracking-tight wrap-break-word ${
                        task.completed ? 'text-(--text-secondary) line-through' : 'text-(--text-primary)'
                    }`}
                    title={task.title}
                >
                    {task.title}
                </span>

                {hasMeta && (
                    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[15px] font-semibold leading-tight tracking-tight">
                        {showSubject && (
                            <span
                                className="max-w-[45%] truncate text-(--accent-primary)"
                                style={subjectColor ? { color: subjectColor } : undefined}
                            >
                                {task.assignment}
                            </span>
                        )}
                        {showSubject && (isWeekly || hasDeadline) && dot}
                        {isWeekly ? (
                            <span className="inline-flex min-w-0 items-center gap-1 text-(--accent-primary)">
                                <Repeat size={14} strokeWidth={2.5} className="shrink-0" />
                                <span className="truncate">{formatRecurrenceText(task.recurrence_weekdays!)}</span>
                            </span>
                        ) : hasDeadline ? (
                            <span className={`whitespace-nowrap ${deadlineColor}`}>
                                {formatDateShort(task.deadline)}
                                <span className="font-medium opacity-75"> · {getTimeRemainingString(task.deadline)}</span>
                            </span>
                        ) : null}
                        {(isWeekly || hasDeadline) && task.start_at && (
                            <>
                                {dot}
                                <span className="whitespace-nowrap font-medium tabular-nums text-(--text-secondary)">
                                    {formatTimeRange(task.start_at, task.end_at)}
                                </span>
                            </>
                        )}
                        {/* Only the "Working on this" flag is shown; there are no other statuses */}
                        {!task.completed && task.activetask && (
                            <span className="ml-auto">
                                <ActiveTaskPill task={task} />
                            </span>
                        )}
                    </div>
                )}
            </div>

            {/* Edit / delete: always there, centered on the row, muted until hovered */}
            <div className="flex shrink-0 items-center gap-0.5 self-center">
                <button
                    onClick={(e) => { e.stopPropagation(); e.preventDefault(); onEditTask(task); }}
                    onMouseDown={(e) => e.stopPropagation()}
                    className="flex size-8 items-center justify-center rounded-full text-(--text-secondary)/70 hover:text-(--text-primary)"
                    title="Edit task"
                    aria-label="Edit task"
                >
                    <Pencil size={16} />
                </button>
                {onDelete && (
                    <button
                        onClick={(e) => { e.stopPropagation(); e.preventDefault(); onDelete(task.id); }}
                        onMouseDown={(e) => e.stopPropagation()}
                        className="flex size-8 items-center justify-center rounded-full text-(--text-secondary)/70 hover:text-red-500"
                        title="Delete task"
                        aria-label="Delete task"
                    >
                        <Trash2 size={16} />
                    </button>
                )}
            </div>
        </div>
    );
};