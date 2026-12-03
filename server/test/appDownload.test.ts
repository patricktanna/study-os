/**
 * Saving the server's files in the Android app (client/src/appDownload.ts, owner 2026-12-02,
 * decision 4(m)): the page hands the app's AppDownload plugin only a one-time address, never an
 * address that needs her session; an Android app without the plugin is never given a link at all.
 */
import { describe, it, expect, afterEach } from "vitest";

// Typed by hand: `typeof import(...)` would pull the client's module graph into the server's type check.
type Where = "downloads" | "app";
const client = (await import(new URL("../../client/src/appDownload.ts", import.meta.url).href)) as {
  downloadMode: () => "link" | "app" | "update";
  saveInApp: (
    kind: "studyplan.ics",
    ask: (kind: "studyplan.ics") => Promise<{ path: string; name: string }>,
    origin: string,
    base: (path: string) => string,
  ) => Promise<{ name: string; where: Where }>;
  ONE_TIME_PATH: RegExp;
};

const g = globalThis as { Capacitor?: unknown };
const T = "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG";
type Saved = { url: string; name: string };
const withApp = (platform: "ios" | "android", plugin?: { save: (o: Saved) => Promise<{ name: string; where: Where }> }) => {
  g.Capacitor = { isNativePlatform: () => true, getPlatform: () => platform, Plugins: plugin ? { AppDownload: plugin } : {} };
};

describe("where the page is decides how a server file is saved", () => {
  afterEach(() => { delete g.Capacitor; });

  it("a browser and the iPhone app: an ordinary link, with their own session", () => {
    expect(client.downloadMode()).toBe("link");
    withApp("ios");
    expect(client.downloadMode()).toBe("link");
  });

  it("the Android app with AppDownload: through the app", () => {
    withApp("android", { save: async (o) => ({ name: o.name, where: "downloads" }) });
    expect(client.downloadMode()).toBe("app");
  });

  it("an Android app from before AppDownload: never a link, since that build hands the download manager her cookie", () => {
    withApp("android");
    expect(client.downloadMode()).toBe("update");
    g.Capacitor = { isNativePlatform: () => true, getPlatform: () => "android", Plugins: { AppDownload: { save: "not a function" } } };
    expect(client.downloadMode()).toBe("update");
  });
});

describe("saving through the app", () => {
  afterEach(() => { delete g.Capacitor; });
  const calls: Saved[] = [];
  const recordingPlugin = { save: async (o: Saved) => { calls.push(o); return { name: o.name, where: "downloads" as Where }; } };

  it("hands the plugin the one-time address under the app's own address and sub-path, and the server's name", async () => {
    calls.length = 0;
    withApp("android", recordingPlugin);
    const asked: string[] = [];
    const result = await client.saveInApp(
      "studyplan.ics",
      async (kind) => { asked.push(kind); return { path: `/api/dl/${T}`, name: "studyos-plan.ics" }; },
      "https://termtrail.com",
      (p) => `/termtrail${p}`,
    );
    expect(asked).toEqual(["studyplan.ics"]);
    expect(calls).toEqual([{ url: `https://termtrail.com/termtrail/api/dl/${T}`, name: "studyos-plan.ics" }]);
    expect(result).toEqual({ name: "studyos-plan.ics", where: "downloads" });
  });

  it("never hands the plugin an address that needs her session, or anything but a one-time address", async () => {
    withApp("android", recordingPlugin);
    for (const path of ["/api/studyplan/ics", "/api/dl/short", `/api/dl/${T}?x=1`, `https://evil.example/api/dl/${T}`, `//evil.example/api/dl/${T}`, `/api/dl/${T}/../../studyplan/ics`]) {
      calls.length = 0;
      await expect(client.saveInApp("studyplan.ics", async () => ({ path, name: "studyos-plan.ics" }), "https://termtrail.com", (p) => p)).rejects.toThrow();
      expect(calls).toEqual([]);
    }
  });

  it("without the plugin, nothing is asked for and nothing is saved", async () => {
    let asked = false;
    await expect(client.saveInApp("studyplan.ics", async () => { asked = true; return { path: `/api/dl/${T}`, name: "x.ics" }; }, "https://termtrail.com", (p) => p)).rejects.toThrow();
    expect(asked).toBe(false);
  });

  it("a refusal from the server or the plugin reaches the page", async () => {
    withApp("android", { save: async () => { throw Object.assign(new Error("refused"), { code: "FAILED" }); } });
    await expect(client.saveInApp("studyplan.ics", async () => ({ path: `/api/dl/${T}`, name: "studyos-plan.ics" }), "https://termtrail.com", (p) => p)).rejects.toThrow("refused");
    withApp("android", recordingPlugin);
    await expect(client.saveInApp("studyplan.ics", async () => { throw { code: "NOTHING_TO_SAVE" }; }, "https://termtrail.com", (p) => p)).rejects.toEqual({ code: "NOTHING_TO_SAVE" });
  });

  it("the page's idea of a one-time address is the server's", () => {
    expect(client.ONE_TIME_PATH.test(`/api/dl/${T}`)).toBe(true);
    expect(client.ONE_TIME_PATH.test(`/api/dl/${T}x`)).toBe(false);
  });
});
