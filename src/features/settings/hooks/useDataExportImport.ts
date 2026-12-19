import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { BackupService } from '@/services/BackupService';
import { WorkspaceService } from '@/services/WorkspaceService';
import { useAppStore, useWorkspace, useWorkspaceActions } from '@/store/appStore';
import { forceLapRefresh } from '@/store/LapActions';
import { downloadBackup, parseBackup, type RestoreResult } from '@/features/settings/data/backupRestore';
import { downloadSessionsCSV, downloadStatsCSV, downloadTasksCSV, type StatsExportData } from '@/features/settings/data/csvExport';
import {
  importFromCSV,
  importFromGoogleCalendar,
  importFromNotion,
  importFromTodoist,
  importedTaskToTask,
  type ImportResult,
  type ImportSource,
  readFileAsText,
} from '@/features/settings/data/dataImport';
import { exportSessionsPDF, exportStatsPDF, exportTasksPDF } from '@/features/settings/data/pdfExport';
import { supabase } from '@/lib/supabaseClient';
import { durationToSeconds } from '@/shared/utils/timeUtils';
import { splitLapByDay } from '@/shared/utils/lapDays';
import posthog from 'posthog-js';
import type { Task } from '@/schemas/task';
import type { Lap } from '@/types/lap';

function durationToMinutes(duration: string | undefined): number {
  return Math.round(durationToSeconds(duration) / 60);
}

function computeStatsData(tasks: Task[], laps: Lap[]): StatsExportData {
  const now = new Date();
  const todayLocal = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrowLocal = new Date(todayLocal);
  tomorrowLocal.setDate(todayLocal.getDate() + 1);
  const weekStart = new Date(todayLocal);
  weekStart.setDate(todayLocal.getDate() - todayLocal.getDay() + (todayLocal.getDay() === 0 ? -6 : 1));
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  let todayMinutes = 0, weekMinutes = 0, monthMinutes = 0, yearMinutes = 0;
  let totalStudyMinutes = 0;
  let doneToday = 0, doneWeek = 0, doneMonth = 0, doneYear = 0;
  let totalTasksCompleted = 0;
  let pomodoroMinutes = 0;

  laps.forEach(lap => {
    if (!lap.created_at) return;
    const minutes = durationToMinutes(lap.duration);
    totalStudyMinutes += minutes;

    // Time studied past midnight belongs to the next day (see lapDays)
    for (const slice of splitLapByDay(lap)) {
      const d = slice.start;
      const m = slice.seconds / 60;
      if (d >= todayLocal && d < tomorrowLocal) todayMinutes += m;
      if (d >= weekStart) weekMinutes += m;
      if (d.getFullYear() === currentYear && d.getMonth() === currentMonth) monthMinutes += m;
      if (d.getFullYear() === currentYear) yearMinutes += m;
    }

    if (lap.type === 'pomodoro' || (lap.name && lap.name.toLowerCase().includes('pomo'))) {
      pomodoroMinutes += minutes;
    }
  });

  tasks.forEach(task => {
    if (task.completed) {
      totalTasksCompleted++;
      if (task.completed_at) {
        const completedDate = new Date(task.completed_at);
        if (completedDate >= todayLocal && completedDate < tomorrowLocal) doneToday++;
        if (completedDate >= weekStart) doneWeek++;
        if (completedDate.getFullYear() === currentYear && completedDate.getMonth() === currentMonth) doneMonth++;
        if (completedDate.getFullYear() === currentYear) doneYear++;
      }
    }
  });

  // Longest streak
  const completedDates = tasks
    .filter(t => t.completed && t.completed_at)
    .map(t => new Date(t.completed_at!).setHours(0, 0, 0, 0))
    .sort((a, b) => a - b);
  let longestStreak = 0;
  if (completedDates.length > 0) {
    let streak = 1, maxStreak = 1;
    for (let i = 1; i < completedDates.length; i++) {
      const curr = completedDates[i]!;
      const prev = completedDates[i - 1]!;
      if (curr - prev === 86400000) {
        streak++;
        maxStreak = Math.max(maxStreak, streak);
      } else if (curr !== prev) {
        streak = 1;
      }
    }
    longestStreak = maxStreak;
  }

  // Avg per day
  const days = new Set(laps.flatMap(lap => splitLapByDay(lap).map(slice => slice.date)));
  const avgPerDay = days.size > 0 ? totalStudyMinutes / days.size : 0;

  // Total pomodoros from laps
  const totalPomodoros = laps.reduce((acc, lap) => acc + (lap.pomodoros_completed ?? 0), 0);

  return {
    totalStudyMinutes,
    totalTasksCompleted,
    totalPomodoros,
    longestStreak,
    todayMinutes: Math.round(todayMinutes),
    weekMinutes: Math.round(weekMinutes),
    monthMinutes: Math.round(monthMinutes),
    yearMinutes: Math.round(yearMinutes),
    doneToday,
    doneWeek,
    doneMonth,
    doneYear,
    avgPerDay,
    pomodoroMinutes,
  };
}

type ExportFormat = 'csv' | 'pdf';
type DataType = 'tasks' | 'sessions' | 'stats';

export interface UseDataExportImportReturn {
  exporting: boolean;
  importing: boolean;
  lastImportResult: ImportResult | null;
  lastRestoreResult: RestoreResult | null;
  exportData: (dataType: DataType, format: ExportFormat, statsData?: StatsExportData) => Promise<void>;
  importTasks: (file: File, source: ImportSource) => Promise<ImportResult>;
  exportBackup: () => Promise<void>;
  restoreBackup: (file: File) => Promise<RestoreResult>;
  clearResults: () => void;
}

export function useDataExportImport(): UseDataExportImportReturn {
  const { t } = useTranslation();
  const { user } = useAuth();
  const storeTasks = useAppStore(state => state.tasks.tasks);
  const storeLaps = useAppStore(state => state.laps.laps);
  const fetchStoreTasks = useAppStore(state => state.fetchTasks);
  const { workspaces: storeWorkspaces, currentWorkspace } = useWorkspace();
  const { setWorkspaces } = useWorkspaceActions();

  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [lastImportResult, setLastImportResult] = useState<ImportResult | null>(null);
  const [lastRestoreResult, setLastRestoreResult] = useState<RestoreResult | null>(null);

  const userId = (user?.id as string | undefined) ?? null;

  /** Signed in: everything the user owns, fresh from the DB. Otherwise (demo): what's on screen. */
  const loadSnapshot = useCallback(async () => {
    if (userId) return BackupService.fetchSnapshot(userId);
    return { tasks: storeTasks as unknown as Task[], laps: storeLaps, workspaces: storeWorkspaces };
  }, [userId, storeTasks, storeLaps, storeWorkspaces]);

  const exportData = useCallback(async (
    dataType: DataType,
    format: ExportFormat,
    statsData?: StatsExportData
  ) => {
    setExporting(true);
    try {
      const { tasks, laps } = await loadSnapshot();
      if (dataType === 'tasks') {
        if (format === 'csv') downloadTasksCSV(tasks);
        else exportTasksPDF(tasks);
        toast.success(t('dataTransfer.exportedTasks', { count: tasks.length }));
      } else if (dataType === 'sessions') {
        if (format === 'csv') downloadSessionsCSV(laps);
        else exportSessionsPDF(laps);
        toast.success(t('dataTransfer.exportedSessions', { count: laps.length }));
      } else if (dataType === 'stats') {
        const data = statsData ?? computeStatsData(tasks as unknown as Task[], laps);
        if (format === 'csv') downloadStatsCSV(data);
        else exportStatsPDF(data);
        toast.success(t('dataTransfer.exportedStats'));
      }
      if (posthog.__loaded) posthog.capture('data_exported', { data_type: dataType, format });
    } catch (err) {
      toast.error(t('dataTransfer.exportError', { reason: err instanceof Error ? err.message : String(err) }));
    } finally {
      setExporting(false);
    }
  }, [loadSnapshot, t]);

  const importTasks = useCallback(async (file: File, source: ImportSource): Promise<ImportResult> => {
    setImporting(true);
    try {
      const text = await readFileAsText(file);
      let result: ImportResult;

      if (source === 'csv') {
        result = importFromCSV(text);
      } else if (source === 'notion') {
        result = importFromNotion(text);
      } else if (source === 'todoist') {
        result = importFromTodoist(text);
      } else {
        result = importFromGoogleCalendar(text);
      }

      if (result.tasks.length === 0) {
        toast.error('No tasks found in file');
        setLastImportResult(result);
        return result;
      }

      // Insert tasks into Supabase if user is logged in
      if (user?.id) {
        const workspaceId = currentWorkspace?.id as string | undefined;
        const tasksToInsert = result.tasks.map(t => importedTaskToTask(t, user.id, workspaceId));

        const { error: insertError } = await supabase
          .from('tasks')
          .insert(tasksToInsert);

        if (insertError) {
          toast.error(`Import failed: ${insertError.message}`);
          return result;
        }

        toast.success(`Imported ${result.tasks.length} tasks from ${source}`);
        if (posthog.__loaded) {
          posthog.capture('tasks_imported', { source, task_count: result.tasks.length });
        }
      } else {
        toast.error('Please log in to import tasks');
      }

      setLastImportResult(result);
      return result;
    } catch (err) {
      toast.error(`Import failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
      const result: ImportResult = { tasks: [], source, count: 0 };
      setLastImportResult(result);
      return result;
    } finally {
      setImporting(false);
    }
  }, [user, currentWorkspace]);

  const exportBackup = useCallback(async () => {
    setExporting(true);
    try {
      const { tasks, laps, workspaces } = await loadSnapshot();
      downloadBackup(tasks, laps, workspaces, undefined, userId ?? undefined);
      toast.success(t('dataTransfer.backupDownloaded', {
        tasks: tasks.length,
        sessions: laps.length,
        workspaces: workspaces.length,
      }));
      if (posthog.__loaded) posthog.capture('backup_exported', { task_count: tasks.length, session_count: laps.length });
    } catch (err) {
      toast.error(t('dataTransfer.backupError', { reason: err instanceof Error ? err.message : String(err) }));
    } finally {
      setExporting(false);
    }
  }, [loadSnapshot, userId, t]);

  const restoreBackup = useCallback(async (file: File): Promise<RestoreResult> => {
    const failed = (error: string): RestoreResult => ({
      success: false, tasks: [], laps: [], workspaces: [], error,
      metadata: { taskCount: 0, lapCount: 0, workspaceCount: 0 },
    });

    if (!userId) {
      toast.error(t('dataTransfer.loginToRestore'));
      return failed('not signed in');
    }

    setImporting(true);
    try {
      const parsed = parseBackup(await readFileAsText(file));
      if (!parsed.success) {
        toast.error(t('dataTransfer.invalidBackup'));
        setLastRestoreResult(parsed);
        return parsed;
      }

      const summary = await BackupService.restore(parsed, userId);

      // Reload what changed so it shows up without a page refresh.
      const [freshWorkspaces] = await Promise.all([
        WorkspaceService.fetchWorkspaces(userId).catch(() => null),
        fetchStoreTasks(currentWorkspace?.id as string | undefined, true).catch(() => undefined),
        forceLapRefresh().catch(() => undefined),
      ]);
      if (freshWorkspaces) setWorkspaces(freshWorkspaces);

      const added = summary.tasksAdded + summary.lapsAdded + summary.workspacesAdded;
      const message = t('dataTransfer.restored', {
        tasks: summary.tasksAdded,
        sessions: summary.lapsAdded,
        workspaces: summary.workspacesAdded,
      });
      if (summary.failed > 0) {
        toast.error(t('dataTransfer.restorePartial', { message, failed: summary.failed, reason: summary.error ?? '' }));
      } else if (added === 0) {
        toast.success(t('dataTransfer.restoreNothingNew'));
      } else {
        toast.success(summary.skipped > 0 ? `${message} ${t('dataTransfer.restoreSkipped', { count: summary.skipped })}` : message);
      }

      if (posthog.__loaded) {
        posthog.capture('backup_restored', {
          task_count: summary.tasksAdded,
          session_count: summary.lapsAdded,
          workspace_count: summary.workspacesAdded,
          failed_count: summary.failed,
        });
      }

      const result: RestoreResult = summary.failed > 0 && added === 0
        ? { ...parsed, success: false, error: summary.error }
        : parsed;
      setLastRestoreResult(result);
      return result;
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      toast.error(t('dataTransfer.restoreError', { reason }));
      const result = failed(reason);
      setLastRestoreResult(result);
      return result;
    } finally {
      setImporting(false);
    }
  }, [userId, t, fetchStoreTasks, currentWorkspace, setWorkspaces]);

  const clearResults = useCallback(() => {
    setLastImportResult(null);
    setLastRestoreResult(null);
  }, []);

  return {
    exporting,
    importing,
    lastImportResult,
    lastRestoreResult,
    exportData,
    importTasks,
    exportBackup,
    restoreBackup,
    clearResults,
  };
}
