import { CheckCircle2, Clock, Flame, Timer } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';

import { getStreakTier } from '@/shared/utils/streak';

export const SESSION_CARD_WIDTH = 1200;
export const SESSION_CARD_HEIGHT = 630;

/** Fallback when the theme's --accent-primary can't be read */
export const DEFAULT_SHARE_ACCENT = '#1e90ff';

interface SessionShareCardProps {
  sessionTitle: string;
  /** Session length in seconds */
  durationSeconds: number;
  pomodoros: number;
  tasksDone: number;
  streakDays: number;
  bestStreak: number;
  /** The user's accent colour (--accent-primary); everything coloured on the card follows it */
  accent?: string;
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

/** "#1e90ff" + 0.25 → "rgba(30, 144, 255, 0.25)"; other colour formats go through color-mix */
const withAlpha = (color: string, alpha: number): string => {
  const hex = color.trim().replace('#', '');
  const full = hex.length === 3 ? hex.split('').map(c => c + c).join('') : hex;
  if (/^[0-9a-f]{6}$/i.test(full)) {
    const n = parseInt(full, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  }
  return `color-mix(in srgb, ${color} ${Math.round(alpha * 100)}%, transparent)`;
};

const FONT = '"Inter", system-ui, -apple-system, "Segoe UI", Arial, sans-serif';

/** Inner cell of the stats panel, styled like the landing page's hero stats */
const Cell = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => (
  <div
    style={{
      borderRadius: 18,
      border: '1px solid rgba(255, 255, 255, 0.1)',
      background: 'rgba(8, 10, 16, 0.72)',
      padding: '22px 26px',
      ...style,
    }}
  >
    {children}
  </div>
);

const Eyebrow = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      fontSize: 17,
      fontWeight: 600,
      letterSpacing: '0.14em',
      textTransform: 'uppercase',
      color: 'rgba(255, 255, 255, 0.5)',
    }}
  >
    {icon}
    {children}
  </div>
);

/**
 * Fixed-size branded card rendered to PNG when sharing a finished session.
 * Dark background with an accent-tinted glow and dot pattern, white type with the accent colour.
 * Inline styles only — it must look identical when rasterized.
 */
const SessionShareCard = ({
  sessionTitle,
  durationSeconds,
  pomodoros,
  tasksDone,
  streakDays,
  bestStreak,
  accent = DEFAULT_SHARE_ACCENT,
}: SessionShareCardProps) => {
  const tier = getStreakTier(streakDays);
  const iconProps = { size: 22, color: accent, strokeWidth: 1.9 };

  return (
    <div
      style={{
        width: SESSION_CARD_WIDTH,
        height: SESSION_CARD_HEIGHT,
        position: 'relative',
        overflow: 'hidden',
        background: '#05060a',
        fontFamily: FONT,
        color: '#fff',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Accent-tinted mesh: a strong glow top-right, a softer one bottom-left */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: [
            `radial-gradient(ellipse 60% 75% at 88% 8%, ${withAlpha(accent, 0.45)} 0%, ${withAlpha(accent, 0.12)} 45%, transparent 75%)`,
            `radial-gradient(ellipse 55% 60% at 0% 100%, ${withAlpha(accent, 0.22)} 0%, transparent 70%)`,
            'linear-gradient(135deg, #0a0d16 0%, #05060a 55%, #020203 100%)',
          ].join(', '),
        }}
      />
      {/* Fine dot pattern, fading out towards the left so the big number stays clean */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.12) 1.2px, transparent 1.2px)',
          backgroundSize: '28px 28px',
          WebkitMaskImage: 'linear-gradient(to left, #000 0%, rgba(0,0,0,0.35) 55%, transparent 85%)',
          maskImage: 'linear-gradient(to left, #000 0%, rgba(0,0,0,0.35) 55%, transparent 85%)',
        }}
      />
      {/* Thin accent rule along the top edge */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 4,
          background: `linear-gradient(to right, transparent, ${accent} 30%, ${accent} 70%, transparent)`,
        }}
      />

      <div
        style={{
          position: 'relative',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          padding: '44px 60px 36px',
        }}
      >
        {/* header: wordmark + streak pill */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-0.02em' }}>
            <span style={{ color: '#fff' }}>Uni</span>
            <span style={{ color: accent }}>Tracker</span>
          </div>
          {streakDays > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 20,
                fontWeight: 600,
                padding: '10px 22px 10px 18px',
                borderRadius: 999,
                border: `2px solid ${accent}`,
                color: accent,
                background: withAlpha(accent, 0.08),
              }}
            >
              <Flame size={22} color={accent} fill={accent} strokeWidth={1.6} />
              {tier.name}
            </div>
          )}
        </div>

        {/* main: session hero on the left, stats panel on the right */}
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 48 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Eyebrow icon={<Clock {...iconProps} />}>Study session complete</Eyebrow>
            <div
              style={{
                fontSize: 148,
                fontWeight: 700,
                lineHeight: 1,
                letterSpacing: '-0.05em',
                marginTop: 22,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {formatShareDuration(durationSeconds)}
            </div>
            <div
              style={{
                fontSize: 40,
                fontWeight: 700,
                letterSpacing: '-0.02em',
                color: accent,
                marginTop: 18,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {sessionTitle}
            </div>
          </div>

          <div
            style={{
              width: 430,
              flexShrink: 0,
              borderRadius: 26,
              border: `1px solid ${withAlpha(accent, 0.35)}`,
              background: 'rgba(255, 255, 255, 0.04)',
              boxShadow: `0 30px 80px -20px ${withAlpha(accent, 0.35)}`,
              padding: 8,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <Cell>
              <Eyebrow icon={<Flame {...iconProps} />}>Study streak</Eyebrow>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, marginTop: 18 }}>
                <span style={{ fontSize: 84, fontWeight: 700, lineHeight: 1, letterSpacing: '-0.05em' }}>{streakDays}</span>
                <span style={{ fontSize: 24, fontWeight: 500, color: 'rgba(255, 255, 255, 0.6)' }}>
                  {streakDays === 1 ? 'day' : 'days'}
                </span>
              </div>
            </Cell>
            <div style={{ display: 'flex', gap: 8 }}>
              {[
                { icon: <Timer {...iconProps} />, value: pomodoros, label: pomodoros === 1 ? 'Pomodoro' : 'Pomodoros' },
                { icon: <CheckCircle2 {...iconProps} />, value: tasksDone, label: tasksDone === 1 ? 'Task done' : 'Tasks done' },
              ].map(({ icon, value, label }) => (
                <Cell key={label} style={{ flex: 1, padding: '20px 22px' }}>
                  {icon}
                  <div style={{ fontSize: 46, fontWeight: 700, lineHeight: 1, letterSpacing: '-0.04em', marginTop: 16 }}>{value}</div>
                  <div style={{ fontSize: 18, fontWeight: 500, color: 'rgba(255, 255, 255, 0.55)', marginTop: 8 }}>{label}</div>
                </Cell>
              ))}
            </div>
          </div>
        </div>

        {/* footer */}
        <div
          style={{
            borderTop: '1px solid rgba(255, 255, 255, 0.1)',
            paddingTop: 22,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ fontSize: 22, fontWeight: 500, color: 'rgba(255, 255, 255, 0.5)' }}>
            {streakDays > 0 ? `Best streak: ${bestStreak} days` : 'Track every hour. Finish every task.'}
          </span>
          <span style={{ fontSize: 22, fontWeight: 700, color: accent }}>unitracker.me</span>
        </div>
      </div>
    </div>
  );
};

export default SessionShareCard;
