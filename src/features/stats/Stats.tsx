import { Activity } from 'lucide-react';
import { ReactElement, ReactNode } from 'react';
import AllTimeStats from '@/features/stats/AllTimeStats';
import { useLaps } from '@/store/appStore';

import useDemoMode from '@/features/demo/useDemoMode';
import { formatHMS } from '@/shared/utils/timeUtils';
import { lapStart, splitLapByDay } from '@/shared/utils/lapDays';
import type { Lap } from '@/types/lap';

interface StatData {
  todayMinutes: number;
  yesterdayMinutes: number;
  weekMinutes: number;
  monthMinutes: number;
  yearMinutes: number;
  lastYearMinutes: number;
  sessionsToday: number;
  sessionsYesterday: number;
  sessionsWeek: number;
  sessionsMonth: number;
  sessionsYear: number;
  sessionsLastYear: number;
}

function formatMinutesToHMS(minutes: number): string {
  return formatHMS(minutes * 60);
}

function useLapStats(laps: Lap[]) {
  // Obtener fechas en la zona horaria local
  const now = new Date();
  const todayLocal = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrowLocal = new Date(todayLocal);
  tomorrowLocal.setDate(todayLocal.getDate() + 1);
  const yesterdayLocal = new Date(todayLocal);
  yesterdayLocal.setDate(todayLocal.getDate() - 1);

  // Calcular inicio de la semana (lunes)
  const weekStart = new Date(todayLocal);
  weekStart.setDate(todayLocal.getDate() - todayLocal.getDay() + (todayLocal.getDay() === 0 ? -6 : 1));

  // Obtener año y mes actual
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const stats = {
    todayMinutes: 0,
    yesterdayMinutes: 0,
    weekMinutes: 0,
    monthMinutes: 0,
    yearMinutes: 0,
    lastYearMinutes: 0,
    sessionsToday: 0,
    sessionsYesterday: 0,
    sessionsWeek: 0,
    sessionsMonth: 0,
    sessionsYear: 0,
    sessionsLastYear: 0,
  };

  // Study time goes to the day(s) it was studied on (a session past midnight is split); the
  // session itself counts once, on the day it started.
  type Period = 'today' | 'yesterday' | 'week' | 'month' | 'year' | 'lastYear';
  const periodsOf = (d: Date): Period[] => {
    const out: Period[] = [];
    if (d >= todayLocal && d < tomorrowLocal) out.push('today');
    if (d >= yesterdayLocal && d < todayLocal) out.push('yesterday');
    if (d >= weekStart) out.push('week');
    if (d.getFullYear() === currentYear && d.getMonth() === currentMonth) out.push('month');
    if (d.getFullYear() === currentYear) out.push('year');
    if (d.getFullYear() === currentYear - 1) out.push('lastYear');
    return out;
  };
  const minutesKey = {
    today: 'todayMinutes', yesterday: 'yesterdayMinutes', week: 'weekMinutes',
    month: 'monthMinutes', year: 'yearMinutes', lastYear: 'lastYearMinutes',
  } as const;
  const sessionsKey = {
    today: 'sessionsToday', yesterday: 'sessionsYesterday', week: 'sessionsWeek',
    month: 'sessionsMonth', year: 'sessionsYear', lastYear: 'sessionsLastYear',
  } as const;

  laps.forEach(lap => {
    for (const slice of splitLapByDay(lap)) {
      for (const p of periodsOf(slice.start)) stats[minutesKey[p]] += slice.seconds / 60;
    }
    const started = lapStart(lap);
    if (started) for (const p of periodsOf(started)) stats[sessionsKey[p]] += 1;
  });

  for (const key of Object.values(minutesKey)) stats[key] = Math.round(stats[key]);
  return stats;
}

const periods = [
  { label: 'Today', timeKey: 'todayMinutes', sessionKey: 'sessionsToday' },
  { label: 'Yesterday', timeKey: 'yesterdayMinutes', sessionKey: 'sessionsYesterday' },
  { label: 'This Week', timeKey: 'weekMinutes', sessionKey: 'sessionsWeek' },
  { label: 'This Month', timeKey: 'monthMinutes', sessionKey: 'sessionsMonth' },
  { label: 'This Year', timeKey: 'yearMinutes', sessionKey: 'sessionsYear' },
  { label: 'Last Year', timeKey: 'lastYearMinutes', sessionKey: 'sessionsLastYear' },
] as const;

const PERIOD_COLORS: Record<string, string> = {
  'Today': '#0A84FF',
  'Yesterday': '#a855f7',
  'This Week': '#22c55e',
  'This Month': '#f59e0b',
  'This Year': '#ef4444',
  'Last Year': '#14b8a6',
};

const StatisticsGrid = ({ statsData, leading }: { statsData: StatData; leading?: ReactNode }) => {
  return (
    <section
      aria-label="Overview"
      className="overflow-hidden rounded-2xl border-ui border-(--border-primary) bg-(--bg-secondary)"
    >
      {/* Card header — same style as the "Charts" card */}
      <div className="flex items-center gap-2 border-b border-(--border-primary) px-4 py-3">
        <Activity size={16} className="text-(--accent-primary)" />
        <h3 className="text-sm font-bold uppercase tracking-wider text-(--text-secondary)">Overview</h3>
      </div>

      {/* Cells separated by 1px dividers (gap reveals the border colour behind).
          Lifetime cells (streak, pomodoros, tasks) come first, then the periods.
          9 cells: 3 per row up to 2xl, a single row on very wide screens. */}
      <div className="grid grid-cols-2 gap-px bg-(--border-primary) sm:grid-cols-3 2xl:grid-cols-9">
        {leading}
        {periods.map(({ label, timeKey, sessionKey }) => {
          const color = PERIOD_COLORS[label] ?? 'var(--accent-primary)';
          const minutes = statsData[timeKey] || 0;
          const sessions = statsData[sessionKey] || 0;
          const active = minutes > 0;
          return (
            <div key={label} className="flex flex-col gap-1.5 bg-(--bg-secondary) px-4 py-4">
              <div className="flex items-center gap-2">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: color, opacity: active ? 1 : 0.4 }}
                  aria-hidden="true"
                />
                <span className="truncate text-xs font-semibold uppercase tracking-wide text-(--text-secondary)">{label}</span>
              </div>
              <span
                className="text-xl font-bold leading-tight tabular-nums sm:text-2xl"
                style={{ color: active ? 'var(--text-primary)' : 'var(--text-secondary)' }}
              >
                {formatMinutesToHMS(minutes)}
              </span>
              <span className="text-xs tabular-nums text-(--text-secondary)">
                {sessions} {sessions === 1 ? 'session' : 'sessions'}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
};

const Statistics = (): ReactElement => {
  const { laps } = useLaps();
  const { isDemo, demoLaps } = useDemoMode();
  // Demo history goes through the same maths as real sessions, so every number matches the charts
  const statsData = useLapStats(isDemo ? demoLaps : laps);

  return (
    <StatisticsGrid statsData={statsData} leading={<AllTimeStats />} />
  );
};

export default Statistics; 