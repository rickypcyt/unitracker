import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export type TimerKind = "study" | "pomodoro" | "countdown";

const LABEL_CLASS: Record<TimerKind, string> = {
  study: "timer-panel-label-study",
  pomodoro: "timer-panel-label-pomo",
  countdown: "timer-panel-label-countdown",
};

/** Shared style for the small icon buttons on the right of the header. */
export const timerHeaderBtn =
  "p-1.5 rounded-full text-(--text-secondary) hover:text-(--text-primary) hover:bg-(--bg-secondary) transition-colors";

/** Study timer header buttons follow the accent color. */
export const timerHeaderBtnAccent =
  "p-1.5 rounded-full text-(--accent-primary) hover:bg-(--accent-primary)/10 transition-colors";

/**
 * Coloured label bar at the top of each timer card (study / pomodoro / countdown):
 * icon + uppercase name on the left, the timer's own action buttons on the right.
 */
const TimerPanelHeader = ({
  kind,
  icon: Icon,
  title,
  tooltip,
  children,
}: {
  kind: TimerKind;
  icon: LucideIcon;
  title: string;
  tooltip?: string;
  children?: ReactNode;
}) => (
  <div className={`timer-panel-label ${LABEL_CLASS[kind]}`}>
    <Icon size={18} className="shrink-0" />
    <span className="truncate" title={tooltip}>
      {title}
    </span>
    {children && <div className="ml-auto flex shrink-0 items-center gap-0.5">{children}</div>}
  </div>
);

export default TimerPanelHeader;
