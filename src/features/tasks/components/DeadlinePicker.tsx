import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  format,
  isSameDay,
  isSameMonth,
  nextMonday,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { AlertTriangle, CalendarOff, ChevronLeft, ChevronRight, CornerDownLeft, Sparkles, X } from 'lucide-react';
import { useMemo, useState } from 'react';

import { parseNaturalDate } from '@/shared/utils/parseNaturalDate';
import { to12Hour } from '@/shared/utils/timeUtils';
import { useDatePickerLocale } from '@/shared/hooks/useDatePickerLocale';
import { useTasksOnly } from '@/store/appStore';
import TimeInput from '@/shared/components/ui/TimeInput';

export type DeadlineValue = {
  /** DD/MM/YYYY, or '' when unset */
  deadline: string;
  /** HH:MM:SS (24h), or null */
  time: string | null;
  /** The user explicitly chose "No deadline" */
  noDeadline: boolean;
};

type DeadlinePickerProps = DeadlineValue & {
  error?: string;
  /** Focus the natural-language input on mount */
  autoOpen?: boolean;
  /** Task being edited, so it isn't counted in the per-day workload */
  excludeTaskId?: string;
  onChange: (value: DeadlineValue) => void;
};

/** Parses DD/MM/YYYY or YYYY-MM-DD(…) into a local Date */
const parseDeadline = (value: string | null | undefined): Date | null => {
  if (!value) return null;
  let y: number, m: number, d: number;
  if (value.includes('/')) {
    const [dd, mm, yyyy] = value.split('/').map(Number);
    [y, m, d] = [yyyy ?? NaN, mm ?? NaN, dd ?? NaN];
  } else {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  }
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? null : date;
};

const toDeadlineString = (date: Date) => format(date, 'dd/MM/yyyy');
const dayKey = (date: Date) => format(date, 'yyyy-MM-dd');

const relativeText = (date: Date): string => {
  const diff = differenceInCalendarDays(date, new Date());
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff < 0) return `${-diff} days ago`;
  if (diff < 14) return `In ${diff} days`;
  const weeks = Math.round(diff / 7);
  return `In ${weeks} weeks`;
};

const DeadlinePicker = ({ deadline, time, noDeadline, error, autoOpen = false, excludeTaskId, onChange }: DeadlinePickerProps) => {
  const datePickerLocale = useDatePickerLocale();
  const tasks = useTasksOnly();
  const [query, setQuery] = useState('');

  const selectedDate = parseDeadline(deadline);
  const hhmm = time ? time.slice(0, 5) : '';
  const disabled = noDeadline && !selectedDate;
  const today = startOfDay(new Date());
  const isPast = !!selectedDate && selectedDate < today;

  // How many open tasks are already due on each day
  const workload = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tasks ?? []) {
      if (t.completed || t.id === excludeTaskId) continue;
      const d = parseDeadline(t.deadline);
      if (!d) continue;
      const key = dayKey(d);
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [tasks, excludeTaskId]);
  const selectedLoad = selectedDate ? workload.get(dayKey(selectedDate)) ?? 0 : 0;

  const parsed = query.trim() ? parseNaturalDate(query) : null;

  const pickDate = (date: Date | null) => {
    if (!date) return;
    onChange({ deadline: toDeadlineString(date), time, noDeadline: false });
  };
  const pickTime = (value: string) => {
    if (!value) return;
    // Picking a time before a day means "today at that time"
    onChange({ deadline: deadline || toDeadlineString(today), time: `${value}:00`, noDeadline: false });
  };
  const applyQuery = () => {
    if (!parsed) return;
    onChange({ deadline: toDeadlineString(parsed.date), time: parsed.time ? `${parsed.time}:00` : time, noDeadline: false });
    setQuery('');
  };
  const clearDate = () => onChange({ deadline: '', time: null, noDeadline: false });

  // Month shown in the calendar (follows the chosen date when it changes from outside)
  const [viewMonth, setViewMonth] = useState(() => startOfMonth(selectedDate ?? today));
  const [lastSelectedKey, setLastSelectedKey] = useState(deadline);
  if (deadline !== lastSelectedKey) {
    setLastSelectedKey(deadline);
    if (selectedDate && !isSameMonth(selectedDate, viewMonth)) setViewMonth(startOfMonth(selectedDate));
  }
  const locale = datePickerLocale.locale;
  // Always 6 weeks, so the calendar never changes height between months
  const gridStart = startOfWeek(viewMonth, { weekStartsOn: 1 });
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const weekdayLabels = Array.from({ length: 7 }, (_, i) => format(addDays(gridStart, i), 'EEEEEE', { locale }));

  // One-tap shortcuts for the most common deadlines
  const quickPicks: { label: string; date: Date }[] = [
    { label: 'Today', date: today },
    { label: 'Tomorrow', date: addDays(today, 1) },
    { label: 'Next Monday', date: nextMonday(today) },
    { label: 'In a week', date: addDays(today, 7) },
  ];
  // Common due times; any other time goes in the field next to them
  const timePresets: { label: string; value: string }[] = [
    { label: '9:00', value: '09:00' },
    { label: '12:00', value: '12:00' },
    { label: '17:00', value: '17:00' },
    { label: '23:59', value: '23:59' },
  ];

  const pillClass = (active: boolean) => `rounded-full px-3 py-1.5 text-[15px] font-semibold tracking-tight transition-colors ${active ? 'text-(--accent-primary) ring-2 ring-inset ring-(--accent-primary)' : 'text-(--text-secondary) hover:text-(--text-primary)'}`;

  // Layout, top to bottom: magic date search (main input) → quick picks → calendar →
  // chosen day summary → time. One column, flat, inside the form's Deadline card.
  return <div id="deadline" className="w-full space-y-3">
      {/* 1. Magic search: type the deadline in words */}
      <div>
        <div className="relative">
          <Sparkles size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-(--accent-primary)" />
          <input type="text" autoFocus={autoOpen} value={query} onChange={e => setQuery(e.target.value)} onBlur={applyQuery} onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            applyQuery();
          } else if (e.key === 'Escape' && query) {
            e.stopPropagation();
            setQuery('');
          }
        }} placeholder='Type a date: "fri 5pm", "15 dec", "in 3 days"' aria-label="Type a deadline" className="block w-full rounded-xl border-0 bg-(--text-primary)/6 py-2.5 pl-11 pr-11 text-[17px] font-medium tracking-tight text-(--text-primary) placeholder-(--text-secondary)/60 ring-1 ring-transparent transition-colors hover:bg-(--text-primary)/9 focus:bg-(--text-primary)/9 focus:outline-none focus:ring-(--accent-primary)/50" />
          {parsed && <button type="button" onMouseDown={e => e.preventDefault()} onClick={applyQuery} aria-label="Use this date" className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-(--accent-primary) hover:bg-(--accent-primary)/12">
              <CornerDownLeft size={16} />
            </button>}
        </div>
        {/* One line under the search: what you're typing resolves to, otherwise the chosen day */}
        {(query.trim() || selectedDate || noDeadline) && <div className="mt-1.5 flex min-h-7 items-center justify-between gap-2 px-1 text-[15px] tracking-tight text-(--text-secondary)">
          {query.trim() ? <p className="min-w-0 truncate">
              {parsed ? <>
                  <span className="inline-block font-semibold text-(--text-primary) first-letter:uppercase">{format(parsed.date, 'EEEE d MMMM', { locale })}</span>
                  {parsed.time && ` · ${to12Hour(parsed.time)}`} · {relativeText(parsed.date).toLowerCase()}
                </> : <span className="italic">Keep typing…</span>}
            </p> : selectedDate ? <>
              <p className="min-w-0 truncate">
                <span className="inline-block font-semibold text-(--text-primary) first-letter:uppercase">{format(selectedDate, 'EEEE d MMMM', { locale })}</span>
                <span className="text-(--accent-primary)"> · {relativeText(selectedDate)}</span>
                {isPast && <span className="text-amber-500"> · <AlertTriangle size={13} className="inline -mt-0.5" /> past</span>}
                {selectedLoad > 0 && <span> · {selectedLoad === 1 ? '1 other task' : `${selectedLoad} other tasks`} that day</span>}
              </p>
              <button type="button" onClick={clearDate} aria-label="Clear deadline" className="-mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-(--text-primary)/10 hover:text-(--text-primary)">
                <X size={15} />
              </button>
            </> : noDeadline ? <p className="flex items-center gap-1.5 font-semibold">
              <CalendarOff size={15} className="shrink-0" />
              No deadline
            </p> : null}
        </div>}
      </div>

      {/* 2. Quick picks */}
      {/* Spread over the full width: equal columns, no empty space on the right */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {quickPicks.map(({ label, date }) => <button key={label} type="button" aria-pressed={!!selectedDate && isSameDay(selectedDate, date)} onClick={() => pickDate(date)} className={pillClass(!!selectedDate && isSameDay(selectedDate, date))}>
            {label}
          </button>)}
      </div>

      {/* 3. Calendar: own grid; chosen day = accent ring + text (no fill) */}
      <div className={`transition-opacity ${disabled ? 'pointer-events-none opacity-40' : ''}`}>
        <div className="mb-1 flex items-center justify-between px-1">
          <p className="text-[17px] font-semibold tracking-tight text-(--text-primary) first-letter:uppercase">
            {format(viewMonth, 'LLLL yyyy', { locale })}
          </p>
          <div className="flex items-center">
            <button type="button" onClick={() => setViewMonth(m => addMonths(m, -1))} aria-label="Previous month" className="flex h-8 w-8 items-center justify-center rounded-full text-(--text-secondary) transition-colors hover:bg-(--text-primary)/10 hover:text-(--text-primary)">
              <ChevronLeft size={18} />
            </button>
            <button type="button" onClick={() => setViewMonth(m => addMonths(m, 1))} aria-label="Next month" className="flex h-8 w-8 items-center justify-center rounded-full text-(--text-secondary) transition-colors hover:bg-(--text-primary)/10 hover:text-(--text-primary)">
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-7 text-center">
          {weekdayLabels.map((w, i) => <span key={i} className="pb-1 text-[13px] font-semibold tracking-tight text-(--text-secondary) first-letter:uppercase">{w}</span>)}
          {days.map(d => {
          const selected = !!selectedDate && isSameDay(d, selectedDate);
          const isToday = isSameDay(d, today);
          const outside = !isSameMonth(d, viewMonth);
          const past = d < today;
          const count = workload.get(dayKey(d)) ?? 0;
          return <div key={d.toISOString()} className="flex justify-center">
                <button type="button" onClick={() => pickDate(d)} aria-pressed={selected} aria-label={format(d, 'EEEE d MMMM yyyy', { locale })} className={`relative flex size-8 items-center justify-center rounded-full text-[15px] font-semibold leading-none tabular-nums tracking-normal transition-colors ${selected ? 'font-bold text-(--accent-primary) ring-2 ring-inset ring-(--accent-primary)' : isToday ? 'font-bold text-(--accent-primary) hover:bg-(--text-primary)/10' : outside ? 'text-(--text-secondary)/40 hover:bg-(--text-primary)/8' : past ? 'text-(--text-secondary)/70 hover:bg-(--text-primary)/8' : 'text-(--text-primary) hover:bg-(--text-primary)/10'}`}>
                  {format(d, 'd')}
                  {count > 0 && <span aria-hidden className="absolute bottom-0.5 left-1/2 flex -translate-x-1/2 gap-0.5">
                      {Array.from({ length: Math.min(count, 3) }, (_, i) => <span key={i} className={`size-1 rounded-full ${selected ? 'bg-(--accent-primary)' : 'bg-(--text-secondary)'}`} />)}
                    </span>}
                </button>
              </div>;
        })}
        </div>
      </div>

      {/* 5. Time: always visible below the date — common times in one tap, or any time in the field */}
      {!disabled && <div className="border-t border-(--text-primary)/10 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="px-1 text-[15px] font-semibold tracking-tight text-(--text-secondary)">Due time</p>
            <div className="seg">
              {timePresets.map(p => <button key={p.value} type="button" aria-pressed={hhmm === p.value} onClick={() => pickTime(p.value)} className="seg-item tabular-nums">
                  {p.label}
                </button>)}
            </div>
            <label htmlFor="deadline-time" className="sr-only">Custom time</label>
            <TimeInput id="deadline-time" value={hhmm} onChange={pickTime} className={`rounded-xl border-0 bg-(--text-primary)/6 px-3 py-1.5 text-[17px] font-semibold tabular-nums tracking-tight ring-1 ring-transparent transition-colors hover:bg-(--text-primary)/9 focus:outline-none focus:ring-(--accent-primary)/50 ${hhmm && !timePresets.some(p => p.value === hhmm) ? 'text-(--accent-primary)' : 'text-(--text-primary)'}`} />
          </div>
        </div>}
      {error && <p className="text-sm text-red-500">{error}</p>}
    </div>;
};

export default DeadlinePicker;
