import { FC, RefObject, useEffect, useRef } from 'react';

// Animated dark/blue backdrop shared by the login page and the landing page:
// drifting colour orbs, a grid that only shows near the edges and light streaks.
const CSS = `
        @keyframes lg-drift-a { 0%,100% { transform: translate3d(-10%, -6%, 0) scale(1); } 33% { transform: translate3d(45%, 18%, 0) scale(1.25); } 66% { transform: translate3d(20%, 55%, 0) scale(0.9); } }
        @keyframes lg-drift-b { 0%,100% { transform: translate3d(10%, 8%, 0) scale(1.1); } 33% { transform: translate3d(-50%, -25%, 0) scale(0.9); } 66% { transform: translate3d(-20%, -60%, 0) scale(1.2); } }
        @keyframes lg-drift-c { 0%,100% { transform: translate3d(0, 0, 0) scale(1); } 50% { transform: translate3d(-35%, 30%, 0) scale(1.3); } }
        /* Small shift toward cyan only: a larger or positive rotation turns the blue purple */
        @keyframes lg-hue { 0%,100% { filter: hue-rotate(0deg); } 50% { filter: hue-rotate(-12deg); } }
        @keyframes lg-grid { from { background-position: 0 0, 0 0; } to { background-position: 64px 64px, 64px 64px; } }
        @keyframes lg-streak-v { 0% { transform: translateY(-120%); opacity: 0; } 15% { opacity: 1; } 85% { opacity: 1; } 100% { transform: translateY(1200%); opacity: 0; } }
        @keyframes lg-streak-h { 0% { transform: translateX(-120%); opacity: 0; } 15% { opacity: 1; } 85% { opacity: 1; } 100% { transform: translateX(1200%); opacity: 0; } }
        @keyframes lg-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
        .lg-orb-a { animation: lg-drift-a 14s ease-in-out infinite; }
        .lg-orb-b { animation: lg-drift-b 17s ease-in-out infinite; }
        .lg-orb-c { animation: lg-drift-c 11s ease-in-out infinite; }
        .lg-colors { animation: lg-hue 12s ease-in-out infinite; }
        .lg-grid {
          background-image:
            linear-gradient(to right, rgba(255,255,255,0.05) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255,255,255,0.05) 1px, transparent 1px);
          background-size: 64px 64px;
          animation: lg-grid 8s linear infinite;
          -webkit-mask-image: radial-gradient(ellipse 45% 50% at 50% 50%, transparent 55%, #000 100%);
          mask-image: radial-gradient(ellipse 45% 50% at 50% 50%, transparent 55%, #000 100%);
        }
        .lg-streaks {
          -webkit-mask-image: radial-gradient(ellipse 45% 50% at 50% 50%, transparent 55%, #000 100%);
          mask-image: radial-gradient(ellipse 45% 50% at 50% 50%, transparent 55%, #000 100%);
        }
        .lg-streak-v { position: absolute; top: 0; width: 1px; height: 80px;
          background: linear-gradient(to bottom, transparent, var(--accent-primary), transparent);
          animation: lg-streak-v 6s linear infinite; }
        .lg-streak-h { position: absolute; left: 0; height: 1px; width: 80px;
          background: linear-gradient(to right, transparent, var(--accent-primary), transparent);
          animation: lg-streak-h 8s linear infinite; }
        /* Scroll parallax: --lg-scroll (0 → 1) is set from the scroll container */
        .lg-par { transition: transform 0.25s ease-out; will-change: transform; }
        .lg-par-a { transform: translate3d(calc(var(--lg-scroll, 0) * 18vw), calc(var(--lg-scroll, 0) * 55vh), 0); }
        .lg-par-b { transform: translate3d(calc(var(--lg-scroll, 0) * -14vw), calc(var(--lg-scroll, 0) * -60vh), 0); }
        .lg-par-c { transform: translate3d(calc(var(--lg-scroll, 0) * -30vw), calc(var(--lg-scroll, 0) * 35vh), 0)
          scale(calc(1 + var(--lg-scroll, 0) * 0.4)); }
        /* Cursor light: --lg-mx/--lg-my are eased toward the pointer in JS */
        .lg-cursor { opacity: 0; transition: opacity 0.6s ease; }
        .lg-cursor.is-on { opacity: 1; }
        .lg-cursor-glow { position: absolute; left: 0; top: 0; width: 640px; height: 640px; border-radius: 50%;
          transform: translate3d(calc(var(--lg-mx, -9999px) - 320px), calc(var(--lg-my, -9999px) - 320px), 0);
          background: radial-gradient(circle, color-mix(in srgb, var(--accent-primary) 30%, transparent) 0%,
            color-mix(in srgb, var(--accent-primary) 10%, transparent) 35%, transparent 70%);
          will-change: transform; }
        /* Grid lines light up around the pointer */
        .lg-cursor-grid {
          background-image:
            linear-gradient(to right, color-mix(in srgb, var(--accent-primary) 45%, transparent) 1px, transparent 1px),
            linear-gradient(to bottom, color-mix(in srgb, var(--accent-primary) 45%, transparent) 1px, transparent 1px);
          background-size: 64px 64px;
          animation: lg-grid 8s linear infinite;
          -webkit-mask-image: radial-gradient(220px circle at var(--lg-mx, -9999px) var(--lg-my, -9999px), #000 0%, transparent 100%);
          mask-image: radial-gradient(220px circle at var(--lg-mx, -9999px) var(--lg-my, -9999px), #000 0%, transparent 100%);
        }
        @media (prefers-reduced-motion: reduce) {
          .lg-cursor { display: none; }
          .lg-par { transform: none !important; }
          .lg-orb-a, .lg-orb-b, .lg-orb-c, .lg-colors, .lg-grid, .lg-streak-v, .lg-streak-h { animation: none !important; }
        }
`;

type Props = {
  fixed?: boolean;
  /** Element that scrolls the page; when given, the orbs drift with scroll progress. */
  scrollRef?: RefObject<HTMLElement | null>;
};

const AnimatedBackdrop: FC<Props> = ({ fixed = false, scrollRef }) => {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef?.current;
    const root = rootRef.current;
    if (!el || !root) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = el.scrollHeight - el.clientHeight;
      root.style.setProperty('--lg-scroll', max > 0 ? (el.scrollTop / max).toFixed(4) : '0');
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [scrollRef]);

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
        <div className="lg-colors absolute inset-0">
          <div className="lg-par lg-par-a absolute inset-0">
            <div
              className="lg-orb-a absolute left-[-10%] top-[-15%] h-[620px] w-[620px] rounded-full opacity-40 blur-3xl"
              style={{ background: 'radial-gradient(circle, var(--accent-primary) 0%, transparent 65%)' }}
            />
          </div>
          <div className="lg-par lg-par-b absolute inset-0">
            <div
              className="lg-orb-b absolute bottom-[-20%] right-[-10%] h-[700px] w-[700px] rounded-full opacity-35 blur-3xl"
              style={{ background: 'radial-gradient(circle, var(--accent-deep, #187bcd) 0%, transparent 65%)' }}
            />
          </div>
          <div className="lg-par lg-par-c absolute inset-0">
            <div
              className="lg-orb-c absolute right-[15%] top-[5%] h-[460px] w-[460px] rounded-full opacity-30 blur-3xl"
              style={{ background: 'radial-gradient(circle, #38bdf8 0%, transparent 65%)' }}
            />
          </div>
        </div>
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
