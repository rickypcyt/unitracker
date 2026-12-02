import { useCallback, useEffect, useRef, useState } from 'react';

const PREFIX = 'ui:';

function read<T>(key: string, initial: T): T {
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    return raw === null ? initial : (JSON.parse(raw) as T);
  } catch {
    return initial;
  }
}

/**
 * Drop-in replacement for useState that survives a page refresh.
 *
 * Backed by sessionStorage: the value is kept per tab and disappears when the
 * tab is closed, so an open modal comes back after F5 but a new tab starts
 * clean. Values must be JSON-serializable. When the value goes back to
 * `initial` the key is removed, so closed modals leave nothing behind.
 */
export function usePersistentState<T>(
  key: string,
  initial: T,
  enabled = true, // false → behaves exactly like useState
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => (enabled ? read(key, initial) : initial));
  const initialJson = useRef(JSON.stringify(initial));

  useEffect(() => {
    if (!enabled) return;
    try {
      const json = JSON.stringify(value);
      if (json === initialJson.current) sessionStorage.removeItem(PREFIX + key);
      else sessionStorage.setItem(PREFIX + key, json);
    } catch {
      // storage full or unavailable: keep working in memory
    }
  }, [enabled, key, value]);

  const set = useCallback<React.Dispatch<React.SetStateAction<T>>>((next) => setValue(next), []);
  return [value, set];
}
