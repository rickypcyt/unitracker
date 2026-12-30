import { useEffect, useState } from 'react';
import { BarChart3, BookOpen, CheckCircle2, Clock, Notebook, Settings, X } from 'lucide-react';
import { useNavigation } from '@/shared/context/NavigationContext';
import { useTranslation } from 'react-i18next';
import NavSessionTimer from './NavSessionTimer';
import NavWorkspaceMenu from './NavWorkspaceMenu';

const navItems = [
  { page: 'tasks', key: 'tasks', icon: CheckCircle2 },
  { page: 'habits', key: 'journal', icon: Notebook },
  { page: 'session', key: 'study', icon: Clock },
  { page: 'notes', key: 'notes', icon: BookOpen },
  { page: 'analytics', key: 'analytics', icon: BarChart3 },] as const;

const ARROW_HINT_KEY = 'navArrowHintSeen';

/** One-time tip for new users: the ← → keys switch tabs. Gone after "Got it" or the first arrow switch. */
const ArrowHint = () => {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(() => {
    try {
      return localStorage.getItem(ARROW_HINT_KEY) !== '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!visible) return;
    const dismiss = () => {
      setVisible(false);
      try {
        localStorage.setItem(ARROW_HINT_KEY, '1');
      } catch {
        /* storage unavailable */
      }
    };
    window.addEventListener('nav-arrow-used', dismiss);
    return () => window.removeEventListener('nav-arrow-used', dismiss);
  }, [visible]);

  if (!visible) return null;

  return (
    <div className="hidden md:flex absolute left-1/2 top-full -translate-x-1/2 mt-1 items-center gap-2 rounded-full bg-(--bg-secondary) px-3 py-1.5 text-xs text-(--text-secondary) shadow-lg whitespace-nowrap">
      <span>{t('nav.arrowHint')}</span>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event('nav-arrow-used'))}
        className="flex items-center gap-1 font-semibold text-(--accent-primary)"
        aria-label={t('nav.arrowHintOk')}
      >
        {t('nav.arrowHintOk')}
        <X size={12} />
      </button>
    </div>
  );
};

const Navbar = () => {
  const { activePage, navigateTo, openSettings } = useNavigation();
  const { t } = useTranslation();

  return (
    // Plain full-width bar stuck to the top edge, with a thin line below (not a floating card).
    // The gap to the page is a margin, so content scrolls right up to the line (the page wrapper
    // adds 1px on top, so the margin is 1px less).
    <header className="sticky top-(--demo-banner-h,0px) h-[calc(var(--navbar-h)_-_var(--navbar-gap))] mb-[calc(var(--navbar-gap)_-_1px)] shrink-0 z-10000 border-b border-(--text-primary)/15 bg-(--bg-primary) px-px" data-tour="navbar">
      <div className="h-full grid grid-cols-[minmax(max-content,1fr)_minmax(0,auto)_minmax(max-content,1fr)] items-center gap-2 lg:gap-6">
      <button onClick={() => navigateTo('session')} className="justify-self-start pl-(--content-inset) text-(length:--nav-brand) font-bold tracking-tight shrink-0 select-none min-h-11 flex items-center" aria-label={t('nav.home')}>
        <span className="text-(--text-primary)">U<span className="hidden lg:inline">ni</span></span>
        <span className="text-(--accent-primary)">T<span className="hidden lg:inline">racker</span></span>
      </button>

      <nav aria-label="Main navigation" className="relative min-w-0 h-full">
        <div className="h-full overflow-x-auto overscroll-x-contain hide-scrollbar">
          <div className="flex w-max min-w-full h-full items-center justify-center gap-0.5 sm:gap-1 2xl:gap-2">
          {navItems.map(({ page, key, icon: Icon }) => {
            const label = t(`nav.${key}`);
            const active = activePage === page;
            return (
            <button
              key={page}
              onClick={() => navigateTo(page)}
              className={`min-w-9 min-h-11 sm:min-w-11 lg:h-(--nav-btn) shrink-0 flex items-center justify-center gap-2.5 px-1.5 sm:px-2.5 lg:px-4 2xl:px-5 text-(length:--nav-label) font-semibold transition-colors ${
                active
                  ? 'text-(--accent-primary)'
                  : 'text-(--text-secondary) hover:text-(--text-primary)'
              }`}
              title={label}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
            >
              <Icon className="shrink-0 size-(--nav-icon)" />
              <span className="hidden min-[880px]:inline leading-none">{label}</span>
            </button>
            );
          })}
          </div>
        </div>
        <ArrowHint />
      </nav>

      <div className="justify-self-end flex items-center gap-1.5 sm:gap-2 pr-(--content-inset)">
        <NavSessionTimer />
        <NavWorkspaceMenu />
        <button
          onClick={openSettings}
          className="shrink-0 flex size-(--nav-btn) items-center justify-center text-(--text-secondary) hover:text-(--text-primary) transition-colors"
          title={t('nav.settings')}
          aria-label={t('nav.settings')}
        >
          <Settings className="size-(--nav-icon)" />
        </button>
      </div>
      </div>
    </header>
  );
};

export default Navbar;
