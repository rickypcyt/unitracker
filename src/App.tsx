import { AuthProvider, useAuth } from "@/features/auth/hooks/useAuth";
import { FC, ReactNode, Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { NavigationProvider, PAGE_PATHS, useNavigation } from "@/shared/context/NavigationContext";
import { useAuthActions, useFetchTasks, useTasksOnly, useWorkspace, useWorkspaceActions } from "@/store/appStore";
import type { Workspace } from "@/types/workspace";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";

import FloatingFooter from "@/shared/components/layout/FloatingFooter";
import LandingPage from "@/features/landing/LandingPage";
import LoginPage from "@/features/auth/LoginPage";
import LegalPage from "@/features/legal/LegalPage";
import JoinPage from "@/features/auth/JoinPage";
import { WorkspaceInviteService } from "@/services/WorkspaceService";
import IndiaLandingPage from "@/features/landing/IndiaLandingPage";
import SeoLandingPage from "@/features/landing/SeoLandingPage";
import { SEO_PAGES } from "@/features/landing/seoPages";
import i18n from "@/i18n";
import PageLoader from "@/shared/components/ui/PageLoader";
import { NoiseProvider } from "@/features/session/NoiseContext";
import { Toaster } from "sonner";
import TourManager from "@/features/onboarding/TourManager";
import Settings from "@/features/settings/modals/Settings";

import UserModal from "@/features/auth/modals/UserModal";
import NotificationPromptModal from "@/shared/components/modals/NotificationPromptModal";
import { supabase } from "@/lib/supabaseClient";
import { User } from "@supabase/supabase-js";
import { warnNotificationsBlocked } from "@/shared/utils/desktopNotifications";
import { initCrossTabSync } from "@/shared/utils/crossTabSync";
import { useRemoteSessionSync } from "@/features/session/remoteSessionSync";
import { captureReferralParams } from "@/features/auth/referral";
import { track } from "@vercel/analytics";
import posthog from "posthog-js";
import { useFriendManagement } from "@/features/profile/hooks/useFriendManagement";
import { useWorkspaceLoader } from "@/features/workspaces/hooks/useWorkspaceLoader";

// Direct imports for stacked pages
import FocusWidgetPage from "@/features/session/FocusWidgetPage";
import HabitsPage from "@/features/habits/HabitsPage";
import Notes from "@/features/notes/Notes";
import SessionPage from "@/features/session/SessionPage";
import StatsPage from "@/features/stats/StatsPage";
import TasksPage from "@/features/tasks/TasksPage";
import FloatingTimerPlayer from "@/features/session/components/FloatingTimerPlayer";
import DemoBanner from "@/features/demo/DemoBanner";
import { IS_EMBED_DEMO, isEmbedAppPath, openInTopWindow } from "@/features/demo/embed";
import Navbar from "@/shared/components/layout/Sidebar";
import AIPendingPreview from "@/features/tasks/ai/AIPendingPreview";
import { useSubjectColorSync } from "@/features/tasks/subjectColors";

// Admin-only (and pulls in recharts): never in the main bundle
const AdminDashboard = lazy(() => import("@/features/admin/AdminDashboard"));

// Preload map: import functions for each page to enable hover-based preloading
const preloadMap: Record<string, () => Promise<unknown>> = {
  session: () => import("@/features/session/SessionPage"),
  tasks: () => import("@/features/tasks/TasksPage"),
  analytics: () => import("@/features/stats/StatsPage"),
  habits: () => import("@/features/habits/HabitsPage"),
  notes: () => import("@/features/notes/Notes"),
  focusWidget: () => import("@/features/session/FocusWidgetPage"),
  admin: () => import("@/features/admin/AdminDashboard"),};

const preloadedPages = new Set<string>();

const preloadPage = (page: string) => {
  if (preloadedPages.has(page)) return;
  const loader = preloadMap[page];
  if (loader) {
    preloadedPages.add(page);
    loader();
  }
};

// -------------------------
// Pages mapping
// -------------------------
const pagesMap: Record<string, FC> = {
  session: SessionPage,
  tasks: TasksPage,
  analytics: StatsPage,
  habits: HabitsPage,
  notes: Notes,
  focusWidget: FocusWidgetPage,
  admin: AdminDashboard,};


// -------------------------
// PageContent component
// -------------------------
// Floating footer island hidden for now to give pages the full screen; flip to true to bring it back.
const SHOW_FLOATING_FOOTER = false;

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
  
  const ActiveComponent = pagesMap[activePage] || SessionPage;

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
          <ActiveComponent />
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
          <div key={activePage} className={`overflow-x-hidden ${activePage === 'notes' ? '' : (SHOW_FLOATING_FOOTER ? 'page-gutter pt-px pb-32' : activePage === 'session' ? 'page-gutter pt-px pb-6 lg:pb-0' : 'page-gutter pt-px pb-6')}`}>
            {activePage === 'session' && <SessionPage />}

            {activePage === 'tasks' && (
              <TasksPage />
            )}

            {activePage === 'analytics' && <StatsPage />}

            {activePage === 'habits' && <HabitsPage />}

            {activePage === 'notes' && <Notes />}

            {activePage === 'admin' && <AdminDashboard />}          </div>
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
    </div>
  );
};

const AppRoute: FC = () => {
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

// -------------------------
// Supabase auth sync
// -------------------------
function useSupabaseAuthSync(): void {
  const { setUser, clearUser } = useAuthActions();
  const identifiedUserId = useRef<string | null>(null);

  useEffect(() => {
    const syncUser = (user: User | null): void => {
      if (user) {
        setUser(user);

        if (!posthog.__loaded || identifiedUserId.current === user.id) return;

        if (identifiedUserId.current) posthog.reset();

        posthog.identify(user.id, user.email ? { email: user.email } : {});
        identifiedUserId.current = user.id;
        return;
      }

      clearUser();

      if (!posthog.__loaded || !identifiedUserId.current) return;

      posthog.reset();
      identifiedUserId.current = null;
    };

    // Inicializa usuario si hay sesión
    supabase.auth.getUser().then(({ data: { user } }) => {
      syncUser(user);
    });

    // Escucha cambios de sesión
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        syncUser(session?.user ?? null);
      }
    );

    return () => listener?.subscription.unsubscribe();
  }, [setUser, clearUser]);
}

// -------------------------
// User modal gate
// -------------------------
const UserModalGate: FC = () => {
  const { user, isLoggedIn } = useAuth() as {
    user: any;
    isLoggedIn: boolean;
  };
  const [showUserModal, setShowUserModal] = useState(false);

  useEffect(() => {
    if (!isLoggedIn || !user?.id) {
      setShowUserModal(false);
      return;
    }

    const checkUsername = async (): Promise<void> => {
      const { data, error } = await supabase
        .from("profiles")
        .select("username")
        .eq("id", user.id)
        .single();

      setShowUserModal(!error && (!data || !data.username));
    };

    checkUsername();
  }, [isLoggedIn, user]);

  return (
    <UserModal
      isOpen={showUserModal}
      onClose={() => {
        setShowUserModal(false);
        window.dispatchEvent(new Event('userModalClosed'));
      }}
    />
  );
};

// Cheap synchronous hint (no network): an OAuth redirect in progress or a stored Supabase session
const likelySignedIn = (): boolean => {
  try {
    if (window.location.hash.includes("access_token") || window.location.search.includes("code=")) return true;
    return Object.keys(localStorage).some((key) => key.startsWith("sb-") && key.endsWith("-auth-token"));
  } catch {
    return false;
  }
};

const RootRoute: FC = () => {
  const { isLoggedIn, isAuthLoading } = useAuth();

  // Coming back from an OAuth login (tokens in the URL): load the app while the session is processed
  useEffect(() => {
    if (window.location.hash.includes("access_token") || window.location.search.includes("code=")) {
      preloadPage("session");
    }
  }, []);

  // The landing page never shows a spinner: render it while auth resolves. The only time we wait
  // behind a loader is when someone is clearly already signed in (stored session) or is returning
  // from an OAuth redirect, so they don't see the landing flash before the app opens.
  if (isAuthLoading && likelySignedIn()) return <PageLoader fullScreen />;
  return isLoggedIn ? <Navigate to={PAGE_PATHS.session} replace /> : <LandingPage />;
};

// Someone opened an invite link while logged out and then signed up / logged in:
// wherever auth lands them, send them back to the invite so it can complete.
const PendingInviteRedirect: FC = () => {
  const { isLoggedIn } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    if (!isLoggedIn || pathname.startsWith("/join/")) return;
    const token = WorkspaceInviteService.getPendingInvite();
    if (token) navigate(`/join/${encodeURIComponent(token)}`, { replace: true });
  }, [isLoggedIn, pathname, navigate]);

  return null;
};

// Inside the landing-page demo frame, any route outside the app (a "sign in" prompt sending
// to /login, the logo linking home…) opens in the visitor's tab instead of inside the frame.
// Those routes never render in the frame, so the landing can't end up nested inside itself.
const EmbedGate: FC<{ children: ReactNode }> = ({ children }) => {
  const { pathname, search } = useLocation();
  const escapes = IS_EMBED_DEMO && !isEmbedAppPath(pathname);
  useEffect(() => {
    if (escapes) openInTopWindow(pathname + search);
  }, [escapes, pathname, search]);
  return escapes ? null : <>{children}</>;
};

const LoginRoute: FC = () => {
  const { isLoggedIn, isAuthLoading } = useAuth();

  // Warm up the app chunk while the user signs in, so the redirect back doesn't wait on it
  useEffect(() => {
    preloadPage("session");
  }, []);

  if (isAuthLoading) return <PageLoader fullScreen />;
  return isLoggedIn ? <Navigate to={PAGE_PATHS.session} replace /> : <LoginPage />;
};

// Dedicated language URLs (/es, /hi) — forces the locale so each version
// is indexable by search engines with its own canonical + hreflang
const LocalizedLanding: FC<{ lang: "es" | "hi" }> = ({ lang }) => {
  useEffect(() => {
    void i18n.changeLanguage(lang);
  }, [lang]);
  return <LandingPage />;
};

// -------------------------
// Main App component
// -------------------------
const App: FC = () => {
  const navigate = useNavigate();
  const touchStartX = useRef(0);
  const touchEndX = useRef(0);

  useSupabaseAuthSync();

  // Capture ?ref= / utm_* params once per session-load and report to Vercel Analytics
  useEffect(() => {
    const referral = captureReferralParams();
    if (referral) {
      track("referral_landing", {
        ref: referral.ref ?? "",
        utm_source: referral.utm_source ?? "",
        utm_campaign: referral.utm_campaign ?? "",
      });
    }
  }, []);

  // -------------------------
  // Swipe navigation
  // -------------------------
  useEffect(() => {
    const handleTouchStart = (e: TouchEvent) => {
      if (window.matchMedia('(max-width: 1023px), (pointer: coarse)').matches) return;
      touchStartX.current = e.changedTouches[0]?.screenX || 0;
    };
    const handleTouchEnd = (e: TouchEvent) => {
      if (window.matchMedia('(max-width: 1023px), (pointer: coarse)').matches) return;
      touchEndX.current = e.changedTouches[0]?.screenX || 0;
      const diff = touchEndX.current - touchStartX.current;
      if (Math.abs(diff) > 60) swipeNavigate(diff, navigate);
    };

    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  }, [navigate]);

  return (
    <>
      <AIPendingPreview />
      <Toaster
        position="top-right"
        duration={3000}
        toastOptions={{
          style: {
            background: "var(--bg-secondary)",
            color: "var(--text-primary)",
            padding: "12px 16px",
            borderRadius: "8px",
            border: "var(--ui-border-width) solid var(--border-primary)",
          },
        }}
      />
      <NoiseProvider>
        <AuthProvider>
          <UserModalGate />
          <PendingInviteRedirect />
          <NotificationPromptModal />
          <EmbedGate>
          <Routes>
            <Route path="/" element={<RootRoute />} />
            <Route path="/login" element={<LoginRoute />} />
            <Route path="/join/:token" element={<JoinPage />} />
            <Route path="/terms" element={<LegalPage doc="terms" />} />
            <Route path="/privacy" element={<LegalPage doc="privacy" />} />
            <Route path="/es" element={<LocalizedLanding lang="es" />} />
            <Route path="/hi" element={<LocalizedLanding lang="hi" />} />
            <Route path="/india" element={<IndiaLandingPage />} />
            {SEO_PAGES.map((p) => (
              <Route key={p.slug} path={`/${p.slug}`} element={<SeoLandingPage slug={p.slug} />} />
            ))}
            <Route path="/app" element={<Navigate to={PAGE_PATHS.session} replace />} />
            <Route path={PAGE_PATHS.session} element={<AppRoute />} />
            <Route path={PAGE_PATHS.tasks} element={<AppRoute />} />
            <Route path={PAGE_PATHS.analytics} element={<AppRoute />} />
            <Route path={PAGE_PATHS.habits} element={<AppRoute />} />
            <Route path={PAGE_PATHS.notes} element={<AppRoute />} />
            <Route path={PAGE_PATHS.focusWidget} element={<AppRoute />} />
            <Route path={PAGE_PATHS.admin} element={<AppRoute />} />            {/* Legacy route aliases */}
            <Route path="/stats" element={<Navigate to={PAGE_PATHS.analytics} replace />} />
            <Route path="/focusWidget" element={<Navigate to={PAGE_PATHS.focusWidget} replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </EmbedGate>
        </AuthProvider>
      </NoiseProvider>
    </>
  );
};

// -------------------------
// Helpers
// -------------------------
const navPages = ["tasks", "habits", "session", "notes", "analytics"] as const;

const swipeNavigate = (diff: number, navigate: (path: string) => void): void => {
  const currentPage = window.localStorage.getItem("lastVisitedPage") || "session";
  const currentIdx = navPages.indexOf(currentPage as typeof navPages[number]);

  if (diff < 0 && currentIdx < navPages.length - 1) {
    const nextPage = navPages[currentIdx + 1];
    if (nextPage) navigate(PAGE_PATHS[nextPage]);
  } else if (diff > 0 && currentIdx > 0) {
    const prevPage = navPages[currentIdx - 1];
    if (prevPage) navigate(PAGE_PATHS[prevPage]);
  }
};

export default App;
