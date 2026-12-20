import { Check, ChevronLeft, ChevronRight, Flame, Notebook, Pencil, Plus, Target, Trophy } from 'lucide-react';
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
      return { bestStreak: 0, totalCompletions: 0, weekCompletionRate: 0, activeHabits: 0, topStreak: 0, weekCompleted: 0, weekTotal: 0 };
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

    return {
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
      <div className="w-full py-4" aria-label={t('habits.loadingAria')}>
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-16 sm:h-20 animate-pulse rounded-xl border border-(--border-primary) bg-(--bg-secondary)" />
          ))}
        </div>
        <div className="mb-4 h-9 w-full animate-pulse rounded-lg bg-(--bg-secondary)" />
        <div className="h-72 animate-pulse rounded-xl border border-(--border-primary) bg-(--bg-secondary)" />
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
      <div className="w-full pb-24 sm:pb-8 overflow-hidden">
      {/* Week navigation + stats + New Habit */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-0.5 rounded-full border border-(--border-primary) bg-(--bg-primary) px-1.5 py-1 shadow-sm">
          <button
            onClick={() => setWeekOffset(o => o - 1)}
            className="p-1.5 rounded-full text-(--text-secondary) hover:text-(--accent-primary) hover:bg-(--accent-primary)/10 transition-colors"
            aria-label={t('habits.previousWeek')}
          >
            <ChevronLeft size={18} />
          </button>
          <span className="text-sm sm:text-base font-semibold text-(--text-primary) min-w-[140px] sm:min-w-[160px] text-center whitespace-nowrap">
            {capitalizeFirst(weekDays[0]?.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' }) ?? '')} – {capitalizeFirst(weekDays[6]?.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' }) ?? '')}
          </span>
          <button
            onClick={() => setWeekOffset(o => o + 1)}
            className="p-1.5 rounded-full text-(--text-secondary) hover:text-(--accent-primary) hover:bg-(--accent-primary)/10 transition-colors"
            aria-label={t('habits.nextWeek')}
          >
            <ChevronRight size={18} />
          </button>
          {weekOffset !== 0 && (
            <button
              onClick={() => setWeekOffset(0)}
              className="ml-1 px-2.5 py-1 text-xs font-semibold rounded-full text-(--accent-primary) bg-(--accent-primary)/10 hover:bg-(--accent-primary)/20 transition-colors"
            >
              {t('common.today')}
            </button>
          )}
        </div>

        <button
          onClick={() => setIsCreateModalOpen(true)}
          className="flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:h-auto sm:px-3.5 sm:py-2 border border-(--accent-primary) text-(--accent-primary) bg-transparent rounded-full hover:bg-(--accent-primary)/10 transition-colors text-sm font-semibold"
        >
          <Plus size={16} />
          <span className="hidden sm:inline">{t('habits.newHabit')}</span>
        </button>
      </div>

      {/* Stats strip — same look as the Stats page: hairline-divided cells, label · value · context */}
      {displayHabits.length > 0 && (
        <section
          aria-label={t('habits.title')}
          className="mb-5 grid grid-cols-2 gap-0.5 overflow-hidden rounded-2xl border-ui border-(--border-primary) bg-(--border-primary) bg-clip-padding sm:grid-cols-4"
        >
          {[
            { icon: Flame, value: stats.topStreak, label: t('habits.currentStreak'), sub: t('habits.statDays', { count: stats.topStreak }) },
            { icon: Trophy, value: stats.bestStreak, label: t('habits.bestStreak'), sub: t('habits.statDays', { count: stats.bestStreak }) },
            { icon: Target, value: `${stats.weekCompletionRate}%`, label: t('habits.thisWeek'), sub: t('habits.statWeekDone', { done: stats.weekCompleted, total: stats.weekTotal }) },
            { icon: Check, value: stats.totalCompletions, label: t('habits.totalCompletions'), sub: t('habits.statAllTime') },
          ].map(({ icon: Icon, value, label, sub }) => (
            <div key={label} className="flex min-w-0 flex-col gap-1.5 bg-(--bg-secondary) px-4 py-4">
              <div className="flex min-w-0 items-center gap-2">
                <Icon size={14} className="shrink-0 text-(--accent-primary)" />
                <span className="truncate text-xs font-semibold uppercase tracking-wide text-(--text-secondary)">{label}</span>
              </div>
              <span className="text-xl font-bold leading-tight tabular-nums text-(--text-primary) sm:text-2xl">{value}</span>
              <span className="truncate text-xs tabular-nums text-(--text-secondary)">{sub}</span>
            </div>
          ))}
        </section>
      )}

      {/* Weekly content */}
      <div className="mb-4">
        {displayHabits.length === 0 ? (
          <EmptyState
            icon={Target}
            title={t('habits.emptyTitle')}
            message={t('habits.emptyMessage')}
            ctaLabel={t('habits.createFirst')}
            onCtaClick={() => setIsCreateModalOpen(true)}
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Habits tracker (bottom on mobile/md, right on desktop) */}
            <div className="space-y-4 pt-2 order-2">
              <div className="flex items-center gap-2 px-1">
                <Target size={16} className="text-(--accent-primary)" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-(--text-secondary)">{t('habits.title')}</h3>
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-(--accent-primary)/15 text-(--accent-primary)">{displayHabits.length}</span>
              </div>
              {displayHabits.map((habit) => {
                const completions = habit.completions as Record<string, boolean>;
                const { current, best } = calculateStreak(completions);
                const weekDone = countDone(completions, weekDays);

                return (
                  <div
                    key={habit.id}
                    className="p-4 rounded-xl border border-(--border-primary) bg-(--bg-primary) shadow-sm"
                  >
                    {/* Habit name + streak */}
                    <div className="flex items-center justify-between gap-3">
                      <button
                        onClick={() => handleStartEditHabit(habit as Habit)}
                        className="group flex min-w-0 items-center gap-2 text-left"
                        title={t('habits.editHabit', { name: habit.name })}
                        aria-label={t('habits.editHabit', { name: habit.name })}
                      >
                        <span className="text-lg font-bold truncate text-(--text-primary)">{habit.name}</span>
                        <Pencil size={14} className="shrink-0 text-(--text-secondary) transition-colors group-hover:text-(--accent-primary)" aria-hidden="true" />
                      </button>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-(--text-secondary)">{weekDone}/7</span>
                    </div>
                      {(current > 0 || best > 0) && (
                      <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-2 text-sm text-(--text-secondary)">
                        {current > 0 && (
                          <span className="flex items-center gap-1">
                            <Flame size={14} className="text-(--accent-primary)" />
                            {t('habits.daysStreak', { count: current })}
                          </span>
                        )}
                        {best > 0 && (
                          <span className="flex items-center gap-1">
                            <Trophy size={14} className="text-(--accent-primary)" />
                            {t('habits.daysBest', { count: best })}
                          </span>
                        )}
                      </div>
                      )}

                    {/* Horizontal 7-day row */}
                    <div className="mt-3 grid grid-cols-7 gap-1.5">
                      {weekDays.map((date) => {
                        const y = date.getFullYear();
                        const m = date.getMonth();
                        const d = date.getDate();
                        const dateKey = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                        const isCompleted = !!completions[dateKey];
                        const isToday = isCurrentWeek && d === today.getDate() && m === today.getMonth() && y === today.getFullYear();
                        const isFuture = date > today && !isToday;

                        return (
                          <div
                            key={`${habit.id}-${dateKey}`}
                            className={`flex flex-col items-center gap-1.5 rounded-lg py-1.5 ${isToday ? 'bg-(--accent-primary)/5' : ''}`}
                          >
                            <span
                              className={`text-xs sm:text-sm font-semibold leading-none ${
                                isToday
                                  ? 'text-(--accent-primary)'
                                  : 'text-(--text-secondary)'
                              }`}
                            >
                              {capitalizeFirst(date.toLocaleDateString(i18n.language, { weekday: 'short' }))}
                            </span>
                            <button
                              onClick={() => !isFuture && handleToggleHabitForMonth(habit.id, y, m, d)}
                              disabled={isFuture}
                              className={`relative w-full max-w-14 aspect-square rounded-lg border transition-[transform,border-color,background-color] duration-150 ease-out select-none touch-manipulation flex items-center justify-center ${
                                isFuture
                                  ? 'border-dashed border-(--border-primary) bg-(--bg-secondary) opacity-50 cursor-not-allowed'
                                  : isCompleted
                                  ? 'border-(--accent-primary) bg-transparent active:scale-95'
                                  : isToday
                                  ? 'border-(--accent-primary) bg-(--accent-primary)/5 active:scale-95'
                                  : 'border-(--border-primary) bg-(--bg-secondary) active:scale-95'
                              }`}
                              aria-label={t(isCompleted ? 'habits.unmarkAria' : 'habits.markAria', { name: habit.name, date: date.toLocaleDateString(i18n.language) })}
                            >
                              <span
                                className={`text-sm sm:text-base font-bold tabular-nums ${
                                  isCompleted
                                    ? 'text-(--accent-primary)'
                                    : isToday
                                    ? 'text-(--accent-primary)'
                                    : 'text-(--text-secondary)'
                                }`}
                              >
                                {d}
                              </span>
                              {/* Strike-through line, drawn left to right when the day is done */}
                              <span
                                aria-hidden="true"
                                className={`pointer-events-none absolute h-0.5 w-1/2 rounded-full bg-(--accent-primary) origin-left transition-transform duration-200 ease-out ${isCompleted ? 'scale-x-100' : 'scale-x-0'}`}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

            </div>

            {/* Journal notes (top on mobile/md, left on desktop) */}
            <div className="space-y-2.5 pt-2 order-1">
              <div className="flex items-center gap-2 px-1 mb-3">
                <Notebook size={16} className="text-(--accent-primary)" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-(--text-secondary)">{t('habits.journalNotes')}</h3>
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-(--accent-primary)/15 text-(--accent-primary)">
                  {weekDays.filter(d => journalNotes[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`]).length}/7
                </span>
              </div>
              {(() => {
                const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());

                const renderNoteRow = (date: Date, isPast: boolean) => {
                  const y = date.getFullYear();
                  const m = date.getMonth();
                  const d = date.getDate();
                  const dateKey = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                  const isToday = isCurrentWeek && d === today.getDate() && m === today.getMonth() && y === today.getFullYear();
                  const isFuture = date > today && !isToday;

                  return (
                    <div
                      key={`note-${dateKey}`}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border focus-within:border-(--accent-primary) transition-colors ${isToday ? 'bg-(--accent-primary)/5 border-(--accent-primary)' : `bg-(--bg-secondary) ${isFuture ? 'border-dashed border-(--border-primary)' : 'border-(--border-primary)'}`} ${isPast ? 'opacity-70' : ''}`}
                    >
                      <div className="flex flex-col items-center justify-center w-12 shrink-0 leading-tight">
                        <span className={`text-xs font-semibold uppercase tracking-wide ${isToday ? 'text-(--accent-primary)' : 'text-(--text-secondary)'}`}>
                          {date.toLocaleDateString(i18n.language, { weekday: 'short' })}
                        </span>
                        <span className={`text-xl font-bold tabular-nums ${isToday ? 'text-(--accent-primary)' : 'text-(--text-primary)'}`}>
                          {d}
                        </span>
                      </div>
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${journalNotes[dateKey] ? 'bg-(--accent-primary)' : 'bg-transparent'}`} aria-hidden="true" />
                      <input
                        type="text"
                        placeholder={t('habits.addNote')}
                        className="flex-1 min-w-0 rounded-lg px-2 py-1.5 text-base bg-transparent border-none outline-none! focus:shadow-none text-(--text-primary) placeholder-(--text-tertiary) disabled:cursor-not-allowed"
                        defaultValue={journalNotes[dateKey] || ''}
                        onChange={(e) => handleNoteChangeForMonth(y, m, d, e.target.value)}
                        onKeyDown={(e) => handleNoteKeyDownForMonth(y, m, d, e)}
                        onBlur={() => handleNoteBlurForMonth(y, m, d)}
                      />
                    </div>
                  );
                };

                return (
                  <>
                    {weekDays.map((date) => renderNoteRow(date, date < todayStart))}
                  </>
                );
              })()}
            </div>
          </div>
        )}
      </div>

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