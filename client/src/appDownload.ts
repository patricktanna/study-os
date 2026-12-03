/**
 * Saving a file the server makes (the study plan's calendar file) in the Android app, without
 * handing her sign-in to another app (owner 2026-12-02, decision 4(m)).
 *
 * In a browser, and in the iPhone app, the file is an ordinary link: the browser fetches it with
 * its own session. Android's web view cannot save a file itself: Android's download manager, a
 * separate app, does. So in the Android app the page asks the server for a ONE-TIME address
 * (POST /api/downloads: one file, once, for two minutes; server/src/downloadLinks.ts) and gives
 * only that to the app's AppDownload plugin, which hands it to the download manager with no cookie
 * (native/android/app/src/main/java/com/patrick/termtrail/AppDownloadPlugin.java).
 *
 * Pure: it reads nothing from the page but `Capacitor`, so the server's tests can run it.
 */
import { nativePlatform } from "./native.ts";

export type DownloadKind = "studyplan.ics";
export type DownloadWhere = "downloads" | "app";
/**
 * - "link": a browser or the iPhone app: an ordinary link, with that browser's own session;
 * - "app": the Android app with AppDownload: a one-time address through the plugin;
 * - "update": an Android app from before AppDownload. NEVER a link there: that build hands the
 *   download manager her session cookie. It is told to update instead.
 */
export type DownloadMode = "link" | "app" | "update";

/** What the server hands out: /api/dl/ and 43 characters, nothing else (no session-protected address). */
export const ONE_TIME_PATH = /^\/api\/dl\/[A-Za-z0-9_-]{43}$/;

interface AppDownloadPlugin {
  save(options: { url: string; name: string }): Promise<{ name: string; where: DownloadWhere }>;
}

function plugin(): AppDownloadPlugin | null {
  try {
    const p = (globalThis as { Capacitor?: { Plugins?: { AppDownload?: AppDownloadPlugin } } }).Capacitor?.Plugins?.AppDownload;
    return p && typeof p.save === "function" ? p : null;
  } catch {
    return null;
  }
}

export function downloadMode(): DownloadMode {
  if (plugin()) return "app";
  return nativePlatform() === "android" ? "update" : "link";
}

/**
 * Save one of her files through the app: ask the server for a one-time address (`ask`, which posts
 * to /api/downloads), check it is one, and hand it to the plugin with the server's file name.
 * `origin` is the page's origin and `base` adds the app's sub-path (withBase), so under
 * BASE_PATH the address is https://host/<base>/api/dl/<token>.
 */
export async function saveInApp(
  kind: DownloadKind,
  ask: (kind: DownloadKind) => Promise<{ path: string; name: string }>,
  origin: string,
  base: (path: string) => string,
): Promise<{ name: string; where: DownloadWhere }> {
  const p = plugin();
  if (!p) throw new Error("this app cannot save files");
  const { path, name } = await ask(kind);
  if (typeof path !== "string" || !ONE_TIME_PATH.test(path)) throw new Error("not a one-time address");
  if (typeof name !== "string" || !name) throw new Error("no file name");
  return p.save({ url: new URL(base(path), origin).href, name });
}
