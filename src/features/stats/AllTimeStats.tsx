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
        <div key={cell.label} className="flex min-w-0 flex-col items-center justify-center gap-0.5 px-3 py-3.5 text-center">
          <span className="flex max-w-full items-center justify-center gap-1.5 text-[13px] font-semibold tracking-tight text-(--text-secondary)">
            {cell.icon}
            <span className="truncate">{cell.label}</span>
          </span>
          <span className="text-[24px] font-semibold leading-tight tracking-tight tabular-nums text-(--text-primary)">
            {cell.value}
          </span>
          <span className="max-w-full truncate text-[13px] tabular-nums tracking-tight text-(--text-secondary)">{cell.sub}</span>
        </div>
      ))}

    </>
  );
};

export default AllTimeStats;
