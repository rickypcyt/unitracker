import { BookOpen, Check, ChevronDown, Pencil, Search, Trash2, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { getTaskStatusConfig } from '@/constants/taskStatus';
import { useAuth } from '@/hooks/auth/useAuth';
import BaseModal from '@/modals/shared/BaseModal';
import { TaskService } from '@/services/TaskService';
import { useDeleteTaskSuccess, useTasks, useUpdateTaskSuccess } from '@/store/appStore';
import type { Task } from '@/types/taskStorage';
import DeleteCompletedModal from './DeleteTasksPop';

interface ManageAssignmentsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface AssignmentSummary {
  name: string;
  tasks: Task[];
  pending: number;
  done: number;
}

const getDeadline = (task: Task) => (task.deadline ?? (task as any).due_date ?? null) as string | null;

const iconButton = 'p-1.5 rounded-lg transition-colors disabled:opacity-50';

const ManageAssignmentsModal: React.FC<ManageAssignmentsModalProps> = ({ isOpen, onClose }) => {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const deleteTaskSuccess = useDeleteTaskSuccess();
  const updateTaskSuccess = useUpdateTaskSuccess();
  const { tasks } = useTasks();

  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);

  // Only my own tasks: teammates' tasks in shared workspaces aren't mine to rename or delete.
  const myTasks = useMemo(
    () => tasks.filter((task: Task) => !user?.id || !task.user_id || task.user_id === user.id),
    [tasks, user?.id]
  );

  const assignments = useMemo<AssignmentSummary[]>(() => {
    const groups = new Map<string, Task[]>();
    for (const task of myTasks) {
      const name = task.assignment?.trim();
      if (!name) continue;
      groups.set(name, [...(groups.get(name) ?? []), task]);
    }
    return [...groups.entries()]
      .map(([name, list]) => {
        const done = list.filter(task => task.completed).length;
        return { name, tasks: list, done, pending: list.length - done };
      })
      .sort((a, b) => a.name.localeCompare(b.name, i18n.language));
  }, [myTasks, i18n.language]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? assignments.filter(a => a.name.toLowerCase().includes(q)) : assignments;
  }, [assignments, query]);

  // Keep a valid selection as tasks change (rename, delete, new data).
  useEffect(() => {
    if (selected && assignments.some(a => a.name === selected)) return;
    setSelected(assignments[0]?.name ?? null);
  }, [assignments, selected]);

  useEffect(() => {
    if (!isOpen) {
      setRenaming(null);
      setQuery('');
    }
  }, [isOpen]);

  useEffect(() => {
    setRenaming(null);
    setShowCompleted(false);
  }, [selected]);

  const current = assignments.find(a => a.name === selected) ?? null;

  const pendingTasks = useMemo(() => {
    if (!current) return [];
    return current.tasks
      .filter(task => !task.completed)
      .sort((a, b) => {
        const da = getDeadline(a);
        const db = getDeadline(b);
        if (!da && !db) return 0;
        if (!da) return 1;
        if (!db) return -1;
        return new Date(da).getTime() - new Date(db).getTime();
      });
  }, [current]);

  const completedTasks = useMemo(() => {
    if (!current) return [];
    return current.tasks
      .filter(task => task.completed)
      .sort((a, b) => new Date(b.completed_at ?? 0).getTime() - new Date(a.completed_at ?? 0).getTime());
  }, [current]);

  const formatDate = (iso: string) => {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.valueOf())) return null;
    return parsed.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' });
  };

  const isOverdue = (iso: string) => {
    const due = new Date(iso);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return due.getTime() < today.getTime();
  };

  const handleRename = async () => {
    if (!current || renaming === null) return;
    const newName = renaming.trim();
    if (!newName || newName === current.name) {
      setRenaming(null);
      return;
    }
    const merging = assignments.some(a => a.name === newName);
    const affected = current.tasks;

    // Optimistic: update the UI now, roll back if the database refuses.
    setSaving(true);
    affected.forEach(task => updateTaskSuccess({ ...task, assignment: newName }));
    setSelected(newName);
    setRenaming(null);
    try {
      await TaskService.batchUpdateTasks(affected.map(task => String(task.id)), { assignment: newName });
      toast.success(t(merging ? 'assignments.merged' : 'assignments.renamed', { name: newName }));
    } catch (err) {
      console.error('ManageAssignmentsModal: rename failed', err);
      affected.forEach(task => updateTaskSuccess(task));
      setSelected(current.name);
      toast.error(t('assignments.error'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!current) return;
    setConfirmDelete(false);
    setSaving(true);
    try {
      await TaskService.batchDeleteTasks(current.tasks.map(task => String(task.id)));
      current.tasks.forEach(task => deleteTaskSuccess(String(task.id)));
      toast.success(t('assignments.deleted', { name: current.name }));
    } catch (err) {
      console.error('ManageAssignmentsModal: delete failed', err);
      toast.error(t('assignments.error'));
    } finally {
      setSaving(false);
    }
  };

  const sectionTitle = 'text-xs font-semibold uppercase tracking-wide text-(--text-secondary)';

  return (
    <>
      <BaseModal isOpen={isOpen} onClose={onClose} title={t('assignments.title')} maxWidth="max-w-4xl">
        {assignments.length === 0 ? (
          <div className="flex flex-col items-center text-center py-10 px-4">
            <BookOpen size={40} className="text-(--text-secondary) mb-3" />
            <p className="text-lg font-semibold text-(--text-primary)">{t('assignments.emptyTitle')}</p>
            <p className="mt-1 max-w-sm text-sm text-(--text-secondary)">{t('assignments.emptyText')}</p>
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row gap-5 lg:min-h-[420px]">
            {/* Assignment list */}
            <div className="lg:w-2/5 flex flex-col gap-3 min-w-0">
              {assignments.length > 5 && (
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-(--text-secondary) pointer-events-none" />
                  <input
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder={t('assignments.search')}
                    className="w-full pl-9 pr-3 py-2 rounded-lg border-2 border-(--border-primary) bg-(--bg-secondary) text-sm text-(--text-primary) placeholder-(--text-secondary) focus:outline-none focus:border-(--accent-primary)"
                  />
                </div>
              )}
              <ul className="space-y-1.5 lg:max-h-[460px] max-h-64 overflow-y-auto pr-1" role="listbox" aria-label={t('assignments.title')}>
                {visible.length === 0 && (
                  <li className="py-6 text-center text-sm text-(--text-secondary)">{t('assignments.noResults', { q: query.trim() })}</li>
                )}
                {visible.map(a => {
                  const isSelected = a.name === selected;
                  const progress = a.tasks.length ? Math.round((a.done / a.tasks.length) * 100) : 0;
                  return (
                    <li key={a.name}>
                      <button
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => setSelected(a.name)}
                        className={`w-full text-left rounded-xl border-2 px-3.5 py-3 transition-colors ${
                          isSelected
                            ? 'border-(--accent-primary) bg-(--accent-primary)/5'
                            : 'border-(--border-primary) hover:border-(--accent-primary)/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`min-w-0 truncate font-semibold ${isSelected ? 'text-(--accent-primary)' : 'text-(--text-primary)'}`}>
                            {a.name}
                          </span>
                          {a.pending > 0 && (
                            <span className="shrink-0 text-xs font-medium text-(--text-secondary)">
                              {t('assignments.pendingCount', { count: a.pending })}
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <div className="h-1.5 flex-1 rounded-full bg-(--border-primary) overflow-hidden" aria-hidden="true">
                            <div className="h-full rounded-full bg-(--accent-primary) transition-[width]" style={{ width: `${progress}%` }} />
                          </div>
                          <span className="shrink-0 text-xs tabular-nums text-(--text-secondary)">
                            {a.done}/{a.tasks.length}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Detail */}
            <div className="lg:w-3/5 min-w-0 rounded-xl border-2 border-(--border-primary) p-4 sm:p-5 flex flex-col">
              {current ? (
                <>
                  <div className="flex items-start gap-2 mb-4">
                    {renaming !== null ? (
                      <form
                        className="flex flex-1 items-center gap-1.5 min-w-0"
                        onSubmit={e => { e.preventDefault(); void handleRename(); }}
                      >
                        <input
                          value={renaming}
                          onChange={e => setRenaming(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setRenaming(null); } }}
                          maxLength={80}
                          autoFocus
                          aria-label={t('assignments.rename')}
                          className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border-2 border-(--accent-primary) bg-(--bg-secondary) text-lg font-semibold text-(--text-primary) focus:outline-none"
                        />
                        <button type="submit" disabled={!renaming.trim()} className={`${iconButton} text-(--accent-primary) hover:bg-(--accent-primary)/10`} title={t('common.save')} aria-label={t('common.save')}>
                          <Check size={18} />
                        </button>
                        <button type="button" onClick={() => setRenaming(null)} className={`${iconButton} text-(--text-secondary) hover:text-(--text-primary) hover:bg-(--bg-secondary)`} title={t('common.cancel')} aria-label={t('common.cancel')}>
                          <X size={18} />
                        </button>
                      </form>
                    ) : (
                      <>
                        <div className="flex-1 min-w-0">
                          <h3 className="text-lg font-semibold text-(--text-primary) truncate">{current.name}</h3>
                          <p className="text-sm text-(--text-secondary)">
                            {t('assignments.taskCount', { count: current.tasks.length })} · {t('assignments.pendingCount', { count: current.pending })} · {t('assignments.doneCount', { count: current.done })}
                          </p>
                        </div>
                        <button
                          onClick={() => setRenaming(current.name)}
                          disabled={saving}
                          className={`${iconButton} text-(--text-secondary) hover:text-(--accent-primary) hover:bg-(--accent-primary)/10`}
                          title={t('assignments.rename')}
                          aria-label={t('assignments.rename')}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          onClick={() => setConfirmDelete(true)}
                          disabled={saving}
                          className={`${iconButton} text-(--text-secondary) hover:text-red-500 hover:bg-red-500/10`}
                          title={t('assignments.delete')}
                          aria-label={t('assignments.delete')}
                        >
                          <Trash2 size={16} />
                        </button>
                      </>
                    )}
                  </div>
                  {renaming !== null && renaming.trim() !== current.name && assignments.some(a => a.name === renaming.trim()) && (
                    <p className="-mt-2 mb-3 text-xs text-(--text-secondary)">{t('assignments.mergeHint', { name: renaming.trim() })}</p>
                  )}

                  {/* Pending */}
                  <section className="mb-5">
                    <h4 className={`${sectionTitle} mb-2`}>
                      {t('assignments.pending')} <span className="font-normal">({pendingTasks.length})</span>
                    </h4>
                    {pendingTasks.length === 0 ? (
                      <p className="text-sm text-(--text-secondary)">{t('assignments.noPending')}</p>
                    ) : (
                      <ul className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                        {pendingTasks.map(task => {
                          const deadline = getDeadline(task);
                          const dueLabel = deadline ? formatDate(deadline) : null;
                          const overdue = deadline ? isOverdue(deadline) : false;
                          const statusCfg = task.status ? getTaskStatusConfig(task.status) : null;
                          return (
                            <li key={task.id} className="flex items-center justify-between gap-3 rounded-lg border border-(--border-primary) px-3 py-2">
                              <span className="min-w-0 truncate text-sm font-medium text-(--text-primary)">
                                {task.title || t('assignments.untitled')}
                              </span>
                              <span className="flex shrink-0 items-center gap-2 text-xs">
                                {statusCfg && statusCfg.id !== 'todo' && (
                                  <span className={statusCfg.textColor}>{statusCfg.label}</span>
                                )}
                                {dueLabel && (
                                  <span className={`font-medium whitespace-nowrap ${overdue ? 'text-red-500' : 'text-(--text-secondary)'}`}>
                                    {overdue ? `${t('common.overdue')} · ${dueLabel}` : t('assignments.due', { date: dueLabel })}
                                  </span>
                                )}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>

                  {/* Completed: collapsed by default, it's history */}
                  <section>
                    <button
                      onClick={() => setShowCompleted(v => !v)}
                      disabled={completedTasks.length === 0}
                      aria-expanded={showCompleted}
                      className={`${sectionTitle} flex items-center gap-1 hover:text-(--text-primary) transition-colors disabled:hover:text-(--text-secondary)`}
                    >
                      {completedTasks.length > 0 && (
                        <ChevronDown size={14} className={`transition-transform ${showCompleted ? '' : '-rotate-90'}`} />
                      )}
                      {t('assignments.completed')} <span className="font-normal">({completedTasks.length})</span>
                    </button>
                    {showCompleted && (
                      <ul className="mt-2 space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {completedTasks.map(task => (
                          <li key={task.id} className="flex items-center justify-between gap-3 rounded-lg px-3 py-1.5">
                            <span className="min-w-0 truncate text-sm text-(--text-secondary) line-through">
                              {task.title || t('assignments.untitled')}
                            </span>
                            {task.completed_at && (
                              <span className="shrink-0 text-xs text-(--text-secondary) whitespace-nowrap">
                                {formatDate(task.completed_at)}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 text-(--text-secondary)">
                  <BookOpen size={28} />
                  <p className="text-sm">{t('assignments.selectHint')}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </BaseModal>

      {confirmDelete && current && (
        <DeleteCompletedModal
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => void handleDelete()}
          message={t('assignments.deleteConfirm', { name: current.name, count: current.tasks.length })}
          confirmButtonText={t('assignments.deleteButton')}
        />
      )}
    </>
  );
};

export default ManageAssignmentsModal;
