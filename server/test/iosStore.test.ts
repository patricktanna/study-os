/**
 * The iPhone app's part of the store launch (STORE_FIX_SPEC 3.3): the native Sign in with Apple
 * plugin asks for the email scope only and hands the page nothing but the token and the code;
 * the app carries the Sign in with Apple entitlement; and an upload that may reach outside
 * testers or App Review happens only when asked for (`testflight.sh --app-store`), while the
 * default upload stays internal-only. Static checks, like permissionsOnUse.test.ts.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
const code = (text: string) => text.replace(/^\s*(\*|\/\/|\/\*).*$/gm, "").replace(/\s\/\/ .*$/gm, "");

describe("the native Sign in with Apple plugin", () => {
  const swift = read("native/ios/App/App/AppAppleSignIn.swift");
  const body = code(swift);

  it("is AppAppleSignIn with one method, start", () => {
    expect(swift).toContain("@objc(AppAppleSignInPlugin)");
    expect(swift).toContain('public let identifier = "AppAppleSignInPlugin"');
    expect(swift).toContain('public let jsName = "AppAppleSignIn"');
    expect([...body.matchAll(/CAPPluginMethod\(name: "(\w+)"/g)].map((m) => m[1])).toEqual(["start"]);
    expect(body).toContain("@objc func start(_ call: CAPPluginCall)");
  });

  it("asks Apple for the email scope only, with the page's hashed nonce", () => {
    expect(body).toContain("requestedScopes = [.email]");
    expect(body).not.toMatch(/\.fullName\b/);
    expect(body).toContain("request.nonce = nonce");
    // The nonce is checked before any sheet opens: 43 characters of base64url, else FAILED.
    expect(body).toMatch(/bytes\.count == 43/);
    expect(body).toContain('"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-"');
  });

  it("never reads a name, an email or a user id from the credential, and returns only the token and the code", () => {
    expect(swift).not.toMatch(/fullName/);
    expect(body.replace("requestedScopes = [.email]", "")).not.toMatch(/\.(email|user)\b/);
    expect(body).not.toMatch(/credential\.email/);
    const resolves = [...body.matchAll(/\.resolve\(([^)]*)\)/g)].map((m) => m[1]);
    expect(resolves).toEqual(['["identityToken": token, "authorizationCode": code]']);
  });

  it("rejects with CANCELLED, BUSY or FAILED only, and logs nothing", () => {
    const codes = new Set([...body.matchAll(/\.reject\("[^"]*", "(\w+)"\)/g)].map((m) => m[1]));
    expect(codes).toEqual(new Set(["CANCELLED", "BUSY", "FAILED"]));
    expect([...body.matchAll(/\.reject\(/g)].length).toBe([...body.matchAll(/\.reject\("[^"]*", "\w+"\)/g)].length);
    expect(body).toMatch(/ASAuthorizationError\)\?\.code == \.canceled/);
    expect(body).not.toMatch(/\bprint\(|NSLog|os_log|Logger\(|debugPrint|dump\(/);
    expect(body).not.toMatch(/localizedDescription/);
  });

  it("is registered by the app's screen, after PencilKit", () => {
    const main = read("native/ios/App/App/AppSignIn.swift");
    const load = /override open func capacitorDidLoad\(\) \{([^}]*)\}/.exec(main)?.[1] ?? "";
    const plugins = [...load.matchAll(/registerPluginInstance\((\w+)\(\)\)/g)].map((m) => m[1]);
    expect(plugins).toEqual(["AppSignInPlugin", "AppCalendarPlugin", "AppDictationPlugin", "AppInkPlugin", "AppAppleSignInPlugin"]);
  });
});

describe("the Xcode project", () => {
  const project = read("native/ios/App/App.xcodeproj/project.pbxproj");

  it("compiles the plugin", () => {
    expect(project).toContain("AppAppleSignIn.swift in Sources");
    expect(project).toMatch(/\/\* AppAppleSignIn\.swift in Sources \*\/ = \{isa = PBXBuildFile; fileRef = (\w+) \/\* AppAppleSignIn\.swift \*\/; \};/);
    const sources = /\/\* Sources \*\/ = \{\s*isa = PBXSourcesBuildPhase;[^]*?files = \(([^)]*)\)/.exec(project)?.[1] ?? "";
    expect(sources).toContain("AppAppleSignIn.swift in Sources");
  });

  it("gives the app target the Sign in with Apple entitlements file in both configurations", () => {
    expect([...project.matchAll(/CODE_SIGN_ENTITLEMENTS = App\/App\.entitlements;/g)].length).toBe(2);
    expect([...project.matchAll(/CODE_SIGN_ENTITLEMENTS = /g)].length).toBe(2);
    const configs = [...project.matchAll(/isa = XCBuildConfiguration;[^]*?name = (\w+);/g)].map((m) => m[0]);
    const app = configs.filter((c) => c.includes("PRODUCT_BUNDLE_IDENTIFIER = com.patrick.termtrail;"));
    expect(app.length).toBe(2);
    for (const c of app) expect(c).toContain("CODE_SIGN_ENTITLEMENTS = App/App.entitlements;");
    expect(project).toMatch(/\/\* App\.entitlements \*\/ = \{isa = PBXFileReference; lastKnownFileType = text\.plist\.entitlements; path = App\.entitlements; sourceTree = "<group>"; \};/);
  });

  it("the entitlements file asks for Sign in with Apple, Default", () => {
    const entitlements = read("native/ios/App/App/App.entitlements");
    expect(entitlements).toMatch(/<key>com\.apple\.developer\.applesignin<\/key>\s*<array>\s*<string>Default<\/string>\s*<\/array>/);
    expect([...entitlements.matchAll(/<key>/g)].length).toBe(1);
  });
});

describe("uploads", () => {
  it("the default export stays internal-only", () => {
    const plist = read("native/scripts/ExportOptions.plist");
    expect(plist).toMatch(/<key>testFlightInternalTestingOnly<\/key>\s*<true\/>/);
  });

  it("the App Store export is the same upload without the internal-only mark", () => {
    const plist = read("native/scripts/ExportOptions-AppStore.plist");
    expect(plist).not.toContain("testFlightInternalTestingOnly");
    expect(plist).toMatch(/<key>method<\/key>\s*<string>app-store-connect<\/string>/);
    expect(plist).toMatch(/<key>destination<\/key>\s*<string>upload<\/string>/);
    expect(plist).toMatch(/<key>signingStyle<\/key>\s*<string>automatic<\/string>/);
    expect(plist).toMatch(/<key>teamID<\/key>\s*<string>D3KJUN7ZQH<\/string>/);
    expect(plist).toMatch(/<key>manageAppVersionAndBuildNumber<\/key>\s*<false\/>/);
  });

  it("testflight.sh uses ExportOptions.plist unless --app-store is given", () => {
    const script = read("native/scripts/testflight.sh");
    expect(script).toContain('-exportOptionsPlist "$EXPORT_OPTIONS"');
    expect([...script.matchAll(/-exportOptionsPlist /g)].length).toBe(1);
    expect([...script.matchAll(/EXPORT_OPTIONS=/g)].map((m) => script.slice(m.index!, script.indexOf("\n", m.index!)).trim())).toEqual([
      "EXPORT_OPTIONS=scripts/ExportOptions.plist",
      "EXPORT_OPTIONS=scripts/ExportOptions-AppStore.plist ;;",
    ]);
    expect(script).toContain("--app-store) EXPORT_OPTIONS=scripts/ExportOptions-AppStore.plist ;;");
    expect(script).toContain('if [ "$UPLOAD" = 0 ]; then');
    expect(script).not.toContain('"${1:-}"');
    // Options are read before anything is installed or built.
    expect(script.indexOf("for arg in")).toBeGreaterThan(0);
    expect(script.indexOf("for arg in")).toBeLessThan(script.indexOf("npm install"));
  });

  it("testflight.sh's options: the default, --no-upload, --app-store, both, and nothing else", () => {
    const script = read("native/scripts/testflight.sh");
    const block = /^UPLOAD=1\n[^]*?^done$/m.exec(script)?.[0];
    expect(block).toBeDefined();
    const run = (...args: string[]) => {
      const r = spawnSync("bash", ["-c", `set -euo pipefail\n${block}\necho "$UPLOAD $EXPORT_OPTIONS"`, "testflight.sh", ...args], { encoding: "utf8" });
      return { status: r.status, out: r.stdout.trim() };
    };
    expect(run()).toEqual({ status: 0, out: "1 scripts/ExportOptions.plist" });
    expect(run("--no-upload")).toEqual({ status: 0, out: "0 scripts/ExportOptions.plist" });
    expect(run("--app-store")).toEqual({ status: 0, out: "1 scripts/ExportOptions-AppStore.plist" });
    expect(run("--no-upload", "--app-store")).toEqual({ status: 0, out: "0 scripts/ExportOptions-AppStore.plist" });
    expect(run("--appstore").status).toBe(2);
    expect(run("--no-upload", "extra").status).toBe(2);
  });
});
