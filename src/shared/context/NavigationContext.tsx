import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

type Page = 'tasks' | 'session' | 'notes' | 'analytics' | 'habits' | 'focusWidget' | 'admin';

interface NavigationContextType {
  activePage: Page;
  navigateTo: (page: Page) => void;
  navOrder: Array<{ page: Page; icon: any; label: string }>;
  setNavOrder: (order: Array<{ page: Page; icon: any; label: string }>) => void;
  isSettingsOpen: boolean;
  /** Opens Settings, optionally at a section (e.g. 'profile', 'sharing'). Also switches section
   *  when Settings is already open. */
  openSettings: (section?: unknown) => void;
  /** Section requested by the last openSettings call; `nonce` changes on every call. */
  settingsRequest: { section: string | null; nonce: number };
  closeSettings: () => void;
  isNavCollapsed: boolean;
  toggleNavCollapse: () => void;
}

const NavigationContext = createContext<NavigationContextType | undefined>(undefined);

export const PAGE_PATHS: Record<Page, string> = {
  session: '/session',
  tasks: '/tasks',
  notes: '/notes',
  analytics: '/analytics',
  habits: '/habits',
  focusWidget: '/focus',
  admin: '/admin',
};

const PATH_PAGES: Record<string, Page> = Object.entries(PAGE_PATHS).reduce(
  (pages, [page, path]) => ({ ...pages, [path]: page as Page }),
  {},
);

const DEFAULT_NAV_ORDER = [
  { page: 'tasks' as Page, icon: null, label: 'Tasks' },
  { page: 'habits' as Page, icon: null, label: 'Habits' },
  { page: 'session' as Page, icon: null, label: 'Study' },
  { page: 'notes' as Page, icon: null, label: 'Notes' },
  { page: 'analytics' as Page, icon: null, label: 'Analytics' },
];

export const NavigationProvider = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const activePage = PATH_PAGES[location.pathname] || 'session';
  const [navOrder, setNavOrderState] = useState<Array<{ page: Page; icon: any; label: string }>>(DEFAULT_NAV_ORDER);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isNavCollapsed, setIsNavCollapsed] = useState(() => {
    const saved = localStorage.getItem('navbarCollapsed');
    return saved ? saved === 'true' : true;
  });

  const [settingsRequest, setSettingsRequest] = useState<{ section: string | null; nonce: number }>({ section: null, nonce: 0 });
  // `section` is ignored unless it's a string (onClick={openSettings} passes the click event)
  const openSettings = useCallback((section?: unknown) => {
    setSettingsRequest(prev => ({ section: typeof section === 'string' ? section : null, nonce: prev.nonce + 1 }));
    setIsSettingsOpen(true);
  }, []);
  const closeSettings = useCallback(() => setIsSettingsOpen(false), []);
  const toggleNavCollapse = useCallback(() => {
    setIsNavCollapsed(prev => {
      const next = !prev;
      localStorage.setItem('navbarCollapsed', String(next));
      return next;
    });
  }, []);

  // Nav order is fixed — clean up the legacy persisted custom order
  useEffect(() => {
    localStorage.removeItem('navbarOrder');
  }, []);

  const setNavOrder = useCallback((newOrder: Array<{ page: Page; icon: any; label: string }>) => {
    setNavOrderState(newOrder);
  }, []);

  const navigateTo = useCallback((page: Page) => {
    localStorage.setItem('lastVisitedPage', page);
    navigate(PAGE_PATHS[page]);
  }, [navigate]);

  // ← / → switch tabs in navbar order (wraps around). Ignored while typing, inside a dialog,
  // or with Alt/Meta/Shift held.
  const handleKeyPress = useCallback((event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (event.altKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="dialog"], [role="slider"], [role="menu"], [role="listbox"]')) return;
    if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;

    const TAB_ORDER: Page[] = ['tasks', 'habits', 'session', 'notes', 'analytics'];
    const current = TAB_ORDER.indexOf(activePage);
    const from = current === -1 ? TAB_ORDER.indexOf('session') : current;
    const step = event.key === 'ArrowLeft' ? -1 : 1;
    event.preventDefault();
    navigateTo(TAB_ORDER[(from + step + TAB_ORDER.length) % TAB_ORDER.length] ?? 'session');
    window.dispatchEvent(new Event('nav-arrow-used'));
  }, [activePage, navigateTo]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [handleKeyPress]);

  return (
    <NavigationContext.Provider value={{ activePage, navigateTo, navOrder, setNavOrder, isSettingsOpen, openSettings, settingsRequest, closeSettings, isNavCollapsed, toggleNavCollapse }}>
      {children}
    </NavigationContext.Provider>
  );
};

export const useNavigation = () => {
  const context = useContext(NavigationContext);
  if (!context) {
    throw new Error('useNavigation must be used within a NavigationProvider');
  }
  return context;
}; 