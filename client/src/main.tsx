import "./polyfills.ts";
import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { BASE } from "./base.ts";
import { inNativeApp } from "./native.ts";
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
const Coffee = lazy(() => import("./screens/Coffee.tsx"));

installCrashReporting();

const routePath = window.location.pathname.replace(/\/$/, "");
const isStatsRoute = routePath === `${BASE}/stats`;
const isCoffeeRoute = !inNativeApp() && routePath === `${BASE}/coffee`;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppErrorBoundary>
      {isStatsRoute ? (
        <Suspense fallback={<div className="min-h-dvh" style={{ backgroundColor: "var(--bg-base)" }} />}>
          <SiteStats />
        </Suspense>
      ) : isCoffeeRoute ? (
        <Suspense fallback={<div className="min-h-dvh" style={{ backgroundColor: "var(--bg-base)" }} />}>
          <Coffee />
        </Suspense>
      ) : (
        <App />
      )}
    </AppErrorBoundary>
  </StrictMode>,
);

if (import.meta.env.PROD) startAppUpdates(__APP_VERSION__, import.meta.env.BASE_URL);
