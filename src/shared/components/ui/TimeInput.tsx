import { useEffect, useRef, useState } from 'react';

/** Windows browsers draw a clunky native time picker; macOS / iOS / Android ones look fine. */
const IS_WINDOWS = typeof navigator !== 'undefined'
  && /windows/i.test((navigator as any).userAgentData?.platform || navigator.userAgent);

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

/** "17:30", "1730", "5", "5pm", "5:30 p" → "HH:MM" (24h), or null */
const parseTyped = (text: string): string | null => {
  const m = text.trim().toLowerCase().match(/^(\d{1,2})(?::?(\d{2}))?\s*(a|p|am|pm)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (m[3]?.startsWith('p') && h < 12) h += 12;
  if (m[3]?.startsWith('a') && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
};

type TimeInputProps = {
  id?: string;
  /** "HH:MM" (24h) or '' */
  value: string;
  onChange: (value: string) => void;
  className?: string;
  disabled?: boolean;
};

/**
 * Time field. Native <input type="time"> everywhere except Windows, where it becomes a text
 * field (type "17:30" or "5pm") with a floating hours / minutes picker in the app's style.
 */
const TimeInput = ({ id, value, onChange, className = '', disabled = false }: TimeInputProps) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const rootRef = useRef<HTMLDivElement>(null);
  const hoursRef = useRef<HTMLUListElement>(null);
  const minutesRef = useRef<HTMLUListElement>(null);

  useEffect(() => { setDraft(value); }, [value]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    // Bring the chosen hour / minute into view
    requestAnimationFrame(() => {
      hoursRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' });
      minutesRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' });
    });
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  if (!IS_WINDOWS) {
    return <input id={id} type="time" disabled={disabled} value={value} onClick={e => { try { e.currentTarget.showPicker(); } catch { /* picker already open or unsupported */ } }} onChange={e => onChange(e.target.value)} className={className} />;
  }

  const [hh = '', mm = ''] = value ? value.split(':') : [];
  // Keep an off-grid minute (e.g. 23:59) in the list so it shows as selected
  const minutes = !mm || MINUTES.includes(mm) ? MINUTES : [...MINUTES, mm].sort();
  const commit = () => {
    const parsed = parseTyped(draft);
    if (parsed) {
      if (parsed !== value) onChange(parsed);
    } else {
      setDraft(value);
    }
  };
  const pickHour = (h: string) => onChange(`${h}:${mm || '00'}`);
  const pickMinute = (m: string) => {
    onChange(`${hh || '12'}:${m}`);
    setOpen(false);
  };

  const itemClass = (selected: boolean) => `flex h-8 w-12 cursor-pointer select-none items-center justify-center rounded-lg text-[15px] font-semibold leading-none tabular-nums tracking-normal transition-colors ${selected ? 'text-(--accent-primary) ring-2 ring-inset ring-(--accent-primary)' : 'text-(--text-primary) hover:text-(--accent-primary)'}`;

  const full = className.includes('w-full');
  return <div ref={rootRef} className={`relative ${full ? 'block w-full' : 'inline-block'}`}>
      <input id={id} type="text" inputMode="numeric" autoComplete="off" disabled={disabled} value={draft} placeholder="--:--" onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onChange={e => setDraft(e.target.value)} onBlur={commit} onKeyDown={e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        commit();
        setOpen(false);
      } else if (e.key === 'Escape' && open) {
        e.stopPropagation();
        setOpen(false);
      } else if (e.key === 'Tab') {
        setOpen(false);
      }
    }} className={`${full ? '' : 'w-[6.5rem]'} ${className}`} />
      {open && !disabled && <div className="absolute left-0 z-50 mt-1.5 flex gap-1 rounded-2xl border border-(--text-primary)/12 bg-(--bg-primary)/95 p-1.5 shadow-2xl shadow-black/30 backdrop-blur-xl" onMouseDown={e => e.preventDefault()}>
          <ul ref={hoursRef} role="listbox" aria-label="Hour" className="custom-scrollbar max-h-56 overflow-y-auto overscroll-contain">
            {HOURS.map(h => <li key={h} role="option" aria-selected={h === hh} onClick={() => pickHour(h)} className={itemClass(h === hh)}>{h}</li>)}
          </ul>
          <div className="w-px bg-(--text-primary)/10" />
          <ul ref={minutesRef} role="listbox" aria-label="Minutes" className="custom-scrollbar max-h-56 overflow-y-auto overscroll-contain">
            {minutes.map(m => <li key={m} role="option" aria-selected={m === mm} onClick={() => pickMinute(m)} className={itemClass(m === mm)}>{m}</li>)}
          </ul>
        </div>}
    </div>;
};

export default TimeInput;
