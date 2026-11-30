import AnimatedBackdrop from '@/components/layout/AnimatedBackdrop';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SEO_PAGES } from './seoPages';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  BookOpen,
  Clock,
  Users,
  Bug,
  Github,
  Cloud,
  EyeOff,
  Code2,
  BarChart3,
  CalendarDays,
  ListTodo,
  NotebookPen,
  Timer,
  TrendingUp,
  WifiOff,
} from 'lucide-react';
import LanguageToggle from '@/components/ui/LanguageToggle';
import TimerCards from '@/pages/session/components/TimerCards';
import { useLandingStats } from '@/hooks/useLandingStats';

const features = [
  { key: 'pomodoro', icon: Timer, span: 'md:col-span-2' },
  { key: 'tasks', icon: ListTodo, span: '' },
  { key: 'calendar', icon: CalendarDays, span: '' },
  { key: 'analytics', icon: BarChart3, span: 'md:col-span-2' },
  { key: 'notes', icon: NotebookPen, span: 'md:col-span-2' },
  { key: 'offline', icon: WifiOff, span: '' },
] as const;

// Counts up from 0 on mount (ease-out, ~1.4s). Shows the final value straight away for reduced motion.
const CountUp = ({ value, format }: { value: number; format: (n: number) => string }) => {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(value);
      return;
    }
    const duration = 1400;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      setShown(Math.round(value * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{format(shown)}</>;
};

// Feeds the features-grid spotlight: grid-relative coords for the border glow,
// card-relative coords for each card's fill (so the light flows across card edges).
const trackSpotlight = (e: React.PointerEvent<HTMLDivElement>) => {
  if (e.pointerType !== 'mouse') return;
  const grid = e.currentTarget;
  const g = grid.getBoundingClientRect();
  grid.style.setProperty('--mx', `${e.clientX - g.left}px`);
  grid.style.setProperty('--my', `${e.clientY - g.top}px`);
  grid.querySelectorAll<HTMLElement>('.um-spot-card').forEach((card) => {
    const r = card.getBoundingClientRect();
    card.style.setProperty('--cx', `${e.clientX - r.left}px`);
    card.style.setProperty('--cy', `${e.clientY - r.top}px`);
  });
};

const stepIcons = [ListTodo, Timer, TrendingUp] as const;
const trustIcons = [Cloud, EyeOff, WifiOff, Code2] as const;

// Neon-style section heading: mono eyebrow + big left-aligned title
const SectionHeading = ({ children, sub, eyebrow, center = false }: { children: ReactNode; sub?: ReactNode; eyebrow?: ReactNode; center?: boolean }) => (
  <div className={center ? 'text-center mx-auto max-w-2xl' : 'max-w-2xl'}>
    {eyebrow && (
      <span className="block mb-4 font-mono text-[11px] uppercase tracking-[0.18em] text-(--accent-primary)">{eyebrow}</span>
    )}
    <h2 className="text-3xl sm:text-5xl font-heading font-semibold tracking-[-0.035em] leading-[1.05] text-white">{children}</h2>
    {sub && <p className="mt-5 text-base sm:text-lg text-white/50 leading-relaxed">{sub}</p>}
  </div>
);

// Primary CTA: accent outline, no fill
const primaryBtn =
  'inline-flex items-center gap-2 px-6 py-3 rounded-full border border-(--accent-primary) text-(--accent-primary) font-semibold text-[15px] hover:bg-(--accent-primary)/10 hover:-translate-y-0.5 transition-all';

const DISCORD_URL = 'https://discord.gg/8sRswbPQQm';

const DiscordIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
    <path fill="currentColor" d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
  </svg>
);

// Big framed app window — the real timers living inside it
const AppWindow = ({ children }: { children: ReactNode }) => (
  <div className="relative">
    <div
      aria-hidden="true"
      className="absolute -inset-x-10 -inset-y-8 -z-10 opacity-25 blur-3xl"
      style={{ background: 'radial-gradient(ellipse at 50% 60%, var(--accent-primary) 0%, transparent 65%)' }}
    />
    <div className="rounded-xl border border-white/10 bg-[#0a0a0c]/90 backdrop-blur-xl shadow-[0_30px_120px_-20px_rgba(0,0,0,0.9)] overflow-hidden">
      <div className="flex items-center gap-2 px-4 h-10 border-b border-white/8 bg-white/2">
        <div className="flex gap-1.5">
          <span className="w-3 h-3 rounded-full bg-white/15" />
          <span className="w-3 h-3 rounded-full bg-white/15" />
          <span className="w-3 h-3 rounded-full bg-white/15" />
        </div>
        <span className="mx-auto text-[12px] text-white/35 pr-12">unitracker.me/session</span>
      </div>
      {children}
    </div>
  </div>
);

// Resets onboarding flags so entering the app replays welcome → color → login
export const startOnboarding = () => {
  try {
    // The accent-colour flag is intentionally kept: it is asked once per device, not per visit
    ['hasSeenWelcomeModal', 'hasSeenThemeSelectionModal']
      .forEach((k) => localStorage.removeItem(k));
  } catch {}
};

const LandingPage = () => {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? i18n.language;
  const stats = useLandingStats();
  const nf = new Intl.NumberFormat(lang);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.lang = lang;
    return () => {
      document.documentElement.lang = 'en';
    };
  }, [lang]);

  const faqItems = t('landing.faq.items', { returnObjects: true }) as unknown as { q: string; a: string }[];

  const metaTitle =
    lang === 'es'
      ? 'UniTracker - Temporizador Pomodoro y Gestor de Tareas | Open Source'
      : lang === 'hi'
        ? 'UniTracker - Pomodoro Timer और Task Manager | Open Source'
        : 'UniTracker - Pomodoro Timer & Task Manager | Open Source';
  const metaDescription =
    lang === 'es'
      ? 'Temporizador Pomodoro, gestor de tareas, calendario y analíticas de estudio en una app open source. Funciona offline, sincroniza al volver. Sin anuncios.'
      : lang === 'hi'
        ? 'एक open source app में Pomodoro timer, task manager, calendar और study analytics। Offline चलता है, reconnect पर sync होता है। No ads।'
        : 'Pomodoro timer, task manager, calendar, and study analytics in one open source app. Works offline, syncs when you\'re back. No ads.';

  // Dedicated URL per language so each version can be indexed separately
  const canonicalPath = lang === 'es' ? '/es' : lang === 'hi' ? '/hi' : '/';
  const canonicalUrl = `https://unitracker.me${canonicalPath}`;
  const ogLocale = lang === 'es' ? 'es_ES' : lang === 'hi' ? 'hi_IN' : 'en_US';

  return (
    <>
      <Helmet>
        <html lang={lang} />
        <title>{metaTitle}</title>
        <meta
          name="description"
          content={metaDescription}
        />
        <meta
          name="keywords"
          content="pomodoro timer, task manager, study timer, time tracker, productivity app, open source pomodoro, offline task app"
        />
        <meta name="robots" content="index, follow" />
        <link rel="canonical" href={canonicalUrl} />
        <link rel="alternate" hrefLang="en" href="https://unitracker.me/" />
        <link rel="alternate" hrefLang="es" href="https://unitracker.me/es" />
        <link rel="alternate" hrefLang="hi" href="https://unitracker.me/hi" />
        <link rel="alternate" hrefLang="x-default" href="https://unitracker.me/" />

        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:title" content={metaTitle} />
        <meta property="og:description" content={metaDescription} />
        <meta property="og:image" content="https://unitracker.me/assets/og-image.png?v=4" />
        <meta property="og:site_name" content="UniTracker" />
        <meta property="og:locale" content={ogLocale} />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:url" content={canonicalUrl} />
        <meta name="twitter:title" content={metaTitle} />
        <meta name="twitter:description" content={metaDescription} />
        <meta name="twitter:image" content="https://unitracker.me/assets/og-image.png?v=4" />
        <meta name="twitter:site" content="@UniTrackerApp" />

        {/* Structured data — rich result eligibility */}
        <script type="application/ld+json">{JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'SoftwareApplication',
          name: 'UniTracker',
          url: 'https://unitracker.me/',
          applicationCategory: 'ProductivityApplication',
          operatingSystem: 'Web',
          description:
            'Pomodoro timer, task manager, calendar, and study analytics in one open source app. Works offline, syncs when you reconnect.',
          featureList:
            'Pomodoro timer, study timer, task management, calendar, time analytics, notes, habits, offline-first, cloud sync',
        })}</script>
        <script type="application/ld+json">{JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: faqItems.map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: { '@type': 'Answer', text: item.a },
          })),
        })}</script>
      </Helmet>

      <style>{`
        @keyframes um-rise {
          from { opacity: 0; transform: translateY(14px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-um-rise { animation: um-rise 0.6s cubic-bezier(0.16, 1, 0.3, 1) both; }
        .um-grid {
          background-image:
            linear-gradient(to right, rgba(255,255,255,0.045) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255,255,255,0.045) 1px, transparent 1px);
          background-size: 64px 64px;
          -webkit-mask-image: radial-gradient(ellipse 70% 60% at 50% 0%, #000 30%, transparent 100%);
          mask-image: radial-gradient(ellipse 70% 60% at 50% 0%, #000 30%, transparent 100%);
        }
        /* Borders glow near the pointer: the grid's 1px gaps show this background */
        .um-spot-grid {
          background:
            radial-gradient(260px circle at var(--mx, -999px) var(--my, -999px),
              color-mix(in srgb, var(--accent-primary) 55%, transparent), transparent 70%),
            rgba(255,255,255,0.1);
        }
        .um-spot-fill {
          background: radial-gradient(420px circle at var(--cx, -999px) var(--cy, -999px),
            color-mix(in srgb, var(--accent-primary) 7%, transparent), transparent 65%);
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-um-rise { animation: none !important; }
        }
      `}</style>

      <div
        ref={scrollRef}
        className="dark h-screen overflow-y-auto overflow-x-hidden scroll-smooth bg-black text-[#e4e4e7] antialiased"
        // Landing always uses the brand blue, not the visitor's saved accent colour
        style={{ colorScheme: 'dark', '--accent-primary': '#1e90ff', '--accent-deep': '#187bcd' } as CSSProperties}
      >
      <div className="relative isolate pb-16 sm:pb-0">
        <AnimatedBackdrop fixed scrollRef={scrollRef} />

        {/* Nav */}
        <nav className="sticky top-0 z-50 backdrop-blur-xl bg-black/60 border-b border-white/6">
          <div className="max-w-352 mx-auto px-4 sm:px-6 lg:px-10 h-16 sm:h-20 flex items-center justify-between">
            <div className="flex items-center gap-10">
              <Link to="/" className="font-heading text-xl sm:text-2xl font-bold tracking-tight">
                <span className="text-white">Uni</span><span className="text-(--accent-primary)">Tracker</span>
              </Link>
              <div className="hidden md:flex items-center gap-8 text-[15px] text-white/60">
                <a href="#features" className="hover:text-white transition-colors">{t('landing.nav.features')}</a>
                <a href="#demo" className="hover:text-white transition-colors">{t('landing.nav.demo')}</a>
                <a href="#faq" className="hover:text-white transition-colors">{t('landing.nav.faq')}</a>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <LanguageToggle langs={['en', 'es']} />
              <a
                href="https://github.com/rickypcyt/unitracker"
                target="_blank"
                rel="noopener"
                className="hidden sm:flex px-3 py-2 rounded-md text-[15px] font-medium text-white/60 hover:text-white transition-colors items-center gap-2"
              >
                <Github className="w-4 h-4" /> {t('landing.nav.github')}
              </a>
              <a
                href={DISCORD_URL}
                target="_blank"
                rel="noopener"
                aria-label="Discord"
                className="flex px-2 sm:px-3 py-2 rounded-md text-[15px] font-medium text-white/60 hover:text-[#8b93ff] transition-colors items-center gap-2"
              >
                <DiscordIcon /> <span className="hidden lg:inline">Discord</span>
              </a>
              <Link
                to="/app"
                onClick={startOnboarding}
                className="text-[15px] font-semibold px-5 py-2 rounded-full border border-(--accent-primary) text-(--accent-primary) hover:bg-(--accent-primary)/10 transition-colors"
              >
                {t('landing.nav.getStarted')}
              </Link>
            </div>
          </div>
        </nav>

        {/* Hero — centered headline, two CTAs, then the app window */}
        <section className="relative">
          <div className="max-w-352 mx-auto px-4 sm:px-6 lg:px-10 pt-20 sm:pt-28">
            <div className="animate-um-rise grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-16">
              <div className="flex flex-col items-start">
                <h1 className="text-white text-4xl sm:text-5xl lg:text-6xl font-heading font-semibold mb-5 tracking-[-0.045em] leading-[0.98]">
                  {t('landing.hero.title1')}<br />
                  <span className="text-(--accent-primary)">{t('landing.hero.title2')}</span>
                </h1>
                <p className="text-base sm:text-xl text-white/55 max-w-xl mb-9 leading-relaxed">
                  {t('landing.hero.subtitle')}
                </p>
                <Link to="/app" onClick={startOnboarding} className={primaryBtn}>
                  {t('landing.hero.cta')}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>

              {stats ? (
                <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/2 p-2">
                  {/* Soft brand glow behind the headline number */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-24 -left-16 h-64 w-64 rounded-full bg-(--accent-primary)/25 blur-3xl"
                  />
                  <div className="relative rounded-xl border border-white/8 bg-black/60 p-6 sm:p-7">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-white/50">
                        <span className="relative flex h-2 w-2">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/70 motion-reduce:hidden" />
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                        </span>
                        {t('landing.stats.eyebrow')}
                      </span>
                      <Clock className="h-5 w-5 text-(--accent-primary)" strokeWidth={1.75} />
                    </div>
                    <div className="mt-8 font-heading text-5xl sm:text-6xl font-semibold tabular-nums tracking-[-0.05em] text-white">
                      <CountUp value={Math.round(stats.hours)} format={nf.format} />
                      <span className="ml-1 text-2xl sm:text-3xl text-(--accent-primary)">h</span>
                    </div>
                    <div className="mt-2 text-[15px] font-medium text-white/60">{t('landing.stats.hours')}</div>
                  </div>
                  <div className="relative mt-2 grid grid-cols-2 gap-2">
                    {[
                      { icon: Users, label: t('landing.stats.users'), value: stats.users },
                      { icon: Timer, label: t('landing.stats.sessions'), value: stats.sessions },
                    ].map(({ icon: Icon, label, value }) => (
                      <div
                        key={label}
                        className="rounded-xl border border-white/8 bg-black/60 p-5 transition-colors hover:border-(--accent-primary)/40"
                      >
                        <Icon className="h-4.5 w-4.5 text-(--accent-primary)" strokeWidth={1.75} />
                        <div className="mt-5 font-heading text-3xl sm:text-4xl font-semibold tabular-nums tracking-[-0.04em] text-white">
                          <CountUp value={value} format={nf.format} />
                        </div>
                        <div className="mt-1 text-sm font-medium leading-snug text-white/55">{label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
              <ul className="grid grid-cols-2 gap-3">
                {(t('landing.hero.trust', { returnObjects: true }) as unknown as string[]).map((item, i) => {
                  const Icon = trustIcons[i] ?? Cloud;
                  return (
                    <li
                      key={item}
                      className="group flex min-h-34 flex-col justify-between rounded-xl border border-white/10 bg-white/2 p-5 transition-colors hover:border-(--accent-primary)/50 hover:bg-white/4"
                    >
                      <Icon className="h-6 w-6 text-(--accent-primary)" strokeWidth={1.75} />
                      <span className="mt-6 text-lg font-semibold leading-tight tracking-tight text-white">{item}</span>
                    </li>
                  );
                })}
              </ul>
              )}
            </div>

            {/* The real app, live */}
            <div id="demo" className="animate-um-rise mt-14 sm:mt-20 scroll-mt-20" style={{ animationDelay: '0.12s' }}>
              <AppWindow>
                <div className="p-3 sm:p-5">
                  <TimerCards fresh />
                </div>
              </AppWindow>
              <p className="mt-5 text-center text-[13px] text-white/40">{t('landing.timers.subtitle')}</p>
            </div>
          </div>
        </section>

        {/* Three-up value row */}
        <section className="mt-24 sm:mt-32">
          <div className="max-w-352 mx-auto px-4 sm:px-6 lg:px-10">
            <ol className="grid md:grid-cols-3 border border-white/10 rounded-xl overflow-hidden divide-y md:divide-y-0 md:divide-x divide-white/10">
              {(t('landing.how.steps', { returnObjects: true }) as unknown as { title: string; desc: string }[]).map((s, i) => {
                const Icon = stepIcons[i] ?? Timer;
                return (
                  <li key={s.title} className="group p-7 bg-white/1.5 hover:bg-white/[0.035] transition-colors">
                    <div className="flex items-center justify-between mb-10">
                      <Icon className="w-5 h-5 text-(--accent-primary)" />
                      <span className="font-mono text-xs text-white/30">0{i + 1}</span>
                    </div>
                    <h3 className="text-xl font-semibold text-white mb-2 tracking-tight">{s.title}</h3>
                    <p className="text-[15px] text-white/45 leading-relaxed">{s.desc}</p>
                  </li>
                );
              })}
            </ol>
            <div className="mt-12 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <p className="text-2xl sm:text-3xl font-heading font-semibold tracking-tight text-white">{t('landing.free.line')}</p>
              <Link to="/app" onClick={startOnboarding} className="inline-flex items-center gap-1.5 font-mono text-[13px] uppercase tracking-wider text-(--accent-primary) hover:opacity-80 transition-opacity">
                {t('landing.footer.getStarted')} <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* Features — one unified list with big headers */}
        <section id="features" className="mt-24 sm:mt-32 scroll-mt-20">
          <div className="max-w-352 mx-auto px-4 sm:px-6 lg:px-10">
            <SectionHeading eyebrow={t('landing.nav.features')}>{t('landing.features.title')}</SectionHeading>
            {/* Bento grid with shared 1px borders */}
            {/* A soft spotlight follows the pointer across the whole grid: it lights the shared 1px
                borders near the cursor (container background) and faintly fills the card underneath. */}
            <div
              onPointerMove={trackSpotlight}
              className="um-spot-grid group/grid relative mt-10 sm:mt-14 grid md:grid-cols-3 gap-px rounded-xl overflow-hidden border border-white/10 bg-white/10"
            >
              {features.map((f) => {
                const Icon = f.icon;
                return (
                  <div
                    key={f.key}
                    className={`um-spot-card group relative bg-black p-7 sm:p-8 min-h-[220px] flex flex-col justify-between ${f.span}`}
                  >
                    <div
                      aria-hidden="true"
                      className="um-spot-fill pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover/grid:opacity-100"
                    />
                    <span className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-white/8 bg-white/2 transition-[transform,border-color,box-shadow] duration-500 ease-out group-hover:-translate-y-0.5 group-hover:border-(--accent-primary)/35 group-hover:shadow-[0_8px_24px_-8px_var(--accent-primary)]">
                      <Icon className="w-5 h-5 text-(--accent-primary)" strokeWidth={1.75} />
                    </span>
                    <div className="relative mt-10">
                      <h3 className="text-2xl sm:text-3xl font-heading font-semibold tracking-[-0.03em] text-white mb-2">
                        {t(`landing.features.${f.key}.label`)}
                      </h3>
                      <p className="text-[15px] text-white/45 leading-relaxed max-w-md transition-colors duration-500 group-hover:text-white/65">
                        {t(`landing.features.${f.key}.desc`)}
                      </p>
                      <span
                        aria-hidden="true"
                        className="mt-5 block h-px w-0 bg-linear-to-r from-(--accent-primary) to-transparent transition-[width] duration-700 ease-out group-hover:w-24"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Community — Discord invite */}
        <section id="community" className="mt-24 sm:mt-32 scroll-mt-20">
          <div className="max-w-352 mx-auto px-4 sm:px-6 lg:px-10">
            <div className="relative overflow-hidden rounded-2xl border border-[#5865F2]/40 bg-[#5865F2]/10 p-7 sm:p-10 lg:p-12">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-32 -right-24 h-80 w-80 rounded-full bg-[#5865F2]/30 blur-3xl"
              />
              <div className="relative grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-center">
                <div>
                  <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#5865F2] text-white">
                    <DiscordIcon className="w-6 h-6" />
                  </span>
                  <h2 className="text-3xl sm:text-5xl font-heading font-semibold tracking-[-0.035em] leading-[1.05] text-white">
                    {t('landing.community.title')}
                  </h2>
                  <p className="mt-5 max-w-xl text-base sm:text-lg text-white/60 leading-relaxed">
                    {t('landing.community.subtitle')}
                  </p>
                  <a
                    href={DISCORD_URL}
                    target="_blank"
                    rel="noopener"
                    className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#5865F2] px-6 py-3 text-[15px] font-semibold text-white hover:bg-[#4752c4] hover:-translate-y-0.5 transition-all"
                  >
                    <DiscordIcon /> {t('landing.community.button')}
                    <ArrowRight className="w-4 h-4" />
                  </a>
                </div>
                <ul className="grid gap-3">
                  {(t('landing.community.perks', { returnObjects: true }) as unknown as string[]).map((perk) => (
                    <li
                      key={perk}
                      className="flex items-start gap-3 rounded-xl border border-white/10 bg-black/40 p-4 text-[15px] text-white/80"
                    >
                      <ChevronRight className="mt-0.5 w-4 h-4 shrink-0 text-[#8b93ff]" />
                      {perk}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mt-28 sm:mt-40 scroll-mt-20">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-10">
            <SectionHeading center>{t('landing.faq.title')}</SectionHeading>
            <div className="mt-12 divide-y divide-white/8 border-y border-white/8">
              {faqItems.map((item) => (
                <details key={item.q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base sm:text-lg font-medium text-white/90 [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <ChevronDown className="w-4 h-4 text-white/40 transition-transform group-open:rotate-180 shrink-0" />
                  </summary>
                  <p className="mt-3 text-[15px] text-white/50 leading-relaxed">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Closing — big CTA + three link cards */}
        <section className="relative mt-28 sm:mt-40">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-0 w-[900px] h-[420px] opacity-[0.18] blur-3xl"
            style={{ background: 'radial-gradient(ellipse at center, var(--accent-primary) 0%, transparent 65%)' }}
          />
          <div className="relative max-w-352 mx-auto px-4 sm:px-6 lg:px-10 text-center">
            <SectionHeading center sub={t('landing.cta.subtitle')}>{t('landing.cta.title')}</SectionHeading>
            <Link
              to="/app"
              onClick={startOnboarding}
              className={`mt-9 ${primaryBtn}`}
            >
              {t('landing.cta.button')}
              <ArrowRight className="w-4 h-4" />
            </Link>
            <div className="mt-16 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-left">
              <a href={DISCORD_URL} target="_blank" rel="noopener" className="group rounded-xl border border-white/10 bg-white/2 p-6 hover:border-[#5865F2]/60 hover:bg-white/5 transition-colors">
                <DiscordIcon className="w-5 h-5 text-[#8b93ff] mb-4" />
                <h3 className="font-semibold text-white mb-1">{t('landing.cards.discord.t')}</h3>
                <p className="text-sm text-white/50 leading-relaxed">{t('landing.cards.discord.d')}</p>
              </a>
              <a href="https://github.com/rickypcyt/unitracker" target="_blank" rel="noopener" className="group rounded-xl border border-white/10 bg-white/2 p-6 hover:border-(--accent-primary)/40 hover:bg-white/5 transition-colors">
                <Github className="w-5 h-5 text-(--accent-primary) mb-4" />
                <h3 className="font-semibold text-white mb-1">{t('landing.cards.github.t')}</h3>
                <p className="text-sm text-white/50 leading-relaxed">{t('landing.cards.github.d')}</p>
              </a>
              <a href="https://github.com/rickypcyt/unitracker/issues" target="_blank" rel="noopener" className="group rounded-xl border border-white/10 bg-white/2 p-6 hover:border-(--accent-primary)/40 hover:bg-white/5 transition-colors">
                <Bug className="w-5 h-5 text-(--accent-primary) mb-4" />
                <h3 className="font-semibold text-white mb-1">{t('landing.cards.issues.t')}</h3>
                <p className="text-sm text-white/50 leading-relaxed">{t('landing.cards.issues.d')}</p>
              </a>
              <Link to={`/${SEO_PAGES[0]?.slug ?? ''}`} className="group rounded-xl border border-white/10 bg-white/2 p-6 hover:border-(--accent-primary)/40 hover:bg-white/5 transition-colors">
                <BookOpen className="w-5 h-5 text-(--accent-primary) mb-4" />
                <h3 className="font-semibold text-white mb-1">{t('landing.cards.guides.t')}</h3>
                <p className="text-sm text-white/50 leading-relaxed">{t('landing.cards.guides.d')}</p>
              </Link>
            </div>
          </div>
        </section>

        {/* Footer — multi-column */}
        <footer className="mt-24 border-t border-white/6">
          <div className="max-w-352 mx-auto px-4 sm:px-6 lg:px-10 py-12 grid grid-cols-2 md:grid-cols-4 gap-8 text-[13px]">
            <div className="col-span-2 md:col-span-1">
              <span className="font-heading text-[15px] font-bold tracking-tight">
                <span className="text-white">Uni</span><span className="text-(--accent-primary)">Tracker</span>
              </span>
              <p className="mt-3 text-white/40 max-w-[16rem] leading-relaxed">{t('landing.hero.badge')}</p>
            </div>
            <div>
              <h4 className="font-semibold text-white/80 mb-3">{t('landing.footer.product')}</h4>
              <ul className="space-y-2 text-white/45">
                <li><a href="#features" className="hover:text-white transition-colors">{t('landing.nav.features')}</a></li>
                <li><a href="#demo" className="hover:text-white transition-colors">{t('landing.nav.demo')}</a></li>
                <li><a href="#faq" className="hover:text-white transition-colors">{t('landing.nav.faq')}</a></li>
                <li><Link to="/app" onClick={startOnboarding} className="hover:text-white transition-colors">{t('landing.footer.getStarted')}</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-white/80 mb-3">{t('landing.footer.guides')}</h4>
              <ul className="space-y-2 text-white/45">
                {SEO_PAGES.map((p) => (
                  <li key={p.slug}><Link to={`/${p.slug}`} className="hover:text-white transition-colors">{p.h1}</Link></li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-white/80 mb-3">{t('landing.footer.community')}</h4>
              <ul className="space-y-2 text-white/45">
                <li><a href={DISCORD_URL} target="_blank" rel="noopener" className="hover:text-white transition-colors">Discord</a></li>
                <li><a href="https://github.com/rickypcyt/unitracker" target="_blank" rel="noopener" className="hover:text-white transition-colors">GitHub</a></li>
                <li><a href="https://github.com/rickypcyt/unitracker/issues" target="_blank" rel="noopener" className="hover:text-white transition-colors">{t('landing.footer.issues')}</a></li>
                <li><Link to="/india" className="hover:text-white transition-colors">{t('landing.footer.india')}</Link></li>
              </ul>
            </div>
          </div>
          <div className="max-w-352 mx-auto px-4 sm:px-6 lg:px-10 py-6 border-t border-white/6 text-xs text-white/35">
            {t('landing.footer.copyright')}
          </div>
        </footer>

        {/* Sticky mobile CTA */}
        <div className="sm:hidden fixed bottom-0 inset-x-0 z-40 p-3 bg-linear-to-t from-black via-black/90 to-transparent pointer-events-none">
          <Link
            to="/app"
            onClick={startOnboarding}
            className="pointer-events-auto flex items-center justify-center gap-2 w-full py-3 rounded-full border border-(--accent-primary) bg-black/60 backdrop-blur-md text-(--accent-primary) hover:bg-(--accent-primary)/10 font-semibold text-sm"
          >
            {t('landing.cta.button')}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
      </div>
    </>
  );
};

export default LandingPage;
