import { usePersistentState } from '@/shared/hooks/usePersistentState';
import { useState } from 'react';
import { toast } from 'sonner';
import { track } from '@vercel/analytics';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useAppStore, useFetchTasks } from '@/store/appStore';
import { TaskService } from '@/services/TaskService';
import TaskFormManager from '@/features/tasks/components/TaskFormManager';
import DeleteCompletedModal from '@/features/tasks/modals/DeleteTasksPop';
import LoginPromptModal from '@/features/auth/modals/LoginPromptModal';
import { TaskListMenu } from '@/features/tasks/modals/TaskListMenu';
import { QuickDatePicker } from '@/shared/components/modals/QuickDatePicker';
import { parseDateForDB } from '@/shared/utils/timeUtils';
import type { Task } from '@/schemas/task';

export const useSessionTaskActions = (source: 'calendar' | 'pending' | 'floating', onOpen?: () => void) => {
  const { isLoggedIn } = useAuth();
  const fetchTasks = useFetchTasks();
  const [editing, setEditing] = usePersistentState<{ task: Task | null; date: string | null } | null>(
    `session:${source}:taskEditor`,
    null,
    // Calendar popovers close themselves when the editor opens (and several can
    // be mounted), so a restored editor there would pop up unexpectedly
    source !== 'calendar',
  );
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [loginPrompt, setLoginPrompt] = useState(false);
  // Right-click menu (same one as the assignment cards on the Tasks page) + its quick date picker
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; task: Task } | null>(null);
  const [quickDateTask, setQuickDateTask] = useState<Task | null>(null);

  const openContextMenu = (e: React.MouseEvent, task: Task) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY, task });
  };

  /** Saves status / date changes coming from the context menu (optimistic, rolled back on error) */
  const updateTask = async (updated: any) => {
    if (!isLoggedIn) return setLoginPrompt(true);
    const previous = useAppStore.getState().tasks.tasks.find(t => t.id === updated.id);
    const updates = {
      deadline: parseDateForDB(updated.deadline),
      completed: !!updated.completed,
      status: updated.status,
      activetask: !!updated.activetask,
      start_at: updated.start_at ?? null,
      end_at: updated.end_at ?? null,
    };
    useAppStore.getState().updateTask(updated.id, updates as Partial<Task>);
    try {
      const saved = await TaskService.updateTask(updated.id, updates);
      useAppStore.getState().updateTask(updated.id, saved);
      track(`session_${source}_task_menu_update`);
    } catch {
      if (previous) useAppStore.getState().updateTask(updated.id, previous);
      toast.error('Could not update task. Please try again.');
    }
  };

  const editTask = (task: Task | null, date: string | null = null) => {
    if (!isLoggedIn) return setLoginPrompt(true);
    setEditing({ task, date });
    track(`session_${source}_task_edit`, { mode: task ? 'edit' : 'create' });
    onOpen?.();
  };

  const requestDelete = (task: Task) => {
    if (!isLoggedIn) return setLoginPrompt(true);
    setDeleting(task);
    onOpen?.();
  };

  const toggleTask = async (task: Task) => {
    if (!isLoggedIn) return setLoginPrompt(true);
    if (busy) return;
    setBusy(task.id);
    const completed = !task.completed;
    const updates = { completed, completed_at: completed ? new Date().toISOString() : null, status: completed ? 'completed' : 'todo' };
    useAppStore.getState().updateTask(task.id, updates);
    try {
      const saved = await TaskService.updateTask(task.id, updates);
      useAppStore.getState().updateTask(task.id, saved);
      track(`session_${source}_task_toggle`, { completed });
    } catch {
      useAppStore.getState().updateTask(task.id, { ...task, status: task.status ?? (task.completed ? 'completed' : 'todo') });
      toast.error('Could not update task. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const deleteTask = async () => {
    if (!deleting || busy || !isLoggedIn) return;
    setBusy(deleting.id);
    try {
      await TaskService.deleteTask(deleting.id);
      useAppStore.getState().deleteTask(deleting.id);
      setDeleting(null);
      track(`session_${source}_task_delete`);
    } catch {
      toast.error('Could not delete task. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const closeEditor = () => {
    setEditing(null);
    void fetchTasks(undefined, true);
  };

  const modals = <>
    {editing && <TaskFormManager initialTask={editing.task} initialDeadline={editing.date} onClose={closeEditor} onTaskCreated={closeEditor} />}
    {deleting && <DeleteCompletedModal message={`Delete “${deleting.title}”?`} confirmButtonText={busy ? 'Deleting…' : 'Delete task'} onClose={() => { if (!busy) setDeleting(null); }} onConfirm={() => void deleteTask()} />}
    {loginPrompt && <LoginPromptModal isOpen={true} onClose={() => setLoginPrompt(false)} />}
    {contextMenu && <TaskListMenu
      contextMenu={contextMenu as any}
      onClose={() => setContextMenu(null)}
      onEditTask={task => editTask(task as unknown as Task)}
      onSetTaskStatus={task => void updateTask(task)}
      onDeleteTask={() => requestDelete(contextMenu.task)}
      onSetDate={task => { if (!isLoggedIn) return setLoginPrompt(true); setQuickDateTask(task as unknown as Task); }}
    />}
    {quickDateTask && <QuickDatePicker task={quickDateTask} onClose={() => setQuickDateTask(null)} onSave={task => void updateTask(task)} />}
  </>;

  return { busy, editTask, toggleTask, requestDelete, openContextMenu, modals };
};
