import { CheckCircle2, Flame, Timer } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';

import { getStreakTier } from '@/shared/utils/streak';

export const SESSION_CARD_WIDTH = 1200;
export const SESSION_CARD_HEIGHT = 630;

export interface SessionShareCardProps {
  sessionTitle: string;
  /** Session length in seconds */
  durationSeconds: number;
  pomodoros: number;
  tasksDone: number;
  streakDays: number;
  bestStreak: number;
}

/** 5025 → "1h 23m", 600 → "10m", 42 → "42s" */
export const formatShareDuration = (seconds: number): string => {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m`;
  return `${total}s`;
};

const StatPill = ({ icon, value, label, color }: { icon: ReactNode; value: number; label: string; color: string }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: 14,
      padding: '14px 24px',
      borderRadius: 18,
      background: 'rgba(148, 163, 184, 0.10)',
      border: '1px solid rgba(148, 163, 184, 0.20)',
    }}
  >
    <span style={{ color, display: 'flex' }}>{icon}</span>
    <span style={{ fontSize: 34, fontWeight: 800, color: '#f1f5f9' }}>{value}</span>
    <span style={{ fontSize: 24, fontWeight: 600, color: '#94a3b8' }}>{label}</span>
  </div>
);

/**
 * Fixed-size branded card rendered to PNG when sharing a finished session.
 * The session is the hero; the study streak is a secondary badge.
 * Inline styles only — it must look identical when rasterized.
 */
const SessionShareCard = ({
  sessionTitle,
  durationSeconds,
  pomodoros,
  tasksDone,
  streakDays,
  bestStreak,
}: SessionShareCardProps) => {
  const tier = getStreakTier(streakDays);

  const glow = (color: string, position: CSSProperties): CSSProperties => ({
    position: 'absolute',
    width: 560,
    height: 560,
    borderRadius: '50%',
    background: `radial-gradient(circle, ${color}55 0%, transparent 70%)`,
    filter: 'blur(40px)',
    ...position,
  });

  return (
    <div
      style={{
        width: SESSION_CARD_WIDTH,
        height: SESSION_CARD_HEIGHT,
        position: 'relative',
        overflow: 'hidden',
        background: 'linear-gradient(135deg, #0b1020 0%, #131a33 55%, #0d1226 100%)',
        fontFamily: 'Arial, Helvetica, sans-serif',
        color: '#f1f5f9',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div style={glow(tier.from, { top: -220, right: -140 })} />
      <div style={glow(tier.to, { bottom: -260, left: -160 })} />

      <div
        style={{
          position: 'relative',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          padding: '48px 64px 40px',
        }}
      >
        {/* header: brand + streak badge */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <img
              src="/assets/android-chrome-192x192.png"
              alt=""
              width={56}
              height={56}
              style={{ borderRadius: 14, display: 'block' }}
            />
            <span style={{ fontSize: 26, fontWeight: 700, letterSpacing: '0.18em' }}>UNITRACKER</span>
          </div>
          {streakDays > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 22,
                fontWeight: 700,
                padding: '10px 22px 10px 16px',
                borderRadius: 999,
                color: '#0b1020',
                background: `linear-gradient(90deg, ${tier.from}, ${tier.to})`,
              }}
            >
              <Flame size={26} color="#0b1020" fill="#0b1020" strokeWidth={1.6} />
              {streakDays}-day streak
            </div>
          )}
        </div>

        {/* main: the session */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div
            style={{
              fontSize: 24,
              fontWeight: 700,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: tier.from,
            }}
          >
            Study session complete
          </div>
          <div
            style={{
              fontSize: 150,
              fontWeight: 800,
              lineHeight: 1.05,
              marginTop: 6,
              color: '#f8fafc',
            }}
          >
            {formatShareDuration(durationSeconds)}
          </div>
          <div
            style={{
              fontSize: 38,
              fontWeight: 600,
              color: '#e2e8f0',
              marginTop: 8,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: SESSION_CARD_WIDTH - 128,
            }}
          >
            {sessionTitle}
          </div>
          <div style={{ display: 'flex', gap: 16, marginTop: 30 }}>
            <StatPill
              icon={<Timer size={30} strokeWidth={2.2} />}
              value={pomodoros}
              label={pomodoros === 1 ? 'pomodoro' : 'pomodoros'}
              color="#ef4444"
            />
            <StatPill
              icon={<CheckCircle2 size={30} strokeWidth={2.2} />}
              value={tasksDone}
              label={tasksDone === 1 ? 'task done' : 'tasks done'}
              color="#22c55e"
            />
          </div>
        </div>

        {/* footer */}
        <div
          style={{
            borderTop: '1px solid rgba(148, 163, 184, 0.25)',
            paddingTop: 24,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ fontSize: 26, fontWeight: 600, color: '#94a3b8' }}>
            {streakDays > 0 ? `Best streak: ${bestStreak} days` : 'Track your study time'}
          </span>
          <span style={{ fontSize: 26, fontWeight: 800, color: tier.from }}>unitracker.me</span>
        </div>
      </div>
    </div>
  );
};

export default SessionShareCard;
