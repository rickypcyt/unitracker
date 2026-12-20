import { Calendar, Info, PlayCircle, StopCircle, Trash2 } from "lucide-react";
import React, { KeyboardEvent, MouseEvent, useEffect, useRef, useState } from "react";
import { Task } from "@/types/taskStorage";
interface ContextMenuState {
  type?: string;
  x: number;
  y: number;
  task: Task & {
    status?: string;
  };
}
interface TaskListMenuProps {
  contextMenu: ContextMenuState | null;
  onClose: () => void;
  /** Receives the task with `activetask` toggled ("Working on this") */
  onSetTaskStatus: (task: Task & {
    status?: string;
  }) => void;
  onDeleteTask: (taskId: string) => void;
  onEditTask: (task: Task) => void;
  onSetDate?: (task: Task, position: {
    x: number;
    y: number;
  }) => void;
}
const itemClass = "w-full px-2 py-2 text-left text-base text-(--text-primary) hover:bg-(--bg-secondary) rounded-md flex items-center gap-2 transition-all duration-200 hover:ring-2 hover:ring-(--accent-primary) hover:ring-opacity-50";
export const TaskListMenu: React.FC<TaskListMenuProps> = ({
  contextMenu,
  onClose,
  onSetTaskStatus,
  onDeleteTask,
  onEditTask,
  onSetDate
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPosition, setMenuPosition] = useState<{
    x: number;
    y: number;
  } | null>(null);

  // Close on outside click, Escape, scroll or resize
  useEffect(() => {
    if (!contextMenu) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) onClose();
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const handleScrollOrResize = () => onClose();
    document.addEventListener("mousedown", handleClickOutside as unknown as EventListener);
    document.addEventListener("keydown", handleEscape as unknown as EventListener);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside as unknown as EventListener);
      document.removeEventListener("keydown", handleEscape as unknown as EventListener);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [contextMenu, onClose]);

  // Position the menu at the cursor, flipping when it would overflow the viewport
  useEffect(() => {
    if (!contextMenu) return;
    setMenuPosition({
      x: contextMenu.x,
      y: contextMenu.y
    });
    const adjust = () => {
      const el = menuRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let x = contextMenu.x;
      let y = contextMenu.y;
      if (x + rect.width > vw - 8) x = contextMenu.x - rect.width;
      if (y + rect.height > vh - 8) y = contextMenu.y - rect.height;
      x = Math.min(Math.max(8, x), Math.max(8, vw - rect.width - 8));
      y = Math.min(Math.max(8, y), Math.max(8, vh - rect.height - 8));
      setMenuPosition({
        x,
        y
      });
    };
    const raf = requestAnimationFrame(adjust);
    return () => cancelAnimationFrame(raf);
  }, [contextMenu]);
  if (!contextMenu) return null;
  const { task } = contextMenu;
  const isActive = !!task.activetask;
  const toggleWorkingOn = () => {
    // Statuses are no longer exposed: only "pending" vs "done", plus the active-task flag
    onSetTaskStatus({
      ...task,
      status: task.completed ? 'completed' : 'todo',
      activetask: !isActive
    });
    onClose();
  };
  return <div ref={menuRef} className="fixed z-50 min-w-[220px] rounded-lg bg-(--bg-primary) p-2 shadow-xl" style={{
    position: 'fixed',
    left: menuPosition?.x ?? contextMenu.x,
    top: menuPosition?.y ?? contextMenu.y,
    border: 'var(--ui-border-width) solid var(--border-primary)',
    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)'
  }}>
      <div className="space-y-1">
        {!task.completed && <button onClick={toggleWorkingOn} className={itemClass}>
            {isActive ? <StopCircle size={16} /> : <PlayCircle size={16} className="text-(--accent-primary)" />}
            {isActive ? 'Stop working on this' : 'Working on this'}
          </button>}

        <button onClick={() => {
        onEditTask(task);
        onClose();
      }} className={itemClass}>
          <Info size={16} />
          Edit Task
        </button>

        <button onClick={() => {
        onSetDate?.(task, menuPosition ?? {
          x: contextMenu.x,
          y: contextMenu.y
        });
        onClose();
      }} className={itemClass}>
          <Calendar size={16} />
          Date
        </button>

        <button onClick={() => {
        onDeleteTask(task.id);
        onClose();
      }} className="w-full px-2 py-2 text-left text-base text-red-500 hover:bg-(--bg-secondary) rounded-md flex items-center gap-2 transition-all duration-200 hover:ring-2 hover:ring-red-500 hover:ring-opacity-30">
          <Trash2 size={16} />
          Delete Task
        </button>
      </div>
    </div>;
};
