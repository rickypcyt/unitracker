import { useEffect, useState } from 'react';

import { getElapsedSeconds, readStudyTimerSnapshot } from '@/features/session/studyTimerRemote';
import { useNavigation } from '@/shared/context/NavigationContext';
import { formatHMS } from '@/shared/utils/timeUtils';

/** Time of the current study session, shown on every page but Session itself (from sm up). */
const NavSessionTimer = () => {
  const { activePage, navigateTo } = useNavigation();
  const hidden = activePage === 'session';
  const [seconds, setSeconds] = useState<number | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  // The persisted timer state is the source of truth: the timer isn't mounted on other pages
  useEffect(() => {
    if (hidden) return;
    const tick = () => {
      const snapshot = readStudyTimerSnapshot();
      setSeconds(snapshot.sessionStatus === 'inactive' ? null : Math.floor(getElapsedSeconds(snapshot)));
      setIsRunning(snapshot.isRunning && snapshot.sessionStatus === 'active');
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [hidden]);

  if (hidden || seconds === null) return null;

  return (
    <button
      onClick={() => navigateTo('session')}
      className="hidden h-(--nav-btn) items-center gap-1.5 px-1.5 text-[15px] font-semibold tabular-nums text-(--text-primary) sm:flex"
      aria-label="Go to study session"
      title="Go to study session"
    >
      <span className={`size-2 rounded-full ${isRunning ? 'bg-emerald-500' : 'bg-(--text-secondary)'}`} />
      {formatHMS(seconds)}
    </button>
  );
};

export default NavSessionTimer;
