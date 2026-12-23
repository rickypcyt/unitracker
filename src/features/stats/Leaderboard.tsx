import { Crown, Medal, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { LeaderboardService, type LeaderboardPeriod } from '@/services/LeaderboardService';

const DEFAULT_AVATAR = '/assets/default-avatar.svg';
const TOP_N = 10;

const PERIODS: LeaderboardPeriod[] = ['week', 'month', 'year', 'all'];

const formatHours = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
};

const RankBadge = ({ rank }: { rank: number }) => {
  if (rank === 1) return <Crown size={18} className="text-yellow-400" />;
  if (rank === 2) return <Medal size={18} className="text-gray-300" />;
  if (rank === 3) return <Medal size={18} className="text-amber-600" />;
  return <span className="text-sm font-semibold tabular-nums text-(--text-secondary)">{rank}</span>;
};

// Avatar: the initial is drawn first and the photo fades in over it once
// decoded, so a slow (or broken) image never leaves an empty circle. One quick
// retry covers transient failures (rate-limited Google photos); a second
// failure falls back to the initial for good.
const MAX_RETRIES = 1;

const Avatar = ({ url, name }: { url: string | null; name: string }) => {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Start over whenever the URL changes (new data from a refetch)
  useEffect(() => {
    setAttempt(0);
    setFailed(false);
    setLoaded(false);
  }, [url]);

  const initial = name.trim().charAt(0).toUpperCase();
  const placeholder = initial ? (
    <span
      aria-hidden="true"
      className="absolute inset-0 flex items-center justify-center rounded-full bg-(--bg-primary) text-sm font-bold text-(--text-secondary)"
    >
      {initial}
    </span>
  ) : (
    <img src={DEFAULT_AVATAR} alt="" className="absolute inset-0 h-9 w-9 rounded-full object-cover" />
  );

  if (!url || failed) {
    return <span className="relative h-9 w-9 shrink-0">{placeholder}</span>;
  }

  // Cache-busting param on the retry so the browser doesn't reuse the failed response
  const src = attempt === 0 ? url : `${url}${url.includes('?') ? '&' : '?'}retry=${attempt}`;

  return (
    <span className="relative h-9 w-9 shrink-0">
      {!loaded && placeholder}
      <img
        key={src}
        src={src}
        alt=""
        width={36}
        height={36}
        className={`absolute inset-0 h-9 w-9 rounded-full object-cover ${loaded ? 'opacity-100' : 'opacity-0'}`}
        decoding="async"
        // Google profile photos often reject requests that carry a Referer
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (attempt < MAX_RETRIES) {
            setTimeout(() => setAttempt((a) => a + 1), 300);
          } else {
            setFailed(true);
          }
        }}
      />
    </span>
  );
};

const Leaderboard = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [period, setPeriod] = useState<LeaderboardPeriod>('month');

  // Signed-out users can't call the leaderboard RPC, so they get sample data
  const isDemo = !user;

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['leaderboard', period, isDemo ? 'demo' : 'live'],
    queryFn: () =>
      isDemo ? Promise.resolve(LeaderboardService.getDemoTop(period, TOP_N)) : LeaderboardService.getTop(period, TOP_N),
    staleTime: 60 * 1000,
  });

  const top = data?.[0]?.total_seconds ?? 0;
  // One column of ten; on desktop the rows share the card's height (the page fits one screen)
  const gridClass = 'grid grid-cols-1 divide-y divide-(--text-primary)/10 lg:min-h-0 lg:flex-1 lg:grid-rows-10';

  return (
    <section
      aria-labelledby="leaderboard-title"
      className="flex min-h-0 flex-col overflow-hidden rounded-3xl border border-(--text-primary)/15"
    >
      {/* Card header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-(--text-primary)/10 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Trophy size={18} className="text-(--accent-primary)" />
          <h3 id="leaderboard-title" className="text-[17px] font-semibold tracking-tight text-(--text-primary)">
            {t('leaderboard.title')}
          </h3>
        </div>

        <div
          role="tablist"
          aria-label={t('leaderboard.title')}
          className="seg flex! w-full sm:w-auto"
        >
          {PERIODS.map((p) => (
            <button
              key={p}
              role="tab"
              aria-selected={period === p}
              onClick={() => setPeriod(p)}
              className="seg-item flex-1 sm:flex-none"
            >
              {t(`leaderboard.periods.${p}`)}
            </button>
          ))}
        </div>
      </div>

      {isLoading && (
        <ul className={gridClass} aria-busy="true">
          {Array.from({ length: TOP_N }).map((_, i) => (
            <li key={i} className="h-14" />
          ))}
        </ul>
      )}

      {isError && (
        <div className="px-4 py-8 text-center">
          <p className="mb-3 text-sm text-(--text-secondary)">{t('leaderboard.error')}</p>
          <button
            onClick={() => refetch()}
            className="rounded-full px-4 py-2 text-[17px] font-semibold tracking-tight text-(--accent-primary)"
          >
            {t('leaderboard.retry')}
          </button>
        </div>
      )}

      {!isLoading && !isError && data?.length === 0 && (
        <p className="px-4 py-10 text-center text-sm text-(--text-secondary)">{t('leaderboard.empty')}</p>
      )}

      {!isLoading && !isError && !!data?.length && (
        <ol className={gridClass}>
          {data.map((entry, i) => {
            const isMe = entry.user_id === user?.id;
            const pct = top > 0 ? Math.max(4, Math.round((entry.total_seconds / top) * 100)) : 0;
            return (
              <li
                key={entry.user_id}
                className="flex min-h-0 flex-col justify-center gap-1.5 px-4 py-2"
              >
                <div className="flex items-center gap-3">
                  <span className="flex w-6 shrink-0 justify-center"><RankBadge rank={i + 1} /></span>
                  <Avatar url={entry.avatar_url} name={entry.username} />
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-[15px] font-semibold tracking-tight ${isMe ? 'text-(--accent-primary)' : 'text-(--text-primary)'}`}>
                      {entry.username}
                      {isMe && (
                        <span className="ml-2 text-xs font-semibold text-(--accent-primary)">{t('leaderboard.you')}</span>
                      )}
                    </p>
                    <p className="text-[13px] tabular-nums tracking-tight text-(--text-secondary)">
                      {t('leaderboard.sessions', { count: entry.sessions })}
                    </p>
                  </div>
                  <span className="shrink-0 text-[17px] font-semibold tracking-tight tabular-nums text-(--text-primary)">
                    {formatHours(entry.total_seconds)}
                  </span>
                </div>
                <div
                  className="h-0.5 w-full overflow-hidden rounded-full bg-(--text-primary)/8"
                >
                  <div
                    className="h-full rounded-full bg-(--accent-primary)"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </li>
            );
          })}
          {/* Skeleton slots keep the grid full, so the divider colour never shows through empty cells */}
          {Array.from({ length: Math.max(0, TOP_N - data.length) }).map((_, k) => (
            <li key={`empty-${k}`} aria-hidden="true" className="flex min-h-14 items-center px-4">
              <span className="flex w-6 shrink-0 justify-center text-[15px] font-semibold tabular-nums text-(--text-secondary)/30">
                {data.length + k + 1}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};

export default Leaderboard;
