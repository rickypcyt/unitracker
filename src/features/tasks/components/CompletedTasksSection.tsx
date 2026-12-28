import { CheckCircle2, ChevronDown, Trash2 } from 'lucide-react';
import React, { useMemo } from 'react';
import { format } from 'date-fns';

import { TaskList } from './TaskList';

interface CompletedTasksSectionProps {
  showCompleted: boolean;
  onToggleShowCompleted: () => void;
  completedTasks: any[];
  onDeleteAllCompletedTasks: () => void;
  onTaskToggle: (task: any) => void;
  onTaskDelete: (taskId: string) => void;
  onEditTask: (task: any) => void;
  onTaskContextMenu: (e: React.MouseEvent, task: any) => void;
}

export const CompletedTasksSection: React.FC<CompletedTasksSectionProps> = ({
  showCompleted,
  onToggleShowCompleted,
  completedTasks,
  onDeleteAllCompletedTasks,
  onTaskToggle,
  onTaskDelete,
  onEditTask,
  onTaskContextMenu,
}) => {
  const tasksByMonth = useMemo(() => {
    const getTime = (task: any): number => {
      const raw = task.completed_at ?? task.updated_at ?? task.created_at ?? task.date;
      const time = raw ? new Date(raw).getTime() : NaN;
      return Number.isNaN(time) ? 0 : time;
    };
    const sorted = [...completedTasks].sort((a, b) => getTime(b) - getTime(a));
    // Already sorted desc — group consecutive tasks sharing a month
    const groups: { label: string; tasks: any[] }[] = [];
    for (const task of sorted) {
      const raw = task.completed_at ?? task.updated_at ?? task.created_at ?? task.date;
      const d = raw ? new Date(raw) : null;
      const label = d && !Number.isNaN(d.getTime()) ? format(d, 'MMMM yyyy') : 'Unknown';
      const last = groups[groups.length - 1];
      if (last && last.label === label) {
        last.tasks.push(task);
      } else {
        groups.push({ label, tasks: [task] });
      }
    }
    return groups;
  }, [completedTasks]);

  if (completedTasks.length === 0) {
    return null;
  }

  return (
    /* Floating island, bottom-right (the Add task / columns pills sit bottom-left). Collapsed it's a
       pill like them; opened, the list grows upward, grouped by month. */
    <div className="fixed z-40 bottom-[calc(9rem+var(--footer-h,0px))] left-3 right-3 sm:bottom-[calc(1.5rem+var(--footer-h,0px))] sm:left-auto sm:right-6 sm:w-[26rem]">
      <div className={`w-full overflow-hidden border border-(--text-primary)/15 bg-(--bg-primary) shadow-xl shadow-black/30 ${showCompleted ? 'rounded-3xl' : 'rounded-[1.75rem]'}`}>
        {showCompleted && (
          <div className="hide-scrollbar max-h-[55vh] overflow-y-auto px-2 pt-2">
            {tasksByMonth.map((group) => (
              <div key={group.label} className="pb-1">
                <div className="flex items-baseline justify-between gap-2 px-3 pt-2 pb-1 select-none">
                  <span className="text-[15px] font-semibold tracking-tight text-(--text-primary)">{group.label}</span>
                  <span className="text-[13px] font-semibold tabular-nums tracking-tight text-(--text-secondary)">
                    {group.tasks.length} {group.tasks.length === 1 ? 'task' : 'tasks'}
                  </span>
                </div>
                <TaskList
                  tasks={group.tasks}
                  onTaskToggle={onTaskToggle}
                  onTaskDelete={onTaskDelete}
                  onEditTask={onEditTask}
                  onTaskContextMenu={onTaskContextMenu}
                />
              </div>
            ))}
          </div>
        )}

        {/* Header — pinned to the bottom edge, same height as the pills */}
        <div
          role="button"
          tabIndex={0}
          aria-expanded={showCompleted}
          onClick={onToggleShowCompleted}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggleShowCompleted(); } }}
          className={`flex h-12 w-full cursor-pointer select-none items-center gap-2.5 px-5 sm:h-14 ${showCompleted ? 'border-t border-(--text-primary)/10' : ''}`}
        >
          <CheckCircle2 size={19} strokeWidth={2.4} className="shrink-0 text-emerald-400" />
          <span className="truncate text-[17px] font-semibold tracking-tight text-(--text-primary)">Completed</span>
          <span className="shrink-0 text-[15px] font-semibold tabular-nums tracking-tight text-(--text-secondary)">{completedTasks.length}</span>
          <ChevronDown size={18} className={`shrink-0 text-(--text-secondary) ${showCompleted ? '' : 'rotate-180'}`} />
          {showCompleted && (
            <button
              onClick={(e) => { e.stopPropagation(); onDeleteAllCompletedTasks(); }}
              className="ml-auto flex shrink-0 items-center gap-1.5 text-[15px] font-semibold tracking-tight text-(--text-secondary) hover:text-red-500"
            >
              <Trash2 size={15} />
              Clear all
            </button>
          )}
        </div>
      </div>
    </div>
  );
};