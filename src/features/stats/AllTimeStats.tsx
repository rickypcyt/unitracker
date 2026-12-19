import { CheckCircle2, Flame, Timer } from 'lucide-react';
import { type ReactNode, useMemo } from 'react';

import { useLaps, useTasksOnly } from '@/store/appStore';
import { getStreakStats } from '@/shared/utils/streak';
import { lapActivityDates } from '@/shared/utils/lapDays';
import useDemoMode from '@/features/demo/useDemoMode';

interface Cell {
  label: string;
  value: string;
  sub: string;
  icon: ReactNode;
}

/** Lifetime totals (first cells of the Study time card): study streak, pomodoros and completed tasks. */
const AllTimeStats = () => {
  const { laps } = useLaps();
  const tasks = useTasksOnly();
  const { isDemo, demoLaps, demoTasks } = useDemoMode();

  const sourceLaps = isDemo ? demoLaps : laps;
  const sourceTasks = isDemo ? demoTasks : tasks;

  const stats = useMemo(() => {
    const completed = sourceTasks.filter(t => t.completed);
    const { current, best } = getStreakStats([
      ...lapActivityDates(sourceLaps),
      ...completed.map(t => t.completed_at),
    ]);
    return {
      streak: current,
      best: Math.max(best, current),
      pomodoros: sourceLaps.reduce((acc, lap) => acc + (lap.pomodoros_completed ?? 0), 0),
      tasksDone: completed.length,
    };
  }, [sourceLaps, sourceTasks]);

  const cells: Cell[] = [
    {
      label: 'Current streak',
      value: String(stats.streak),
      sub: `${stats.streak === 1 ? 'day' : 'days'} · best ${stats.best}`,
      icon: <Flame size={14} className="text-orange-500" />,
    },
    {
      label: 'Pomodoros',
      value: String(stats.pomodoros),
      sub: 'completed',
      icon: <Timer size={14} className="text-red-500" />,
    },
    {
      label: 'Tasks done',
      value: String(stats.tasksDone),
      sub: 'completed',
      icon: <CheckCircle2 size={14} className="text-green-500" />,
    },
  ];

  // Cells only: rendered as the first items of the "Study time" grid (StatisticsGrid's `leading`)
  return (
    <>
      {cells.map(cell => (
        <div key={cell.label} className="flex flex-col gap-1.5 bg-(--bg-secondary) px-4 py-4">
          <div className="flex min-w-0 items-center gap-2">
            {cell.icon}
            <span className="truncate text-xs font-semibold uppercase tracking-wide text-(--text-secondary)">
              {cell.label}
            </span>
          </div>
          <span className="text-xl font-bold leading-tight tabular-nums text-(--text-primary) sm:text-2xl">
            {cell.value}
          </span>
          <span className="text-xs tabular-nums text-(--text-secondary)">{cell.sub}</span>
        </div>
      ))}

    </>
  );
};

export default AllTimeStats;
