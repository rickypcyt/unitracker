import 'react-datepicker/dist/react-datepicker.css';
import '@/features/tasks/components/datepicker-overrides.css';
import '@/features/tasks/components/deadline-picker.css';

import { differenceInCalendarDays, format, startOfDay } from 'date-fns';
import { AlertTriangle, CalendarOff, Clock, Sparkles, X } from 'lucide-react';
import { useMemo, useState } from 'react';

import DatePicker from 'react-datepicker';
import { parseNaturalDate } from '@/shared/utils/parseNaturalDate';
import { to12Hour } from '@/shared/utils/timeUtils';
import { useDatePickerLocale } from '@/shared/hooks/useDatePickerLocale';
import { useTasksOnly } from '@/store/appStore';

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
    onChange({ deadline, time: `${value}:00`, noDeadline: false });
  };
  const applyQuery = () => {
    if (!parsed) return;
    onChange({ deadline: toDeadlineString(parsed.date), time: parsed.time ? `${parsed.time}:00` : time, noDeadline: false });
    setQuery('');
  };
  const clearDate = () => onChange({ deadline: '', time: null, noDeadline: false });

  const renderDay = (dayOfMonth: number, date?: Date) => {
    const count = date ? workload.get(dayKey(date)) ?? 0 : 0;
    return <>
        {dayOfMonth}
        {count > 0 && <span className="deadline-cal__dots" aria-hidden>
            {Array.from({ length: Math.min(count, 3) }, (_, i) => <span key={i} className="deadline-cal__dot" />)}
          </span>}
      </>;
  };

  return <div id="deadline" className="w-full space-y-3">
      {/* Natural-language input */}
      <div>
        <div className="relative">
          <Sparkles size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-(--text-secondary) pointer-events-none" />
          <input type="text" autoFocus={autoOpen} value={query} onChange={e => setQuery(e.target.value)} onBlur={applyQuery} onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            applyQuery();
          } else if (e.key === 'Escape' && query) {
            e.stopPropagation();
            setQuery('');
          }
        }} placeholder='Type a date — "tomorrow 5pm", "next fri", "15 dec", "in 3 days"' aria-label="Type a deadline" className="w-full pl-9 pr-3 py-2 bg-(--bg-primary) border-ui border-(--border-primary) rounded-lg text-sm text-(--text-primary) placeholder-(--text-secondary) focus:outline-none focus:border-(--accent-primary) transition-all" />
        </div>
        {query.trim() && <p className={`mt-1 text-xs ${parsed ? 'text-(--text-secondary)' : 'text-(--text-secondary) italic'}`}>
            {parsed ? <>
                Enter → <span className="font-semibold text-(--text-primary)">{format(parsed.date, 'EEEE d MMM', { locale: datePickerLocale.locale })}</span>
                {parsed.time && ` at ${to12Hour(parsed.time)}`} · {relativeText(parsed.date).toLowerCase()}
              </> : 'Keep typing…'}
          </p>}
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        {/* Calendar */}
        <div className={`deadline-cal flex-1 min-w-0 transition-opacity ${disabled ? 'opacity-40 pointer-events-none' : ''}`}>
          <DatePicker selected={selectedDate} openToDate={selectedDate ?? today} onChange={(d: Date | null) => pickDate(d)} inline locale={datePickerLocale.locale} calendarStartDay={1} renderDayContents={renderDay} dayClassName={d => (d < today ? 'deadline-cal__past' : '')} />
        </div>

        {/* Summary + time */}
        <div className="sm:w-52 shrink-0 flex flex-col gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-(--text-secondary) mb-1">Due</p>
            {selectedDate ? <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-base font-semibold text-(--text-primary) leading-tight first-letter:uppercase">
                    {format(selectedDate, 'EEEE d MMMM', { locale: datePickerLocale.locale })}
                  </p>
                  <p className="text-sm text-(--text-secondary)">
                    {relativeText(selectedDate)}
                    {hhmm && ` · ${to12Hour(hhmm)}`}
                  </p>
                </div>
                <button type="button" onClick={clearDate} aria-label="Clear deadline" className="p-1 rounded-md text-(--text-secondary) hover:text-(--text-primary) hover:bg-(--bg-secondary) transition-colors">
                  <X size={16} />
                </button>
              </div> : noDeadline ? <div className="flex items-center gap-2 text-(--text-secondary) italic">
                <CalendarOff size={18} className="shrink-0" />
                No deadline
              </div> : <p className="text-sm text-(--text-secondary)">Pick a day or type one above</p>}

            {isPast && <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-500">
                <AlertTriangle size={14} className="shrink-0" />
                This date is in the past
              </p>}
            {selectedDate && selectedLoad > 0 && <p className="mt-2 text-xs text-(--text-secondary)">
                {selectedLoad === 1 ? '1 other task' : `${selectedLoad} other tasks`} due this day
              </p>}
          </div>

          <div>
            <label htmlFor="deadline-time" className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-(--text-secondary) mb-1">
              <Clock size={14} />
              Time
            </label>
            <input id="deadline-time" type="time" disabled={!selectedDate} value={hhmm} onClick={e => { try { e.currentTarget.showPicker(); } catch { /* picker already open or unsupported */ } }} onChange={e => pickTime(e.target.value)} className="w-full px-3 py-2 bg-(--bg-primary) border-ui border-(--border-primary) rounded-lg text-(--text-primary) focus:outline-none focus:border-(--accent-primary) transition-all leading-6 disabled:opacity-40 disabled:cursor-not-allowed" />
          </div>
        </div>
      </div>
      {error && <p className="text-sm text-red-500">{error}</p>}
    </div>;
};

export default DeadlinePicker;
