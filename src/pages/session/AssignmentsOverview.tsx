import { usePersistentState } from '@/hooks/common/usePersistentState';
import { BookOpen, ChevronRight, Loader2, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFetchTasks, useTasksOnly, useTasksLoading, useWorkspace } from '@/store/appStore';
import { ALL_WORKSPACE_ID } from '@/hooks/tasks/useTaskBoard';
import { useAuth } from '@/hooks/auth/useAuth';
import { useNavigation } from '@/navigation/NavigationContext';

import AddAssignmentModal from './AddAssignmentModal';
import LoginPromptModal from '@/modals/auth/LoginPromptModal';
import TaskFormManager from '@/pages/tasks/TaskFormManager';
import WorkspaceCreateModal from '@/modals/workspaces/WorkspaceCreateModal';

type AssignmentSummary = {
  name: string;
  total: number;
  completed: number;
  pending: number;
};

const AssignmentsOverview = () => {
  const tasks = useTasksOnly();
  const tasksLoading = useTasksLoading();
  const { workspaces, currentWorkspace: activeWorkspace } = useWorkspace();
  const fetchTasks = useFetchTasks();
  const { isLoggedIn } = useAuth();
  const { navigateTo } = useNavigation();

  const [showAddModal, setShowAddModal] = usePersistentState('assignments:addModal', false);
  const [showTaskForm, setShowTaskForm] = usePersistentState('assignments:taskForm', false);
  const [pendingAssignment, setPendingAssignment] = usePersistentState<string | null>('assignments:taskForm:assignment', null);
  const [isLoginPromptOpen, setIsLoginPromptOpen] = useState(false);
  const [showWorkspaceModal, setShowWorkspaceModal] = useState(false);
  const hasFetchedRef = useRef(false);

  // Fetch tasks on mount if not cached (avoids showing empty state before data loads)
  useEffect(() => {
    if (isLoggedIn && !tasksLoading && tasks.length === 0 && !hasFetchedRef.current) {
      hasFetchedRef.current = true;
      fetchTasks(activeWorkspace?.id);
    }
  }, [isLoggedIn, activeWorkspace?.id]);

  const assignments = useMemo<AssignmentSummary[]>(() => {
    const filtered = activeWorkspace && activeWorkspace.id !== ALL_WORKSPACE_ID
      ? tasks.filter(t => t.workspace_id === activeWorkspace.id)
      : tasks;

    const grouped: Record<string, { total: number; completed: number }> = {};
    filtered.forEach(task => {
      const name = task.assignment || 'No Assignment';
      if (!grouped[name]) grouped[name] = { total: 0, completed: 0 };
      grouped[name].total++;
      if (task.completed) grouped[name].completed++;
    });

    return Object.entries(grouped)
      .map(([name, stats]) => ({
        name,
        total: stats.total,
        completed: stats.completed,
        pending: stats.total - stats.completed,
      }))
      .sort((a, b) => b.pending - a.pending || b.total - a.total);
  }, [tasks, activeWorkspace]);

  const [showAllAssignments, setShowAllAssignments] = useState(false);
  const visibleAssignments = useMemo(() => {
    const withPending = assignments.filter(a => a.pending > 0);
    const completed = assignments.filter(a => a.pending === 0);
    if (showAllAssignments) return assignments;
    return [...withPending, ...completed].slice(0, 6);
  }, [assignments, showAllAssignments]);

  const handleAddClick = () => {
    if (!isLoggedIn) {
      setIsLoginPromptOpen(true);
      return;
    }
    if (!workspaces || workspaces.length === 0) {
      setShowWorkspaceModal(true);
      return;
    }
    setShowAddModal(true);
  };

  const handleAddSubmit = (assignmentName: string) => {
    setShowAddModal(false);
    setPendingAssignment(assignmentName);
    setShowTaskForm(true);
  };

  const handleCloseTaskForm = () => {
    setShowTaskForm(false);
    setPendingAssignment(null);
  };

  const handleWorkspaceCreated = () => {
    setShowWorkspaceModal(false);
    setShowAddModal(true);
  };

  const handleAssignmentClick = () => {
    navigateTo('tasks');
  };

  const totalAssignments = assignments.length;
  const totalPending = assignments.reduce((sum, a) => sum + a.pending, 0);

  return (
    <>
      <div
        className="w-full dashboard-noise-card"
        style={{ padding: 'clamp(0.75rem, 0.6rem + 0.6vw, 1.25rem)' }}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <BookOpen size={18} className="text-(--accent-primary)" />
            <h2 className="font-semibold text-(--text-primary) text-base sm:text-lg">
              Assignments
            </h2>
            {totalAssignments > 0 && (
              <span className="text-sm text-(--text-secondary)">
                {totalAssignments} · {totalPending} pending
              </span>
            )}
          </div>
          <button
            onClick={handleAddClick}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-(--accent-primary)/10 text-(--accent-primary) hover:bg-(--accent-primary)/20 transition-colors text-sm"
          >
            <Plus size={16} />
            <span>Add</span>
          </button>
        </div>

        {tasksLoading ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Loader2 size={24} className="text-(--accent-primary) mb-2 animate-spin" />
            <p className="text-(--text-secondary) text-sm">
              Loading assignments...
            </p>
          </div>
        ) : assignments.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <BookOpen size={32} className="text-(--text-secondary) mb-2 opacity-50" />
            <p className="text-(--text-secondary) text-sm">
              No assignments yet. Click "Add" to create one.
            </p>
          </div>
        ) : (
          <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {visibleAssignments.map(assignment => {
              const progressPct =
                assignment.total > 0
                  ? Math.round((assignment.completed / assignment.total) * 100)
                  : 0;

              return (
                <div
                  key={assignment.name}
                  onClick={() => handleAssignmentClick()}
                  className="group cursor-pointer flex flex-col gap-2 bg-(--bg-secondary) border-2 border-(--border-primary) rounded-xl p-4 hover:border-(--accent-primary) hover:shadow-lg transition-all duration-200"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className="font-medium text-(--text-primary) truncate flex-1 text-sm"
                      title={assignment.name}
                    >
                      {assignment.name}
                    </h3>
                    <ChevronRight
                      size={16}
                      className="text-(--text-secondary) group-hover:text-(--accent-primary) transition-colors shrink-0"
                    />
                  </div>
                  <div className="flex items-center gap-3 text-xs text-(--text-secondary)">
                    {assignment.pending > 0 && (
                      <span className="flex items-center gap-1">
                        <span className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                        {assignment.pending} pending
                      </span>
                    )}
                    {assignment.completed > 0 && (
                      <span className="flex items-center gap-1">
                        <span className="w-1.5 h-1.5 bg-(--text-secondary) rounded-full" />
                        {assignment.completed} done
                      </span>
                    )}
                  </div>
                  {assignment.total > 0 && (
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 rounded-full bg-(--bg-primary) overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300 bg-(--accent-primary)"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      <span className="text-xs text-(--text-secondary) shrink-0 w-8 text-right">
                        {progressPct}%
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {assignments.length > 6 && (
            <button
              onClick={() => setShowAllAssignments(!showAllAssignments)}
              className="mt-3 text-sm text-(--accent-primary) hover:underline"
            >
              {showAllAssignments ? 'Show less' : `Show all (${assignments.length})`}
            </button>
          )}
          </>
        )}
      </div>

      {showAddModal && (
        <AddAssignmentModal
          existingAssignments={assignments.map(a => a.name)}
          onClose={() => setShowAddModal(false)}
          onSubmit={handleAddSubmit}
        />
      )}

      {showTaskForm && (
        <TaskFormManager
          initialAssignment={pendingAssignment}
          onClose={handleCloseTaskForm}
          onTaskCreated={() => {
            fetchTasks(activeWorkspace?.id);
            handleCloseTaskForm();
          }}
        />
      )}

      {showWorkspaceModal && (
        <WorkspaceCreateModal
          isOpen={showWorkspaceModal}
          onClose={() => setShowWorkspaceModal(false)}
          onWorkspaceCreated={handleWorkspaceCreated}
        />
      )}

      <LoginPromptModal
        isOpen={isLoginPromptOpen}
        onClose={() => setIsLoginPromptOpen(false)}
      />
    </>
  );
};

export default AssignmentsOverview;
