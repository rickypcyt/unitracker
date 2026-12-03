import { supabase } from '@/utils/supabaseClient';
import type { Lap, UpdateLapInput } from '@/schemas/lap';

// Max time credited to an unfinished session that gets auto-closed (12h)
const MAX_AUTO_CLOSED_SESSION_SECONDS = 12 * 60 * 60;

export interface SessionLap {
  id: string;
  session_id: string;
  user_id: string;
  note: string;
  elapsed_seconds: number;
  created_at: string;
}

export class StudyService {
  static async fetchLaps(): Promise<Lap[]> {
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) throw new Error(userError?.message || 'Usuario no autenticado');

    const { data, error } = await supabase
      .from('study_laps')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as Lap[];
  }

  static async createLap(lapData: Record<string, any>): Promise<Lap> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    const { session_assignment: sessionAssignment, workspace_id: workspaceId, ...baseLapData } = lapData;
    const payload: Record<string, any> = {
      ...baseLapData,
      user_id: user.id,
      ...(sessionAssignment !== undefined ? { session_assignment: sessionAssignment } : {}),
      ...(workspaceId !== undefined ? { workspace_id: workspaceId } : {}),
    };
    const { data, error } = await supabase
      .from('study_laps')
      .insert(payload)
      .select()
      .single();

    if (!error) return data as Lap;

    const isMissingOptionalColumn = error.code === 'PGRST204' || /column .* does not exist|schema cache/i.test(error.message ?? '');
    if (!isMissingOptionalColumn) throw error;

    const { session_assignment: _sessionAssignment, workspace_id: _workspaceId, ...legacyPayload } = payload;
    const { data: legacyData, error: legacyError } = await supabase
      .from('study_laps')
      .insert(legacyPayload)
      .select()
      .single();

    if (legacyError) throw legacyError;
    return legacyData as Lap;
  }

  static async updateLap(id: string, updates: Partial<UpdateLapInput>): Promise<Lap> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    const { data, error } = await supabase
      .from('study_laps')
      .update(updates)
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single();

    if (error) throw error;
    return data as Lap;
  }

  static async deleteLap(id: string): Promise<void> {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) throw new Error(authError?.message || 'User not authenticated');

    const { data: sessionTasks } = await supabase
      .from('session_tasks')
      .select('task_id')
      .eq('session_id', id);

    const { error: deleteSessionTasksError } = await supabase
      .from('session_tasks')
      .delete()
      .eq('session_id', id);

    if (deleteSessionTasksError) throw deleteSessionTasksError;

    const { error: deleteError } = await supabase
      .from('study_laps')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (deleteError) throw deleteError;

    if (sessionTasks && sessionTasks.length > 0) {
      const taskIds = sessionTasks.map(st => st.task_id);
      const { error: updateTasksError } = await supabase
        .from('tasks')
        .update({ activetask: false })
        .in('id', taskIds);

      if (updateTasksError) throw updateTasksError;
    }
  }

  static async getSessionsToday(): Promise<number> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return 0;

    const today = new Date().toISOString().split('T')[0];
    const { data, error } = await supabase
      .from('study_laps')
      .select('id')
      .gte('created_at', `${today}T00:00:00`)
      .lte('created_at', `${today}T23:59:59`);

    if (error) throw error;
    return data?.length ?? 0;
  }

  static async getSessionById(id: string): Promise<Lap | null> {
    const { data, error } = await supabase
      .from('study_laps')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data as Lap | null;
  }

  static async getTodaysCompletedSessions(): Promise<Partial<Lap>[]> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const { data, error } = await supabase
      .from('study_laps')
      .select('id, name, created_at, started_at, ended_at, duration, session_number, description, tasks_completed, pomodoros_completed')
      .eq('user_id', user.id)
      .not('ended_at', 'is', null)
      .gte('created_at', startOfDay.toISOString())
      .lt('created_at', endOfDay.toISOString())
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data ?? [];
  }

  static async getUnfinishedSessions(): Promise<Partial<Lap>[]> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from('study_laps')
      .select('id, name, created_at, started_at, duration, session_number')
      .is('ended_at', null)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data ?? [];
  }

  static async finishSession(id: string, duration: string, endedAt?: string): Promise<void> {
    const { error } = await supabase
      .from('study_laps')
      .update({
        ended_at: endedAt ?? new Date().toISOString(),
        duration,
      })
      .eq('id', id);

    if (error) throw error;
  }

  static async finishAllUnfinishedSessions(): Promise<void> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data: sessions, error: fetchError } = await supabase
      .from('study_laps')
      .select('id, started_at, duration')
      .is('ended_at', null)
      .eq('user_id', user.id);

    if (fetchError || !sessions?.length) return;

    await Promise.all(sessions.map(s => {
      const payload: Record<string, any> = { ended_at: new Date().toISOString() };
      if (s.duration) {
        payload['duration'] = s.duration;
      } else if (s.started_at) {
        // A session abandoned for days/months must not be credited with all that time
        const elapsed = Math.min(
          Math.max(0, Math.floor((Date.now() - new Date(s.started_at).getTime()) / 1000)),
          MAX_AUTO_CLOSED_SESSION_SECONDS,
        );
        payload['duration'] = `${Math.floor(elapsed / 3600).toString().padStart(2, '0')}:${Math.floor((elapsed % 3600) / 60).toString().padStart(2, '0')}:${(elapsed % 60).toString().padStart(2, '0')}`;
      }
      return supabase.from('study_laps').update(payload).eq('id', s.id).eq('user_id', user.id);
    }));
  }

  static async getNextSessionNumber(): Promise<number> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return 1;

    const today = new Date().toISOString().split('T')[0];
    const { data, error } = await supabase
      .from('study_laps')
      .select('session_number')
      .gte('created_at', `${today}T00:00:00`)
      .lte('created_at', `${today}T23:59:59`)
      .order('session_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error && error.code !== 'PGRST116') throw error;
    return (data?.session_number ?? 0) + 1;
  }

  // ── Session laps: timestamped notes inside a running session ────────────────

  static async fetchSessionLaps(sessionId: string): Promise<SessionLap[]> {
    const { data, error } = await supabase
      .from('session_laps')
      .select('*')
      .eq('session_id', sessionId)
      .order('elapsed_seconds', { ascending: true });

    if (error) throw error;
    return (data ?? []) as SessionLap[];
  }

  static async createSessionLap(sessionId: string, note: string, elapsedSeconds: number): Promise<SessionLap> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    const { data, error } = await supabase
      .from('session_laps')
      .insert({
        session_id: sessionId,
        user_id: user.id,
        note,
        elapsed_seconds: Math.max(0, Math.round(elapsedSeconds)),
      })
      .select()
      .single();

    if (error) throw error;
    return data as SessionLap;
  }

  static async deleteSessionLap(id: string): Promise<void> {
    const { error } = await supabase
      .from('session_laps')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }
}

export class SessionTaskService {
  static async getTasksForSession(sessionId: string): Promise<any[]> {
    const { data, error } = await supabase
      .from('session_tasks')
      .select('task_id, completed_at')
      .eq('session_id', sessionId);

    if (error) throw error;
    return data ?? [];
  }

  static async addTaskToSession(sessionId: string, taskId: string): Promise<void> {
    const { error } = await supabase
      .from('session_tasks')
      .insert({
        session_id: sessionId,
        task_id: taskId,
        started_at: new Date().toISOString(),
      });

    if (error) throw error;
  }

  static async removeTaskFromSession(sessionId: string, taskId: string): Promise<void> {
    const { error } = await supabase
      .from('session_tasks')
      .delete()
      .eq('session_id', sessionId)
      .eq('task_id', taskId);

    if (error) throw error;
  }

  /** Replaces the session's task list (idempotent, used when finishing a session) */
  static async saveSessionTasks(sessionId: string, rows: { taskId: string; completedAt: string | null }[]): Promise<void> {
    const { error: deleteError } = await supabase
      .from('session_tasks')
      .delete()
      .eq('session_id', sessionId);
    if (deleteError) throw deleteError;
    if (rows.length === 0) return;
    const now = new Date().toISOString();
    const { error } = await supabase
      .from('session_tasks')
      .insert(rows.map(r => ({ session_id: sessionId, task_id: r.taskId, started_at: now, completed_at: r.completedAt })));
    if (error) throw error;
  }

  /** Tasks linked to a session, with their titles (for the session details in Stats) */
  static async getSessionTaskDetails(sessionId: string): Promise<{ id: string; title: string; assignment: string | null; done: boolean }[]> {
    const links = await this.getTasksForSession(sessionId);
    if (links.length === 0) return [];
    const { data, error } = await supabase
      .from('tasks')
      .select('id, title, assignment')
      .in('id', links.map(l => l.task_id));
    if (error) throw error;
    const byId = new Map((data ?? []).map(t => [t.id as string, t]));
    return links
      .filter(l => byId.has(l.task_id))
      .map(l => {
        const t = byId.get(l.task_id)!;
        return { id: t.id as string, title: t.title as string, assignment: (t.assignment as string) ?? null, done: !!l.completed_at };
      });
  }

  static async updateTaskCompletion(sessionId: string, taskId: string, completedAt: string | null): Promise<void> {
    const { error } = await supabase
      .from('session_tasks')
      .update({ completed_at: completedAt })
      .eq('session_id', sessionId)
      .eq('task_id', taskId);

    if (error) throw error;
  }
}
