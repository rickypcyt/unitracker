import { CalendarClock, Flame, Hourglass, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { supabase } from '@/lib/supabaseClient';
import { useLaps } from '@/store/appStore';

/** "HH:MM:SS" → seconds */
const hmsToSeconds = (hms?: string | null) => {
  const [h = 0, m = 0, s = 0] = (hms ?? '').split(':').map(Number);
  return [h, m, s].every(Number.isFinite) ? h * 3600 + m * 60 + s : 0;
};
const localDayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
/** 4500 → "1h 15m", 900 → "15m" */
const shortDuration = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h > 0 ? `${h}h${m ? ` ${m}m` : ''}` : `${Math.max(1, m)}m`;
};

// Username cache: in memory for this visit and in localStorage across visits, so the greeting
// renders complete on the first frame instead of popping the name in after the fetch.
const NAME_KEY = (userId: string) => `greeter-name:${userId}`;
const nameCache = new Map<string, string>();
// Last name shown on this device: used on the very first frame, while the session (user id) is
// still loading, so "Good night" never shows without the name and then pops it in
const LAST_KEY = 'greeter-name:last';
const lastName = () => {
  try { return localStorage.getItem(LAST_KEY) ?? ''; } catch { return ''; }
};
const cachedName = (userId: string | null) => {
  if (!userId) return '';
  if (nameCache.has(userId)) return nameCache.get(userId)!;
  try { return localStorage.getItem(NAME_KEY(userId)) ?? ''; } catch { return ''; }
};

/**
 * Idle state of the study timer: a greeter instead of 0:00 — "Good evening, Ricky" plus a few
 * facts about your studying (today, this week, streak) that nudge you to start a session.
 */
const StudyGreeter = () => {
  const { t } = useTranslation();
  const { user, isAuthLoading } = useAuth();
  const { laps } = useLaps();
  const userId = (user as { id?: string } | null)?.id ?? null;
  const [name, setName] = useState(() => cachedName(userId) || lastName());

  useEffect(() => {
    // While the session is still loading keep the last name; only clear it once we know there's no user
    if (!userId) { if (!isAuthLoading) setName(''); return; }
    setName(cachedName(userId));
    let cancelled = false;
    // Refresh in the background; only re-renders if the name actually changed
    void supabase.from('profiles').select('username').eq('id', userId).maybeSingle()
      .then(({ data }) => {
        const fresh = (data?.username as string | null) ?? '';
        nameCache.set(userId, fresh);
        try {
          localStorage.setItem(NAME_KEY(userId), fresh);
          localStorage.setItem(LAST_KEY, fresh);
        } catch { /* storage unavailable */ }
        if (!cancelled) setName(fresh);
      });
    return () => { cancelled = true; };
  }, [userId, isAuthLoading]);

  const hour = new Date().getHours();
  const greeting = hour < 5 ? t('session.greeter.night', { defaultValue: 'Good night' })
    : hour < 12 ? t('session.greeter.morning', { defaultValue: 'Good morning' })
    : hour < 19 ? t('session.greeter.afternoon', { defaultValue: 'Good afternoon' })
    : t('session.greeter.evening', { defaultValue: 'Good evening' });

  // Today, this week (from Monday), streak of consecutive study days, days since the last one
  const facts = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    let todaySec = 0;
    let weekSec = 0;
    const studiedDays = new Set<string>();
    let lastDay: Date | null = null;
    for (const lap of laps ?? []) {
      const sec = hmsToSeconds(lap.duration);
      if (sec <= 0) continue;
      const when = new Date(lap.started_at || lap.created_at);
      const day = new Date(when.getFullYear(), when.getMonth(), when.getDate());
      studiedDays.add(localDayKey(day));
      if (!lastDay || day > lastDay) lastDay = day;
      if (day.getTime() === today.getTime()) todaySec += sec;
      if (day >= weekStart) weekSec += sec;
    }
    let streak = 0;
    const cursor = new Date(today);
    if (!studiedDays.has(localDayKey(cursor))) cursor.setDate(cursor.getDate() - 1); // today can still count
    while (studiedDays.has(localDayKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    const daysSinceLast = lastDay ? Math.round((today.getTime() - (lastDay as Date).getTime()) / 86_400_000) : null;
    return { todaySec, weekSec, streak, daysSinceLast };
  }, [laps]);

  const lines: { icon: ReactNode; text: string; accent?: boolean }[] = [];
  if (facts.streak >= 2) {
    lines.push({ icon: <Flame size={16} />, accent: true, text: t('session.greeter.streak', { count: facts.streak, defaultValue: '{{count}}-day streak — keep going' }) });
  }
  if (facts.todaySec > 0) {
    lines.push({ icon: <Hourglass size={16} />, text: t('session.greeter.today', { time: shortDuration(facts.todaySec), defaultValue: '{{time}} studied today' }) });
  } else if (facts.weekSec > 0) {
    lines.push({ icon: <Hourglass size={16} />, text: t('session.greeter.notToday', { defaultValue: "You haven't studied today yet" }) });
  }
  if (facts.weekSec > 0) {
    lines.push({ icon: <CalendarClock size={16} />, text: t('session.greeter.week', { time: shortDuration(facts.weekSec), defaultValue: '{{time}} this week' }) });
  } else if (facts.daysSinceLast !== null && facts.daysSinceLast > 0) {
    lines.push({ icon: <CalendarClock size={16} />, text: t('session.greeter.notThisWeek', { count: facts.daysSinceLast, defaultValue: "You haven't studied this week — last session {{count}} days ago" }) });
  } else {
    lines.push({ icon: <Sparkles size={16} />, accent: true, text: t('session.greeter.firstSession', { defaultValue: 'Start your first session — 25 minutes is enough' }) });
  }

  return (
    <div className="greeter flex w-full min-w-0 flex-col items-center gap-[clamp(0.5rem,2.5cqw,1.25rem)] px-4 text-center">
      <h2 className="text-[clamp(1.75rem,8.5cqw,3.75rem)] font-semibold leading-[1.05] tracking-tight text-(--text-primary)">
        {greeting}{name ? ',' : ''}
        {name && <> <span className="greeter-name">{name}</span></>}
      </h2>
      <ul className="flex flex-col items-center gap-1.5">
        {lines.slice(0, 3).map((line) => (
          <li
            key={line.text}
            className={`flex items-center gap-2 text-[clamp(0.9375rem,2.4cqw,1.125rem)] font-semibold tracking-tight ${line.accent ? 'text-(--accent-primary)' : 'text-(--text-secondary)'}`}
          >
            <span className="shrink-0">{line.icon}</span>
            {line.text}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default StudyGreeter;
