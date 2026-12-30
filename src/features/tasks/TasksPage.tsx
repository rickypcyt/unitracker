import { usePersistentState } from '@/shared/hooks/usePersistentState';
import { Plus } from 'lucide-react';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useFetchTasks, useWorkspace, useWorkspaceActions } from '@/store/appStore';

import { Helmet } from "react-helmet-async";
import { KanbanBoard } from '@/features/tasks/components/KanbanBoard';
import DemoTaskModal from '@/features/demo/DemoTaskModal';
import { isDemoExplore } from '@/features/demo/demoExplore';
import LoginPromptModal from '@/features/auth/modals/LoginPromptModal';
import TaskFormManager from '@/features/tasks/components/TaskFormManager';
import ColumnCountSelect, { type ColumnCount } from '@/features/tasks/components/ColumnCountSelect';
import WorkspaceCreateModal from '@/features/workspaces/modals/WorkspaceCreateModal';
import WorkspaceSelector from '@/features/workspaces/components/WorkspaceSelector';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useNavigation } from '@/shared/context/NavigationContext';

// Mobile workspace selector hidden: the navbar has one on every size. Flip to true to bring it back.
const SHOW_MOBILE_WORKSPACE_SELECTOR: boolean = false;

const TasksPage = memo(() => {
  const { activePage } = useNavigation();
  const isVisible = activePage === 'tasks';
  const [showTaskForm, setShowTaskForm] = usePersistentState('tasksPage:taskForm', false);
  const [columnCount, setColumnCount] = useState<ColumnCount>(() => {
    const saved = localStorage.getItem('taskPageColumnCount');
    return (Number(saved) as ColumnCount) || 4;
  });
  const { isLoggedIn } = useAuth();
  const [isLoginPromptOpen, setIsLoginPromptOpen] = useState(false);
  const [showWorkspaceModal, setShowWorkspaceModal] = usePersistentState('tasksPage:workspaceModal', false);
  const [showDemoTask, setShowDemoTask] = useState(false);

  // Use Zustand selectors
  const { workspaces, currentWorkspace: activeWorkspace } = useWorkspace();
  const { setCurrentWorkspace } = useWorkspaceActions();
  const fetchTasks = useFetchTasks();
  const lastWheelSwitchRef = useRef(0);

  // Touch swipe refs and state
  const touchStartX = useRef(0);
  const touchEndX = useRef(0);
  const touchStartY = useRef(0);
  const touchEndY = useRef(0);

  useEffect(() => {
    // Fetch tasks when page becomes visible
    if (isVisible) {
      fetchTasks(activeWorkspace?.id);
    }

    // Touch event listeners for swipe navigation between workspaces
    if (isVisible) {
      window.addEventListener('touchstart', handleTouchStart, { passive: true });
      window.addEventListener('touchend', handleTouchEnd, { passive: true });
    }

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, [activeWorkspace?.id, isVisible, fetchTasks]);

  const handleAddTask = () => {
    if (!isLoggedIn) {
      // "Let me look around first" users can try a temporary task before being asked to sign in
      if (isDemoExplore()) setShowDemoTask(true);
      else setIsLoginPromptOpen(true);
      return;
    }
    if (!workspaces || workspaces.length === 0) {
      setShowWorkspaceModal(true);
      return;
    }
    setShowTaskForm(true);
  };

  useEffect(() => {
    const handleQuickAdd = () => handleAddTask();
    window.addEventListener('quickAddTask', handleQuickAdd);
    return () => window.removeEventListener('quickAddTask', handleQuickAdd);
  }, [handleAddTask]);

  useEffect(() => {
    const handleOpenWorkspaceModal = () => setShowWorkspaceModal(true);
    window.addEventListener('openWorkspaceModal', handleOpenWorkspaceModal);
    return () => window.removeEventListener('openWorkspaceModal', handleOpenWorkspaceModal);
  }, [setShowWorkspaceModal]);

  // Arriving from the session page's "+" button: open the new-task flow right away
  const addTaskRef = useRef(handleAddTask);
  addTaskRef.current = handleAddTask;
  useEffect(() => {
    if (!isVisible) return;
    let pendingOpen = false;
    try {
      pendingOpen = sessionStorage.getItem('openAddTaskOnMount') === '1';
      if (pendingOpen) sessionStorage.removeItem('openAddTaskOnMount');
    } catch { /* storage unavailable */ }
    if (!pendingOpen) return;
    const timer = setTimeout(() => addTaskRef.current(), 400);
    return () => clearTimeout(timer);
  }, [isVisible]);

  const handleColumnCountChange = (count: ColumnCount) => {
    setColumnCount(count);
    localStorage.setItem('taskPageColumnCount', String(count));
  };

  const handleCloseTaskForm = () => {
    setShowTaskForm(false);
  };

  const handleWorkspaceCreated = () => {
    setShowWorkspaceModal(false);
    setShowTaskForm(true);
  };

  // Mouse wheel switches between workspaces (left: previous, right: next)
  const handleWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    if (!workspaces || workspaces.length <= 1 || !activeWorkspace) return;

    const threshold = 10; // ignore tiny trackpad deltas
    // Only proceed if swiping right (deltaX > 0)
    if (e.deltaX < threshold) return;

    const now = Date.now();
    if (now - lastWheelSwitchRef.current < 350) return; // throttle rapid wheel events

    e.preventDefault();
    e.stopPropagation();

    const currentIndex = workspaces.findIndex(ws => ws.id === activeWorkspace.id);
    if (currentIndex === -1) return;

    // Only move to the next workspace (right)
    const nextIndex = (currentIndex + 1) % workspaces.length;
    const nextWorkspace = workspaces[nextIndex];

    if (nextWorkspace && nextWorkspace.id !== activeWorkspace.id) {
      try { localStorage.setItem('activeWorkspaceId', nextWorkspace.id); } catch {}
      setCurrentWorkspace(nextWorkspace);
      lastWheelSwitchRef.current = now;
    }
  }, [workspaces, activeWorkspace, setCurrentWorkspace]);

  // Touch swipe switches between workspaces
  const handleTouchStart = useCallback((e: TouchEvent) => {
    touchStartX.current = e.changedTouches[0]?.screenX || 0;
    touchStartY.current = e.changedTouches[0]?.screenY || 0;
  }, []);

  const handleTouchEnd = useCallback((e: TouchEvent) => {
    touchEndX.current = e.changedTouches[0]?.screenX || 0;
    touchEndY.current = e.changedTouches[0]?.screenY || 0;

    const diffX = touchEndX.current - touchStartX.current;
    const diffY = touchEndY.current - touchStartY.current;

    // Only handle horizontal swipes (ignore vertical swipes)
    if (Math.abs(diffY) > Math.abs(diffX)) return;

    const threshold = 60; // minimum swipe distance
    if (Math.abs(diffX) < threshold) return;

    if (!workspaces || workspaces.length <= 1 || !activeWorkspace) return;

    const now = Date.now();
    if (now - lastWheelSwitchRef.current < 350) return; // throttle rapid gestures

    const currentIndex = workspaces.findIndex(ws => ws.id === activeWorkspace.id);
    if (currentIndex === -1) return;

    let nextWorkspace;
    if (diffX > 0) {
      // Swipe right: previous workspace
      const prevIndex = currentIndex === 0 ? workspaces.length - 1 : currentIndex - 1;
      nextWorkspace = workspaces[prevIndex];
    } else {
      // Swipe left: next workspace
      const nextIndex = (currentIndex + 1) % workspaces.length;
      nextWorkspace = workspaces[nextIndex];
    }

    if (nextWorkspace && nextWorkspace.id !== activeWorkspace.id) {
      try { localStorage.setItem('activeWorkspaceId', nextWorkspace.id); } catch {}
      setCurrentWorkspace(nextWorkspace);
      lastWheelSwitchRef.current = now;
    }
  }, [workspaces, activeWorkspace, setCurrentWorkspace]);

  if (!isVisible) {
    return null;
  }

  return (
    <>
      <Helmet>
        <title>Task Management and Kanban Board | UniTracker 2026</title>
        <meta
          name="description"
          content="Task management app for students. Organize assignments, track progress with Kanban boards, and manage study tasks efficiently."
        />
        <meta
          name="keywords"
          content="task management, kanban board, assignment tracker, study tasks, project management, student planner, todo list"
        />
        <meta property="og:title" content="Task Management and Kanban Board | UniTracker 2026" />
        <meta
          property="og:description"
          content="Task management app for students. Organize assignments, track progress with Kanban boards, and manage study tasks efficiently."
        />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://www.unitracker.me/tasks" />
        <link rel="canonical" href="https://www.unitracker.me/tasks" />
      </Helmet>
      <div className="tasks-ui w-full px-(--content-inset) pb-24 relative z-0" onWheel={handleWheel}>
      {/* Mobile Workspace Selector */}
      {SHOW_MOBILE_WORKSPACE_SELECTOR && (
        <div className="sm:hidden w-full mb-4">
          <WorkspaceSelector />
        </div>
      )}
      
      {/* No toolbar: the columns start right under the navbar; the column count lives by the + button */}
      <h1 className="sr-only">Tasks</h1>

      <KanbanBoard columnCount={columnCount} />
      {/* Floating bar, bottom-left: "+ Add task", then the column count (Completed tasks sits bottom-right) */}
      <div className="fixed bottom-[calc(5rem+var(--footer-h,0px))] left-3 z-50 flex flex-row items-center gap-2 sm:bottom-[calc(1.5rem+var(--footer-h,0px))] sm:left-6">
        <button
          data-tour="add-task"
          onClick={handleAddTask}
          className="relative flex h-12 items-center gap-2 rounded-full border border-(--text-primary)/15 bg-(--bg-primary) shadow-xl shadow-black/30 px-5 text-[17px] font-semibold tracking-tight text-(--accent-primary) sm:h-14"
          aria-label="Add new task"
        >
          <Plus size={20} strokeWidth={2.5} />
          Add task
        </button>
        <div className="hidden sm:block">
          <ColumnCountSelect value={columnCount} onChange={handleColumnCountChange} />
        </div>
      </div>
      {/* Task Form Modal */}
      {showTaskForm && (
        <TaskFormManager
          onClose={handleCloseTaskForm}
          onTaskCreated={() => {
            fetchTasks(activeWorkspace?.id);
            handleCloseTaskForm();
          }}
        />
      )}
      {/* Workspace Create Modal */}
      {showWorkspaceModal && (
        <WorkspaceCreateModal
          isOpen={showWorkspaceModal}
          onClose={() => setShowWorkspaceModal(false)}
          onWorkspaceCreated={handleWorkspaceCreated}
        />
      )}
      <DemoTaskModal
        isOpen={showDemoTask}
        onClose={() => setShowDemoTask(false)}
        workspaceId={
          activeWorkspace?.id?.startsWith('demo-ws-') ? activeWorkspace.id : workspaces?.[0]?.id ?? 'demo-ws-1'
        }
      />
      {/* Login Prompt Modal */}
      <LoginPromptModal
        isOpen={isLoginPromptOpen}
        onClose={() => setIsLoginPromptOpen(false)}
      />
    </div>
    </>
  );
});

TasksPage.displayName = 'TasksPage';

export default TasksPage; 