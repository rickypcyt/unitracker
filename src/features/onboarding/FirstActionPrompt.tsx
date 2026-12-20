import { CalendarCheck, ListTodo, Timer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import posthog from 'posthog-js';

import { useAuth } from '@/features/auth/hooks/useAuth';
import BaseModal from '@/shared/components/modals/BaseModal';
import { useNavigation } from '@/shared/context/NavigationContext';
import { WorkspaceService } from '@/services/WorkspaceService';
import { useAppStore } from '@/store/appStore';
import { supabase } from '@/lib/supabaseClient';

const REMIND_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
const seenKey = (userId: string) => `firstTaskPromptSeen:${userId}`;

type Goal = 'task' | 'habit' | 'study';

const capture = (event: string, props?: Record<string, unknown>) => {
  if (posthog.__loaded) posthog.capture(event, props);
};

/** Counts rows the user owns in a table; null when the query failed. */
const countRows = async (table: string, userId: string): Promise<number | null> => {
  const { count, error } = await supabase
    .from(table)
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);
  return error ? null : count ?? 0;
};

/**
 * Shown to signed-in users who haven't done anything yet (no task, habit or study
 * session). Lets them pick whichever feature brought them here and drops them
 * straight into creating it, instead of pushing everyone through tasks.
 */
const FirstActionPrompt: React.FC = () => {
  const { t } = useTranslation();
  const { user, isLoggedIn, isAuthLoading } = useAuth();
  const { navigateTo } = useNavigation();
  const [isOpen, setIsOpen] = useState(false);
  const checkingRef = useRef(false);
  const hasWorkspacesRef = useRef<boolean | null>(null);

  const markSeen = useCallback(() => {
    if (user?.id) localStorage.setItem(seenKey(user.id), String(Date.now()));
  }, [user?.id]);

  const checkShouldShow = useCallback(async () => {
    if (!user?.id || checkingRef.current || isOpen) return;
    // Wait until the accent-colour step has finished (it sets this flag)
    if (!localStorage.getItem('hasSeenTour')) return;
    const seenAt = Number(localStorage.getItem(seenKey(user.id)) || 0);
    if (seenAt && Date.now() - seenAt < REMIND_AFTER_MS) return;

    checkingRef.current = true;
    try {
      // Don't overlap with the username onboarding modal (UserModalGate)
      const { data: profile } = await supabase
        .from('profiles')
        .select('username')
        .eq('id', user.id)
        .single();
      if (!profile?.username) return;

      const [tasks, habits, laps, workspaces] = await Promise.all([
        countRows('tasks', user.id),
        countRows('habits', user.id),
        countRows('study_laps', user.id),
        WorkspaceService.fetchWorkspaces(user.id).catch(() => null),
      ]);
      hasWorkspacesRef.current = workspaces ? workspaces.length > 0 : null;

      // Any failed count → don't risk nagging an active user
      if (tasks === null || habits === null || laps === null) return;
      if (tasks + habits + laps > 0) return;

      setIsOpen(true);
      capture('onboarding_prompt_shown', { repeat: Boolean(seenAt) });
    } finally {
      checkingRef.current = false;
    }
  }, [user?.id, isOpen]);

  useEffect(() => {
    if (!isLoggedIn || isAuthLoading) return;
    const timer = setTimeout(() => void checkShouldShow(), 1500);
    const recheck = () => setTimeout(() => void checkShouldShow(), 400);
    window.addEventListener('userModalClosed', recheck);
    window.addEventListener('tourFinished', recheck);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('userModalClosed', recheck);
      window.removeEventListener('tourFinished', recheck);
    };
  }, [isLoggedIn, isAuthLoading, checkShouldShow]);

  const handleDismiss = () => {
    capture('onboarding_dismissed');
    markSeen();
    setIsOpen(false);
  };

  const startTask = () => {
    navigateTo('tasks');
    // Wait until the workspace list is hydrated so TasksPage's guard opens the
    // task form instead of the workspace-creation modal.
    const dispatchQuickAdd = (attempts: number) => {
      const storeReady =
        hasWorkspacesRef.current !== true ||
        useAppStore.getState().workspace.workspaces.length > 0;
      if (storeReady || attempts <= 0) {
        window.dispatchEvent(new Event('quickAddTask'));
      } else {
        setTimeout(() => dispatchQuickAdd(attempts - 1), 250);
      }
    };
    setTimeout(() => dispatchQuickAdd(10), 300);
  };

  const handlePick = (goal: Goal) => {
    capture('onboarding_goal_selected', { goal });
    markSeen();
    setIsOpen(false);
    if (goal === 'task') {
      startTask();
    } else if (goal === 'habit') {
      // HabitsPage consumes this flag on mount, or via the event if already mounted
      try { sessionStorage.setItem('openAddHabitOnMount', '1'); } catch { /* storage unavailable */ }
      navigateTo('habits');
      setTimeout(() => window.dispatchEvent(new Event('quickAddHabit')), 300);
    } else {
      navigateTo('session');
      setTimeout(() => window.dispatchEvent(new CustomEvent('study-open-start-session')), 300);
    }
  };

  const options: { goal: Goal; icon: typeof ListTodo; title: string; desc: string }[] = [
    { goal: 'task', icon: ListTodo, title: t('firstAction.task'), desc: t('firstAction.taskDesc') },
    { goal: 'habit', icon: CalendarCheck, title: t('firstAction.habit'), desc: t('firstAction.habitDesc') },
    { goal: 'study', icon: Timer, title: t('firstAction.study'), desc: t('firstAction.studyDesc') },
  ];

  return (
    <BaseModal isOpen={isOpen} onClose={handleDismiss} title={t('firstAction.title')} maxWidth="max-w-md">
      <div className="flex flex-col gap-4 py-2">
        <p className="text-sm text-(--text-secondary) leading-relaxed">{t('firstAction.body')}</p>
        <div className="flex flex-col gap-2">
          {options.map((opt, i) => (
            <button
              key={opt.goal}
              type="button"
              onClick={() => handlePick(opt.goal)}
              autoFocus={i === 0}
              className="flex items-center gap-3 rounded-xl border-ui border-(--border-primary)/40 bg-(--bg-secondary)/30 p-3 text-left transition-colors hover:border-(--accent-primary) hover:bg-(--accent-primary)/10 focus-visible:border-(--accent-primary) focus-visible:outline-none"
            >
              <span className="shrink-0 w-9 h-9 rounded-lg bg-(--accent-primary)/15 flex items-center justify-center">
                <opt.icon className="w-4 h-4 text-(--accent-primary)" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-(--text-primary)">{opt.title}</div>
                <div className="text-xs text-(--text-secondary)">{opt.desc}</div>
              </div>
            </button>
          ))}
        </div>
        <button
          className="text-sm text-(--text-secondary) hover:text-(--text-primary) transition-colors"
          onClick={handleDismiss}
        >
          {t('firstAction.later')}
        </button>
      </div>
    </BaseModal>
  );
};

export default FirstActionPrompt;
