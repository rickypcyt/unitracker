import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, Minus } from 'lucide-react';
import { lazy, memo, type ReactNode, Suspense, useMemo, useState } from 'react';


// Recharts is heavy: load it with the chart, not with the app (or the landing page)
const StatsChart = lazy(() => import('./StatsChart'));
import { getLocalDateString } from '@/shared/utils/dateUtils';
import { formatHMS } from '@/shared/utils/timeUtils';
import { lapSecondsBetween, lapSecondsByDay } from '@/shared/utils/lapDays';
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
  <div className="flex items-center gap-1">
    <button
      onClick={onPrevious}
      className="flex h-8 w-8 items-center justify-center rounded-full text-(--text-secondary) hover:text-(--text-primary)"
      aria-label="Previous"
    >
      <ChevronLeft size={18} />
    </button>
    <span className="min-w-[96px] select-none text-center text-[17px] font-semibold tracking-tight text-(--text-primary) sm:min-w-[140px]">
      {label}
    </span>
    <button
      onClick={onNext}
      className="flex h-8 w-8 items-center justify-center rounded-full text-(--text-secondary) hover:text-(--text-primary) disabled:cursor-not-allowed disabled:opacity-30"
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
  <div className="seg flex! w-full sm:w-auto" role="tablist" aria-label="Chart period">
    {(['week', 'month', 'year'] as const).map(option => (
      <button
        key={option}
        role="tab"
        aria-selected={period === option}
        onClick={() => onChange(option)}
        className="seg-item flex-1 capitalize sm:flex-none"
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
  <div className="flex min-w-0 flex-col items-center justify-center gap-0.5 px-3 py-3 text-center">
    <span className="max-w-full truncate text-[13px] font-semibold tracking-tight text-(--text-secondary)">{label}</span>
    <span className="max-w-full truncate text-[22px] font-semibold leading-tight tracking-tight tabular-nums text-(--text-primary)">
      {value}
    </span>
    {sub && <span className="max-w-full truncate text-[13px] tabular-nums tracking-tight text-(--text-secondary)">{sub}</span>}
  </div>
);

/** "+12%" / "−24%" pill with an arrow; neutral when there is nothing to compare. */
const DeltaBadge = ({ delta }: { delta: number | null }) => {
  if (delta === null) return <span className="text-(--text-secondary)">—</span>;
  const tone =
    delta > 0
      ? 'text-green-500'
      : delta < 0
      ? 'text-red-400'
      : 'text-(--text-secondary)';
  const Icon = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus;
  return (
    <span className={`inline-flex items-center gap-1 ${tone}`}>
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
  // Study seconds per local day; sessions past midnight are split between the days
  const secondsByDay = useMemo(() => lapSecondsByDay(laps), [laps]);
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
    const weekDays = getWeekDays(shownWeekMonday);
    return weekDayLabels.map((label, idx) => {
      const date = weekDays[idx];
      const minutes = date ? Math.round((secondsByDay.get(date) ?? 0) / 60) : 0;
      return {
        date: date || '',
        minutes,
        hoursLabel: formatMinutesToHHMM(minutes),
        dayName: label,
      };
    });
  }, [secondsByDay, shownWeekMonday]);

  // Month
  const [monthOffset, setMonthOffset] = useState(0);
  const shownMonthDate = useMemo(() => {
    const now = new Date();
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    d.setUTCMonth(d.getUTCMonth() + monthOffset);
    return d;
  }, [monthOffset]);
  const shownMonthData = useMemo(() => {
    const monthDays = getMonthDays(shownMonthDate);
    return monthDays.map((date, idx) => {
      const minutes = date ? Math.round((secondsByDay.get(date) ?? 0) / 60) : 0;
      return {
        date: date || '',
        minutes,
        hoursLabel: formatMinutesToHHMM(minutes),
        dayName: idx.toString(),
        realDay: (idx + 1).toString(),
      };
    });
  }, [secondsByDay, shownMonthDate]);

  // Year
  const [yearOffset, setYearOffset] = useState(0);
  const shownYear = useMemo(() => {
    const today = new Date();
    return today.getFullYear() - yearOffset;
  }, [yearOffset]);
  
  const shownYearData = useMemo(() => {
    const monthlySeconds: number[] = Array(12).fill(0);
    for (const [date, seconds] of secondsByDay) {
      const [y, m] = date.split('-').map(Number);
      if (y === shownYear && m) monthlySeconds[m - 1] = (monthlySeconds[m - 1] ?? 0) + seconds;
    }
    const monthlyMinutes = monthlySeconds.map(s => Math.round(s / 60));

    return monthLabels.map((label, idx) => ({
      month: label,
      minutes: monthlyMinutes[idx] || 0,
      hoursLabel: formatMinutesToHHMM(monthlyMinutes[idx] || 0),
      dayName: label,
      date: `${shownYear}-${String(idx+1).padStart(2,'0')}-01`,
    }));
  }, [secondsByDay, shownYear]);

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
    const prevTotal = Math.round(lapSecondsBetween(laps, from, to) / 60);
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
    <section aria-label="Charts" className={`flex min-h-0 flex-col overflow-hidden rounded-3xl border border-(--text-primary)/15 ${isDemo ? 'ring-2 ring-inset ring-blue-500/20' : ''}`}>
      {/* Header: period selector · navigation (no title) */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-(--text-primary)/10 px-3 py-2.5 sm:px-4">
        <PeriodSelector period={period} onChange={setPeriod} />
        <PeriodNav
          label={chartLabel}
          onPrevious={handlePrevious}
          onNext={handleNext}
          isNextDisabled={isNextDisabled}
        />
      </div>
        {/* Summary: KPI strip with hairline dividers (same language as the Study time card) */}
        <div className="-mr-px grid shrink-0 grid-cols-2 border-b border-(--text-primary)/10 *:border-r *:border-(--text-primary)/10 max-lg:*:border-b lg:grid-cols-4">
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
        <div className="flex min-h-0 flex-1 flex-col px-3 pt-3 pb-3 sm:px-4">
        <Suspense fallback={<div className="h-56 w-full sm:h-64 lg:h-full" />}>
          <StatsChart
            period={period}
            data={chartData}
            title={chartLabel}
            accentColor={accentColor}
            customTitle={<></>}
            fill
            {...(chartTicks ? { xAxisTicks: chartTicks } : {})}
          />
        </Suspense>
        </div>
    </section>
  );
});

StatsChartsPanel.displayName = 'StatsChartsPanel';

export default StatsChartsPanel; 