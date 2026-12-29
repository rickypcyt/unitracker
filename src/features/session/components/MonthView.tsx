import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useTasks, useWorkspace } from '@/store/appStore';
import { getDemoTasks } from '@/features/demo/demoData';
import DayTasksPopover from './DayTasksPopover';
import type { Task } from '@/schemas/task';
import { addDays, addMonths, differenceInCalendarDays, endOfMonth, endOfWeek, format, isBefore, isSameDay, isSameMonth, isToday, isValid, parseISO, startOfDay, startOfMonth, startOfWeek } from 'date-fns';
import { enUS, es, hi } from 'date-fns/locale';
import type { Locale } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { capitalizeFirst } from '@/shared/utils/dateUtils';

const DATE_LOCALES: Record<string, Locale> = { en: enUS, es, hi };

export const getDayTasks = (tasks: Task[], day: Date) => tasks.filter(task => {
  const value = task.deadline || task.due_date;
  if (!value) return false;
  const due = parseISO(value);
  return isValid(due) && format(due, 'yyyy-MM-dd') === format(day, 'yyyy-MM-dd');
});

const MonthView = ({ fillHeight = false }: { fillHeight?: boolean }) => {
  const { t, i18n } = useTranslation();
  const dateLocale = DATE_LOCALES[i18n.resolvedLanguage ?? i18n.language] ?? enUS;
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    capitalizeFirst(format(addDays(startOfWeek(new Date(), { weekStartsOn: 1 }), index), 'EEEEE', { locale: dateLocale }))
  );
  const { isLoggedIn } = useAuth();
  const { tasks } = useTasks();
  const { currentWorkspace } = useWorkspace();
  const source = (isLoggedIn ? tasks : getDemoTasks()).filter(task =>
    currentWorkspace ? currentWorkspace.isAll || currentWorkspace.id === 'all' || task.workspace_id === currentWorkspace.id : !task.workspace_id
  );
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [popoverAnchor, setPopoverAnchor] = useState<HTMLElement | null>(null);
  const openDay = (day: Date, button: HTMLButtonElement) => {
    setSelectedDay(day);
    setPopoverAnchor(button);
  };
  const sectionRef = useRef<HTMLElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [month, setMonth] = useState(() => startOfMonth(new Date()));

  const cancelClose = () => { if (closeTimer.current) clearTimeout(closeTimer.current); };
  const changeMonth = (value: Date) => { setMonth(value); setSelectedDay(null); };

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!sectionRef.current?.contains(event.target as Node)) setSelectedDay(null);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setSelectedDay(null); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, []);
  const firstDay = startOfWeek(month, { weekStartsOn: 1 });
  // Only the weeks the month actually spans (no trailing row from the next month)
  const lastDay = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
  const weekCount = Math.round((differenceInCalendarDays(lastDay, firstDay) + 1) / 7);
  const days = Array.from({ length: weekCount * 7 }, (_, index) => addDays(firstDay, index));

  // Month summary (compact legend) + per-task dot colour
  const todayStart = startOfDay(new Date());
  const monthTasks = source.filter(task => {
    const value = task.deadline || task.due_date;
    const due = value ? parseISO(value) : null;
    return due && isValid(due) && isSameMonth(due, month);
  });
  const doneCount = monthTasks.filter(task => task.completed).length;
  const overdueCount = monthTasks.filter(task => {
    const due = parseISO((task.deadline || task.due_date) as string);
    return !task.completed && isBefore(startOfDay(due), todayStart);
  }).length;
  const pendingCount = monthTasks.length - doneCount - overdueCount;

  const dotColor = (task: Task, day: Date) =>
    task.completed ? '#30d158' : isBefore(startOfDay(day), todayStart) ? '#ff453a' : 'var(--accent-primary)';

  // Same look as the noise tiles: flat round buttons with no fill, sizes scale with the card (cqw)
  const navBtn = 'flex size-[clamp(1.75rem,8cqw,2.25rem)] items-center justify-center rounded-full text-(--text-secondary) transition-colors hover:text-(--text-primary)';

  return (
    <section ref={sectionRef} onMouseEnter={cancelClose} onMouseLeave={() => { closeTimer.current = setTimeout(() => setSelectedDay(null), 200); }} aria-labelledby="month-view-title" className={`relative w-full aspect-square xl:aspect-auto xl:h-full ${fillHeight ? '' : 'xl:max-h-[400px]'} flex flex-col rounded-[clamp(1rem,6cqw,1.75rem)] border border-(--text-primary)/15 p-[clamp(0.875rem,5cqw,1.5rem)]`}>
      {/* Header: month title + round prev/next buttons, no divider */}
      <div className="mb-[clamp(0.5rem,3cqw,1rem)] flex flex-nowrap items-center justify-between gap-2">
        <h3 id="month-view-title" aria-live="polite" className="min-w-0 truncate text-[clamp(0.95rem,5cqw,1.25rem)] font-semibold tracking-tight text-(--text-primary)">
          {capitalizeFirst(format(month, 'MMMM yyyy', { locale: dateLocale }))}
        </h3>
        <div className="flex shrink-0 items-center gap-1.5">
          <button onClick={() => changeMonth(addMonths(month, -1))} aria-label="Previous month" className={navBtn}><ChevronLeft className="size-[55%]" /></button>
          <button onClick={() => changeMonth(addMonths(month, 1))} aria-label="Next month" className={navBtn}><ChevronRight className="size-[55%]" /></button>
        </div>
      </div>

      {/* Weekday row */}
      <div className="grid grid-cols-7 pb-1 text-center">
        {weekdays.map((day, index) => (
          <span key={index} className={`text-[clamp(0.625rem,2.8cqw,0.8125rem)] font-semibold uppercase text-(--text-secondary) ${index >= 5 ? 'opacity-60' : ''}`}>{day}</span>
        ))}
      </div>

      {/* Day grid */}
      <div className="grid min-h-0 flex-1 grid-cols-7 pt-1 text-center" style={{ gridTemplateRows: `repeat(${weekCount}, minmax(0, 1fr))` }}>
        {days.map(day => {
          const dayTasks = getDayTasks(source, day);
          const today = isToday(day);
          const selected = selectedDay ? isSameDay(selectedDay, day) : false;
          const inMonth = isSameMonth(day, month);
          const weekend = day.getDay() === 0 || day.getDay() === 6;
          const sorted = [...dayTasks].sort((a, b) => Number(!!a.completed) - Number(!!b.completed));
          return (
            <button
              key={day.toISOString()}
              onMouseEnter={event => { cancelClose(); if (dayTasks.length) openDay(day, event.currentTarget); else setSelectedDay(null); }}
              onFocus={event => { if (dayTasks.length) openDay(day, event.currentTarget); }}
              onClick={event => { cancelClose(); openDay(day, event.currentTarget); }}
              aria-label={format(day, 'EEEE, MMMM d, yyyy', { locale: dateLocale })}
              aria-current={today ? 'date' : undefined}
              aria-haspopup="dialog"
              aria-expanded={selected}
              className="flex min-h-0 w-full flex-col items-center justify-center gap-[3px]"
            >
              <time
                dateTime={format(day, 'yyyy-MM-dd')}
                className={`flex size-[clamp(1.5rem,8cqw,2.25rem)] items-center justify-center rounded-full text-[clamp(0.75rem,3.6cqw,1rem)] leading-none tabular-nums transition-colors ${
                  today
                    ? 'font-semibold text-(--accent-primary) ring-2 ring-inset ring-(--accent-primary)'
                    : selected
                      ? 'font-semibold text-(--text-primary) ring-1 ring-inset ring-(--text-primary)/40'
                      : inMonth
                        ? weekend ? 'font-medium text-(--text-secondary)' : 'font-medium text-(--text-primary)'
                        : 'font-medium text-(--text-secondary) opacity-35'
                }`}
              >
                {format(day, 'd')}
              </time>
              {/* Task dots (max 3): red overdue, accent pending, green done */}
              <span aria-hidden="true" className={`flex h-1 items-center gap-0.5 ${inMonth ? '' : 'opacity-35'}`}>
                {sorted.slice(0, 3).map(task => (
                  <span key={task.id} className="h-1 w-1 rounded-full" style={{ backgroundColor: dotColor(task, day) }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      {/* Month summary legend */}
      <div className="mt-[clamp(0.375rem,2cqw,0.75rem)] flex items-center justify-center gap-[clamp(0.75rem,4cqw,1.25rem)] text-[clamp(0.6875rem,2.8cqw,0.8125rem)] font-medium tabular-nums text-(--text-secondary)">
        <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-(--accent-primary)" />{pendingCount} {t('session.monthView.pending', { defaultValue: 'pending' })}</span>
        <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-[#ff453a]" />{overdueCount} {t('session.monthView.overdue', { defaultValue: 'overdue' })}</span>
        <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-[#30d158]" />{doneCount} {t('session.monthView.done', { defaultValue: 'done' })}</span>
      </div>

      <DayTasksPopover anchor={popoverAnchor} day={selectedDay} tasks={selectedDay ? getDayTasks(source, selectedDay) : []} onClose={() => setSelectedDay(null)} />
    </section>
  );
};

export default MonthView;
