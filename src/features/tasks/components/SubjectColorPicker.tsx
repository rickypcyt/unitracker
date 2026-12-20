import { Check, Pipette, RotateCcw } from 'lucide-react';
import { useState } from 'react';

import BaseMenu from '@/shared/components/modals/BaseMenu';
import { SUBJECT_COLOR_PALETTE, useSubjectColor, useSubjectColorStore } from '@/features/tasks/subjectColors';

interface SubjectColorPickerProps {
  subject: string;
}

const MENU_WIDTH = 220;

/** Colored dot in a subject's column header; click it to pick the subject's color. */
export const SubjectColorPicker = ({ subject }: SubjectColorPickerProps) => {
  const color = useSubjectColor(subject);
  const setColor = useSubjectColorStore(state => state.setColor);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  const open = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(8, Math.min(rect.left, window.innerWidth - MENU_WIDTH - 8));
    setMenu({ x, y: rect.bottom + 6 });
  };

  const pick = (next: string | null) => {
    setColor(subject, next);
    setMenu(null);
  };

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-(--accent-primary)/10"
        title="Subject color"
        aria-label={`Color for ${subject}`}
        aria-haspopup="dialog"
        aria-expanded={!!menu}
      >
        <span
          className={`h-3 w-3 rounded-full ${color ? '' : 'border-2 border-dashed border-(--text-secondary)'}`}
          style={color ? { backgroundColor: color } : undefined}
        />
      </button>

      {menu && (
        <BaseMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          role="dialog"
          aria-label={`Color for ${subject}`}
          maxWidth="240px"
        >
          <div className="flex flex-col gap-2 px-1" onDoubleClick={e => e.stopPropagation()}>
            <span className="px-1 text-xs font-semibold uppercase tracking-wide text-(--text-secondary)">
              Subject color
            </span>
            <div className="grid grid-cols-6 gap-1.5">
              {SUBJECT_COLOR_PALETTE.map(swatch => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => pick(swatch)}
                  className="flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--accent-primary)"
                  style={{ backgroundColor: swatch }}
                  aria-label={swatch}
                  aria-pressed={color === swatch}
                >
                  {color === swatch && <Check size={14} strokeWidth={3} className="text-white" />}
                </button>
              ))}
            </div>
            <div className="mt-1 flex items-center gap-1 border-t border-(--border-primary) pt-2">
              <label className="flex flex-1 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-(--text-primary) hover:bg-(--bg-primary)">
                <Pipette size={14} className="text-(--text-secondary)" />
                Custom…
                <input
                  type="color"
                  value={color ?? '#3b82f6'}
                  // Fires while dragging in the native picker; the profile write is debounced
                  onChange={e => setColor(subject, e.target.value)}
                  className="sr-only"
                />
              </label>
              {color && (
                <button
                  type="button"
                  onClick={() => pick(null)}
                  className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-(--text-secondary) hover:bg-(--bg-primary) hover:text-(--text-primary)"
                  title="Use the default color"
                >
                  <RotateCcw size={14} />
                  Reset
                </button>
              )}
            </div>
          </div>
        </BaseMenu>
      )}
    </>
  );
};
