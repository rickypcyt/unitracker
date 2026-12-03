import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createBackup, parseBackup } from '@/features/settings/data/backupRestore';
import { exportTasksCSV } from '@/features/settings/data/csvExport';

type Row = Record<string, unknown>;

// Tiny in-memory stand-in for the parts of supabase-js the backup code uses.
const db: Record<string, Row[]> = {};
const insertCalls: { table: string; rows: Row[] }[] = [];
const knownColumns: Record<string, string[] | undefined> = {};

const makeQuery = (table: string) => {
  const filters: [string, unknown][] = [];
  let pending: Row[] | null = null;
  let ignoreDuplicates = false;
  let single = false;

  const run = () => {
    if (pending) {
      const cols = knownColumns[table];
      const bad = cols && pending.flatMap(r => Object.keys(r)).find(k => !cols.includes(k));
      if (bad) {
        return { data: null, error: { code: 'PGRST204', message: `Could not find the '${bad}' column of '${table}' in the schema cache` } };
      }
      insertCalls.push({ table, rows: pending });
      const rows = (db[table] ??= []);
      const inserted: Row[] = [];
      for (const r of pending) {
        const row = { id: r['id'] ?? `new-${rows.length}`, ...r };
        if (rows.some(x => x['id'] === row['id'])) {
          if (ignoreDuplicates) continue;
          return { data: null, error: { code: '23505', message: 'duplicate key' } };
        }
        rows.push(row);
        inserted.push(row);
      }
      return { data: single ? inserted[0] ?? null : inserted.map(r => ({ id: r['id'] })), error: null };
    }
    const data = (db[table] ?? []).filter(r => filters.every(([k, v]) => r[k] === v));
    return { data, error: null };
  };

  const q = {
    select: () => q,
    eq: (k: string, v: unknown) => { filters.push([k, v]); return q; },
    order: () => q,
    range: () => q,
    single: () => { single = true; return q; },
    insert: (rows: Row | Row[]) => { pending = Array.isArray(rows) ? rows : [rows]; return q; },
    upsert: (rows: Row[], opts?: { ignoreDuplicates?: boolean }) => {
      pending = rows;
      ignoreDuplicates = Boolean(opts?.ignoreDuplicates);
      return q;
    },
    then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => Promise.resolve(run()).then(resolve, reject),
  };
  return q;
};

vi.mock('@/lib/supabaseClient', () => ({ supabase: { from: (table: string) => makeQuery(table) } }));

const { BackupService } = await import('@/services/BackupService');

const ME = 'user-me';

beforeEach(() => {
  for (const k of Object.keys(db)) delete db[k];
  for (const k of Object.keys(knownColumns)) delete knownColumns[k];
  insertCalls.length = 0;
});

describe('backup file format', () => {
  it('round-trips through createBackup/parseBackup, keeping the owner id', () => {
    const backup = createBackup([{ id: 't1', title: 'A' } as never], [], [], undefined, ME);
    const parsed = parseBackup(JSON.stringify(backup));
    expect(parsed.success).toBe(true);
    expect(parsed.userId).toBe(ME);
    expect(parsed.metadata.taskCount).toBe(1);
  });

  it('rejects files that are not backups', () => {
    expect(parseBackup('null').success).toBe(false);
    expect(parseBackup('{"foo":1}').success).toBe(false);
    expect(parseBackup('not json').success).toBe(false);
  });
});

describe('CSV export', () => {
  it('quotes separators and neutralises formulas', () => {
    const csv = exportTasksCSV([{ id: '1', title: '=HYPERLINK("x")', description: 'a, b\nc', completed: false } as never]);
    const [, row] = csv.split('\r\n');
    expect(row).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('"a, b\nc"');
  });
});

describe('BackupService.restore', () => {
  it('adds only what is missing, rewrites ownership and is idempotent', async () => {
    db['workspaces'] = [{ id: 'ws-existing', name: 'Mine', user_id: ME }];
    db['workspace_members'] = [{ workspace_id: 'ws-existing', user_id: ME, role: 'owner' }];
    db['tasks'] = [{ id: 't-existing', title: 'Already here', user_id: ME }];

    const backup = {
      userId: 'old-account',
      workspaces: [
        { id: 'ws-existing', name: 'Mine', user_id: 'old-account' },
        { id: 'ws-new', name: 'Restored', icon: 'Book', user_id: 'old-account' },
        { id: 'ws-teammate', name: 'Not mine', user_id: 'someone-else' },
      ],
      tasks: [
        { id: 't-existing', title: 'Already here', user_id: 'old-account' },
        { id: 't-new', title: 'New', user_id: 'old-account', workspace_id: 'ws-new' },
        { id: 't-orphan', title: 'Orphan', user_id: 'old-account', workspace_id: 'ws-gone' },
        { id: 't-teammate', title: 'Theirs', user_id: 'someone-else', workspace_id: 'ws-teammate' },
      ],
      laps: [{ id: 'l1', user_id: 'old-account', name: 'S1', task_id: 'deleted-task', workspace_id: 'ws-new' }],
    } as never;

    const summary = await BackupService.restore(backup, ME);

    expect(summary).toMatchObject({ workspacesAdded: 1, tasksAdded: 2, lapsAdded: 1, failed: 0 });
    expect(db['workspaces']!.map(w => w['id'])).toEqual(['ws-existing', 'ws-new']);
    const restored = Object.fromEntries(db['tasks']!.map(t => [t['id'], t]));
    expect(restored['t-new']).toMatchObject({ user_id: ME, workspace_id: 'ws-new' });
    expect(restored['t-orphan']).toMatchObject({ user_id: ME, workspace_id: null });
    expect(restored['t-teammate']).toBeUndefined();
    expect(db['study_laps']![0]).toMatchObject({ user_id: ME, task_id: null, workspace_id: 'ws-new' });

    const again = await BackupService.restore(backup, ME);
    expect(again).toMatchObject({ workspacesAdded: 0, tasksAdded: 0, lapsAdded: 0, failed: 0 });
    expect(db['tasks']).toHaveLength(3);
  });

  it('drops columns the database does not have and retries', async () => {
    knownColumns['tasks'] = ['id', 'title', 'user_id', 'workspace_id'];
    const summary = await BackupService.restore(
      { workspaces: [], laps: [], tasks: [{ id: 't1', title: 'A', priority: 'high' }] } as never,
      ME,
    );
    expect(summary.tasksAdded).toBe(1);
    expect(db['tasks']![0]).not.toHaveProperty('priority');
  });
});
