import { Check, ChevronDown, Columns2, Columns3, Grid2x2, LayoutGrid } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export type ColumnCount = 1 | 2 | 3 | 4;

const OPTIONS: { value: ColumnCount; label: string; icon: typeof Columns2 }[] = [
  { value: 1, label: '1 column', icon: Columns2 },
  { value: 2, label: '2 columns', icon: Grid2x2 },
  { value: 3, label: '3 columns', icon: Columns3 },
  { value: 4, label: '4 columns', icon: LayoutGrid },
];

type ColumnCountSelectProps = {
  value: ColumnCount;
  onChange: (count: ColumnCount) => void;
};

/** Compact dropdown for the task board's column count (sits next to the search box) */
const ColumnCountSelect = ({ value, onChange }: ColumnCountSelectProps) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = OPTIONS.find(o => o.value === value) ?? OPTIONS[3]!;
  const CurrentIcon = current.icon;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return <div ref={rootRef} className="relative shrink-0">
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open} aria-label="Number of columns" title="Number of columns" className={`flex h-14 items-center gap-2 rounded-full border border-(--text-primary)/15 bg-(--bg-primary) px-5 text-[17px] font-semibold tracking-tight text-(--text-primary) shadow-xl shadow-black/30 ${open ? 'ring-2 ring-inset ring-(--accent-primary)/50' : ''}`}>
        <CurrentIcon size={15} className="text-(--text-secondary)" aria-hidden="true" />
        <span className="whitespace-nowrap">{current.label}</span>
        <ChevronDown size={15} className={`text-(--text-secondary) ${open ? '' : 'rotate-180'}`} aria-hidden="true" />
      </button>

      {open && <ul role="listbox" aria-label="Number of columns" className="absolute left-0 bottom-full z-50 mb-2 w-52 rounded-2xl border border-(--text-primary)/12 bg-(--bg-primary)/95 p-1.5 shadow-2xl backdrop-blur-xl">
          {OPTIONS.map(opt => {
          const Icon = opt.icon;
          const selected = opt.value === value;
          return <li key={opt.value} role="option" aria-selected={selected}>
                <button type="button" onClick={() => {
              onChange(opt.value);
              setOpen(false);
            }} className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[15px] font-semibold tracking-tight hover:bg-(--text-primary)/8 ${selected ? 'text-(--accent-primary)' : 'text-(--text-primary)'}`}>
                  <Icon size={16} className={selected ? 'text-(--accent-primary)' : 'text-(--text-secondary)'} />
                  <span className="flex-1">{opt.label}</span>
                  {selected && <Check size={15} />}
                </button>
              </li>;
        })}
        </ul>}
    </div>;
};

export default ColumnCountSelect;
