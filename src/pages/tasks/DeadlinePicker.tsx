import 'react-datepicker/dist/react-datepicker.css';
import '@/pages/calendar/datepicker-overrides.css';

import { addDays, format, isSameDay, nextMonday, nextSaturday } from 'date-fns';
import { Calendar, CalendarOff, ChevronDown, Clock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import DatePicker from 'react-datepicker';
import { to12Hour } from '@/utils/timeUtils';
import { useDatePickerLocale } from '@/hooks/useDatePickerLocale';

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
  autoOpen?: boolean;
  onChange: (value: DeadlineValue) => void;
};

const TIME_PRESETS = ['09:00', '12:00', '15:00', '18:00', '21:00', '23:59'];
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = ['00', '15', '30', '45', '59'];

/** Parses DD/MM/YYYY or YYYY-MM-DD(…) into a local Date */
const parseDeadline = (value: string): Date | null => {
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

const relativeLabel = (date: Date): string | null => {
  const today = new Date();
  if (isSameDay(date, today)) return 'Today';
  if (isSameDay(date, addDays(today, 1))) return 'Tomorrow';
  return null;
};

const DeadlinePicker = ({ deadline, time, noDeadline, error, autoOpen = false, onChange }: DeadlinePickerProps) => {
  const datePickerLocale = useDatePickerLocale();
  const [open, setOpen] = useState(autoOpen);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selectedDate = parseDeadline(deadline);
  const hhmm = time ? time.slice(0, 5) : '';
  const [hour, minute] = hhmm ? hhmm.split(':') : ['', ''];

  useEffect(() => {
    if (autoOpen) triggerRef.current?.focus();
  }, [autoOpen]);

  const pickDate = (date: Date | null) => {
    if (!date) return;
    onChange({ deadline: toDeadlineString(date), time, noDeadline: false });
  };
  const pickTime = (value: string) => {
    onChange({ deadline, time: `${value}:00`, noDeadline: false });
  };
  const chooseNoDeadline = () => {
    onChange({ deadline: '', time: null, noDeadline: true });
    setOpen(false);
  };

  const today = new Date();
  const quickDates: { label: string; date: Date }[] = [
    { label: 'Today', date: today },
    { label: 'Tomorrow', date: addDays(today, 1) },
    { label: 'Weekend', date: today.getDay() === 6 ? today : nextSaturday(today) },
    { label: 'Next week', date: nextMonday(today) },
    { label: 'In 2 weeks', date: addDays(today, 14) },
  ];

  // Summary shown on the trigger button
  let summary: React.ReactNode;
  if (selectedDate) {
    const rel = relativeLabel(selectedDate);
    const dateText = format(selectedDate, 'EEE d MMM yyyy', { locale: datePickerLocale.locale });
    summary = <span className="text-(--text-primary)">
        {rel && <span className="font-semibold">{rel} · </span>}
        {dateText}
        {hhmm && <span className="text-(--text-secondary)"> at {to12Hour(hhmm)}</span>}
      </span>;
  } else if (noDeadline) {
    summary = <span className="text-(--text-secondary) italic">No deadline</span>;
  } else {
    summary = <span className="text-(--text-secondary)">Pick a deadline…</span>;
  }

  const chipClass = (active: boolean) => `px-3 py-1.5 rounded-lg text-sm font-medium border-2 transition-colors ${active ? 'border-(--accent-primary) text-(--accent-primary) bg-(--accent-primary)/10' : 'border-(--border-primary) text-(--text-secondary) hover:text-(--text-primary) hover:bg-(--bg-secondary)'}`;
  const selectClass = 'px-2 py-1.5 bg-(--bg-primary) border-2 border-(--border-primary) rounded-lg text-sm text-(--text-primary) focus:outline-none focus:border-(--accent-primary)';

  return <div className="w-full">
      <button id="deadline" ref={triggerRef} type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className={`w-full flex items-center gap-3 px-3 py-2 bg-(--bg-primary) border-2 ${error ? 'border-red-500' : open ? 'border-(--accent-primary)' : 'border-(--border-primary)'} rounded-lg text-left leading-6 focus:outline-none focus:border-(--accent-primary) transition-all`}>
        {noDeadline && !selectedDate ? <CalendarOff size={20} className="text-(--text-secondary) shrink-0" /> : <Calendar size={20} className="text-(--text-secondary) shrink-0" />}
        <span className="flex-1 truncate">{summary}</span>
        <ChevronDown size={18} className={`text-(--text-secondary) shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {error && <p className="mt-1 text-sm text-red-500">{error}</p>}

      {open && <div className="mt-2 p-3 border-2 border-(--border-primary) rounded-lg bg-(--bg-primary) space-y-3">
          {/* Quick picks */}
          <div className="flex flex-wrap gap-2">
            {quickDates.map(q => <button key={q.label} type="button" onClick={() => pickDate(q.date)} className={chipClass(!!selectedDate && isSameDay(selectedDate, q.date))}>
                {q.label}
              </button>)}
            <button type="button" onClick={chooseNoDeadline} className={`${chipClass(noDeadline && !selectedDate)} flex items-center gap-1.5`}>
              <CalendarOff size={14} />
              No deadline
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            {/* Calendar */}
            <div className="flex justify-center sm:justify-start">
              <DatePicker selected={selectedDate} onChange={(d: Date | null) => pickDate(d)} inline locale={datePickerLocale.locale} calendarStartDay={1} />
            </div>

            {/* Time */}
            <div className="flex-1 space-y-2">
              <div className="flex items-center gap-2 text-sm font-medium text-(--text-secondary)">
                <Clock size={16} />
                Due time
              </div>
              <div className="grid grid-cols-3 gap-2">
                {TIME_PRESETS.map(t => <button key={t} type="button" disabled={!selectedDate} onClick={() => pickTime(t)} className={`${chipClass(hhmm === t)} disabled:opacity-40 disabled:cursor-not-allowed`}>
                    {to12Hour(t)}
                  </button>)}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-(--text-secondary)">Custom:</span>
                <select aria-label="Hour" disabled={!selectedDate} value={hour} onChange={e => pickTime(`${e.target.value}:${minute || '00'}`)} className={selectClass}>
                  {!hour && <option value="">--</option>}
                  {HOURS.map(h => <option key={h} value={h}>{h}</option>)}
                </select>
                <span className="text-(--text-secondary)">:</span>
                <select aria-label="Minute" disabled={!selectedDate} value={minute} onChange={e => pickTime(`${hour || '12'}:${e.target.value}`)} className={selectClass}>
                  {!minute && <option value="">--</option>}
                  {minute && !MINUTES.includes(minute) && <option value={minute}>{minute}</option>}
                  {MINUTES.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              {!selectedDate && <p className="text-xs text-(--text-secondary)">Pick a date first</p>}
              {selectedDate && <div className="flex justify-end pt-2">
                  <button type="button" onClick={() => setOpen(false)} className="px-4 py-1.5 rounded-lg border-2 border-(--accent-primary) text-(--accent-primary) hover:bg-(--accent-primary)/10 text-sm font-semibold transition-colors">
                    Done
                  </button>
                </div>}
            </div>
          </div>
        </div>}
    </div>;
};

export default DeadlinePicker;
