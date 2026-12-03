import { describe, it, expect, afterEach } from "vitest";
import { nativePlatform, inNativeApp, googleSignInInApp } from "../../client/src/native.js";

// client/src/native.ts: which app the page is in. Both apps put `Capacitor` on the page; a browser
// has none (or, with a Capacitor web build, one that says it is not native).
const g = globalThis as { Capacitor?: unknown };
const withCapacitor = (cap: unknown) => { g.Capacitor = cap; };

describe("which app the page is in", () => {
  afterEach(() => { delete g.Capacitor; });

  it("in a browser, none", () => {
    expect(nativePlatform()).toBeNull();
    expect(inNativeApp()).toBe(false);
    withCapacitor({ isNativePlatform: () => false, getPlatform: () => "web" });
    expect(nativePlatform()).toBeNull();
  });

  it("the iPhone app and the Android app, told apart", () => {
    withCapacitor({ isNativePlatform: () => true, getPlatform: () => "ios" });
    expect(nativePlatform()).toBe("ios");
    expect(inNativeApp()).toBe(true);
    withCapacitor({ isNativePlatform: () => true, getPlatform: () => "android" });
    expect(nativePlatform()).toBe("android");
    expect(inNativeApp()).toBe(true);
  });

  it("an app that does not say which is the iPhone app, the only one before Android", () => {
    withCapacitor({ isNativePlatform: () => true });
    expect(nativePlatform()).toBe("ios");
  });

  it("a bridge that throws counts as a browser", () => {
    withCapacitor({ isNativePlatform: () => { throw new Error("gone"); } });
    expect(nativePlatform()).toBeNull();
    expect(inNativeApp()).toBe(false);
  });
});

describe("an app sign-in the server refused", () => {
  afterEach(() => { delete g.Capacitor; });
  const back = (url: string) => withCapacitor({ isNativePlatform: () => true, getPlatform: () => "android", Plugins: { AppSignIn: { start: async () => ({ url }) } } });
  const attempt = async () => {
    let redeemed = false;
    const err = await googleSignInInApp((c) => `https://termtrail.com/api/auth/google?app=${c}`, async () => { redeemed = true; }).catch((e: unknown) => e);
    return { code: (err as { code?: string } | null)?.code, redeemed };
  };

  it("says why: not on the invite list, or sign-ups closed, and redeems nothing", async () => {
    back("com.patrick.termtrail://signin?error=not_invited");
    expect(await attempt()).toEqual({ code: "NOT_INVITED", redeemed: false });
    back("com.patrick.termtrail://signin?error=signups_closed");
    expect(await attempt()).toEqual({ code: "SIGNUPS_CLOSED", redeemed: false });
  });
});
