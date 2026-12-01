import { FC, RefObject, useEffect, useRef } from 'react';

// Animated dark/blue backdrop shared by the login page and the landing page:
// a faint grid that only shows near the edges, neutral light streaks and a soft cursor light.
const CSS = `
        @keyframes lg-grid { from { background-position: 0 0, 0 0; } to { background-position: 64px 64px, 64px 64px; } }
        @keyframes lg-streak-v { 0% { transform: translateY(-120%); opacity: 0; } 15% { opacity: 1; } 85% { opacity: 1; } 100% { transform: translateY(1200%); opacity: 0; } }
        @keyframes lg-streak-h { 0% { transform: translateX(-120%); opacity: 0; } 15% { opacity: 1; } 85% { opacity: 1; } 100% { transform: translateX(1200%); opacity: 0; } }
        @keyframes lg-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
        .lg-grid {
          background-image:
            linear-gradient(to right, rgba(255,255,255,0.022) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255,255,255,0.022) 1px, transparent 1px);
          background-size: 64px 64px;
          animation: lg-grid 8s linear infinite;
          -webkit-mask-image: radial-gradient(ellipse 45% 50% at 50% 50%, transparent 55%, #000 100%);
          mask-image: radial-gradient(ellipse 45% 50% at 50% 50%, transparent 55%, #000 100%);
        }
        .lg-streaks {
          -webkit-mask-image: radial-gradient(ellipse 45% 50% at 50% 50%, transparent 55%, #000 100%);
          mask-image: radial-gradient(ellipse 45% 50% at 50% 50%, transparent 55%, #000 100%);
        }
        /* Neutral, faint streaks: the cursor light is the only blue in the backdrop */
        .lg-streak-v { position: absolute; top: 0; width: 1px; height: 80px;
          background: linear-gradient(to bottom, transparent, rgba(255,255,255,0.18), transparent);
          animation: lg-streak-v 6s linear infinite; }
        .lg-streak-h { position: absolute; left: 0; height: 1px; width: 80px;
          background: linear-gradient(to right, transparent, rgba(255,255,255,0.18), transparent);
          animation: lg-streak-h 8s linear infinite; }
        /* Cursor light: --lg-mx/--lg-my are eased toward the pointer in JS */
        .lg-cursor { opacity: 0; transition: opacity 0.6s ease; }
        .lg-cursor.is-on { opacity: 1; }
        .lg-cursor-glow { position: absolute; left: 0; top: 0; width: 640px; height: 640px; border-radius: 50%;
          transform: translate3d(calc(var(--lg-mx, -9999px) - 320px), calc(var(--lg-my, -9999px) - 320px), 0);
          background: radial-gradient(circle, color-mix(in srgb, var(--accent-primary) 12%, transparent) 0%,
            color-mix(in srgb, var(--accent-primary) 4%, transparent) 35%, transparent 70%);
          will-change: transform; }
        /* Grid lines light up softly around the pointer */
        .lg-cursor-grid {
          background-image:
            linear-gradient(to right, color-mix(in srgb, var(--accent-primary) 18%, transparent) 1px, transparent 1px),
            linear-gradient(to bottom, color-mix(in srgb, var(--accent-primary) 18%, transparent) 1px, transparent 1px);
          background-size: 64px 64px;
          animation: lg-grid 8s linear infinite;
          -webkit-mask-image: radial-gradient(220px circle at var(--lg-mx, -9999px) var(--lg-my, -9999px), #000 0%, transparent 100%);
          mask-image: radial-gradient(220px circle at var(--lg-mx, -9999px) var(--lg-my, -9999px), #000 0%, transparent 100%);
        }
        @media (prefers-reduced-motion: reduce) {
          .lg-cursor { display: none; }
          .lg-grid, .lg-streak-v, .lg-streak-h { animation: none !important; }
        }
`;

type Props = {
  fixed?: boolean;
  /** @deprecated No longer used (the scroll-driven orbs were removed); kept so callers still compile. */
  scrollRef?: RefObject<HTMLElement | null>;
};

const AnimatedBackdrop: FC<Props> = ({ fixed = false }) => {
  const rootRef = useRef<HTMLDivElement>(null);

  // Cursor light: eases toward the pointer so it trails smoothly instead of snapping.
  // Mouse/trackpad only; touch screens have no hover position to follow.
  const cursorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    const layer = cursorRef.current;
    if (!root || !layer) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let targetX = 0, targetY = 0, x = 0, y = 0;
    let frame = 0;
    let started = false;

    const tick = () => {
      x += (targetX - x) * 0.14;
      y += (targetY - y) * 0.14;
      root.style.setProperty('--lg-mx', `${x.toFixed(1)}px`);
      root.style.setProperty('--lg-my', `${y.toFixed(1)}px`);
      // Keep animating only while still catching up with the pointer
      frame = Math.abs(targetX - x) + Math.abs(targetY - y) > 0.5 ? requestAnimationFrame(tick) : 0;
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      // Relative to the backdrop, so it also works when it isn't fixed to the viewport
      const rect = root.getBoundingClientRect();
      targetX = e.clientX - rect.left;
      targetY = e.clientY - rect.top;
      if (!started) {
        started = true;
        x = targetX;
        y = targetY;
      }
      layer.classList.add('is-on');
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const onLeave = () => layer.classList.remove('is-on');

    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
  <>
    <style>{CSS}</style>
<div ref={rootRef} aria-hidden="true" className={`pointer-events-none ${fixed ? 'fixed' : 'absolute'} inset-0 -z-10 overflow-hidden`}>
        {/* No ambient colour orbs: the cursor light below is the only blue light */}
        <div className="lg-grid absolute inset-0" />
        {/* Falling light streaks along the grid lines */}
        <div className="lg-streaks absolute inset-0">
          <span className="lg-streak-v" style={{ left: '10%', animationDelay: '0s' }} />
          <span className="lg-streak-v" style={{ left: '28%', animationDelay: '2.2s' }} />
          <span className="lg-streak-v" style={{ left: '66%', animationDelay: '1s' }} />
          <span className="lg-streak-v" style={{ left: '88%', animationDelay: '3.6s' }} />
          <span className="lg-streak-h" style={{ top: '22%', animationDelay: '0.8s' }} />
          <span className="lg-streak-h" style={{ top: '58%', animationDelay: '3s' }} />
          <span className="lg-streak-h" style={{ top: '84%', animationDelay: '5s' }} />
        </div>
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(0,0,0,0.85)_100%)]" />
        {/* Above the vignette so the light stays visible near the edges too */}
        <div ref={cursorRef} className="lg-cursor absolute inset-0">
          <div className="lg-cursor-grid absolute inset-0" />
          <div className="lg-cursor-glow" />
        </div>
      </div>
  </>
  );
};

export default AnimatedBackdrop;
