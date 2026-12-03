import { parseDateFromString } from '@/shared/utils/dateUtils';

export interface TaskSortConfig {
  type: string;
  direction: string;
}

export const DEFAULT_TASK_SORT: TaskSortConfig = { type: 'deadline', direction: 'asc' };

interface SortableTask {
  title?: string | null;
  difficulty?: string | null;
  created_at?: string | null;
  deadline?: string | null;
}

const DIFFICULTY_ORDER: Record<string, number> = { easy: 1, medium: 2, hard: 3 };

const time = (value: string | null | undefined): number | null => {
  if (!value) return null;
  const date = parseDateFromString(value) ?? new Date(value);
  const ms = date.getTime();
  return Number.isNaN(ms) ? null : ms;
};

/**
 * Orders an assignment's tasks by the column's "Sort by" choice.
 * Tasks without a deadline always go last when sorting by deadline (in either direction).
 */
export function sortTasks<T extends SortableTask>(tasks: T[], config: TaskSortConfig = DEFAULT_TASK_SORT): T[] {
  const dir = config.direction === 'desc' ? -1 : 1;
  const sorted = [...tasks];

  switch (config.type) {
    case 'alphabetical':
      sorted.sort((a, b) => dir * String(a.title ?? '').localeCompare(String(b.title ?? '')));
      break;
    case 'difficulty':
      sorted.sort(
        (a, b) =>
          dir *
          ((DIFFICULTY_ORDER[String(a.difficulty ?? '').toLowerCase()] ?? 4) -
            (DIFFICULTY_ORDER[String(b.difficulty ?? '').toLowerCase()] ?? 4)),
      );
      break;
    case 'dateAdded':
      sorted.sort((a, b) => dir * ((time(a.created_at) ?? 0) - (time(b.created_at) ?? 0)));
      break;
    case 'deadline':
    default:
      sorted.sort((a, b) => {
        const ta = time(a.deadline);
        const tb = time(b.deadline);
        if (ta === null && tb === null) return 0;
        if (ta === null) return 1;
        if (tb === null) return -1;
        return dir * (ta - tb);
      });
      break;
  }
  return sorted;
}
