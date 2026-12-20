import { BookOpen, Search, Trash2 } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { useAuth } from '@/features/auth/hooks/useAuth';
import BaseModal from '@/shared/components/modals/BaseModal';
import { useLaps } from '@/store/appStore';
import { deleteLap, forceLapRefresh } from '@/store/LapActions';
import type { Lap } from '@/types/lap';
import { durationToSeconds, formatHMS } from '@/shared/utils/timeUtils';
import useDemoMode from '@/features/demo/useDemoMode';
import DeleteSessionModal from './DeleteSessionModal';
import SessionDetailsModal from './SessionDetailsModal';

interface ManageSessionsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface DayGroup {
  key: string;
  date: Date;
  sessions: Lap[];
  seconds: number;
}

const startOf = (lap: Lap) => new Date(lap.started_at || lap.created_at);
const monthKeyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const dayKeyOf = (d: Date) => `${monthKeyOf(d)}-${String(d.getDate()).padStart(2, '0')}`;

// Signed-out demo: a few months of plausible sessions.
const buildDemoLaps = (): Lap[] => {
  const now = new Date();
  const out: Lap[] = [];
  let n = 1;
  for (let monthsAgo = 2; monthsAgo >= 0; monthsAgo--) {
    const base = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
    const lastDay = monthsAgo === 0 ? now.getDate() : new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    for (let day = 1; day <= lastDay; day += 2) {
      const start = new Date(base.getFullYear(), base.getMonth(), day, 9 + (day % 9), (day * 7) % 60);
      const minutes = 25 + ((day * 13 + monthsAgo * 11) % 95);
      out.push({
        id: `demo-${n}`,
        user_id: '',
        created_at: start.toISOString(),
        started_at: start.toISOString(),
        ended_at: new Date(start.getTime() + minutes * 60_000).toISOString(),
        duration: formatHMS(minutes * 60),
        session_number: n,
        name: `Demo Study Session ${n}`,
        tasks_completed: day % 3,
      } as Lap);
      n++;
    }
  }
  return out;
};

const ManageSessionsModal: React.FC<ManageSessionsModalProps> = ({ isOpen, onClose }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { laps: lapsData, loading, isCached } = useLaps();
  const { isLoggedIn } = useAuth();
  const { isDemo } = useDemoMode();

  const [month, setMonth] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selectedSession, setSelectedSession] = useState<Lap | null>(null);
  const [sessionToDelete, setSessionToDelete] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && isLoggedIn && !isCached) void forceLapRefresh();
  }, [isOpen, isLoggedIn, isCached]);

  useEffect(() => {
    if (!isOpen) setQuery('');
  }, [isOpen]);

  const laps = useMemo(
    () => [...(isDemo ? buildDemoLaps() : lapsData)].sort((a, b) => startOf(b).getTime() - startOf(a).getTime()),
    [isDemo, lapsData]
  );

  // Months that have sessions, newest first.
  const months = useMemo(() => {
    const counts = new Map<string, { date: Date; count: number }>();
    for (const lap of laps) {
      const d = startOf(lap);
      const key = monthKeyOf(d);
      const entry = counts.get(key);
      if (entry) entry.count++;
      else counts.set(key, { date: new Date(d.getFullYear(), d.getMonth(), 1), count: 1 });
    }
    return [...counts.entries()].map(([key, v]) => ({ key, ...v }));
  }, [laps]);

  // Default to the newest month; keep the choice valid when sessions change.
  useEffect(() => {
    if (month && months.some(m => m.key === month)) return;
    setMonth(months[0]?.key ?? null);
  }, [months, month]);

  const q = query.trim().toLowerCase();
  // Searching looks across every month; otherwise show the selected month.
  const visible = useMemo(() => {
    if (q) {
      return laps.filter(lap =>
        (lap.name || '').toLowerCase().includes(q) ||
        (lap.session_assignment || '').toLowerCase().includes(q)
      );
    }
    return laps.filter(lap => monthKeyOf(startOf(lap)) === month);
  }, [laps, month, q]);

  const days = useMemo<DayGroup[]>(() => {
    const groups = new Map<string, DayGroup>();
    for (const lap of visible) {
      const d = startOf(lap);
      const key = dayKeyOf(d);
      const seconds = durationToSeconds(lap.duration);
      const group = groups.get(key);
      if (group) {
        group.sessions.push(lap);
        group.seconds += seconds;
      } else {
        groups.set(key, { key, date: new Date(d.getFullYear(), d.getMonth(), d.getDate()), sessions: [lap], seconds });
      }
    }
    return [...groups.values()];
  }, [visible]);

  const stats = useMemo(() => {
    const total = visible.reduce((acc, lap) => acc + durationToSeconds(lap.duration), 0);
    return {
      sessions: visible.length,
      total,
      average: visible.length ? Math.round(total / visible.length) : 0,
      activeDays: days.length,
    };
  }, [visible, days]);

  const lang = i18n.language;
  const monthLabel = (d: Date) => d.toLocaleDateString(lang, { month: 'short', year: 'numeric' });
  const dayLabel = (d: Date) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diff = Math.round((today.getTime() - d.getTime()) / 86_400_000);
    if (diff === 0) return t('common.today');
    if (diff === 1) return t('sessionsManager.yesterday');
    return d.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'short' });
  };
  const timeLabel = (lap: Lap) => startOf(lap).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });

  const handleConfirmDelete = async () => {
    if (!sessionToDelete) return;
    try {
      await deleteLap(sessionToDelete);
      await forceLapRefresh();
    } catch (error) {
      console.error('ManageSessionsModal: error deleting session', error);
      toast.error(t('sessionsManager.deleteError'));
    } finally {
      setSessionToDelete(null);
    }
  };

  const title = t('sessionsManager.title');

  if (!isLoggedIn && !isDemo) {
    return (
      <BaseModal isOpen={isOpen} onClose={onClose} title={title} maxWidth="max-w-md">
        <div className="flex flex-col items-center gap-4 py-6 text-center">
          <p className="text-sm text-(--text-secondary)">{t('sessionsManager.signInText')}</p>
          <button
            onClick={() => { onClose(); navigate('/login'); }}
            className="w-full px-4 py-2.5 rounded-lg border-ui border-(--accent-primary) bg-transparent text-(--accent-primary) font-semibold hover:bg-(--accent-primary)/10 transition-colors"
          >
            {t('settings.account.logIn')}
          </button>
        </div>
      </BaseModal>
    );
  }

  const isEmpty = !loading && laps.length === 0;

  return (
    <>
      <BaseModal isOpen={isOpen} onClose={onClose} title={title} maxWidth="max-w-3xl">
        {isEmpty ? (
          <div className="flex flex-col items-center text-center py-10 px-4">
            <BookOpen size={40} className="text-(--text-secondary) mb-3" />
            <p className="text-lg font-semibold text-(--text-primary)">{t('sessionsManager.emptyTitle')}</p>
            <p className="mt-1 max-w-sm text-sm text-(--text-secondary)">{t('sessionsManager.emptyText')}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Month picker + search */}
            <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
              <div className="flex-1 min-w-0 flex gap-1.5 overflow-x-auto hide-scrollbar" role="tablist" aria-label={title}>
                {months.map(m => {
                  const active = !q && m.key === month;
                  return (
                    <button
                      key={m.key}
                      role="tab"
                      aria-selected={active}
                      onClick={() => { setMonth(m.key); setQuery(''); }}
                      className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-ui text-sm font-medium capitalize transition-colors ${
                        active
                          ? 'border-(--accent-primary) text-(--accent-primary)'
                          : 'border-(--border-primary) text-(--text-secondary) hover:text-(--text-primary) hover:border-(--accent-primary)/50'
                      }`}
                    >
                      {monthLabel(m.date)}
                      <span className="text-xs opacity-70 tabular-nums">{m.count}</span>
                    </button>
                  );
                })}
              </div>
              <div className="relative sm:w-56 shrink-0">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-(--text-secondary) pointer-events-none" />
                <input
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder={t('sessionsManager.search')}
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border-ui border-(--border-primary) bg-(--bg-secondary) text-sm text-(--text-primary) placeholder-(--text-secondary) focus:outline-none focus:border-(--accent-primary)"
                />
              </div>
            </div>

            {/* Stats for what's shown */}
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { label: t('sessionsManager.stats.sessions'), value: String(stats.sessions) },
                { label: t('sessionsManager.stats.totalTime'), value: formatHMS(stats.total) },
                { label: t('sessionsManager.stats.average'), value: formatHMS(stats.average) },
                { label: t('sessionsManager.stats.activeDays'), value: String(stats.activeDays) },
              ].map(s => (
                <div key={s.label} className="rounded-xl border-ui border-(--border-primary) px-3 py-2.5">
                  <dt className="text-xs text-(--text-secondary)">{s.label}</dt>
                  <dd className="text-lg font-bold tabular-nums text-(--text-primary)">{s.value}</dd>
                </div>
              ))}
            </dl>

            {/* Sessions by day */}
            <div className="max-h-[50vh] overflow-y-auto pr-1 space-y-4">
              {loading && laps.length === 0 && (
                <div className="space-y-2">
                  {[0, 1, 2].map(i => <div key={i} className="h-10 rounded-lg bg-(--bg-secondary) animate-pulse" />)}
                </div>
              )}
              {!loading && days.length === 0 && (
                <p className="py-8 text-center text-sm text-(--text-secondary)">{t('sessionsManager.noResults', { q: query.trim() })}</p>
              )}
              {days.map(day => (
                <section key={day.key}>
                  <header className="sticky top-0 z-1 flex items-baseline justify-between gap-2 bg-(--bg-primary) py-1">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-(--text-secondary) first-letter:uppercase">
                      {dayLabel(day.date)}
                    </h3>
                    <span className="text-xs tabular-nums text-(--text-secondary)">
                      {t('sessionsManager.sessionsCount', { count: day.sessions.length })} · {formatHMS(day.seconds)}
                    </span>
                  </header>
                  <ul className="space-y-1">
                    {day.sessions.map(lap => (
                      <li key={lap.id} className="group flex items-center gap-1 rounded-lg hover:bg-(--bg-secondary) transition-colors">
                        <button
                          onClick={() => setSelectedSession(lap)}
                          className="flex flex-1 min-w-0 items-center gap-3 px-3 py-2 text-left"
                        >
                          <span className="shrink-0 w-12 text-xs tabular-nums text-(--text-secondary)">{timeLabel(lap)}</span>
                          <span className="flex-1 min-w-0">
                            <span className="block truncate text-sm font-medium text-(--text-primary)">
                              {lap.name || t('sessionsManager.untitled', { n: lap.session_number })}
                            </span>
                            {lap.session_assignment && (
                              <span className="block truncate text-xs text-(--text-secondary)">{lap.session_assignment}</span>
                            )}
                          </span>
                          <span className="shrink-0 font-mono text-sm tabular-nums text-(--text-primary)">
                            {formatHMS(durationToSeconds(lap.duration))}
                          </span>
                        </button>
                        {!isDemo && (
                          <button
                            onClick={() => setSessionToDelete(lap.id)}
                            className="mr-1 p-1.5 rounded-md text-(--text-secondary) hover:text-red-500 hover:bg-red-500/10 transition-all sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                            title={t('sessionsManager.delete')}
                            aria-label={`${t('sessionsManager.delete')}: ${lap.name || lap.session_number}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        )}
      </BaseModal>

      {selectedSession && <SessionDetailsModal session={selectedSession} onClose={() => setSelectedSession(null)} />}
      <DeleteSessionModal isOpen={sessionToDelete !== null} onClose={() => setSessionToDelete(null)} onConfirm={handleConfirmDelete} />
    </>
  );
};

export default ManageSessionsModal;
