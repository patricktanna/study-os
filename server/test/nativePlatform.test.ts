import { describe, it, expect, afterEach } from "vitest";
import { nativePlatform, inNativeApp } from "../../client/src/native.js";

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
