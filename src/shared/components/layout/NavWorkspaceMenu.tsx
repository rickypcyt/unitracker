import { Check, ChevronDown, Plus, Settings2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/features/auth/hooks/useAuth';
import WorkspaceCreateModal from '@/features/workspaces/modals/WorkspaceCreateModal';
import { getWorkspaceIconComponent } from '@/features/workspaces/workspaceIcons';
import { useNavigation } from '@/shared/context/NavigationContext';
import { useTasksOnly, useWorkspace, useWorkspaceActions } from '@/store/appStore';
import type { Workspace } from '@/types/workspace';

const ALL_WORKSPACE = { id: 'all', name: 'All', icon: 'Workflow', isAll: true } as Workspace;

const ACTION = 'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[15px] font-semibold tracking-tight text-(--text-secondary) hover:bg-(--text-primary)/6 hover:text-(--text-primary)';

/** Workspace switcher in the navbar: pending-task counts, plus create / manage when signed in. */
const NavWorkspaceMenu = () => {
  const { workspaces, currentWorkspace } = useWorkspace();
  const { setCurrentWorkspace, setWorkspaces } = useWorkspaceActions();
  const tasks = useTasksOnly();
  const { isLoggedIn } = useAuth();
  const { openSettings } = useNavigation();
  const [isOpen, setIsOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  // Pending tasks per workspace; "All" is the sum of the listed ones
  const options = useMemo(() => {
    const list = (Array.isArray(workspaces) ? workspaces : []).map(workspace => ({
      workspace,
      count: tasks.filter(task => task.workspace_id === workspace.id && !task.completed).length,
    }));
    return [{ workspace: ALL_WORKSPACE, count: list.reduce((sum, item) => sum + item.count, 0) }, ...list];
  }, [workspaces, tasks]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen]);

  const select = (workspace: Workspace) => {
    setIsOpen(false);
    try { localStorage.setItem('activeWorkspaceId', String(workspace.id)); } catch { /* storage unavailable */ }
    setCurrentWorkspace(workspace);
  };

  const CurrentIcon = getWorkspaceIconComponent(currentWorkspace?.icon);
  const currentName = currentWorkspace?.name || 'Select workspace';

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(prev => !prev)}
        className="flex h-(--nav-btn) min-w-9 items-center justify-center gap-2 px-1.5 text-[15px] font-semibold tracking-tight text-(--text-secondary) hover:text-(--text-primary)"
        aria-label={`Workspace: ${currentName}`}
        aria-expanded={isOpen}
        title={currentName}
      >
        <CurrentIcon className="size-(--nav-icon) shrink-0" />
        <span className="hidden max-w-40 truncate xl:inline">{currentName}</span>
        <ChevronDown className="hidden size-3.5 shrink-0 sm:block" />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setIsOpen(false)} />
          <div className="absolute right-0 top-full z-20 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-(--text-primary)/15 bg-(--bg-primary) p-1.5">
            <div className="max-h-64 overflow-y-auto">
              {options.map(({ workspace, count }) => {
                const active = currentWorkspace?.id === workspace.id;
                const Icon = getWorkspaceIconComponent(workspace.icon);
                return (
                  <button
                    key={workspace.id}
                    onClick={() => select(workspace)}
                    aria-current={active ? 'true' : undefined}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left hover:bg-(--text-primary)/6 ${active ? 'text-(--accent-primary)' : 'text-(--text-primary)'}`}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold tracking-tight">{workspace.name}</span>
                    {count > 0 && <span className="text-[13px] font-semibold tabular-nums text-(--text-secondary)">{count}</span>}
                    {active && <Check className="size-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
            {isLoggedIn && (
              <div className="mt-1 border-t border-(--text-primary)/10 pt-1">
                <button onClick={() => { setIsOpen(false); setIsCreating(true); }} className={ACTION}>
                  <Plus className="size-4" />
                  New workspace
                </button>
                <button onClick={() => { setIsOpen(false); openSettings('workspaces'); }} className={ACTION}>
                  <Settings2 className="size-4" />
                  Manage workspaces
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {isCreating && (
        <WorkspaceCreateModal
          isOpen
          onClose={() => setIsCreating(false)}
          onWorkspaceCreated={(workspace: Workspace) => setWorkspaces([...workspaces, workspace])}
        />
      )}
    </div>
  );
};

export default NavWorkspaceMenu;
