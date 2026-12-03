/**
 * The Android app's web view and downloads (owner 2026-12-02, decisions 4(g) and 4(m)), read from
 * the sources, so `npm test` fails when a promise stops being true:
 * - the web view sends Google no usage or diagnostic data (MetricsOptOut);
 * - it accepts no third-party cookies (Capacitor turns them on; MainActivity turns them off);
 * - no session cookie is ever handed to another app: files go to Android's download manager from a
 *   one-time address only, through AppDownload, and the web view's download listener refuses all;
 * - the camera's copies of note photos are deleted once a day old, at a fresh start only.
 * The same settings in the app as built are checked on an emulator by
 * native/android/app/src/androidTest/…/WebViewPrivacyTest.java, and the plugin's address rules by
 * PluginRulesTest.java (JUnit, run by native/scripts/android-debug.sh and android-release.sh).
 */
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { DOWNLOADS } from "../src/downloadLinks.js";

const root = new URL("../../", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");
const walk = (dir: string, keep: (p: string) => boolean): string[] => {
  const out: string[] = [];
  for (const name of readdirSync(join(root, dir))) {
    const p = join(dir, name);
    if (statSync(join(root, p)).isDirectory()) out.push(...walk(p, keep));
    else if (keep(p)) out.push(p);
  }
  return out;
};
/** Java or Swift source without its comments, so a comment that names a thing never counts as doing it. */
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"])\/\/.*$/gm, "$1");

// Typed by hand: a .mjs script, outside the server's type check.
const check = (await import(new URL("../../native/scripts/check-android-manifest.mjs", import.meta.url).href)) as {
  manifestProblems: (xml: string, variant?: "release" | "debug") => string[];
};

const JAVA = "native/android/app/src/main/java/com/patrick/termtrail";
const javaFiles = walk("native/android/app/src/main/java", (p) => p.endsWith(".java"));
const mainActivity = code(read(`${JAVA}/MainActivity.java`));
const plugin = code(read(`${JAVA}/AppDownloadPlugin.java`));

describe("Android's web view", () => {
  it("sends Google no usage or diagnostic data from the app (MetricsOptOut, inside <application>)", () => {
    const manifest = read("native/android/app/src/main/AndroidManifest.xml").replace(/<!--[\s\S]*?-->/g, "");
    const application = manifest.match(/<application\b[\s\S]*?<\/application>/)?.[0] ?? "";
    expect(application).toMatch(/<meta-data\s+android:name="android\.webkit\.WebView\.MetricsOptOut"\s+android:value="true"\s*\/>/);
    expect(manifest.match(/WebView\.MetricsOptOut/g)?.length).toBe(1);
    // And no backup of the web view's cookie to Google's cloud (already so; kept so).
    expect(application).toMatch(/android:allowBackup="false"/);
  });

  it("accepts no third-party cookies: turned off right after Capacitor builds the bridge", () => {
    const superAt = mainActivity.indexOf("super.onCreate(savedInstanceState);");
    const offAt = mainActivity.search(/CookieManager\.getInstance\(\)\.setAcceptThirdPartyCookies\(\s*bridge\.getWebView\(\)\s*,\s*false\s*\)/);
    expect(superAt).toBeGreaterThan(0);
    expect(offAt).toBeGreaterThan(superAt);
    // Nothing between them: no page work can start in between.
    expect(mainActivity.slice(superAt + "super.onCreate(savedInstanceState);".length, offAt).trim()).toBe("if (bridge != null)");
    for (const f of javaFiles) expect(code(read(f)), f).not.toMatch(/setAcceptThirdPartyCookies\([^)]*true\s*\)/);
  });

  it("the reason is still there: Capacitor turns them on (re-check the line above when this changes)", () => {
    const capacitor = "native/node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/cordova/CapacitorCordovaCookieManager.java";
    if (!existsSync(join(root, capacitor))) return; // native/ not installed here: nothing to compare
    expect(read(capacitor)).toContain("cookieManager.setAcceptThirdPartyCookies(webView, true);");
  });

  it("loads only https in a release, with no mixed content and no remote debugging switched on", () => {
    const config = JSON.parse(read("native/capacitor.config.json")) as { server: { url: string; cleartext?: boolean }; android?: Record<string, unknown> };
    expect(config.server.url).toMatch(/^https:\/\//);
    expect(config.server.cleartext).not.toBe(true);
    expect(config.android?.allowMixedContent).not.toBe(true);
    expect(config.android?.webContentsDebuggingEnabled).not.toBe(true);
    const gradle = read("native/android/app/build.gradle");
    const release = gradle.match(/release\s*\{[^}]*manifestPlaceholders\s*=\s*\[([^\]]*)\]/)?.[1] ?? "";
    expect(release).toMatch(/usesCleartextTraffic:\s*"false"/);
  });
});

describe("every Android build is checked for them (native/scripts/check-android-manifest.mjs)", () => {
  const app = (attrs: string, inside: string) => `<manifest><application ${attrs}>${inside}<activity android:name=".MainActivity"/></application></manifest>`;
  const OPT_OUT = '<meta-data android:name="android.webkit.WebView.MetricsOptOut" android:value="true" />';
  const SAFE = 'android:allowBackup="false" android:usesCleartextTraffic="false"';

  it("passes the app's own manifest, and a merged one like the build's", () => {
    expect(check.manifestProblems(app(SAFE, OPT_OUT))).toEqual([]);
    const own = read("native/android/app/src/main/AndroidManifest.xml").replace("${usesCleartextTraffic}", "false");
    expect(check.manifestProblems(own, "release")).toEqual([]);
  });

  it("fails a build that drops or flips the opt-out, backs up, or allows plain http in a release", () => {
    expect(check.manifestProblems(app(SAFE, ""))).toHaveLength(1);
    expect(check.manifestProblems(app(SAFE, `<!-- ${OPT_OUT} -->`))).toHaveLength(1);
    expect(check.manifestProblems(app(SAFE, OPT_OUT.replace("true", "false")))).toHaveLength(1);
    expect(check.manifestProblems(app(SAFE, OPT_OUT + OPT_OUT.replace("true", "false")))).toHaveLength(1);
    expect(check.manifestProblems(`<manifest>${OPT_OUT}<application ${SAFE}></application></manifest>`)).toHaveLength(1);
    expect(check.manifestProblems(app('android:allowBackup="true" android:usesCleartextTraffic="false"', OPT_OUT))).toHaveLength(1);
    expect(check.manifestProblems(app('android:allowBackup="false" android:usesCleartextTraffic="true"', OPT_OUT), "release")).toHaveLength(1);
    expect(check.manifestProblems(app('android:allowBackup="false" android:usesCleartextTraffic="true"', OPT_OUT), "debug")).toEqual([]);
  });

  it("both build scripts run it on the merged manifest, after the build", () => {
    for (const [script, variant] of [["android-debug.sh", "debug"], ["android-release.sh", "release"]] as const) {
      const src = read(`native/scripts/${script}`);
      const build = src.indexOf("./gradlew");
      const checkAt = src.indexOf(`node scripts/check-android-manifest.mjs "$(find android/app/build/intermediates/merged_manifest/${variant} -name AndroidManifest.xml | head -1)" ${variant}`);
      expect(build, script).toBeGreaterThan(0);
      expect(checkAt, script).toBeGreaterThan(build);
      expect(src, script).toMatch(/^set -euo pipefail$/m);
    }
  });
});

describe("files saved in the Android app never take her sign-in with them", () => {
  it("no Java code reads the web view's cookies or sets a Cookie header", () => {
    for (const f of javaFiles) {
      const src = code(read(f));
      expect(src, f).not.toContain(".getCookie(");
      expect(src, f).not.toMatch(/"cookie"/i);
      expect(src, f).not.toMatch(/addRequestHeader\(\s*"cookie"/i);
    }
  });

  it("only AppDownload talks to the download manager, and it adds no header at all", () => {
    for (const f of javaFiles) {
      if (f.endsWith("AppDownloadPlugin.java")) continue;
      expect(code(read(f)), f).not.toContain("DownloadManager");
    }
    expect(plugin).toContain("DownloadManager.Request");
    expect(plugin).not.toContain("addRequestHeader");
    expect(plugin).toMatch(/isOneTimeDownload\(\s*url\s*,\s*getBridge\(\)\.getServerUrl\(\)\s*\)/);
    expect(plugin).toContain('@CapacitorPlugin(name = "AppDownload")');
  });

  it("MainActivity registers AppDownload, and its download listener refuses every download", () => {
    expect(mainActivity).toContain("registerPlugin(AppDownloadPlugin.class);");
    expect(mainActivity.indexOf("registerPlugin(AppDownloadPlugin.class);")).toBeLessThan(mainActivity.indexOf("super.onCreate(savedInstanceState);"));
    const listener = mainActivity.match(/setDownloadListener\(([\s\S]*?)\);\n/)?.[1] ?? "";
    expect(listener).toContain("R.string.download_unsupported");
    expect(listener).not.toMatch(/enqueue|DownloadManager|getCookie|download\(/);
    expect(mainActivity).not.toMatch(/private void download\(/);
  });

  it("the toast that remains is in both languages; the old one is gone", () => {
    for (const f of ["values/strings.xml", "values-th/strings.xml"]) {
      const xml = read(`native/android/app/src/main/res/${f}`);
      expect(xml, f).toMatch(/<string name="download_unsupported">[^<]*%1\$s[^<]*<\/string>/);
      expect(xml, f).not.toContain("download_started");
    }
  });

  it("the one-time address is public, in front of sign-in; asking for one is behind it and the privacy notice", () => {
    const index = read("server/src/index.ts");
    const lines = index.split("\n").map((l) => l.trim());
    const at = (code: string) => lines.indexOf(code);
    const publicGet = at('app.get("/api/dl/:token", serveDownload(db, downloadLinks));');
    const auth = at('app.use("/api", setupAuth(db));');
    const required = at('app.use("/api", requireAuth);');
    const gate = at('app.use("/api", noticeGate());');
    const router = at('app.use("/api", createDownloadRouter(db, downloadLinks));');
    for (const n of [publicGet, auth, required, gate, router]) expect(n).toBeGreaterThan(0);
    expect(publicGet).toBeLessThan(auth);
    expect(publicGet).toBeGreaterThan(lines.findIndex((l) => l.includes('res.set("Cache-Control", "no-store")')));
    expect(router).toBeGreaterThan(gate);
    expect(gate).toBeGreaterThan(required);
  });

  it("the page offers a server file only through ServerFileLink, and only appDownload.ts reaches the plugin", () => {
    const clientFiles = walk("client/src", (p) => /\.(tsx?|jsx?)$/.test(p));
    const linkers = clientFiles.filter((f) => /<a\b[^>]*\bdownload\b/.test(read(f)));
    expect(linkers.map((f) => relative("client/src", f))).toEqual(["components/ServerFile.tsx"]);
    // A file the page makes itself (Notes' text file) is a blob: address, set in code, not a link to the server.
    for (const f of clientFiles.filter((f) => /\.download\s*=/.test(read(f)))) expect(read(f), f).toContain("URL.createObjectURL");
    const plugins = clientFiles.filter((f) => /Plugins\?*\.AppDownload/.test(read(f)));
    expect(plugins.map((f) => relative("client/src", f))).toEqual(["appDownload.ts"]);
    const users = clientFiles.filter((f) => /\bsaveInApp\(|\bdownloadMode\(/.test(read(f)));
    expect(users.map((f) => relative("client/src", f)).sort()).toEqual(["appDownload.ts", "components/ServerFile.tsx"]);
    // The study plan's file is the server's, offered through it.
    const plan = read("client/src/screens/StudyPlan.tsx");
    expect(plan).toMatch(/<ServerFileLink\s+kind="studyplan\.ics"/);
    expect(plan).not.toMatch(/withBase\("\/api\/studyplan\/ics"\)/);
  });

  it("the page and the server know the same kinds of file", () => {
    const type = read("client/src/appDownload.ts").match(/export type DownloadKind = ([^;]+);/)?.[1] ?? "";
    const kinds = [...type.matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
    expect(kinds).toEqual(Object.keys(DOWNLOADS).sort());
  });

  it("the iPhone app hands no cookie to anyone either", () => {
    for (const f of walk("native/ios/App/App", (p) => p.endsWith(".swift"))) {
      const src = code(read(f));
      expect(src, f).not.toMatch(/"cookie"/i);
      expect(src, f).not.toContain("HTTPCookieStorage");
      expect(src, f).not.toContain("httpCookieStore");
      expect(src, f).not.toContain("AppDownload");
    }
  });
});

describe("the camera's copies of note photos", () => {
  it("are deleted at a fresh start only (onCreate), off the main thread, never on resume", () => {
    const onCreate = mainActivity.slice(mainActivity.indexOf("public void onCreate("), mainActivity.indexOf("private static boolean usable("));
    expect(onCreate).toMatch(/new Thread\(\(\) -> CameraCopies\.deleteStale\(getExternalFilesDir\(Environment\.DIRECTORY_PICTURES\)/);
    // Once, and only there: on resume a photo she attached a day ago may still be the page's own file.
    expect(mainActivity.match(/CameraCopies\./g)?.length).toBe(1);
    const copies = code(read(`${JAVA}/CameraCopies.java`));
    expect(copies).toMatch(/KEEP_MS = 24L \* 60 \* 60 \* 1000/);
    expect(copies).toContain('Pattern.compile("JPEG_');
  });

  it("are ALL deleted, whatever their age, at sign-out, Reset and Delete account (AppDeviceData.forget)", () => {
    const deviceData = code(read(`${JAVA}/AppDeviceDataPlugin.java`));
    expect(deviceData).toContain('@CapacitorPlugin(name = "AppDeviceData")');
    expect(deviceData).toMatch(/public void forget\(PluginCall call\)[\s\S]*CameraCopies\.deleteAll\(dir\)/);
    expect(deviceData).toContain("getExternalFilesDir(Environment.DIRECTORY_PICTURES)");
    expect(mainActivity).toContain("registerPlugin(AppDeviceDataPlugin.class);");
    expect(code(read(`${JAVA}/CameraCopies.java`))).toMatch(/static int deleteAll\(File dir\)/);
    // The page calls it at every one of those moments.
    const client = (p: string) => read(`client/src/${p}`);
    expect(client("cameraCopies.ts")).toMatch(/Capacitor\?\.Plugins\?\.AppDeviceData[\s\S]*plugin\.forget\(\)/);
    const forget = client("deviceData.ts").slice(client("deviceData.ts").indexOf("export async function forgetThisDevice"));
    expect(forget).toContain("forgetCameraCopies()");
    expect(client("signOut.ts")).toMatch(/await forgetCameraCopies\(\);/);
    expect(read("native/android/app/src/test/java/com/patrick/termtrail/PluginRulesTest.java")).toContain("allCameraCopiesGoAtSignOutResetAndDelete");
  });

  it("the name they are matched by is Capacitor's", () => {
    const capacitor = "native/node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/BridgeWebChromeClient.java";
    if (!existsSync(join(root, capacitor))) return;
    const src = read(capacitor);
    expect(src).toContain('String imageFileName = "JPEG_" + timeStamp + "_";');
    expect(src).toContain("activity.getExternalFilesDir(Environment.DIRECTORY_PICTURES)");
    expect(src).toContain('File.createTempFile(imageFileName, ".jpg", storageDir)');
  });
});

describe("the words", () => {
  const i18n = read("client/src/i18n.tsx");
  const KEYS = ["sp.saveICS", "dl.saving", "dl.startedDownloads", "dl.startedApp", "dl.failed", "dl.updateApp"];

  it("each new text is there in Thai and English, once each", () => {
    for (const key of KEYS) expect(i18n.split(`"${key}":`).length - 1, key).toBe(2);
  });

  it("the app's name is {app}, and the file's name {name}", () => {
    for (const key of ["dl.startedApp", "dl.updateApp"]) {
      for (const m of i18n.matchAll(new RegExp(`"${key.replace(".", "\\.")}": "([^"]*)"`, "g"))) expect(m[1], key).toContain("{app}");
    }
    for (const key of ["dl.startedDownloads", "dl.startedApp"]) {
      for (const m of i18n.matchAll(new RegExp(`"${key.replace(".", "\\.")}": "([^"]*)"`, "g"))) expect(m[1], key).toContain("{name}");
    }
  });
});
