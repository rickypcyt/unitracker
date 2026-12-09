import { ArrowDownRight, ArrowUpRight, BarChart3, ChevronLeft, ChevronRight, Minus } from 'lucide-react';
import { lazy, memo, type ReactNode, Suspense, useMemo, useState } from 'react';

import ChartCard from './ChartCard';

// Recharts is heavy: load it with the chart, not with the app (or the landing page)
const StatsChart = lazy(() => import('./StatsChart'));
import { getLocalDateString } from '@/shared/utils/dateUtils';
import { durationToSeconds, formatHMS } from '@/shared/utils/timeUtils';
import useDemoMode from '@/features/demo/useDemoMode';
import { useAccentColor } from '@/features/settings/hooks/useAccentColor';
import { useLaps } from '@/store/appStore';

const weekDayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const monthLabels = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

function formatMinutesToHHMM(minutes: number) {
  return formatHMS(minutes * 60);
}

function getMonday(date: Date, offset = 0) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1) - offset;
  return new Date(d.setDate(diff));
}

function getWeekDays(monday: Date) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return getLocalDateString(d);
  });
}

function getMonthDays(date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: daysInMonth }, (_, i) => {
    const d = new Date(year, month, i + 1);
    return getLocalDateString(d);
  });
}

function getISOWeekNumber(date: Date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(),0,1));
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1)/7);
}

interface PeriodNavProps {
  label: string;
  onPrevious: () => void;
  onNext: () => void;
  isNextDisabled?: boolean;
}

const PeriodNav = ({ label, onPrevious, onNext, isNextDisabled }: PeriodNavProps) => (
  <div className="flex items-center gap-1 rounded-xl border border-(--border-primary) bg-(--bg-secondary) p-1">
    <button
      onClick={onPrevious}
      className="flex h-8 w-8 items-center justify-center rounded-lg text-(--text-secondary)"
      aria-label="Previous"
    >
      <ChevronLeft size={18} />
    </button>
    <span className="min-w-[96px] select-none text-center text-sm font-semibold text-(--text-primary) sm:min-w-[132px]">
      {label}
    </span>
    <button
      onClick={onNext}
      className="flex h-8 w-8 items-center justify-center rounded-lg text-(--text-secondary) disabled:cursor-not-allowed disabled:opacity-30"
      aria-label="Next"
      disabled={isNextDisabled}
    >
      <ChevronRight size={18} />
    </button>
  </div>
);

const PeriodSelector = ({
  period,
  onChange,
}: {
  period: 'week' | 'month' | 'year';
  onChange: (period: 'week' | 'month' | 'year') => void;
}) => (
  <div className="flex w-full items-center gap-1 rounded-xl bg-(--bg-secondary) p-1 sm:w-auto" role="tablist" aria-label="Chart period">
    {(['week', 'month', 'year'] as const).map(option => (
      <button
        key={option}
        role="tab"
        aria-selected={period === option}
        onClick={() => onChange(option)}
        className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-semibold capitalize transition-colors sm:flex-none sm:px-4 ${
          period === option
            ? 'bg-(--bg-primary) text-(--text-primary) shadow-sm'
            : 'text-(--text-secondary)'
        }`}
      >
        {option}
      </button>
    ))}
  </div>
);

/** 216 → "3h 36m", 54 → "54m", 0 → "0m" */
const fmtDuration = (minutes: number) => {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
};

/** One KPI: small label, large value, muted context line. Cells sit in a divider grid. */
const SummaryStat = ({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) => (
  <div className="flex min-w-0 flex-col gap-1 bg-(--bg-primary) px-4 py-3">
    <span className="truncate text-xs font-medium text-(--text-secondary)">{label}</span>
    <span className="truncate text-2xl font-semibold leading-tight tracking-tight tabular-nums text-(--text-primary)">
      {value}
    </span>
    {sub && <span className="truncate text-xs tabular-nums text-(--text-secondary)">{sub}</span>}
  </div>
);

/** "+12%" / "−24%" pill with an arrow; neutral when there is nothing to compare. */
const DeltaBadge = ({ delta }: { delta: number | null }) => {
  if (delta === null) return <span className="text-(--text-secondary)">—</span>;
  const tone =
    delta > 0
      ? 'text-green-600 dark:text-green-400 bg-green-500/10'
      : delta < 0
      ? 'text-red-600 dark:text-red-400 bg-red-500/10'
      : 'text-(--text-secondary) bg-(--bg-secondary)';
  const Icon = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus;
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xl font-semibold ${tone}`}>
      <Icon size={18} strokeWidth={2.5} />
      {delta > 0 ? '+' : delta < 0 ? '−' : ''}
      {Math.abs(delta)}%
    </span>
  );
};

const StatsChartsPanel = memo(() => {
  const { laps: userLaps } = useLaps();
  const { isDemo, demoLaps } = useDemoMode();
  // Demo history runs through the real chart code: navigation, totals and deltas all work
  const laps = isDemo ? demoLaps : userLaps;
  const accentColor = useAccentColor();
  const [period, setPeriod] = useState<'week' | 'month' | 'year'>('week');

  // Week
  const [weekOffset, setWeekOffset] = useState(0);
  const shownWeekMonday = useMemo(() => {
    const today = new Date();
    return getMonday(today, weekOffset * 7);
  }, [weekOffset]);
  const shownWeekNumber = getISOWeekNumber(shownWeekMonday);
  const shownWeekData = useMemo(() => {
    const dailyMinutes = laps.reduce((acc, lap) => {
      const lapDate = getLocalDateString(new Date(lap.created_at));
      if (!lapDate) return acc;

      const minutes = Math.round(durationToSeconds(lap.duration) / 60);
      acc[lapDate] = (acc[lapDate] || 0) + minutes;
      return acc;
    }, {} as Record<string, number>);
    
    const weekDays = getWeekDays(shownWeekMonday);
    return weekDayLabels.map((label, idx) => {
      const date = weekDays[idx];
      const minutes = date && dailyMinutes[date] ? dailyMinutes[date] : 0;
      return {
        date: date || '',
        minutes,
        hoursLabel: formatMinutesToHHMM(minutes),
        dayName: label,
      };
    });
  }, [laps, shownWeekMonday]);

  // Month
  const [monthOffset, setMonthOffset] = useState(0);
  const shownMonthDate = useMemo(() => {
    const now = new Date();
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    d.setUTCMonth(d.getUTCMonth() + monthOffset);
    return d;
  }, [monthOffset]);
  const shownMonthData = useMemo(() => {
    const year = shownMonthDate.getFullYear();
    const month = shownMonthDate.getMonth();
    const monthDays = getMonthDays(shownMonthDate);
    
    const dailyMinutes = laps.reduce((acc, lap) => {
      const lapDateObj = new Date(lap.created_at);
      if (lapDateObj.getFullYear() === year && lapDateObj.getMonth() === month) {
        const lapDate = getLocalDateString(lapDateObj);
        if (!lapDate) return acc;

        const minutes = Math.round(durationToSeconds(lap.duration) / 60);
        acc[lapDate] = (acc[lapDate] || 0) + minutes;
      }
      return acc;
    }, {} as Record<string, number>);
    
    return monthDays.map((date, idx) => {
      const minutes = date && dailyMinutes[date] ? dailyMinutes[date] : 0;
      return {
        date: date || '',
        minutes,
        hoursLabel: formatMinutesToHHMM(minutes),
        dayName: idx.toString(),
        realDay: (idx + 1).toString(),
      };
    });
  }, [laps, shownMonthDate]);

  // Year
  const [yearOffset, setYearOffset] = useState(0);
  const shownYear = useMemo(() => {
    const today = new Date();
    return today.getFullYear() - yearOffset;
  }, [yearOffset]);
  
  const shownYearData = useMemo(() => {
    const monthlyMinutes = Array(12).fill(0);
    
    laps.forEach(lap => {
      const lapDate = new Date(lap.created_at);
      if (lapDate.getFullYear() === shownYear) {
        const month = lapDate.getMonth();
        const minutes = Math.round(durationToSeconds(lap.duration) / 60);
        monthlyMinutes[month] = (monthlyMinutes[month] || 0) + minutes;
      }
    });
    
    return monthLabels.map((label, idx) => ({
      month: label,
      minutes: monthlyMinutes[idx] || 0,
      hoursLabel: formatMinutesToHHMM(monthlyMinutes[idx] || 0),
      dayName: label,
      date: `${shownYear}-${String(idx+1).padStart(2,'0')}-01`,
    }));
  }, [laps, shownYear]);

  const weekData = shownWeekData;
  const monthData = shownMonthData;
  const yearData = shownYearData;

  const weekLabel = `Week ${shownWeekNumber}`;
  const monthLabel = shownMonthDate.toLocaleString('default', { month: 'long', year: 'numeric' });
  const yearLabel = `${shownYear}`;
  const chartData = period === 'week' ? weekData : period === 'month' ? monthData : yearData;
  const chartLabel = period === 'week' ? weekLabel : period === 'month' ? monthLabel : yearLabel;
  const chartTicks = period === 'week' ? weekDayLabels : undefined;

  const handlePrevious = () => {
    if (period === 'week') setWeekOffset(previous => previous + 1);
    if (period === 'month') setMonthOffset(previous => previous - 1);
    if (period === 'year') setYearOffset(previous => previous + 1);
  };

  const handleNext = () => {
    if (period === 'week') setWeekOffset(previous => previous - 1);
    if (period === 'month') setMonthOffset(previous => previous + 1);
    if (period === 'year') setYearOffset(previous => previous - 1);
  };

  const isNextDisabled = period === 'week'
    ? weekOffset === 0
    : period === 'month'
    ? monthOffset >= 0
    : yearOffset === 0;

  // Summary for the shown period + comparison with the previous one
  const summary = useMemo(() => {
    const today = new Date();
    const total = chartData.reduce((sum, d) => sum + (d.minutes || 0), 0);
    const elapsed = chartData.filter(d => !d.date || new Date(d.date) <= today).length;
    const avg = Math.round(total / Math.max(1, elapsed));
    const best = chartData.reduce((top, d) => (d.minutes > (top?.minutes ?? 0) ? d : top), null as null | (typeof chartData)[number]);
    const activeUnits = chartData.filter(d => d.minutes > 0).length;

    let from: Date;
    let to: Date;
    if (period === 'week') {
      to = new Date(shownWeekMonday);
      to.setHours(0, 0, 0, 0);
      from = new Date(to);
      from.setDate(from.getDate() - 7);
    } else if (period === 'month') {
      from = new Date(shownMonthDate.getFullYear(), shownMonthDate.getMonth() - 1, 1);
      to = new Date(shownMonthDate.getFullYear(), shownMonthDate.getMonth(), 1);
    } else {
      from = new Date(shownYear - 1, 0, 1);
      to = new Date(shownYear, 0, 1);
    }
    const prevTotal = laps.reduce((sum, lap) => {
      const d = new Date(lap.created_at);
      return d >= from && d < to ? sum + Math.round(durationToSeconds(lap.duration) / 60) : sum;
    }, 0);
    const delta = prevTotal && prevTotal > 0 ? Math.round(((total - prevTotal) / prevTotal) * 100) : null;
    return { total, avg, best, activeUnits, delta, prevTotal, elapsed };
  }, [chartData, period, laps, shownWeekMonday, shownMonthDate, shownYear]);

  const unitLabel = period === 'year' ? 'month' : 'day';
  const periodWord = period === 'week' ? 'week' : period === 'month' ? 'month' : 'year';
  const hasBest = !!summary.best && summary.best.minutes > 0;
  // Full name of the best day / month: "Wednesday", "Dec 3", "March"
  const bestLabel = (() => {
    if (!hasBest || !summary.best) return 'No study time yet';
    const d = new Date(`${summary.best.date.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return summary.best.dayName;
    if (period === 'week') return d.toLocaleDateString('en', { weekday: 'long' });
    if (period === 'month') return d.toLocaleDateString('en', { month: 'short', day: 'numeric' });
    return d.toLocaleDateString('en', { month: 'long' });
  })();

  return (
    <div className="w-full">
      <ChartCard
        paddingClass="p-3 sm:p-4"
        isDemo={isDemo}
        header={
          <div className="grid w-full gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
            <div className="flex items-center gap-2">
              <BarChart3 size={16} className="text-(--accent-primary)" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-(--text-secondary)">Charts</h3>
            </div>
            <PeriodSelector period={period} onChange={setPeriod} />
            <div className="flex sm:justify-self-end">
              <PeriodNav
                label={chartLabel}
                onPrevious={handlePrevious}
                onNext={handleNext}
                isNextDisabled={isNextDisabled}
              />
            </div>
          </div>
        }
      >
        {/* Summary: KPI strip with hairline dividers (same language as the Study time card) */}
        <div className="mb-4 grid grid-cols-2 gap-0.5 overflow-hidden rounded-xl border-2 border-(--border-primary) bg-(--border-primary) bg-clip-padding lg:grid-cols-4">
          <SummaryStat
            label="Total focus"
            value={fmtDuration(summary.total)}
            sub={`${summary.activeUnits} active ${unitLabel}${summary.activeUnits === 1 ? '' : 's'}`}
          />
          <SummaryStat
            label={period === 'year' ? 'Monthly average' : 'Daily average'}
            value={fmtDuration(summary.avg)}
            sub={`across ${summary.elapsed} ${unitLabel}${summary.elapsed === 1 ? '' : 's'}`}
          />
          <SummaryStat
            label={`Best ${unitLabel}`}
            value={hasBest && summary.best ? fmtDuration(summary.best.minutes) : '—'}
            sub={bestLabel}
          />
          <SummaryStat
            label={`vs last ${periodWord}`}
            value={<DeltaBadge delta={summary.delta} />}
            sub={summary.prevTotal > 0 ? `${fmtDuration(summary.prevTotal)} last ${periodWord}` : `No data last ${periodWord}`}
          />
        </div>
        {/* Fallback keeps the chart's height so the card doesn't jump when it loads */}
        <Suspense fallback={<div className="mt-2 mb-2 h-56 w-full sm:h-64 lg:h-72" />}>
          <StatsChart
            period={period}
            data={chartData}
            title={chartLabel}
            accentColor={accentColor}
            customTitle={<></>}
            {...(chartTicks ? { xAxisTicks: chartTicks } : {})}
          />
        </Suspense>
      </ChartCard>
    </div>
  );
});

StatsChartsPanel.displayName = 'StatsChartsPanel';

export default StatsChartsPanel; 