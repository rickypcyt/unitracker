import { Check, Pencil, Plus, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

import { AssignmentTask } from '@/features/tasks/components/AssignmentTask';
import ColumnDropdownMenu from '@/features/tasks/components/ColumnDropdownMenu';
import { ColumnMenu } from '@/features/tasks/modals/ColumnMenu';
import { DEFAULT_TASK_SORT, sortTasks, type TaskSortConfig } from '@/features/tasks/sortTasks';
import { SubjectColorPicker } from '@/features/tasks/components/SubjectColorPicker';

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
  completedCount: _completedCount = 0,
  sort = DEFAULT_TASK_SORT,
}: AssignmentCardProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editedName, setEditedName] = useState(assignment);

  const sortedTasks = useMemo(() => sortTasks(tasks, sort), [tasks, sort]);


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
      // Square gray card (1:1 via the wrapper); the subject color only shows in its dot
      className="relative flex h-full cursor-pointer flex-col rounded-3xl border border-(--text-primary)/15"
      data-column-id={assignment}
      data-testid={`column-${assignment}`}
    >
      {/* Header: color · name | menu */}
      <div className="relative border-b border-(--text-primary)/10">
        <div className="flex items-center justify-between gap-2.5 w-full px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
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
                  className="min-w-0 flex-1 rounded-xl border-none bg-(--text-primary)/6 px-2.5 py-1 text-[20px] font-semibold tracking-tight text-(--text-primary) outline-none ring-2 ring-inset ring-(--accent-primary)/50"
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
                  className="text-[20px] font-semibold tracking-tight text-(--text-primary) truncate"
                  title={assignment}
                >
                  {assignment}
                </h3>
                <button
                  type="button"
                  onClick={startEditing}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-(--text-secondary) hover:text-(--accent-primary) md:opacity-0 md:group-hover/column:opacity-100 md:focus-visible:opacity-100"
                  title="Rename assignment"
                  aria-label="Rename assignment"
                >
                  <Pencil size={15} />
                </button>
              </div>
            )}
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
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
      </div>

      <div
        className={`relative flex-1 min-h-0 space-y-2 hide-scrollbar px-2.5 py-2.5`}
        style={{ overflowY: 'auto', position: 'relative', zIndex: 1 }}
      >
        <div className="task-list flex-1 min-h-0 h-full flex flex-col">
          {sortedTasks.length === 0 ? (
            <p className="flex flex-1 items-center justify-center px-4 py-8 text-center text-[17px] font-semibold tracking-tight text-(--text-secondary)/70">
              No tasks yet
            </p>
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

      {/* Footer: add a task to this assignment (replaces the header's + button) */}
      <button
        type="button"
        onClick={onAddTask}
        className="flex w-full shrink-0 items-center gap-2.5 rounded-b-3xl border-t border-(--text-primary)/10 px-5 py-4 text-left text-[17px] font-semibold tracking-tight text-(--text-secondary) hover:text-(--accent-primary)"
      >
        <Plus size={19} strokeWidth={2.4} className="shrink-0" />
        <span className="truncate">Add to {assignment}</span>
      </button>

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