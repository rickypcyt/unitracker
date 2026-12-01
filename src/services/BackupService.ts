import { supabase } from '@/utils/supabaseClient';
import type { Task } from '@/types/taskStorage';
import type { Lap } from '@/types/lap';
import type { Workspace } from '@/types/workspace';

type Row = Record<string, unknown>;

const CHUNK_SIZE = 200;

export interface BackupSnapshot {
  tasks: Task[];
  laps: Lap[];
  workspaces: Workspace[];
}

export interface RestoreSummary {
  workspacesAdded: number;
  tasksAdded: number;
  lapsAdded: number;
  /** Rows that were already in the account (same id) and were left untouched. */
  skipped: number;
  /** Rows that could not be written; the first error message is in `error`. */
  failed: number;
  error?: string;
}

/** Fetches every page of a query (PostgREST caps responses at 1000 rows). */
async function fetchAll(build: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>): Promise<Row[]> {
  const PAGE = 1000;
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const page = (data ?? []) as Row[];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

/**
 * Inserts rows, ignoring ids that already exist (ON CONFLICT DO NOTHING), so
 * restoring the same backup twice never duplicates or overwrites anything.
 * Columns the database doesn't know (old/newer backups) are dropped and retried.
 */
async function insertMissing(table: string, rows: Row[]): Promise<{ inserted: number; failed: number; error?: string }> {
  let inserted = 0;
  let failed = 0;
  let firstError: string | undefined;

  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    let chunk = rows.slice(i, i + CHUNK_SIZE);
    for (let attempt = 0; attempt < 15; attempt++) {
      const { data, error } = await supabase
        .from(table)
        .upsert(chunk, { onConflict: 'id', ignoreDuplicates: true })
        .select('id');
      if (!error) {
        inserted += data?.length ?? 0;
        break;
      }
      // PGRST204: column not in this schema. 428C9: generated column, can't be written.
      const unknownColumn = error.code === 'PGRST204'
        ? /'([^']+)' column/.exec(error.message)?.[1]
        : error.code === '428C9'
          ? /column "([^"]+)"/.exec(error.message)?.[1]
          : undefined;
      if (unknownColumn) {
        chunk = chunk.map(({ [unknownColumn]: _dropped, ...rest }) => rest);
        continue;
      }
      failed += chunk.length;
      firstError ??= error.message;
      break;
    }
  }

  return firstError ? { inserted, failed, error: firstError } : { inserted, failed };
}

export class BackupService {
  /** Everything the signed-in user owns, read fresh from the database (not the in-memory store,
   * which may only hold one workspace, teammates' tasks, or nothing if a page was never opened). */
  static async fetchSnapshot(userId: string): Promise<BackupSnapshot> {
    const [tasks, laps, workspaces] = await Promise.all([
      fetchAll((from, to) => supabase.from('tasks').select('*').eq('user_id', userId).order('created_at', { ascending: true }).range(from, to)),
      fetchAll((from, to) => supabase.from('study_laps').select('*').eq('user_id', userId).order('created_at', { ascending: true }).range(from, to)),
      fetchAll((from, to) => supabase.from('workspaces').select('*').eq('user_id', userId).order('created_at', { ascending: true }).range(from, to)),
    ]);
    return { tasks: tasks as Task[], laps: laps as Lap[], workspaces: workspaces as Workspace[] };
  }

  /**
   * Merges a backup into the signed-in account. Nothing existing is modified or
   * deleted: rows whose id is already present are skipped.
   */
  static async restore(backup: BackupSnapshot & { userId?: string | undefined }, userId: string): Promise<RestoreSummary> {
    const summary: RestoreSummary = { workspacesAdded: 0, tasksAdded: 0, lapsAdded: 0, skipped: 0, failed: 0 };
    const noteError = (message?: string) => { if (message) summary.error ??= message; };

    // Older backups were built from the store and may contain teammates' tasks.
    const backupOwner = backup.userId;
    const ownTasks = backupOwner
      ? backup.tasks.filter(task => !task.user_id || task.user_id === backupOwner)
      : backup.tasks;
    const ownLaps = backupOwner
      ? backup.laps.filter(lap => !lap.user_id || lap.user_id === backupOwner)
      : backup.laps;
    const ownWorkspaces = backupOwner
      ? backup.workspaces.filter(ws => !ws.user_id || ws.user_id === backupOwner)
      : backup.workspaces;

    // 1) Workspaces, one by one: if an id is taken by a workspace this account
    //    can't see, recreate it with a fresh id and remap its tasks/sessions.
    const workspaceIdMap = new Map<string, string>();
    const { data: visible } = await supabase.from('workspaces').select('id');
    const visibleIds = new Set((visible ?? []).map(row => row.id as string));

    for (const ws of ownWorkspaces) {
      const oldId = ws.id;
      if (visibleIds.has(oldId)) {
        workspaceIdMap.set(oldId, oldId);
        summary.skipped++;
        continue;
      }
      const base: Row = { name: ws.name, icon: ws.icon ?? null, user_id: userId };
      let { data, error } = await supabase.from('workspaces').insert({ ...base, id: oldId }).select('id').single();
      if (error?.code === '23505') {
        ({ data, error } = await supabase.from('workspaces').insert(base).select('id').single());
      }
      if (error || !data) {
        summary.failed++;
        noteError(error?.message);
        continue;
      }
      workspaceIdMap.set(oldId, data.id as string);
      summary.workspacesAdded++;
    }

    // Workspaces this user can write tasks into (owned + editor memberships).
    const { data: memberships } = await supabase
      .from('workspace_members')
      .select('workspace_id, role')
      .eq('user_id', userId);
    const writable = new Set(
      (memberships ?? [])
        .filter(m => m.role === 'owner' || m.role === 'editor')
        .map(m => m.workspace_id as string),
    );
    for (const newId of workspaceIdMap.values()) writable.add(newId);

    const mapWorkspace = (wsId: unknown): string | null => {
      if (typeof wsId !== 'string' || !wsId) return null;
      const mapped = workspaceIdMap.get(wsId) ?? wsId;
      return writable.has(mapped) ? mapped : null;
    };

    // 2) Tasks
    const taskRows: Row[] = ownTasks.map(task => ({
      ...(task as unknown as Row),
      user_id: userId,
      workspace_id: mapWorkspace(task.workspace_id),
    }));
    const taskResult = await insertMissing('tasks', taskRows);
    summary.tasksAdded = taskResult.inserted;
    summary.failed += taskResult.failed;
    summary.skipped += taskRows.length - taskResult.inserted - taskResult.failed;
    noteError(taskResult.error);

    // 3) Sessions. A session may point at a task that no longer exists; drop
    //    that link rather than losing the session.
    const knownTaskIds = new Set(ownTasks.map(task => task.id));
    const lapRows: Row[] = ownLaps.map(lap => {
      const row: Row = {
        ...(lap as unknown as Row),
        user_id: userId,
        workspace_id: mapWorkspace(lap.workspace_id),
      };
      if (lap.task_id && !knownTaskIds.has(lap.task_id)) row['task_id'] = null;
      return row;
    });
    const lapResult = await insertMissing('study_laps', lapRows);
    summary.lapsAdded = lapResult.inserted;
    summary.failed += lapResult.failed;
    summary.skipped += lapRows.length - lapResult.inserted - lapResult.failed;
    noteError(lapResult.error);

    return summary;
  }
}
