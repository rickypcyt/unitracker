import { BookOpen, Check, ChevronDown, Pencil, Search, Trash2, X } from 'lucide-react';
import { useSubjectColorStore } from '@/features/tasks/subjectColors';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { useAuth } from '@/features/auth/hooks/useAuth';
import BaseModal from '@/shared/components/modals/BaseModal';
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

const iconButton = 'flex size-8 items-center justify-center rounded-full disabled:opacity-50';

const ManageAssignmentsModal: React.FC<ManageAssignmentsModalProps> = ({ isOpen, onClose }) => {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const deleteTaskSuccess = useDeleteTaskSuccess();
  const updateTaskSuccess = useUpdateTaskSuccess();
  const { tasks } = useTasks();
  const subjectColors = useSubjectColorStore(state => state.colors);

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

  const caption = 'mb-2 px-1 text-[15px] font-semibold tracking-tight text-(--text-secondary)';
  const group = 'overflow-hidden rounded-3xl border border-(--text-primary)/15 divide-y divide-(--text-primary)/10';

  return (
    <>
      <BaseModal
        isOpen={isOpen}
        onClose={onClose}
        title={t('assignments.title')}
        maxWidth="max-w-4xl"
        padding="none"
        height="h-[min(85dvh,42rem)]"
        className="overflow-hidden"
        closeFooter
      >
        {assignments.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 py-10 text-center">
            <BookOpen size={36} className="mb-3 text-(--text-secondary)" />
            <p className="text-[20px] font-semibold tracking-tight text-(--text-primary)">{t('assignments.emptyTitle')}</p>
            <p className="mt-1 max-w-sm text-[15px] tracking-tight text-(--text-secondary)">{t('assignments.emptyText')}</p>
          </div>
        ) : (
          // Side panel (search + list) | detail of the selected assignment
          <div className="flex h-full min-h-0 flex-col sm:flex-row">
            <div className="flex min-h-0 shrink-0 flex-col gap-3 border-(--text-primary)/10 p-3 max-sm:max-h-[40%] max-sm:border-b sm:w-72 sm:border-r sm:p-4">
              {assignments.length > 5 && (
                <div className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-(--text-primary)/6 px-3 ring-2 ring-inset ring-transparent focus-within:ring-(--accent-primary)/50">
                  <Search size={15} className="shrink-0 text-(--text-secondary)" />
                  <input
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder={t('assignments.search')}
                    className="min-w-0 flex-1 border-none bg-transparent text-[17px] font-medium tracking-tight text-(--text-primary) placeholder:text-(--text-secondary)/60 outline-none!"
                  />
                </div>
              )}
              <ul className="-mx-1 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-1" role="listbox" aria-label={t('assignments.title')}>
                {visible.length === 0 && (
                  <li className="py-6 text-center text-[15px] tracking-tight text-(--text-secondary)">{t('assignments.noResults', { q: query.trim() })}</li>
                )}
                {visible.map(a => {
                  const isSelected = a.name === selected;
                  const color = subjectColors[a.name];
                  return (
                    <li key={a.name}>
                      <button
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => setSelected(a.name)}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-(--text-primary)/6"
                      >
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color ?? 'color-mix(in srgb, var(--text-primary) 25%, transparent)' }} />
                        <span className={`min-w-0 flex-1 truncate text-[17px] font-semibold tracking-tight ${isSelected ? 'text-(--accent-primary)' : 'text-(--text-primary)'}`}>
                          {a.name}
                        </span>
                        <span className="shrink-0 text-[13px] font-semibold tabular-nums tracking-tight text-(--text-secondary)">
                          {a.done}/{a.tasks.length}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Detail */}
            <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
              {current ? (
                <div className="flex flex-col gap-5">
                  {/* Name (rename inline) + actions */}
                  <div className="flex items-start gap-2 px-1">
                    {renaming !== null ? (
                      <form className="flex min-w-0 flex-1 items-center gap-1" onSubmit={e => { e.preventDefault(); void handleRename(); }}>
                        <input
                          value={renaming}
                          onChange={e => setRenaming(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setRenaming(null); } }}
                          maxLength={80}
                          autoFocus
                          aria-label={t('assignments.rename')}
                          className="min-w-0 flex-1 rounded-xl border-none bg-(--text-primary)/6 px-3 py-1.5 text-[24px] font-semibold tracking-tight text-(--text-primary) outline-none ring-2 ring-inset ring-(--accent-primary)/50"
                        />
                        <button type="submit" disabled={!renaming.trim()} className={`${iconButton} text-(--accent-primary)`} title={t('common.save')} aria-label={t('common.save')}>
                          <Check size={19} strokeWidth={2.5} />
                        </button>
                        <button type="button" onClick={() => setRenaming(null)} className={`${iconButton} text-(--text-secondary) hover:text-(--text-primary)`} title={t('common.cancel')} aria-label={t('common.cancel')}>
                          <X size={19} />
                        </button>
                      </form>
                    ) : (
                      <>
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-[26px] font-semibold leading-tight tracking-tight text-(--text-primary)">{current.name}</h3>
                        </div>
                        <button onClick={() => setRenaming(current.name)} disabled={saving} className={`${iconButton} text-(--text-secondary) hover:text-(--text-primary)`} title={t('assignments.rename')} aria-label={t('assignments.rename')}>
                          <Pencil size={17} />
                        </button>
                        <button onClick={() => setConfirmDelete(true)} disabled={saving} className={`${iconButton} text-(--text-secondary) hover:text-red-500`} title={t('assignments.delete')} aria-label={t('assignments.delete')}>
                          <Trash2 size={17} />
                        </button>
                      </>
                    )}
                  </div>
                  {renaming !== null && renaming.trim() !== current.name && assignments.some(a => a.name === renaming.trim()) && (
                    <p className="-mt-3 px-1 text-[13px] tracking-tight text-(--text-secondary)">{t('assignments.mergeHint', { name: renaming.trim() })}</p>
                  )}

                  {/* Numbers */}
                  <div className="overflow-hidden rounded-3xl border border-(--text-primary)/15">
                    <div className="-mr-px grid grid-cols-3 *:border-r *:border-(--text-primary)/10">
                      {[
                        { label: t('assignments.tasksLabel', { defaultValue: 'Tasks' }), value: current.tasks.length },
                        { label: t('assignments.pending'), value: current.pending },
                        { label: t('assignments.completed'), value: current.done },
                      ].map(({ label, value }) => (
                        <div key={label} className="flex flex-col items-center justify-center gap-0.5 px-3 py-3.5 text-center">
                          <span className="text-[13px] font-semibold tracking-tight text-(--text-secondary)">{label}</span>
                          <span className="text-[24px] font-semibold leading-tight tracking-tight tabular-nums text-(--text-primary)">{value}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Pending */}
                  <section>
                    <h4 className={caption}>{t('assignments.pending')}</h4>
                    {pendingTasks.length === 0 ? (
                      <p className="px-1 text-[15px] tracking-tight text-(--text-secondary)">{t('assignments.noPending')}</p>
                    ) : (
                      <ul className={group}>
                        {pendingTasks.map(task => {
                          const deadline = getDeadline(task);
                          const dueLabel = deadline ? formatDate(deadline) : null;
                          const overdue = deadline ? isOverdue(deadline) : false;
                          return (
                            <li key={task.id} className="flex items-center justify-between gap-3 px-5 py-3">
                              <span className="min-w-0 truncate text-[17px] font-semibold tracking-tight text-(--text-primary)">
                                {task.title || t('assignments.untitled')}
                              </span>
                              <span className="flex shrink-0 items-center gap-2 text-[14px] font-semibold tracking-tight">
                                {task.activetask && <span className="text-(--accent-primary)">Working on it</span>}
                                {dueLabel && (
                                  <span className={`whitespace-nowrap ${overdue ? 'text-red-400' : 'text-(--text-secondary)'}`}>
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
                  {completedTasks.length > 0 && (
                    <section>
                      <button
                        onClick={() => setShowCompleted(v => !v)}
                        aria-expanded={showCompleted}
                        className={`${caption} flex items-center gap-1.5 hover:text-(--text-primary)`}
                      >
                        <ChevronDown size={16} className={showCompleted ? '' : '-rotate-90'} />
                        {t('assignments.completed')}
                        <span className="tabular-nums">{completedTasks.length}</span>
                      </button>
                      {showCompleted && (
                        <ul className={group}>
                          {completedTasks.map(task => (
                            <li key={task.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                              <span className="min-w-0 truncate text-[15px] tracking-tight text-(--text-secondary) line-through">
                                {task.title || t('assignments.untitled')}
                              </span>
                              {task.completed_at && (
                                <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tracking-tight text-(--text-secondary)">
                                  {formatDate(task.completed_at)}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  )}
                </div>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-(--text-secondary)">
                  <BookOpen size={28} />
                  <p className="text-[15px] tracking-tight">{t('assignments.selectHint')}</p>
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
