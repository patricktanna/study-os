import "./polyfills.ts";
import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { BASE } from "./base.ts";
import { APP_STORE_URL, GOOGLE_PLAY_URL } from "./native.ts";
import { AppErrorBoundary, installCrashReporting } from "./crashReport.tsx";
import { startAppUpdates } from "./serviceWorkerUpdates.ts";
// The default font ships with the app, every weight it uses (owner 2026-12-02, decision 4(l): no
// font from Google). The other choices load from the app when picked (fonts.ts).
import "@fontsource/ibm-plex-sans-thai-looped/300.css";
import "@fontsource/ibm-plex-sans-thai-looped/400.css";
import "@fontsource/ibm-plex-sans-thai-looped/500.css";
import "@fontsource/ibm-plex-sans-thai-looped/600.css";
import "@fontsource/ibm-plex-sans-thai-looped/700.css";
import "./index.css";

const SiteStats = lazy(() => import("./screens/SiteStats.tsx"));
const DeveloperDocs = lazy(() => import("./screens/DeveloperDocs.tsx"));
const SpotGuide = lazy(() => import("./screens/SpotGuide.tsx"));

installCrashReporting();

const normalizedPath = window.location.pathname.replace(/\/$/, "");
if (normalizedPath === `${BASE}/android` || normalizedPath === `${BASE}/play`) {
  window.location.replace(GOOGLE_PLAY_URL ?? "https://play.google.com/store/apps/details?id=com.patrick.termtrail");
} else if (normalizedPath === `${BASE}/ios` && APP_STORE_URL) {
  window.location.replace(APP_STORE_URL);
}
const isStatsRoute = normalizedPath === `${BASE}/stats`;
const isDocsRoute = normalizedPath === `${BASE}/docs`;
const isSpotGuideRoute = normalizedPath === `${BASE}/spot-guide`;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppErrorBoundary>
      {isDocsRoute ? (
        <Suspense fallback={<div className="min-h-dvh" style={{ backgroundColor: "var(--bg-base)" }} />}>
          <DeveloperDocs />
        </Suspense>
      ) : isStatsRoute ? (
        <Suspense fallback={<div className="min-h-dvh" style={{ backgroundColor: "var(--bg-base)" }} />}>
          <SiteStats />
        </Suspense>
      ) : isSpotGuideRoute ? (
        <Suspense fallback={<div className="min-h-dvh" style={{ backgroundColor: "var(--bg-base)" }} />}>
          <SpotGuide />
        </Suspense>
      ) : (
        <App />
      )}
    </AppErrorBoundary>
  </StrictMode>,
);

if (import.meta.env.PROD) startAppUpdates(__APP_VERSION__, import.meta.env.BASE_URL);
