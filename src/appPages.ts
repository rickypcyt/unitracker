import { lazyWithReload } from '@/shared/utils/lazyWithReload';

// One chunk per page, so nobody downloads a page before opening the app
const loaders = {
  session: () => import('@/features/session/SessionPage'),
  tasks: () => import('@/features/tasks/TasksPage'),
  analytics: () => import('@/features/stats/StatsPage'),
  habits: () => import('@/features/habits/HabitsPage'),
  notes: () => import('@/features/notes/Notes'),
  focusWidget: () => import('@/features/session/FocusWidgetPage'),
};

export const SessionPage = lazyWithReload(loaders.session);
export const TasksPage = lazyWithReload(loaders.tasks);
export const StatsPage = lazyWithReload(loaders.analytics);
export const HabitsPage = lazyWithReload(loaders.habits);
export const Notes = lazyWithReload(loaders.notes);
export const FocusWidgetPage = lazyWithReload(loaders.focusWidget);
// Admin-only (and pulls in recharts): never preloaded
export const AdminDashboard = lazyWithReload(() => import('@/features/admin/AdminDashboard'));

const loadAppShell = () => import('@/AppShell');
export const AppShell = lazyWithReload(loadAppShell);

const ignore = () => {}; // a failed preload is retried when the page is opened

/** Warms up the app and its first page while the user signs in. */
export const preloadApp = () => {
  loadAppShell().catch(ignore);
  loaders.session().catch(ignore);
};

/** Fetches the tabs in the background so switching between them never shows a loader. */
export const preloadTabs = () => {
  for (const load of [loaders.session, loaders.tasks, loaders.analytics, loaders.habits, loaders.notes]) {
    load().catch(ignore);
  }
};
