import { Check } from 'lucide-react';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { format } from 'date-fns';
import type { Task } from '@/schemas/task';

const POPOVER_WIDTH = 300;
/** Minimum distance kept between the popover and the viewport edges. */
const VIEWPORT_MARGIN = 8;
/** Gap between the anchor day and the popover. */
const ANCHOR_GAP = 8;

interface Props {
  day: Date | null;
  tasks: Task[];
  onClose: () => void;
  /** The day cell the popover points at; its viewport rect drives placement. */
  anchor?: HTMLElement | null;
}

type Placement = { top: number; left: number; width: number; maxHeight?: number };

/**
 * Centre the popover under the anchor, then keep it fully on screen: clamp it
 * horizontally to the viewport and flip it above the anchor when there is not
 * enough room below (and more room above).
 */
export const computePlacement = (
  anchor: { top: number; bottom: number; left: number; width: number },
  popoverHeight: number,
  viewport: { width: number; height: number },
): Placement => {
  const width = Math.min(POPOVER_WIDTH, viewport.width - VIEWPORT_MARGIN * 2);
  const centre = anchor.left + anchor.width / 2;
  const left = Math.min(
    Math.max(centre - width / 2, VIEWPORT_MARGIN),
    viewport.width - width - VIEWPORT_MARGIN,
  );

  const spaceBelow = viewport.height - anchor.bottom - ANCHOR_GAP - VIEWPORT_MARGIN;
  const spaceAbove = anchor.top - ANCHOR_GAP - VIEWPORT_MARGIN;
  const openAbove = popoverHeight > spaceBelow && spaceAbove > spaceBelow;
  const available = Math.max(0, openAbove ? spaceAbove : spaceBelow);
  const height = Math.min(popoverHeight, available);
  const top = openAbove ? anchor.top - ANCHOR_GAP - height : anchor.bottom + ANCHOR_GAP;

  return { top, left, width, ...(popoverHeight > available ? { maxHeight: available } : {}) };
};

/** Info only: which tasks fall on this day and whether they are done. No actions in here. */
const DayTasksPopover = ({ day, tasks, anchor }: Props) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);

  const reposition = useCallback(() => {
    const el = popoverRef.current;
    if (!el || !anchor) return;
    // Measure the natural height (ignoring a previous maxHeight clamp).
    const previousMax = el.style.maxHeight;
    el.style.maxHeight = '';
    const height = el.offsetHeight;
    el.style.maxHeight = previousMax;
    setPlacement(computePlacement(
      anchor.getBoundingClientRect(),
      height,
      { width: window.innerWidth, height: window.innerHeight },
    ));
  }, [anchor]);

  // Position before paint so the popover never flashes off-screen, and follow
  // the anchor on scroll/resize or when the task list changes size.
  useLayoutEffect(() => {
    if (!day) return;
    reposition();
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [day, tasks.length, reposition]);

  if (!day) return null;

  return createPortal(
    <div
      ref={popoverRef}
      role="tooltip"
      aria-label={`Tasks for ${format(day, 'MMMM d, yyyy')}`}
      style={{
        top: placement?.top ?? 0,
        left: placement?.left ?? 0,
        width: placement?.width ?? POPOVER_WIDTH,
        maxHeight: placement?.maxHeight,
        // Hidden until measured so it never shows up in the wrong place.
        visibility: anchor && !placement ? 'hidden' : 'visible',
      }}
      // Frosted card like the rest of the session page: soft gray glass, big radius, no borders
      className="fixed z-100000 max-h-80 overflow-y-auto overscroll-contain rounded-3xl bg-[color-mix(in_srgb,var(--text-primary)_12%,var(--bg-primary))]/90 p-2 text-left shadow-[0_20px_50px_-12px_rgba(0,0,0,0.6)] backdrop-blur-xl hide-scrollbar"
    >
      <div className="px-2 pb-2 pt-1">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-(--accent-primary)">{format(day, 'EEEE')}</p>
        <h4 className="text-[17px] font-semibold leading-tight tracking-tight text-(--text-primary)">
          {format(day, 'MMMM d')}
          {tasks.length > 0 && <span className="ml-1.5 font-normal text-(--text-secondary)">· {tasks.length}</span>}
        </h4>
      </div>
      <div className="flex flex-col gap-1">
        {tasks.length === 0 && <p className="rounded-2xl bg-(--text-primary)/6 px-3 py-2.5 text-[13px] text-(--text-secondary)">No tasks</p>}
        {tasks.map(task => (
          <div key={task.id} className="flex items-center gap-2.5 rounded-2xl bg-(--text-primary)/6 px-2.5 py-2">
            {/* Status only (not a button): ring = pending, filled check = done */}
            <span
              aria-label={task.completed ? 'Done' : 'Pending'}
              className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full ${
                task.completed ? 'text-(--accent-primary)' : 'border-2 border-(--text-secondary)/50'
              }`}
            >
              {task.completed && <Check size={16} strokeWidth={3} />}
            </span>
            <div className="min-w-0 flex-1">
              {task.assignment && (
                <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-(--accent-primary)">{task.assignment}</p>
              )}
              <p title={task.title} className={`truncate text-[14px] font-medium leading-snug text-(--text-primary) ${task.completed ? 'line-through opacity-50' : ''}`}>
                {task.title}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>,
    document.body
  );
};

export default DayTasksPopover;
