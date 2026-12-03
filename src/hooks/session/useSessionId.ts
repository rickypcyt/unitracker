import { useCallback, useEffect, useState } from "react";

const STORAGE_KEYS = {
  ACTIVE_SESSION_ID: "activeSessionId",
};

/** Same-tab notification: the `storage` event only fires in *other* tabs. */
const SESSION_ID_CHANGED_EVENT = "activeSessionIdChanged";

const saveToLocalStorage = (key: string, value: any) => {
  try {
    localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  } catch {}
};

export function useSessionId(): [string | null, (id: string | null) => void] {
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(() =>
    typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION_ID) : null
  );

  // Keep the active session in sync across tabs/windows
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.ACTIVE_SESSION_ID) {
        setCurrentSessionId(e.newValue);
      }
    };
    const onLocalChange = (e: Event) => {
      setCurrentSessionId((e as CustomEvent<string | null>).detail);
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(SESSION_ID_CHANGED_EVENT, onLocalChange);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SESSION_ID_CHANGED_EVENT, onLocalChange);
    };
  }, []);

  const updateSessionId = useCallback((id: string | null) => {
    setCurrentSessionId(id);
    if (id) {
      saveToLocalStorage(STORAGE_KEYS.ACTIVE_SESSION_ID, id);
    } else {
      try { localStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSION_ID); } catch {}
    }
    // Keep every other useSessionId() in this tab (e.g. SessionPage) in step
    window.dispatchEvent(new CustomEvent(SESSION_ID_CHANGED_EVENT, { detail: id }));
  }, []);

  return [currentSessionId, updateSessionId];
}


