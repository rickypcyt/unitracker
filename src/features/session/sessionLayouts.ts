export type SessionLayoutId = "default" | "planning" | "focus" | "compact";

const SESSION_LAYOUT_STORAGE_KEY = "sessionPageLayout";
export const SESSION_LAYOUT_EVENT = "session-layout-changed";

const SESSION_LAYOUTS: readonly SessionLayoutId[] = [
  "default",
  "planning",
  "focus",
  "compact",
];

export const getSessionLayout = (): SessionLayoutId => {
  try {
    const raw = localStorage.getItem(SESSION_LAYOUT_STORAGE_KEY);
    return SESSION_LAYOUTS.includes(raw as SessionLayoutId)
      ? (raw as SessionLayoutId)
      : "default";
  } catch {
    return "default";
  }
};
