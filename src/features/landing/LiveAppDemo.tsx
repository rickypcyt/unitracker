import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Maximize2, RotateCcw } from 'lucide-react';

import { PAGE_PATHS } from '@/shared/context/NavigationContext';

// The frame renders the app as a large desktop screen and scales it down to fit, so the
// landing shows the full desktop layout instead of the compact one a narrow frame would get.
const SCREEN_W = 1440;
// The screen's height follows the visitor's viewport, so the whole demo fits on screen once
// centred, within these bounds (in app pixels, before scaling)
const MIN_SCREEN_H = 680;
const MAX_SCREEN_H = 880;
// Landing chrome around the demo when it is centred: sticky nav (shorter below `sm`), fake
// title bar, breathing room
const navHeight = () => (window.innerWidth >= 640 ? 64 : 56);
const TITLEBAR_H = 40;
const FIT_MARGIN = 24;
// Below this width a scaled desktop screen is unreadable: show the mobile layout instead, as a
// phone-sized screen scaled to fit
const DESKTOP_MIN_W = 768;
const PHONE_W = 390;
const MIN_PHONE_H = 560;
const MAX_PHONE_H = 760;
const MOBILE_H = 640;
const MOBILE_CTA_H = 72;
// The wheel scrolls the landing, not the demo, until the mouse has rested over the demo this long
// without scrolling: flicking down the page never gets caught by the frame.
const SCROLL_UNLOCK_MS = 1000;
// Until the visitor interacts, the demo tours the app on its own: one page every few seconds
const SLIDE_MS = 5000;
const TICK_MS = 100;
const SLIDES = [PAGE_PATHS.session, PAGE_PATHS.tasks, PAGE_PATHS.habits, PAGE_PATHS.notes, PAGE_PATHS.analytics];

const getScrollParent = (el: HTMLElement | null): HTMLElement | Window => {
  for (let node = el?.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) return node;
  }
  return window;
};

const viewportOf = (scroller: HTMLElement | Window) =>
  scroller instanceof Window
    ? { top: 0, height: scroller.innerHeight }
    : { top: scroller.getBoundingClientRect().top, height: scroller.clientHeight };

// WheelEvent deltas can be in lines or pages instead of pixels
const wheelPixels = (e: WheelEvent, pageHeight: number) =>
  e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * pageHeight : e.deltaY;

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The real app, signed out with sample data, running in a frame on the landing page.
 * `embed=1` tells the framed app to skip onboarding, prompts and analytics (see demo/embed.ts).
 */
const LiveAppDemo = () => {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? i18n.language;
  // Bumping the key remounts the frame: a fresh copy of the sample data, temporary tasks gone
  const [run, setRun] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [boxW, setBoxW] = useState(0);
  const [viewportH, setViewportH] = useState(900);
  const [path, setPath] = useState(SLIDES[0]!);
  const boxRef = useRef<HTMLDivElement>(null);
  const windowRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const desktop = boxW >= DESKTOP_MIN_W;
  const frameW = desktop ? SCREEN_W : PHONE_W;
  const scale = boxW ? boxW / frameW : 1;
  // Phones also have the landing's sticky "Get started" bar at the bottom
  const bottomBarH = desktop ? 0 : MOBILE_CTA_H;
  const fitH = (viewportH - navHeight() - bottomBarH - TITLEBAR_H - FIT_MARGIN * 2) / scale;
  const [minH, maxH] = desktop ? [MIN_SCREEN_H, MAX_SCREEN_H] : [MIN_PHONE_H, MAX_PHONE_H];
  const frameH = Math.round(Math.min(maxH, Math.max(minH, fitH)));

  // Touch screens: a finger dragging over the frame would scroll the frame and trap the page.
  // Until the visitor taps it, a transparent shield sits on top and lets the page scroll.
  const [touchActive, setTouchActive] = useState(false);
  const [coarse] = useState(() => window.matchMedia('(pointer: coarse)').matches);
  const shielded = coarse && !touchActive;

  // Layout effect: the size is known before the first paint, so the frame starts loading at once
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measureViewport = () => setViewportH(viewportOf(getScrollParent(box)).height);
    setBoxW(Math.round(box.getBoundingClientRect().width));
    measureViewport();
    const ro = new ResizeObserver(([entry]) => setBoxW(Math.round(entry!.contentRect.width)));
    ro.observe(box);
    window.addEventListener('resize', measureViewport);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measureViewport);
    };
  }, []);

  // Mirror the framed page in the fake address bar (the frame is same-origin, so it can be read)
  const syncPath = useCallback(() => {
    const win = frameRef.current?.contentWindow;
    if (win) setPath(win.location.pathname);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    syncPath();
    const id = window.setInterval(syncPath, 500);
    return () => window.clearInterval(id);
  }, [loaded, syncPath, run]);

  // ---- Centre on click: the whole demo fits the viewport, so bring all of it into view ----
  const centerDemo = useCallback(() => {
    const win = windowRef.current;
    if (!win) return;
    const scroller = getScrollParent(win);
    const view = viewportOf(scroller);
    const nav = navHeight();
    const bottom = window.innerWidth < DESKTOP_MIN_W ? MOBILE_CTA_H : 0;
    const target = view.top + nav + (view.height - nav - bottom) / 2;
    const rect = win.getBoundingClientRect();
    const delta = rect.top + rect.height / 2 - target;
    if (Math.abs(delta) < 4) return;
    scroller.scrollBy({ top: delta, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, []);

  // ---- Autoplay tour: Study → Tasks → Habits → Notes → Analytics → …, until the visitor interacts ----
  const [autoplay, setAutoplay] = useState(true);
  const [slide, setSlide] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [hovering, setHovering] = useState(false);
  const [visible, setVisible] = useState(false);
  const autoplayRef = useRef(true);

  const stopAutoplay = useCallback(() => {
    autoplayRef.current = false;
    setAutoplay(false);
  }, []);

  useEffect(() => {
    const el = windowRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setVisible(!!entry?.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Time only runs while the demo is on screen and nobody is looking closely (hovering)
  // Adds real elapsed time on each tick: browsers delay timers (busy page, background tab)
  useEffect(() => {
    if (!autoplay || !loaded || !visible || hovering) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      // Capped so a long-throttled tab doesn't skip straight past a page
      const step = Math.min(now - last, SLIDE_MS / 2);
      last = now;
      setElapsed((ms) => ms + step);
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [autoplay, loaded, visible, hovering]);

  useEffect(() => {
    if (elapsed < SLIDE_MS || !autoplayRef.current) return;
    const win = frameRef.current?.contentWindow;
    const next = (slide + 1) % SLIDES.length;
    setElapsed(0);
    setSlide(next);
    if (!win) return;
    // The app derives its page from the URL, so a history entry plus popstate switches it
    win.history.pushState({}, '', SLIDES[next]);
    win.dispatchEvent(new PopStateEvent('popstate'));
    win.scrollTo(0, 0);
    setPath(SLIDES[next]!);
  }, [elapsed, slide]);

  // ---- Scroll lock: while locked, wheel events inside the frame are handed to the landing ----
  const [scrollUnlocked, setScrollUnlocked] = useState(false);
  const unlockedRef = useRef(false);
  const hoveringRef = useRef(false);
  const unlockTimer = useRef<number | undefined>(undefined);

  const setUnlocked = useCallback((value: boolean) => {
    unlockedRef.current = value;
    setScrollUnlocked(value);
  }, []);

  // (Re)start the countdown to unlocking: every wheel tick while locked means "still scrolling the page"
  const armUnlock = useCallback(() => {
    window.clearTimeout(unlockTimer.current);
    if (!hoveringRef.current || unlockedRef.current) return;
    unlockTimer.current = window.setTimeout(() => setUnlocked(true), SCROLL_UNLOCK_MS);
  }, [setUnlocked]);

  // Mouse over the demo: pointer events land in the frame's own document, so hover is tracked
  // from inside it. Touch has no hover: touch scrolling is left to the browser.
  const startHover = useCallback(() => {
    if (hoveringRef.current) return;
    hoveringRef.current = true;
    setHovering(true);
    armUnlock();
  }, [armUnlock]);
  const endHover = useCallback(() => {
    if (!hoveringRef.current) return;
    hoveringRef.current = false;
    setHovering(false);
    window.clearTimeout(unlockTimer.current);
    setUnlocked(false);
  }, [setUnlocked]);

  // Leaving: the frame's own leave events are unreliable when the cursor exits it, but any pointer
  // move the landing's document receives means the cursor is no longer inside the frame.
  useEffect(() => {
    document.addEventListener('pointermove', endHover);
    return () => {
      document.removeEventListener('pointermove', endHover);
      window.clearTimeout(unlockTimer.current);
    };
  }, [endHover]);

  // Hooked into each document the frame loads (Reset loads a new one)
  const attachFrameListeners = useCallback(() => {
    const win = frameRef.current?.contentWindow;
    if (!win) return;
    const doc = win.document;
    doc.addEventListener('pointermove', (e: PointerEvent) => {
      if (e.pointerType === 'mouse') startHover();
    });
    doc.addEventListener('pointerout', (e: PointerEvent) => {
      if (!e.relatedTarget) endHover();
    });
    // Any real interaction ends the tour and brings the whole demo into view
    const interact = () => {
      stopAutoplay();
      centerDemo();
    };
    doc.addEventListener('pointerdown', interact, true);
    doc.addEventListener('keydown', stopAutoplay, true);
    win.addEventListener(
      'wheel',
      (e: WheelEvent) => {
        if (unlockedRef.current) {
          stopAutoplay();
          return;
        }
        if (e.ctrlKey) return;
        e.preventDefault();
        hoveringRef.current = true;
        const scroller = getScrollParent(boxRef.current);
        const pageH = scroller instanceof Window ? scroller.innerHeight : scroller.clientHeight;
        scroller.scrollBy({ top: wheelPixels(e, pageH), behavior: 'instant' as ScrollBehavior });
        // Still scrolling the page: restart the countdown
        armUnlock();
      },
      { passive: false, capture: true }
    );
  }, [armUnlock, startHover, endHover, stopAutoplay, centerDemo]);

  const reset = () => {
    setLoaded(false);
    autoplayRef.current = true;
    setAutoplay(true);
    setSlide(0);
    setElapsed(0);
    setPath(SLIDES[0]!);
    setTouchActive(false);
    setRun((n) => n + 1);
  };

  const activateTouch = () => {
    setTouchActive(true);
    stopAutoplay();
    centerDemo();
  };

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-4 px-1 text-[13px] sm:text-sm">
        <div className="flex min-w-0 items-center gap-2 text-white/80">
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-(--accent-primary) opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-(--accent-primary)" />
          </span>
          <span className="truncate font-medium">{t('landing.liveDemo.badge')}</span>
          <span className="hidden truncate text-white/40 sm:inline">· {t('landing.liveDemo.sample')}</span>
        </div>
        <div className="flex shrink-0 items-center gap-4 sm:gap-6">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-1.5 text-white/60 transition-colors hover:text-white"
          >
            <RotateCcw className="h-4 w-4" /> {t('landing.liveDemo.reset')}
          </button>
          <Link
            to={path}
            className="inline-flex items-center gap-1.5 text-white/60 transition-colors hover:text-white"
          >
            <Maximize2 className="h-4 w-4" /> {t('landing.liveDemo.explore')}
          </Link>
        </div>
      </div>

      <div className="relative">
        <div
          aria-hidden="true"
          className="absolute -inset-x-10 -inset-y-8 -z-10 opacity-25 blur-3xl"
          style={{ background: 'radial-gradient(ellipse at 50% 40%, var(--accent-primary) 0%, transparent 65%)' }}
        />
        {/* The border lights up once the demo scrolls on its own */}
        <div
          ref={windowRef}
          onPointerDown={centerDemo}
          className={`overflow-hidden rounded-xl border bg-[#0a0a0c] shadow-[0_30px_120px_-20px_rgba(0,0,0,0.9)] transition-colors duration-300 ${scrollUnlocked ? 'border-(--accent-primary)/50' : 'border-white/10'}`}
        >
          <div className="relative flex h-10 items-center gap-2 border-b border-white/8 bg-white/2 px-4">
            <div className="flex gap-1.5">
              <span className="h-3 w-3 rounded-full bg-white/15" />
              <span className="h-3 w-3 rounded-full bg-white/15" />
              <span className="h-3 w-3 rounded-full bg-white/15" />
            </div>
            <span className="mx-auto pr-12 text-[12px] text-white/35">unitracker.me{path}</span>
            {/* Tour progress: fills up until the next page, gone once the visitor takes over */}
            {autoplay && loaded && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-0 h-px bg-(--accent-primary)/70 transition-[width] duration-100 ease-linear"
                style={{ width: `${Math.min(1, elapsed / SLIDE_MS) * 100}%` }}
              />
            )}
          </div>
          <div
            ref={boxRef}
            className="relative overflow-hidden"
            style={{ height: boxW ? frameH * scale : MOBILE_H }}
          >
            {!loaded && (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/15 border-t-(--accent-primary)" />
              </div>
            )}
            {boxW > 0 && (
              <iframe
                key={run}
                ref={frameRef}
                src={`${SLIDES[0]}?embed=1&lang=${encodeURIComponent(lang)}`}
                title={t('landing.liveDemo.badge')}
                onLoad={() => {
                  attachFrameListeners();
                  setLoaded(true);
                }}
                className={`absolute left-0 top-0 origin-top-left border-0 transition-opacity duration-500 ${loaded ? 'opacity-100' : 'opacity-0'}`}
                style={{ width: frameW, height: frameH, transform: scale === 1 ? undefined : `scale(${scale})` }}
              />
            )}
            {shielded && loaded && (
              <button
                type="button"
                onClick={activateTouch}
                className="absolute inset-0 flex items-end justify-center bg-transparent pb-20"
              >
                <span className="rounded-full border border-white/15 bg-black/70 px-4 py-2 text-[13px] font-medium text-white shadow-lg backdrop-blur">
                  {t('landing.liveDemo.tap')}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
      <p className="mt-5 text-center text-[13px] text-white/40">{t('landing.liveDemo.subtitle')}</p>
    </div>
  );
};

export default LiveAppDemo;
