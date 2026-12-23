import { Briefcase, Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { workspaceIconOptions } from '@/features/workspaces/workspaceIcons';

type Workspace = { id: string; name: string; icon?: string | null };

type WorkspaceDropdownProps = {
  id?: string;
  workspaces: Workspace[];
  value: string | null | undefined;
  onChange: (workspace: Workspace) => void;
};

const WorkspaceIcon = ({ icon, className }: { icon?: string | null; className?: string }) => {
  const Icon = (icon && workspaceIconOptions[icon]) || Briefcase;
  return <Icon size={18} className={className} />;
};

const WorkspaceDropdown = ({ id, workspaces, value, onChange }: WorkspaceDropdownProps) => {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = workspaces.find(w => w.id === value) ?? null;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const openMenu = () => {
    setActive(Math.max(0, workspaces.findIndex(w => w.id === value)));
    setOpen(true);
  };
  const choose = (w: Workspace) => {
    onChange(w);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        openMenu();
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(i => (i + 1) % workspaces.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(i => (i - 1 + workspaces.length) % workspaces.length);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      const w = workspaces[active];
      if (w) choose(w);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  return <div ref={rootRef} className="relative" onKeyDown={onKeyDown}>
      <button id={id} type="button" onClick={() => (open ? setOpen(false) : openMenu())} aria-haspopup="listbox" aria-expanded={open} className={`w-full flex items-center gap-2.5 px-3 py-2 text-left leading-6 font-medium tracking-tight rounded-xl bg-(--text-primary)/6 hover:bg-(--text-primary)/9 ring-1 ring-transparent focus:outline-none focus:ring-(--accent-primary)/50 focus:bg-(--text-primary)/9 transition-colors ${open ? 'ring-(--accent-primary)/50 bg-(--text-primary)/9' : ''}`}>
        <WorkspaceIcon icon={selected?.icon} className="text-(--accent-primary) shrink-0" />
        <span className="flex-1 truncate text-(--text-primary)">{selected?.name ?? 'Select workspace'}</span>
        <ChevronDown size={16} className={`text-(--text-secondary) shrink-0 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && <ul role="listbox" aria-labelledby={id} className="absolute z-50 mt-1.5 w-full max-h-60 overflow-y-auto rounded-2xl border border-(--text-primary)/12 bg-(--bg-primary)/95 p-1.5 shadow-2xl shadow-black/30 backdrop-blur-xl">
          {workspaces.map((w, i) => {
          const isSelected = w.id === value;
          return <li key={w.id} role="option" aria-selected={isSelected} onMouseEnter={() => setActive(i)} onMouseDown={e => {
            e.preventDefault();
            choose(w);
          }} className={`flex items-center gap-2.5 rounded-xl px-3 py-2 cursor-pointer select-none transition-colors font-medium tracking-tight ${i === active ? 'bg-(--text-primary)/8' : ''} ${isSelected ? 'text-(--accent-primary)' : 'text-(--text-primary)'}`}>
                <WorkspaceIcon icon={w.icon} className={`shrink-0 ${isSelected ? 'text-(--accent-primary)' : 'text-(--text-secondary)'}`} />
                <span className="flex-1 truncate">{w.name}</span>
                {isSelected && <Check size={16} className="shrink-0" />}
              </li>;
        })}
        </ul>}
    </div>;
};

export default WorkspaceDropdown;
