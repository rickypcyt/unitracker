import { CalendarCheck, Check, ChevronLeft, ChevronRight, Flame, ListChecks, Notebook, Plus, Sparkles, Target, Trophy } from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Habit } from '@/types/common';
import EmptyState from '@/shared/components/ui/EmptyState';
import HabitCreateModal from '@/features/habits/modals/HabitCreateModal';
import HabitEditModal from '@/features/habits/modals/HabitEditModal';
import { Helmet } from "react-helmet-async";
import { useAuth } from '@/features/auth/hooks/useAuth';
import useDemoMode from '@/features/demo/useDemoMode';
import { useHabits } from '@/features/habits/hooks/useHabits';
import { capitalizeFirst } from '@/shared/utils/dateUtils';

const calculateStreak = (completions: Record<string, boolean>): { current: number; best: number } => {
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;

  const completedDates = Object.keys(completions).filter(d => completions[d]).sort();
  if (completedDates.length === 0) return { current: 0, best: 0 };

  let current = 0;
  const checkDate = completedDates.includes(todayStr) ? today : (completedDates.includes(yesterdayStr) ? yesterday : null);
  if (checkDate) {
    const d = new Date(checkDate);
    while (true) {
      const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (completions[ds]) {
        current++;
        d.setDate(d.getDate() - 1);
      } else {
        break;
      }
    }
  }

  let best = 0;
  let temp = 0;
  let prev: Date | null = null;
  for (const ds of completedDates) {
    const [y, m, d] = ds.split('-').map(Number);
    const curr = new Date(y ?? 0, (m ?? 0) - 1, d ?? 1);
    if (prev) {
      // Rounded: a day across a daylight-saving change is 23 or 25 hours long
      const diff = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
      if (diff === 1) {
        temp++;
      } else {
        best = Math.max(best, temp);
        temp = 1;
      }
    } else {
      temp = 1;
    }
    prev = curr;
  }
  best = Math.max(best, temp);

  return { current, best };
};

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;


const countDone = (completions: Record<string, boolean>, days: Date[]) =>
  days.reduce((count, date) => count + (completions[dayKey(date)] ? 1 : 0), 0);

/** Each habit gets its own color (by position), like the noise generator's sounds */
const HABIT_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6', '#f97316', '#ef4444'];

/** Gray card, same as the session page cards */
const CARD = 'rounded-3xl border border-(--text-primary)/15';

const getTotalCompleted = (completions: Record<string, boolean>): number => {
  return Object.values(completions).filter(v => v).length;
};


const HabitsPage = memo(() => {
  const { t, i18n } = useTranslation();
  const { isLoggedIn } = useAuth();
  const { demoHabits } = useDemoMode();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [pendingNoteSaves, setPendingNoteSaves] = useState<Record<string, string>>({});
  const [weekOffset, setWeekOffset] = useState(0); // 0 = current week

  // Use demo habits when in demo mode, otherwise use real habits
  const {
    habits,
    journalNotes,
    createHabit,
    updateHabit,
    deleteHabit,
    toggleHabitCompletion,
    saveJournalNote,
    loading
  } = useHabits();

  // Combine real habits with demo habits for demo mode
  const displayHabits = isLoggedIn ? habits : demoHabits;

  const today = new Date();

  // Compute the 7 days of the selected week
  const weekDays = useMemo(() => {
    const ref = new Date(today);
    ref.setDate(ref.getDate() + weekOffset * 7);
    const weekStart = new Date(ref);
    const dayOfWeek = ref.getDay();
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    weekStart.setDate(ref.getDate() - diffToMonday);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + i);
      return d;
    });
  }, [weekOffset, today]);

  const isCurrentWeek = weekOffset === 0;

  // Compute week-based stats
  const stats = useMemo(() => {
    if (!displayHabits || displayHabits.length === 0) {
      return { bestStreak: 0, totalCompletions: 0, weekCompletionRate: 0, activeHabits: 0, topStreak: 0, weekCompleted: 0, weekTotal: 0, doneToday: 0, perfectDays: 0 };
    }

    let bestStreak = 0;
    let totalCompletions = 0;
    let topStreak = 0;

    for (const habit of displayHabits) {
      const { current, best } = calculateStreak(habit.completions as Record<string, boolean>);
      bestStreak = Math.max(bestStreak, best);
      topStreak = Math.max(topStreak, current);
      totalCompletions += getTotalCompleted(habit.completions as Record<string, boolean>);
    }

    // Completion rate over the days of a week that have already started (future days don't count)
    const endOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    const rateFor = (days: Date[]) => {
      const elapsed = days.filter(date => date < endOfToday);
      const possible = elapsed.length * displayHabits.length;
      const done = displayHabits.reduce((sum, habit) => sum + countDone(habit.completions as Record<string, boolean>, elapsed), 0);
      return { done, possible, rate: possible > 0 ? Math.round((done / possible) * 100) : 0 };
    };
    const { done: weekCompleted, possible: weekTotal, rate: weekCompletionRate } = rateFor(weekDays);

    // Today: how many habits are done; perfect days: days of this week with every habit done
    const doneToday = displayHabits.filter(habit => (habit.completions as Record<string, boolean>)[dayKey(today)]).length;
    const perfectDays = weekDays.filter(date => date < endOfToday && displayHabits.every(habit => (habit.completions as Record<string, boolean>)[dayKey(date)])).length;

    return {
      doneToday,
      perfectDays,
      bestStreak,
      totalCompletions,
      weekCompletionRate,
      activeHabits: displayHabits.length,
      topStreak,
      weekCompleted,
      weekTotal,
    };
  }, [displayHabits, weekDays, today]);

  const handleStartEditHabit = (habit: Habit) => {
    setEditingHabit(habit);
    setIsEditModalOpen(true);
  };

  const handleSaveHabitName = async (habitId: string, newName: string) => {
    const success = await updateHabit(habitId, newName);
    if (success) {
      setIsEditModalOpen(false);
      setEditingHabit(null);
    }
  };

  const handleCancelEdit = () => {
    setIsEditModalOpen(false);
    setEditingHabit(null);
  };

  const handleDeleteHabit = async (habitId: string) => {
    const success = await deleteHabit(habitId);
    if (success) {
      setIsEditModalOpen(false);
      setEditingHabit(null);
    }
  };

  const handleAddHabit = async (habit: { name: string }) => {
    await createHabit(habit.name);
  };

  // Helper functions for any month
  const handleNoteChangeForMonth = (year: number, month: number, day: number, note: string) => {
    const date = new Date(year, month, day);
    const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

    // Update pending saves
    setPendingNoteSaves(prev => ({
      ...prev,
      [dateString]: note
    }));
  };

  const handleNoteKeyDownForMonth = async (year: number, month: number, day: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      // Save immediately on Enter
      const date = new Date(year, month, day);
      const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const noteValue = (e.target as HTMLInputElement).value;

      // Remove from pending saves and save immediately
      setPendingNoteSaves(prev => {
        const newPending = { ...prev };
        delete newPending[dateString];
        return newPending;
      });

      await saveJournalNote(date, noteValue);
    }
  };

  const handleNoteBlurForMonth = async (year: number, month: number, day: number) => {
    // Save when user leaves the input field
    const date = new Date(year, month, day);
    const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const noteValue = pendingNoteSaves[dateString] ?? journalNotes[dateString] ?? '';

    // Only save if there are unsaved changes
    if (pendingNoteSaves[dateString] !== undefined) {
      // Remove from pending saves and save
      setPendingNoteSaves(prev => {
        const newPending = { ...prev };
        delete newPending[dateString];
        return newPending;
      });

      await saveJournalNote(date, noteValue);
    }
  };

  // Fire and forget: the hook updates the screen first and saves in the background
  const handleToggleHabitForMonth = (habitId: string, year: number, month: number, day: number) => {
    void toggleHabitCompletion(habitId, new Date(year, month, day));
  };

  // Onboarding "track a habit" choice: open the create form on arrival
  useEffect(() => {
    const open = () => {
      try { sessionStorage.removeItem('openAddHabitOnMount'); } catch { /* storage unavailable */ }
      setIsCreateModalOpen(true);
    };
    let pending = false;
    try { pending = sessionStorage.getItem('openAddHabitOnMount') === '1'; } catch { /* storage unavailable */ }
    const timer = pending ? setTimeout(open, 400) : undefined;
    window.addEventListener('quickAddHabit', open);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('quickAddHabit', open);
    };
  }, []);

  // Save pending notes when component unmounts
  useEffect(() => {
    return () => {
      // Process any pending saves on unmount
      if (Object.keys(pendingNoteSaves).length > 0) {
        const savesToProcess = { ...pendingNoteSaves };
        // Process synchronously since component is unmounting
        Object.entries(savesToProcess).forEach(async ([dateKey, noteText]) => {
          const dateParts = dateKey.split('-').map(Number);
          const year = dateParts[0];
          const month = dateParts[1];
          const day = dateParts[2];
          if (year !== undefined && month !== undefined && day !== undefined &&
              !isNaN(year) && !isNaN(month) && !isNaN(day)) {
            const saveDate = new Date(year, month - 1, day);
            try {
              await saveJournalNote(saveDate, noteText);
            } catch (error) {
              console.error('Error saving note on unmount:', error);
            }
          }
        });
      }
    };
  }, [pendingNoteSaves, saveJournalNote]);

  if (loading && isLoggedIn && displayHabits.length === 0) {
    return (
      <div className="w-full px-(--content-inset) pb-2.5" aria-label={t('habits.loadingAria')}>
        <div className="mb-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className={`h-28 ${CARD}`} />
          ))}
        </div>
        <div className={`h-72 ${CARD}`} />
      </div>
    );
  }

  // Show message if user is not authenticated AND no demo habits available
  if (!isLoggedIn && demoHabits.length === 0) {
    return (
      <EmptyState
        icon={Target}
        title={t('habits.loginTitle')}
        message={t('habits.loginMessage')}
        ctaLabel={t('habits.loginCta')}
        onCtaClick={() => window.dispatchEvent(new Event('openLoginModal'))}
      />
    );
  }



  return (
    <>
      <Helmet>
        <title>Habit Tracking and Daily Goals | UniTracker 2026</title>
        <meta
          name="description"
          content="Build positive study habits with our habit tracker. Set daily goals, track progress, and develop consistent study routines."
        />
        <meta
          name="keywords"
          content="habit tracker, daily goals, study habits, routine builder, habit formation, productivity habits, study consistency"
        />
        <meta property="og:title" content="Habit Tracking and Daily Goals | UniTracker 2026" />
        <meta
          property="og:description"
          content="Build positive study habits with our habit tracker. Set daily goals, track progress, and develop consistent study routines."
        />
      </Helmet>
      {/* Same look as the session page: 1px gutters + content inset, gray cards with a thin
          border and big radius, colored tiles per item, no fills on buttons, no animations */}
      <div className="flex w-full flex-col px-(--content-inset) pb-24 sm:pb-8 lg:h-[calc(100dvh_-_var(--navbar-h)_-_var(--demo-banner-h,0px)_-_var(--footer-h,0px)_-_1px_-_1.5rem)] lg:pb-0">
      {/* Weekly content */}
      {displayHabits.length === 0 ? (
        <EmptyState
          icon={Target}
          title={t('habits.emptyTitle')}
          message={t('habits.emptyMessage')}
          ctaLabel={t('habits.createFirst')}
          onCtaClick={() => setIsCreateModalOpen(true)}
        />
      ) : (
        // Stats across the top, then journal on the left and habits on the right (half and half)
        <>
        {/* Stats: one gray card, 8 columns above both halves (4 × 2 on tablets, 2 × 4 on phones).
            Every cell draws its right + bottom hairline; the grid is pulled 1px out so the outer
            ones fall under the card's own border. */}
        <section aria-label={t('habits.title')} className={`mb-2.5 shrink-0 overflow-hidden ${CARD}`}>
          <div className="-mr-px -mb-px grid grid-cols-2 *:border-r *:border-b *:border-(--text-primary)/10 sm:grid-cols-4 xl:grid-cols-8">
          {[
            { icon: ListChecks, value: `${stats.doneToday}/${stats.activeHabits}`, label: t('habits.statToday', { defaultValue: 'Today' }), sub: t('habits.statTodaySub', { defaultValue: 'habits done' }) },
            { icon: Flame, value: stats.topStreak, label: t('habits.currentStreak'), sub: t('habits.statDays', { count: stats.topStreak }) },
            { icon: Trophy, value: stats.bestStreak, label: t('habits.bestStreak'), sub: t('habits.statDays', { count: stats.bestStreak }) },
            { icon: Target, value: `${stats.weekCompletionRate}%`, label: t('habits.thisWeek'), sub: t('habits.statWeekDone', { done: stats.weekCompleted, total: stats.weekTotal }) },
            { icon: Check, value: stats.totalCompletions, label: t('habits.totalCompletions'), sub: t('habits.statAllTime') },
            { icon: CalendarCheck, value: stats.perfectDays, label: t('habits.statPerfectDays', { defaultValue: 'Perfect days' }), sub: t('habits.statPerfectDaysSub', { defaultValue: 'all habits done, this week' }) },
            { icon: Notebook, value: `${weekDays.filter(d => journalNotes[dayKey(d)]).length}/7`, label: t('habits.statNotes', { defaultValue: 'Journal' }), sub: t('habits.statNotesSub', { defaultValue: 'notes this week' }) },
            { icon: Sparkles, value: stats.activeHabits, label: t('habits.statActive', { defaultValue: 'Habits' }), sub: t('habits.statActiveSub', { defaultValue: 'being tracked' }) },
          ].map(({ icon: Icon, value, label, sub }) => (
            <div key={label} className="flex min-w-0 flex-col items-center justify-center gap-0.5 px-4 py-4 text-center">
              <span className="flex min-w-0 max-w-full items-center justify-center gap-1.5 text-[13px] font-semibold tracking-tight text-(--text-secondary)">
                <Icon size={14} className="shrink-0 text-(--accent-primary)" />
                <span className="truncate">{label}</span>
              </span>
              <span className="text-[28px] font-semibold leading-tight tabular-nums tracking-tight text-(--text-primary)">{value}</span>
              <span className="max-w-full truncate text-[13px] tabular-nums tracking-tight text-(--text-secondary)">{sub}</span>
            </div>
          ))}
          </div>
        </section>
        <div className="grid gap-2.5 lg:min-h-0 lg:flex-1 lg:grid-cols-2">
          {/* Habits: one gray card, habits one below the other (a row each, divided by hairlines);
              the list scrolls inside the card when it's longer than the screen */}
          <section aria-label={t('habits.title')} className={`order-2 flex min-h-0 flex-col overflow-hidden ${CARD}`}>
            {/* Card header (doesn't scroll): week navigation · New habit */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-(--text-primary)/10 px-3 py-2">
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setWeekOffset(o => o - 1)}
                  className="flex size-9 items-center justify-center rounded-full text-(--text-secondary) hover:text-(--text-primary)"
                  aria-label={t('habits.previousWeek')}
                >
                  <ChevronLeft size={20} />
                </button>
                <span className="min-w-[9.5rem] whitespace-nowrap text-center text-[17px] font-semibold tracking-tight text-(--text-primary)">
                  {capitalizeFirst(weekDays[0]?.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' }) ?? '')} – {capitalizeFirst(weekDays[6]?.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' }) ?? '')}
                </span>
                <button
                  onClick={() => setWeekOffset(o => o + 1)}
                  className="flex size-9 items-center justify-center rounded-full text-(--text-secondary) hover:text-(--text-primary)"
                  aria-label={t('habits.nextWeek')}
                >
                  <ChevronRight size={20} />
                </button>
                {weekOffset !== 0 && (
                  <button
                    onClick={() => setWeekOffset(0)}
                    className="ml-1 rounded-full px-2.5 py-1 text-[15px] font-semibold tracking-tight text-(--accent-primary)"
                  >
                    {t('common.today')}
                  </button>
                )}
              </div>

              <button
                onClick={() => setIsCreateModalOpen(true)}
                className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[17px] font-semibold tracking-tight text-(--accent-primary)"
              >
                <Plus size={18} />
                <span className="hidden sm:inline">{t('habits.newHabit')}</span>
              </button>
            </div>
            <div className="custom-scrollbar min-h-0 shrink divide-y divide-(--text-primary)/10 overflow-y-auto overscroll-contain border-b border-(--text-primary)/10">
            {displayHabits.map((habit, index) => {
              const completions = habit.completions as Record<string, boolean>;
              const { current } = calculateStreak(completions);
              const color = HABIT_COLORS[index % HABIT_COLORS.length]!;

              return (
                <div key={habit.id} style={{ '--hc': color } as React.CSSProperties} className="flex flex-col gap-3 px-5 py-4">
                  {/* Row 1: title (click = edit) · streak */}
                  <div className="flex items-center justify-between gap-3">
                    <button
                      onClick={() => handleStartEditHabit(habit as Habit)}
                      className="flex min-w-0 items-center gap-2.5 text-left"
                      title={t('habits.editHabit', { name: habit.name })}
                      aria-label={t('habits.editHabit', { name: habit.name })}
                    >
                      <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-(--hc)" />
                      <span className="truncate text-[17px] font-semibold tracking-tight text-(--text-primary)">{habit.name}</span>
                    </button>
                    <span className={`flex shrink-0 items-center gap-1.5 text-[15px] font-semibold tabular-nums tracking-tight ${current > 0 ? 'text-(--hc)' : 'text-(--text-secondary)'}`}>
                      <Flame size={16} />
                      {t('habits.statDays', { count: current })}
                    </span>
                  </div>

                  {/* Row 2: the week, each day with its letter and a check ready to tap */}
                  <div className="grid grid-cols-7 gap-1">
                  {weekDays.map((date) => {
                    const y = date.getFullYear();
                    const m = date.getMonth();
                    const d = date.getDate();
                    const key = dayKey(date);
                    const isCompleted = !!completions[key];
                    const isToday = isCurrentWeek && key === dayKey(today);
                    const isFuture = date > today && !isToday;

                    return (
                      <button
                        key={`${habit.id}-${key}`}
                        onClick={() => !isFuture && handleToggleHabitForMonth(habit.id, y, m, d)}
                        disabled={isFuture}
                        aria-pressed={isCompleted}
                        aria-label={t(isCompleted ? 'habits.unmarkAria' : 'habits.markAria', { name: habit.name, date: date.toLocaleDateString(i18n.language) })}
                        className={`group flex select-none touch-manipulation flex-col items-center gap-1.5 ${isFuture ? 'cursor-not-allowed opacity-35' : ''}`}
                      >
                        <span className={`text-[13px] font-semibold leading-none tracking-tight ${isToday ? 'text-(--hc)' : 'text-(--text-secondary)'}`}>
                          {capitalizeFirst(date.toLocaleDateString(i18n.language, { weekday: 'short' }))}
                        </span>
                        <span className={`flex size-9 items-center justify-center rounded-full ring-2 ring-inset ${
                          isCompleted
                            ? 'text-(--hc) ring-(--hc)'
                            : isToday
                            ? 'text-(--hc)/0 ring-(--hc)/50 group-hover:text-(--hc)/60 group-hover:ring-(--hc)'
                            : 'text-(--hc)/0 ring-(--text-primary)/12 group-hover:text-(--hc)/60 group-hover:ring-(--hc)/60'
                        }`}>
                          <Check size={17} strokeWidth={3} />
                        </span>
                      </button>
                    );
                  })}
                  </div>
                </div>
              );
            })}
            </div>
            {/* Empty space below the habits: blank rows (same height as a habit, hairlines only),
                so the card reads as a list with free slots. Static, nothing drawn inside. */}
            <div aria-hidden className="hidden min-h-0 flex-1 overflow-hidden lg:block">
              {Array.from({ length: 8 }, (_, i) => (
                <div key={i} className="flex flex-col gap-3 border-b border-(--text-primary)/10 px-5 py-4">
                  <span className="invisible flex h-6 items-center" />
                  <span className="invisible flex flex-col items-center gap-1.5">
                    <span className="h-4" />
                    <span className="size-9" />
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Journal: one gray card, a list with a row per day of the week (rows share the height) */}
          <div className="order-1 flex min-h-0 min-w-0 flex-col gap-2.5">
          <section aria-label={t('habits.journalNotes')} className={`flex-1 overflow-hidden ${CARD}`}>
            <div className="flex h-full flex-col divide-y divide-(--text-primary)/10">
              {weekDays.map((date) => {
                const y = date.getFullYear();
                const m = date.getMonth();
                const d = date.getDate();
                const dateKey = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                const isToday = isCurrentWeek && d === today.getDate() && m === today.getMonth() && y === today.getFullYear();
                const isFuture = date > today && !isToday;

                return (
                  <div key={`note-${dateKey}`} className={`flex flex-1 items-center gap-3 px-5 py-2.5 ${isFuture ? 'opacity-50' : ''}`}>
                    <div className="flex w-10 shrink-0 flex-col items-center leading-tight">
                      <span className={`text-[13px] font-semibold tracking-tight ${isToday ? 'text-(--accent-primary)' : 'text-(--text-secondary)'}`}>
                        {capitalizeFirst(date.toLocaleDateString(i18n.language, { weekday: 'short' }))}
                      </span>
                      <span className={`text-[20px] font-semibold tabular-nums tracking-tight ${isToday ? 'text-(--accent-primary)' : 'text-(--text-primary)'}`}>
                        {d}
                      </span>
                    </div>
                    <input
                      type="text"
                      placeholder={t('habits.addNote')}
                      className="min-w-0 flex-1 border-0 bg-transparent py-1.5 text-[17px] tracking-tight text-(--text-primary) placeholder-(--text-secondary)/50 outline-none! focus:shadow-none"
                      defaultValue={journalNotes[dateKey] || ''}
                      onChange={(e) => handleNoteChangeForMonth(y, m, d, e.target.value)}
                      onKeyDown={(e) => handleNoteKeyDownForMonth(y, m, d, e)}
                      onBlur={() => handleNoteBlurForMonth(y, m, d)}
                    />
                  </div>
                );
              })}
            </div>
          </section>

          </div>
        </div>
        </>
      )}

      <HabitCreateModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onAdd={handleAddHabit}
      />

      <HabitEditModal
        isOpen={isEditModalOpen}
        onClose={handleCancelEdit}
        onSave={handleSaveHabitName}
        onDelete={handleDeleteHabit}
        habit={editingHabit}
      />

    </div>
    </>
  );
});

HabitsPage.displayName = 'HabitsPage';

export default HabitsPage;