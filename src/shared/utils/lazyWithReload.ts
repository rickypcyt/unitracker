import { lazy, type ComponentType } from 'react';

const RELOADED_AT_KEY = 'chunkReloadedAt';
const RETRY_WINDOW_MS = 30_000;

/**
 * React.lazy for route chunks. A tab left open across a deploy asks for a chunk that no longer
 * exists: reload once to pick up the new build instead of crashing. A second failure within the
 * window (or being offline) is a real error and goes to the error boundary.
 */
export function lazyWithReload<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() =>
    load().catch((error: unknown) => {
      try {
        const reloadedAt = Number(sessionStorage.getItem(RELOADED_AT_KEY) ?? 0);
        if (!navigator.onLine || Date.now() - reloadedAt < RETRY_WINDOW_MS) throw error;
        sessionStorage.setItem(RELOADED_AT_KEY, String(Date.now()));
      } catch {
        throw error;
      }
      window.location.reload();
      return new Promise<never>(() => {}); // keep the loader up until the reload happens
    }),
  );
}
