import { memo, useEffect } from 'react';
import { useFetchTasks, useWorkspace } from '@/store/appStore';

import { Helmet } from "react-helmet-async";
import Leaderboard from '@/features/stats/Leaderboard';
import Statistics from '@/features/stats/Stats';
import StatsChartsPanel from '@/features/stats/StatsChartsPanel';
import { fetchLaps } from '@/store/LapActions';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useLapRealtimeSubscription } from '@/features/session/hooks/useLapRealtimeSubscription';
import { useLocation } from 'react-router-dom';

const StatsPage = memo(() => {
  const location = useLocation();
  const isVisible = location.pathname === '/analytics';
  const fetchTasks = useFetchTasks();
  const { user } = useAuth();
  const { currentWorkspace: activeWorkspace } = useWorkspace();

  // Use the real-time subscription hook
  useLapRealtimeSubscription();

  // Refresca tasks y laps solo cuando el usuario esté listo
  useEffect(() => {
    if (user && isVisible) {
      fetchLaps();
      fetchTasks(activeWorkspace?.id, false); // Use cache, don't force refresh
    }
  }, [user, isVisible]); // Remove fetchTasks from dependencies

  // Escuchar eventos de actualización de laps únicamente
  useEffect(() => {
    if (!user) return;
    const handleRefresh = () => {
      fetchLaps();
    };

    window.addEventListener('refreshStats', handleRefresh);

    return () => {
      window.removeEventListener('refreshStats', handleRefresh);
    };
  }, [user]); // Remove fetchTasks from dependencies

  return (
    <>
      <Helmet>
        <title>Study Statistics and Analytics | UniTracker 2026</title>
        <meta
          name="description"
          content="Track your study progress with detailed analytics. View study time statistics, productivity charts, and performance insights."
        />
        <meta
          name="keywords"
          content="study statistics, productivity analytics, study time tracking, performance charts, study insights, academic analytics"
        />
        <meta property="og:title" content="Study Statistics and Analytics | UniTracker 2026" />
        <meta
          property="og:description"
          content="Track your study progress with detailed analytics. View study time statistics, productivity charts, and performance insights."
        />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://www.unitracker.me/analytics" />
        <link rel="canonical" href="https://www.unitracker.me/analytics" />
      </Helmet>
      <div className="w-full px-0 overflow-hidden pb-[calc(8rem+env(safe-area-inset-bottom))]">
      <div className="space-y-3 mb-4">
        {/* Stats card */}
        <Statistics />

        {/* Charts and other content below */}
        <div className="space-y-3">
          <StatsChartsPanel />
        </div>

        {/* Public top 10 ranking */}
        <Leaderboard />
      </div>
    </div>
    </>
  );
});

StatsPage.displayName = 'StatsPage';

export default StatsPage; 