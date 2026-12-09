// Imported first thing in main.tsx. In the landing-page demo frame, swap localStorage and
// sessionStorage for an in-memory scratchpad before any other module reads them: the demo
// starts from the same clean sample data every time, never sees the visitor's saved state
// (settings, timers, a session) and never writes into it. Everything is gone on reload/Reset.
import { IS_EMBED_DEMO } from './embed';

// Onboarding, tours and prompts stay out of the demo
const SEED: Record<string, string> = {
  hasSeenWelcomeModal: 'true',
  hasSeenThemeSelectionModal: 'true',
  hasSeenAccentColorModal: 'true',
  hasSeenLoginModal: 'true',
  hasSeenTour: 'true',
  notificationPermissionRequested: 'true',
};

const createMemoryStorage = (seed: Record<string, string> = {}): Storage => {
  const data: Record<string, string> = { ...seed };
  const api: Storage = {
    getItem: (key) => (Object.prototype.hasOwnProperty.call(data, key) ? data[key]! : null),
    setItem: (key, value) => {
      data[String(key)] = String(value);
    },
    removeItem: (key) => {
      delete data[key];
    },
    clear: () => {
      Object.keys(data).forEach((key) => delete data[key]);
    },
    key: (index) => Object.keys(data)[index] ?? null,
    get length() {
      return Object.keys(data).length;
    },
  };
  // A proxy over the data itself, so code that does Object.keys(localStorage) still works
  return new Proxy(data, {
    get: (target, prop) => (prop in api ? Reflect.get(api, prop) : target[prop as string]),
    set: (target, prop, value) => {
      target[prop as string] = String(value);
      return true;
    },
  }) as unknown as Storage;
};

if (IS_EMBED_DEMO) {
  const stores: Array<[string, Storage]> = [
    ['localStorage', createMemoryStorage(SEED)],
    ['sessionStorage', createMemoryStorage()],
  ];
  for (const [name, storage] of stores) {
    try {
      Object.defineProperty(window, name, { configurable: true, value: storage });
    } catch {
      // Not redefinable here: the demo still works, it just shares the visitor's storage
    }
  }
}
