import { FC, Suspense, useEffect, useMemo } from "react";

import { AdminDashboard, FocusWidgetPage, HabitsPage, Notes, SessionPage, StatsPage, TasksPage, preloadTabs } from "@/appPages";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { IS_EMBED_DEMO } from "@/features/demo/embed";
import PageLoader from "@/shared/components/ui/PageLoader";
import { NavigationProvider, useNavigation } from "@/shared/context/NavigationContext";
import { useFetchTasks, useTasksOnly, useWorkspace, useWorkspaceActions } from "@/store/appStore";
import type { Workspace } from "@/types/workspace";
import FloatingFooter from "@/shared/components/layout/FloatingFooter";
import TourManager from "@/features/onboarding/TourManager";
import Settings from "@/features/settings/modals/Settings";
import { warnNotificationsBlocked } from "@/shared/utils/desktopNotifications";
import { initCrossTabSync } from "@/shared/utils/crossTabSync";
import { useRemoteSessionSync } from "@/features/session/remoteSessionSync";
import { useFriendManagement } from "@/features/profile/hooks/useFriendManagement";
import { useWorkspaceLoader } from "@/features/workspaces/hooks/useWorkspaceLoader";
import FloatingTimerPlayer from "@/features/session/components/FloatingTimerPlayer";
import DemoBanner from "@/features/demo/DemoBanner";
import Navbar from "@/shared/components/layout/Sidebar";
import { useSubjectColorSync } from "@/features/tasks/subjectColors";
import ThirdSessionQuestion from "@/features/feedback/ThirdSessionQuestion";
import { trackActiveDay } from "@/lib/usage";

// -------------------------
// PageContent component
// -------------------------
// Floating footer island hidden to give pages the full screen (its features live in the navbar and
// Settings → About); the code is kept, flip to true to bring it back.
const SHOW_FLOATING_FOOTER: boolean = false;

const PageContent: FC = () => {
  const { activePage, isSettingsOpen, closeSettings } = useNavigation();
  const { workspaces, currentWorkspace: activeWorkspace } = useWorkspace();
  const tasks = useTasksOnly();
  const { setCurrentWorkspace, setWorkspaces } = useWorkspaceActions();
  const fetchTasks = useFetchTasks();
  const { user } = useAuth();
  const { friends } = useFriendManagement(user?.id);
  // One study session, live on all of this user's devices
  useRemoteSessionSync(IS_EMBED_DEMO ? null : user?.id);
  // Subject colors follow the user across devices
  useSubjectColorSync(IS_EMBED_DEMO ? null : user?.id);
  useWorkspaceLoader();

  // Days the user opened the app (7-day return). Again on refocus: the PWA can stay open for days
  const userId = user?.id;
  useEffect(() => {
    if (IS_EMBED_DEMO || !userId) return;
    const record = () => {
      if (document.visibilityState === "visible") void trackActiveDay(userId);
    };
    record();
    document.addEventListener("visibilitychange", record);
    return () => document.removeEventListener("visibilitychange", record);
  }, [userId]);
  
  // Workspace handlers
  const handleSelectWorkspace = (ws: Workspace) => {
    setCurrentWorkspace(ws);
    localStorage.setItem('activeWorkspaceId', String(ws.id));
  };
  
  const handleCreateWorkspace = (newWorkspace: Workspace) => {
    setWorkspaces([...workspaces, newWorkspace]);
  };
  
  const handleEditWorkspace = (updatedWorkspace: Workspace) => {
    setWorkspaces(workspaces.map((ws: Workspace) => ws.id === updatedWorkspace.id ? updatedWorkspace : ws));
    if (activeWorkspace?.id === updatedWorkspace.id) {
      setCurrentWorkspace(updatedWorkspace);
    }
  };
  
  const handleDeleteWorkspace = (workspaceId: Workspace['id']) => {
    const updatedWorkspaces = workspaces.filter((ws: Workspace) => ws.id !== workspaceId);
    setWorkspaces(updatedWorkspaces);
    if (activeWorkspace?.id === workspaceId) {
      const newActiveWorkspace = updatedWorkspaces.length > 0 ? updatedWorkspaces[0] ?? null : null;
      setCurrentWorkspace(newActiveWorkspace);
    }
  };

  const refreshWorkspaces = () => {
    fetchTasks(undefined, true);
  };

  // Calcula el número de tasks por workspace (solo incompletas)
  const workspacesWithTaskCount = useMemo(() => (Array.isArray(workspaces) ? workspaces : []).map(ws => {
    const taskCount = tasks.filter(task => {
      return task.workspace_id === ws.id && !task.completed;
    }).length;
    return {
      ...ws,
      taskCount
    };
  }), [workspaces, tasks]);

  // Focus widget page should occupy full screen without navbar
  if (activePage === 'focusWidget') {
    return (
      <>
        <Suspense fallback={<PageLoader fullScreen />}>
          <FocusWidgetPage />
        </Suspense>
        <Settings
          isOpen={isSettingsOpen}
          onClose={closeSettings} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-(--bg-primary) w-full overflow-x-clip flex flex-col">
      {!IS_EMBED_DEMO && <DemoBanner />}
      <Navbar />
      <main className="min-w-0 flex-1 relative">
        <Suspense fallback={<PageLoader />}>
          {/* Navbar is in normal flow, so no top offset is needed to clear it.
              Pages get one uniform top gap here; full-bleed pages (notes) opt out. */}
          {/* Keyed by page so the staggered reveal replays on every tab change */}
          <div key={activePage} className={`overflow-x-hidden ${SHOW_FLOATING_FOOTER ? 'mb-(--footer-h)' : ''} ${activePage === 'notes' ? '' : activePage === 'session' ? 'page-gutter pt-px pb-6 lg:pb-0' : 'page-gutter pt-px pb-6'}`}>
            {activePage === 'session' && <SessionPage />}

            {activePage === 'tasks' && (
              <TasksPage />
            )}

            {activePage === 'analytics' && <StatsPage />}

            {activePage === 'habits' && <HabitsPage />}

            {activePage === 'notes' && <Notes />}

            {activePage === 'admin' && <AdminDashboard />}
          </div>
        </Suspense>
      </main>
      {SHOW_FLOATING_FOOTER && <FloatingFooter
        workspaces={workspacesWithTaskCount}
        activeWorkspace={activeWorkspace}
        onSelectWorkspace={handleSelectWorkspace}
        onCreateWorkspace={handleCreateWorkspace}
        onEditWorkspace={handleEditWorkspace}
        onDeleteWorkspace={handleDeleteWorkspace}
        onRefreshWorkspaces={refreshWorkspaces}
        friends={friends}
        {...(user?.id && { currentUserId: user.id })}
      />}
      <Settings
        isOpen={isSettingsOpen}
        onClose={closeSettings} />
      {!IS_EMBED_DEMO && userId && <ThirdSessionQuestion />}
    </div>
  );
};

const AppShell: FC = () => {
  // Fetch the other tabs once the current one has had time to load
  useEffect(() => {
    if (IS_EMBED_DEMO) return;
    const timer = setTimeout(preloadTabs, 2000);
    return () => clearTimeout(timer);
  }, []);

  // Bridge timer sync events across open tabs/windows (BroadcastChannel)
  // (not in the landing-page demo, whose timers must stay out of the visitor's real ones)
  useEffect(() => {
    if (IS_EMBED_DEMO) return;
    initCrossTabSync();
  }, []);

  // Ask for notification permission only inside the app — never on landing pages
  useEffect(() => {
    if (IS_EMBED_DEMO) return;
    const requestNotificationPermission = async (): Promise<void> => {
      if (typeof window === "undefined") {
        return;
      }

      if (!("Notification" in window)) {
        return;
      }

      if (Notification.permission === "default") {
        const permissionRequested = localStorage.getItem("notificationPermissionRequested");

        if (!permissionRequested) {
          try {
            await Notification.requestPermission();
            localStorage.setItem("notificationPermissionRequested", "true");
          } catch (error) {
            console.error("Notification permission request failed:", error);
          }
        }
      } else if (Notification.permission === "denied") {
        // Warn once per session that desktop notifications won't fire
        if (!sessionStorage.getItem("notificationsBlockedWarned")) {
          sessionStorage.setItem("notificationsBlockedWarned", "true");
          warnNotificationsBlocked();
        }
      }
    };

    requestNotificationPermission();
  }, []);

  return (
    <NavigationProvider>
      <TourManager>
        <PageContent />
        <FloatingTimerPlayer />
      </TourManager>
    </NavigationProvider>
  );
};

export default AppShell;
