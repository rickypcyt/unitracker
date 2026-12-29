// Must stay first: isolates the landing-page demo frame's storage before anything reads it
import "@/features/demo/embedSandbox";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";
import "@fontsource/jetbrains-mono/700.css";
import "@/index.css";
import "@/i18n";

import * as Sentry from "@sentry/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";

import { Analytics } from "@vercel/analytics/react";
import App from "@/App";
import { BrowserRouter } from "react-router-dom";
import { ErrorFallback } from "@/shared/components/ErrorFallback";
import { HelmetProvider } from "react-helmet-async";
import ReactDOM from "react-dom/client";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { PostHogErrorBoundary, PostHogProvider } from "@posthog/react";
import posthog from "posthog-js";
import { IS_EMBED_DEMO } from "@/features/demo/embed";
import { registerSW } from "virtual:pwa-register";
import { initInstallPrompt } from "@/shared/utils/installPrompt";

// Dev only: Alt+Shift+B flips UI borders between 1px and 2px (remembered across reloads)
if (import.meta.env.DEV) {
  const root = document.documentElement;
  if (localStorage.getItem("dev:borders") === "2") root.dataset["borders"] = "2";
  window.addEventListener("keydown", (e) => {
    if (!(e.altKey && e.shiftKey && e.code === "KeyB")) return;
    const thick = root.dataset["borders"] !== "2";
    if (thick) root.dataset["borders"] = "2";
    else delete root.dataset["borders"];
    localStorage.setItem("dev:borders", thick ? "2" : "1");
  });
}

// -------------------------
// Sentry initialization
// -------------------------
const SENTRY_DSN = import.meta.env.VITE_SENTRY_DSN;

// Not in the landing-page demo frame: session replay there would only slow the demo down
if (SENTRY_DSN && !IS_EMBED_DEMO) {
  Sentry.init({
    dsn: SENTRY_DSN,
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration({
        maskAllText: true,
        maskAllInputs: true,
        blockAllMedia: true,
        // aria-labels and alt texts include task titles too
        maskAttributes: ["title", "placeholder", "aria-label", "alt"],
        beforeAddRecordingEvent: (event) => {
          const { data } = event;
          if (data.tag === "breadcrumb" && data.payload.category?.startsWith("ui.")) {
            data.payload.message = "";
          }
          return event;
        },
      }),
    ],
    // Click breadcrumbs describe the element with its title/aria-label (task titles, notes…)
    beforeBreadcrumb: (breadcrumb) =>
      breadcrumb.category?.startsWith("ui.") ? { ...breadcrumb, message: "" } : breadcrumb,
    tracesSampleRate: 0.1,
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
    environment: import.meta.env.MODE,
  });
}

// -------------------------
// PostHog initialization
// -------------------------
const posthogToken = import.meta.env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN;
const posthogHost = import.meta.env.VITE_PUBLIC_POSTHOG_HOST;

// The landing page's embedded demo is part of the landing visit: don't count it twice
if (IS_EMBED_DEMO) {
  // PostHog stays uninitialised in the demo frame
} else if (posthogToken && posthogHost) {
  posthog.init(posthogToken, {
    api_host: posthogHost,
    // Local dev traffic (vite on localhost:5173) was polluting real-user funnels.
    // The SDK still loads, so capture calls run but nothing is sent.
    opt_out_capturing_by_default: import.meta.env.DEV,
    logs: {
      serviceName: "unitracker-web",
      environment: import.meta.env.MODE,
    },
  });
} else if (import.meta.env.DEV) {
  const missingVariable = posthogToken
    ? "VITE_PUBLIC_POSTHOG_HOST"
    : "VITE_PUBLIC_POSTHOG_PROJECT_TOKEN";
  throw new Error(
    `${missingVariable} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${missingVariable} is configured`,
  );
}

// -------------------------
// Polyfill Notification
// -------------------------
if (
  typeof window !== "undefined" &&
  typeof window.Notification === "undefined"
) {
  class FakeNotification {
    static permission: NotificationPermission = "denied";
    static requestPermission(): Promise<NotificationPermission> {
      return Promise.resolve("denied");
    }

    onclick: ((this: Notification, ev: Event) => unknown) | null = null;

    constructor(_title: string, _options?: NotificationOptions) {
      // no-op
    }

    close(): void {
      // no-op
    }
  }

  window.Notification = FakeNotification as unknown as typeof Notification;
}

// -------------------------
// PWA Service Worker Registration
// -------------------------
// (the landing page already registers it; the demo frame doesn't need to again)
if (!IS_EMBED_DEMO) {
  initInstallPrompt();
  registerSW({
    onNeedRefresh() {
      console.info('[PWA] A new version is available, refreshing...');
    },
    onOfflineReady() {
      console.info('[PWA] App is ready to work offline');
    },
  });
}

// -------------------------
// Main App render
// -------------------------
const root = ReactDOM.createRoot(document.getElementById("root")!);

root.render(
  <PostHogProvider client={posthog}>
    <Sentry.ErrorBoundary fallback={<ErrorFallback />} showDialog>
      <PostHogErrorBoundary fallback={<ErrorFallback />}>
        <QueryClientProvider client={queryClient}>
          <HelmetProvider>
            <BrowserRouter>
              <App />
              {!IS_EMBED_DEMO && <Analytics />}
              {!IS_EMBED_DEMO && <SpeedInsights />}
            </BrowserRouter>
          </HelmetProvider>
        </QueryClientProvider>
      </PostHogErrorBoundary>
    </Sentry.ErrorBoundary>
  </PostHogProvider>
);
