import { supabase } from '@/utils/supabaseClient';
import type { Task } from '@/schemas/task';

const TASK_FIELDS = 'id, title, description, completed, completed_at, created_at, updated_at, user_id, assignment, difficulty, activetask, deadline, workspace_id, status, recurrence_type, recurrence_weekdays, start_at, end_at';
const TASK_FIELDS_FALLBACK = 'id, title, description, completed, completed_at, created_at, updated_at, user_id, assignment, difficulty, activetask, deadline, workspace_id';

const ALL_WORKSPACE_ID = 'all';

export class TaskService {
  static async fetchTasks(workspaceId?: string): Promise<Task[]> {
    // getSession() reads the stored session (no network round trip, unlike getUser());
    // RLS still validates the JWT on every query below.
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) throw new Error('Usuario no autenticado');

    // Fetch my workspace memberships and my own tasks in parallel
    const [membershipRecords, ownedQueryResult] = await Promise.all([
      supabase
        .from('workspace_members')
        .select('workspace_id')
        .eq('user_id', user.id),
      supabase.from('tasks').select(TASK_FIELDS).eq('user_id', user.id).order('assignment')
    ]);

    if (membershipRecords.error) {
      console.error('fetchTasks: error fetching workspace memberships', membershipRecords.error);
    }

    // Every workspace I belong to (owned or joined) can contain tasks written by
    // other members; my own tasks are already covered by the query above.
    const sharedWorkspaceIds = Array.from(new Set(
      (membershipRecords.data ?? [])
        .map(record => record.workspace_id as string | null)
        .filter((wsId): wsId is string => Boolean(wsId))
    ));

    let ownedTasksData = ownedQueryResult.data as Task[] | null;
    let ownedTasksError = ownedQueryResult.error;
    if (ownedTasksError) {
      console.warn('fetchTasks: retrying with legacy task fields', ownedTasksError.message);
      const fallbackResult = await supabase
        .from('tasks')
        .select(TASK_FIELDS_FALLBACK)
        .eq('user_id', user.id)
        .order('assignment');
      ownedTasksData = fallbackResult.data as Task[] | null;
      ownedTasksError = fallbackResult.error;
    }
    if (ownedTasksError) throw ownedTasksError;
    const ownedTasks: Task[] = ownedTasksData ?? [];

    // Filter owned tasks by workspace if specified
    const isAllWorkspace = workspaceId === ALL_WORKSPACE_ID;
    const filteredOwnedTasks = workspaceId && !isAllWorkspace
      ? ownedTasks.filter(task => task.workspace_id === workspaceId)
      : ownedTasks;

    const relevantSharedIds = workspaceId && !isAllWorkspace
      ? sharedWorkspaceIds.filter(id => id === workspaceId)
      : sharedWorkspaceIds;

    let sharedTasks: Task[] = [];
    if (relevantSharedIds.length > 0) {
      const sharedQuery = await supabase
        .from('tasks')
        .select(TASK_FIELDS)
        .in('workspace_id', relevantSharedIds)
        .order('assignment');
      let sharedTasksData = sharedQuery.data as Task[] | null;
      let sharedTasksError = sharedQuery.error;
      if (sharedTasksError) {
        console.warn('fetchTasks: retrying shared tasks with legacy fields', sharedTasksError.message);
        const fallbackQuery = await supabase
          .from('tasks')
          .select(TASK_FIELDS_FALLBACK)
          .in('workspace_id', relevantSharedIds)
          .order('assignment');
        sharedTasksData = fallbackQuery.data as Task[] | null;
        sharedTasksError = fallbackQuery.error;
      }
      if (sharedTasksError) {
        console.error('fetchTasks: error fetching tasks from shared workspaces', sharedTasksError);
      } else {
        sharedTasks = (sharedTasksData ?? []).filter(task => task.user_id !== user.id);
      }
    }

    const taskMap = new Map<string, Task>();
    [...filteredOwnedTasks, ...sharedTasks].forEach(task => {
      if (task?.id) taskMap.set(String(task.id), task as Task);
    });

    return Array.from(taskMap.values()).sort((a, b) => {
      const aName = (a?.assignment ?? '').toLowerCase();
      const bName = (b?.assignment ?? '').toLowerCase();
      return aName.localeCompare(bName);
    });
  }

  static async createTask(taskData: Record<string, any>): Promise<Task> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Usuario no autenticado');

    const { data, error } = await supabase
      .from('tasks')
      .insert([{
        ...taskData,
        user_id: user.id,
        completed: false,
        activetask: false,
        created_at: new Date().toISOString(),
      }])
      .select()
      .single();

    if (error) throw error;
    return data as Task;
  }

  static async updateTask(id: string, updates: Record<string, any>): Promise<Task> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Usuario no autenticado');

    // Permissions are enforced by RLS: the author, or an editor of the task's
    // workspace, may update it. A blocked update simply matches zero rows.
    // The author never changes (a DB trigger rejects it), so never send user_id:
    // the task form includes the editor's id, which differs on a teammate's task.
    const { user_id: _ignoredUserId, ...safeUpdates } = updates;
    const { data, error } = await supabase
      .from('tasks')
      .update(safeUpdates)
      .eq('id', id)
      .select();

    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error('No tienes permiso para editar esta tarea');
    }
    return data[0] as Task;
  }

  static async toggleComplete(id: string, completed: boolean): Promise<Task> {
    const { data, error } = await supabase
      .from('tasks')
      .update({
        completed,
        completed_at: completed ? new Date().toISOString() : null,
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data as Task;
  }

  static async deleteTask(id: string): Promise<void> {
    const { error } = await supabase.from('tasks').delete().eq('id', id);
    if (error) throw error;
  }

  static async setTaskActive(id: string, active: boolean): Promise<Task> {
    const { data, error } = await supabase
      .from('tasks')
      .update({ activetask: active })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data as Task;
  }

  static async getCompletedTasksInRange(userId: string, startISO: string, endISO: string): Promise<Partial<Task>[]> {
    const { data, error } = await supabase
      .from('tasks')
      .select('id, completed_at')
      .eq('user_id', userId)
      .eq('completed', true)
      .gte('completed_at', startISO)
      .lte('completed_at', endISO);

    if (error) throw error;
    return data ?? [];
  }

  static async batchUpdateTasks(taskIds: string[], updates: Record<string, any>): Promise<void> {
    const { error } = await supabase
      .from('tasks')
      .update(updates)
      .in('id', taskIds);

    if (error) throw error;
  }

  static async batchDeleteTasks(taskIds: string[]): Promise<void> {
    if (taskIds.length === 0) return;
    const { error } = await supabase
      .from('tasks')
      .delete()
      .in('id', taskIds);

    if (error) throw error;
  }
}
