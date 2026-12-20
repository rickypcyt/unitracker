import { ArrowUpDown, Check, Pencil, Pin, Plus, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

import { AssignmentTask } from '@/features/tasks/components/AssignmentTask';
import ColumnDropdownMenu from '@/features/tasks/components/ColumnDropdownMenu';
import { ColumnMenu } from '@/features/tasks/modals/ColumnMenu';
import { DEFAULT_TASK_SORT, sortTasks, type TaskSortConfig } from '@/features/tasks/sortTasks';
import { SubjectColorPicker } from '@/features/tasks/components/SubjectColorPicker';
import { useSubjectColor } from '@/features/tasks/subjectColors';

interface AssignmentCardProps {
  id?: string;
  assignment: string;
  tasks: any[];
  pinned: boolean;
  onTogglePin: () => void;
  onAddTask: () => void;
  onTaskToggle: (task: any) => void;
  onTaskDelete: (taskId: string) => void;
  onEditTask: (task: any) => void;
  onTaskContextMenu: (e: React.MouseEvent, task: any) => void;
  onSortClick: (assignmentId: string, position: { x: number; y: number }) => void;
  columnMenu: any;
  onCloseColumnMenu: () => void;
  onMoveToWorkspace: (assignment: string) => void;
  onDeleteAssignment: () => void;
  onUpdateAssignment: (oldName: string, newName: string) => void;
  completedCount?: number;
  /** The column's "Sort by" choice (defaults to deadline, earliest first) */
  sort?: TaskSortConfig;
}

export const AssignmentCard = ({
  assignment,
  tasks,
  pinned,
  onTogglePin,
  onAddTask,
  onTaskToggle,
  onTaskDelete,
  onEditTask,
  onTaskContextMenu,
  onSortClick,
  columnMenu,
  onCloseColumnMenu,
  onMoveToWorkspace,
  onDeleteAssignment,
  onUpdateAssignment,
  completedCount = 0,
  sort = DEFAULT_TASK_SORT,
}: AssignmentCardProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editedName, setEditedName] = useState(assignment);

  const subjectColor = useSubjectColor(assignment);
  const sortedTasks = useMemo(() => sortTasks(tasks, sort), [tasks, sort]);
  const isCustomSort = sort.type !== DEFAULT_TASK_SORT.type || sort.direction !== DEFAULT_TASK_SORT.direction;

  const openSortMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    onSortClick(assignment, { x: rect.left, y: rect.bottom + 4 });
  };

  const totalCount = tasks.length + completedCount;
  const progress = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  // Set once a rename is saved or cancelled, so a trailing blur can't save it again
  const renameDoneRef = useRef(false);

  const startEditing = () => {
    renameDoneRef.current = false;
    setEditedName(assignment);
    setIsEditing(true);
  };

  const cancelEditing = () => {
    renameDoneRef.current = true;
    setEditedName(assignment);
    setIsEditing(false);
  };

  const handleSave = () => {
    if (renameDoneRef.current) return;
    renameDoneRef.current = true;
    const name = editedName.trim();
    if (name && name !== assignment) {
      onUpdateAssignment(assignment, name);
    }
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleSave();
    } else if (e.key === 'Escape') {
      cancelEditing();
    }
  };

  const handleColumnDoubleClick = (e: React.MouseEvent) => {
    // Prevent opening modal if double-clicking on interactive elements or tasks
    const target = e.target as HTMLElement;
    if (
      target.closest('button') ||
      target.closest('input') ||
      target.closest('[role="button"]') ||
      target.closest('[role="listitem"]') || // Avoid task items
      target.closest('[data-testid*="task"]') || // Avoid task-related elements
      target.closest('.cursor-pointer') // Avoid elements with cursor-pointer (tasks)
    ) {
      return;
    }
    onAddTask();
  };

  return (
    <div
      onDoubleClick={handleColumnDoubleClick}
      // Fills the grid cell; every row is as tall as the tallest card (auto-rows-fr in AssignmentColumns).
      className="relative flex h-full min-h-72 cursor-pointer flex-col"
      data-column-id={assignment}
      data-testid={`column-${assignment}`}
    >
      {/* Header: pin · name | add · menu, then a thin progress line */}
      <div className="relative border-b border-(--border-primary)">
        <div className="flex items-center justify-between gap-2 w-full px-3 py-2.5">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              onClick={onTogglePin}
              className={`flex h-6 w-6 items-center justify-center rounded-md shrink-0 transition-colors ${
                pinned
                  ? 'text-(--accent-primary) hover:bg-(--accent-primary)/10'
                  : 'text-(--text-secondary) hover:bg-(--accent-primary)/10 hover:text-(--accent-primary)'
              }`}
              title={pinned ? "Unpin column" : "Pin column"}
              aria-label={pinned ? "Unpin column" : "Pin column"}
              aria-pressed={pinned}
            >
              <Pin size={14} strokeWidth={pinned ? 2.5 : 2} />
            </button>
            <SubjectColorPicker subject={assignment} />
            {isEditing ? (
              // Rename: full-width field styled like the title; Enter/blur saves, Esc cancels
              <div className="flex min-w-0 flex-1 items-center gap-1">
                <input
                  type="text"
                  value={editedName}
                  onChange={(e) => setEditedName(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onBlur={handleSave}
                  onFocus={(e) => e.currentTarget.select()}
                  maxLength={60}
                  autoFocus
                  aria-label="Assignment name"
                  className="min-w-0 flex-1 rounded-md border-ui border-(--accent-primary) bg-(--bg-primary) px-2 py-1 text-(length:--t-head,14px) font-bold uppercase tracking-wider text-(--text-primary) outline-none ring-0 focus:ring-0"
                />
                <button
                  type="button"
                  // mousedown + preventDefault keeps the input from blurring (which would save) first
                  onMouseDown={(e) => { e.preventDefault(); handleSave(); }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-green-500 hover:bg-green-500/10"
                  title="Save (Enter)"
                  aria-label="Save name"
                >
                  <Check size={16} strokeWidth={2.5} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); cancelEditing(); }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-(--text-secondary) hover:bg-(--bg-primary) hover:text-(--text-primary)"
                  title="Cancel (Esc)"
                  aria-label="Cancel rename"
                >
                  <X size={16} strokeWidth={2.5} />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1 min-w-0">
                <h3
                  className="font-bold text-(length:--t-head,14px) uppercase tracking-wider text-(--text-primary) truncate"
                  title={assignment}
                >
                  {assignment}
                </h3>
                <button
                  type="button"
                  onClick={startEditing}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-(--text-secondary) transition-opacity hover:bg-(--accent-primary)/10 hover:text-(--accent-primary) md:opacity-0 md:group-hover/column:opacity-100 md:focus-visible:opacity-100"
                  title="Rename assignment"
                  aria-label="Rename assignment"
                >
                  <Pencil size={14} />
                </button>
              </div>
            )}
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={openSortMenu}
              className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-(--accent-primary)/10 hover:text-(--accent-primary) ${
                isCustomSort ? 'text-(--accent-primary)' : 'text-(--text-secondary)'
              }`}
              title="Sort by"
              aria-label="Sort tasks"
            >
              <ArrowUpDown size={16} />
            </button>
            <button
              onClick={onAddTask}
              className="flex h-7 w-7 items-center justify-center rounded-md text-(--text-secondary) transition-colors hover:bg-(--accent-primary)/10 hover:text-(--accent-primary) active:scale-95"
              title="Add task"
              aria-label="Add task"
            >
              <Plus size={18} strokeWidth={2.2} />
            </button>
            <ColumnDropdownMenu
              assignment={assignment}
              tasks={tasks}
              onMoveToWorkspace={onMoveToWorkspace}
              columnMenu={columnMenu}
              onDeleteAssignment={onDeleteAssignment}
              onEditAssignment={startEditing}
              onSortClick={onSortClick}
              isPinned={pinned}
              onTogglePin={onTogglePin}
            />
          </div>
        </div>
        {/* Progress: share of this assignment's tasks already completed */}
        {totalCount > 0 && (
          <div
            className="absolute inset-x-0 -bottom-px h-0.5 bg-transparent"
            role="progressbar"
            aria-label={`${completedCount} of ${totalCount} tasks done`}
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            title={`${completedCount} of ${totalCount} done`}
          >
            <div
              className="h-full bg-(--accent-primary) transition-[width] duration-500 ease-out"
              style={{ width: `${progress}%`, ...(subjectColor ? { backgroundColor: subjectColor } : {}) }}
            />
          </div>
        )}
      </div>

      <div
        className={`relative flex-1 min-h-0 space-y-1.5 transition-all duration-200 hide-scrollbar px-2 pt-2`}
        style={{ overflowY: 'auto', position: 'relative', zIndex: 1 }}
      >
        <div className="task-list flex-1 min-h-0 h-full flex flex-col">
          {sortedTasks.length === 0 ? (
            <button
              type="button"
              onClick={onAddTask}
              className="mb-2 flex flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-(--border-primary) text-(--text-secondary) transition-colors hover:border-(--accent-primary) hover:text-(--accent-primary)"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-(--bg-primary)">
                <Plus size={16} />
              </span>
              <span className="text-sm">No tasks yet</span>
            </button>
          ) : (
            sortedTasks.map((task) => (
              <AssignmentTask
                key={task.id}
                task={task}
                assignment={assignment}
                onToggleCompletion={onTaskToggle}
                onTaskDelete={onTaskDelete}
                onEditTask={onEditTask}
                onTaskContextMenu={onTaskContextMenu}
              />
            ))
          )}
        </div>
      </div>

      {/* Column Menu - Mantenemos el menú original para compatibilidad */}
      {columnMenu && (
        <ColumnMenu
          x={columnMenu.x}
          y={columnMenu.y}
          assignment={assignment}
          onAddTask={onAddTask}
          onSortClick={onSortClick}
          onTogglePin={onTogglePin}
          onClose={onCloseColumnMenu}
          pinned={pinned}
          tasks={tasks}
        />
      )}
    </div>
  );
}; 