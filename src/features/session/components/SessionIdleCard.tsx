import { Play, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { useAuth } from "@/features/auth/hooks/useAuth";
import { StudyService } from "@/services/StudyService";

/**
 * Shown on the session page while there is no active session (the idle state of the old
 * unified timer panel). Its buttons fire the same window events StudyTimer already listens
 * to, so StudyTimer (mounted but hidden underneath) opens the start / sessions modals.
 */
const SessionIdleCard = () => {
  const { t } = useTranslation();
  const { isLoggedIn } = useAuth();

  // Only offer "Resume" when there is actually an unfinished session to resume
  const [hasPrevious, setHasPrevious] = useState(false);
  useEffect(() => {
    if (!isLoggedIn) {
      setHasPrevious(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const unfinished = await StudyService.getUnfinishedSessions();
        if (!cancelled) setHasPrevious(unfinished.length > 0);
      } catch {
        if (!cancelled) setHasPrevious(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoggedIn]);

  return (
    <div className="utp animate-in fade-in slide-in-from-bottom-4 duration-300 flex h-full min-h-80 w-full flex-col items-center justify-center gap-5 px-6 py-10 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-(--accent-primary)/10 text-(--accent-primary)">
        <Play size={28} className="translate-x-0.5" />
      </span>
      <div className="space-y-1.5">
        <h3 className="text-2xl font-bold tracking-tight text-(--text-primary)">
          {t("session.unifiedTimer.readyTitle", { defaultValue: "Ready to focus?" })}
        </h3>
        <p className="mx-auto max-w-sm text-sm text-(--text-secondary)">
          {t("session.unifiedTimer.readyDesc", {
            defaultValue: "Start a session to track your study time, pomodoros and countdowns together.",
          })}
        </p>
      </div>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent("study-open-start-session"))}
        className="inline-flex items-center gap-2 rounded-xl border-ui border-(--accent-primary) px-7 py-3 text-base font-semibold text-(--accent-primary) transition-colors hover:bg-(--accent-primary)/10"
      >
        <Plus size={18} />
        {t("session.studyTimer.startNewSession")}
      </button>
      {hasPrevious && (
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("study-open-sessions"))}
          className="text-sm text-(--text-secondary) underline underline-offset-4"
        >
          {t("session.unifiedTimer.resumeSession", { defaultValue: "Resume a previous session" })}
        </button>
      )}
    </div>
  );
};

export default SessionIdleCard;
