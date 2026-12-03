/**
 * "{app} has no advertising, no analytics or tracking tools and no crash-reporting tools" and "the
 * app has no advertising or tracking code" (privacy policy sections 2 and 9). The code side of the
 * promise: no such library in any package list (web, server, Android, iPhone), and no such address
 * in the pages. Cloudflare's own Web Analytics is a dashboard switch the owner keeps off
 * (docs/PRIVACY_POLICY_DRAFT.md, checklist 2): no test here can see it.
 */
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
const exists = (rel: string) => existsSync(new URL(`../../${rel}`, import.meta.url));

/** Packages that report what people do, show ads, or send crash reports somewhere. */
const TRACKER_PACKAGE = /^(@sentry\/|@bugsnag\/|bugsnag|@datadog\/|dd-trace|newrelic|mixpanel|@amplitude\/|amplitude-js|@segment\/|analytics-node|posthog|firebase|@firebase\/|react-ga|react-gtm|@vercel\/analytics|@vercel\/speed-insights|hotjar|logrocket|@fullstory\/|plausible|matomo|appcenter|rollbar|raygun|@honeybadger-io\/|@microsoft\/clarity|countly|@umami\/|@google-analytics\/|react-native-google-analytics|@capacitor-firebase\/|@capacitor-community\/firebase|@capacitor-community\/admob|@capacitor-community\/facebook)/i;
/** Addresses of such services. */
const TRACKER_HOST = /googletagmanager\.com|google-analytics\.com|analytics\.google\.com|cloudflareinsights\.com|cdn-cgi\/rum|sentry\.io|ingest\.sentry|api\.segment\.io|cdn\.segment\.com|mixpanel\.com|hotjar\.com|clarity\.ms|plausible\.io|posthog\.com|doubleclick\.net|googlesyndication\.com|facebook\.net\/.*fbevents/i;

describe("no analytics, tracking, advertising or crash-reporting library", () => {
  it("in the web app's and the server's packages, or anything they pull in", () => {
    const named = [read("package.json"), read("client/package.json"), read("server/package.json")]
      .flatMap((t) => Object.keys({ ...JSON.parse(t).dependencies, ...JSON.parse(t).devDependencies }));
    const locked = Object.keys(JSON.parse(read("package-lock.json")).packages as Record<string, unknown>)
      .map((p) => p.replace(/^.*node_modules\//, "")).filter(Boolean);
    const found = [...new Set([...named, ...locked])].filter((p) => TRACKER_PACKAGE.test(p));
    expect(found).toEqual([]);
  });

  it("Workbox's offline Google Analytics (a build-time part of the offline worker) is never switched on", () => {
    expect(read("client/vite.config.ts")).not.toMatch(/offlineGoogleAnalytics|workbox-google-analytics/);
  });

  it("in the Android app (no Firebase or Google services file) and the iPhone app", () => {
    for (const f of ["native/android/app/build.gradle", "native/android/build.gradle"]) {
      expect(read(f), f).not.toMatch(/firebase|crashlytics|play-services-(analytics|ads|measurement)|sentry|appcenter|com\.facebook/i);
    }
    expect(exists("native/android/app/google-services.json")).toBe(false);
    for (const f of ["native/ios/App/CapApp-SPM/Package.swift", "native/ios/App/App.xcodeproj/project.pbxproj"]) {
      expect(read(f), f).not.toMatch(/Firebase|Crashlytics|Sentry|GoogleAnalytics|AppCenter|FBSDK/i);
    }
  });
});

describe("no tracker address in the pages", () => {
  it("not in index.html, the app's code or its public files", () => {
    const files = [
      "client/index.html",
      ...readdirSync(new URL("../../client/src/", import.meta.url), { recursive: true }).map(String).filter((f) => /\.(ts|tsx|css|md)$/.test(f)).map((f) => `client/src/${f}`),
      ...readdirSync(new URL("../../client/public/", import.meta.url), { recursive: true }).map(String).filter((f) => /\.(js|html|json)$/.test(f)).map((f) => `client/public/${f}`),
    ];
    const hits = files.filter((f) => TRACKER_HOST.test(read(f)));
    expect(hits).toEqual([]);
  });
});
