import { AuthProvider, useAuth } from "@/features/auth/hooks/useAuth";
import { FC, ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { PAGE_PATHS } from "@/shared/context/NavigationContext";
import { useAuthActions } from "@/store/appStore";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";

import LandingPage from "@/features/landing/LandingPage";
import { WorkspaceInviteService } from "@/services/WorkspaceService";
import { SEO_PAGES } from "@/features/landing/seoPages";
import i18n from "@/i18n";
import PageLoader from "@/shared/components/ui/PageLoader";
import { NoiseProvider } from "@/features/session/NoiseContext";
import { Toaster } from "sonner";

import UserModal from "@/features/auth/modals/UserModal";
import NotificationPromptModal from "@/shared/components/modals/NotificationPromptModal";
import { supabase } from "@/lib/supabaseClient";
import { User } from "@supabase/supabase-js";
import { captureReferralParams } from "@/features/auth/referral";
import { track } from "@vercel/analytics";
import posthog from "posthog-js";

import { IS_EMBED_DEMO, isEmbedAppPath, openInTopWindow } from "@/features/demo/embed";
import AIPendingPreview from "@/features/tasks/ai/AIPendingPreview";
import { AppShell, preloadApp } from "@/appPages";
import { lazyWithReload } from "@/shared/utils/lazyWithReload";

// The landing page stays in the main bundle (it must paint without a loader); everything else is
// its own chunk.
const LoginPage = lazyWithReload(() => import("@/features/auth/LoginPage"));
const LegalPage = lazyWithReload(() => import("@/features/legal/LegalPage"));
const JoinPage = lazyWithReload(() => import("@/features/auth/JoinPage"));
const IndiaLandingPage = lazyWithReload(() => import("@/features/landing/IndiaLandingPage"));
const SeoLandingPage = lazyWithReload(() => import("@/features/landing/SeoLandingPage"));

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
      preloadApp();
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
    preloadApp();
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
          <Suspense fallback={<PageLoader fullScreen />}>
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
            <Route path={PAGE_PATHS.session} element={<AppShell />} />
            <Route path={PAGE_PATHS.tasks} element={<AppShell />} />
            <Route path={PAGE_PATHS.analytics} element={<AppShell />} />
            <Route path={PAGE_PATHS.habits} element={<AppShell />} />
            <Route path={PAGE_PATHS.notes} element={<AppShell />} />
            <Route path={PAGE_PATHS.focusWidget} element={<AppShell />} />
            <Route path={PAGE_PATHS.admin} element={<AppShell />} />
            {/* Legacy route aliases */}
            <Route path="/stats" element={<Navigate to={PAGE_PATHS.analytics} replace />} />
            <Route path="/focusWidget" element={<Navigate to={PAGE_PATHS.focusWidget} replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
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
