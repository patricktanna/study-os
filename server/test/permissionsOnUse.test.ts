/**
 * The phone apps ask for each permission the first time a feature needs it, never when the app
 * opens (privacy policy section 2), and the iPhone's speech recognition runs on the phone when the
 * iPhone can (section 5). Static checks of the code that can ask (privacy findings, 2026-12-03).
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
const code = (text: string) => text.replace(/^\s*(\*|\/\/|\/\*).*$/gm, "");
const files = (dir: string, ext: RegExp) => readdirSync(new URL(`../../${dir}/`, import.meta.url), { recursive: true })
  .map(String).filter((f) => ext.test(f)).map((f) => `${dir}/${f}`);

describe("native code asks only inside a plugin method the page calls for a feature", () => {
  const ASKS = /requestPermissions|requestPermissionForAlias|requestAllPermissions|ActivityCompat\.request|requestAuthorization|requestAccess|requestFullAccessToEvents|requestWhenInUseAuthorization|requestAlwaysAuthorization/;

  it("only the calendar and dictation plugins ask (iPhone and Android); the app's start-up code never does", () => {
    const asking = [
      ...files("native/ios/App/App", /\.swift$/),
      ...files("native/android/app/src/main/java", /\.java$/),
    ].filter((f) => ASKS.test(code(read(f)))).map((f) => f.split("/").pop()).sort();
    expect(asking).toEqual(["AppCalendar.swift", "AppCalendarPlugin.java", "AppDictation.swift", "AppDictationPlugin.java"]);
    for (const f of ["native/ios/App/App/AppDelegate.swift", "native/ios/App/App/SceneDelegate.swift", "native/android/app/src/main/java/com/patrick/termtrail/MainActivity.java"]) {
      expect(ASKS.test(code(read(f))), f).toBe(false);
    }
  });

  it("asks inside the method the page calls (start / busy times), not when the plugin loads", () => {
    const dictation = code(read("native/ios/App/App/AppDictation.swift"));
    const load = /public override func load\(\) \{([^]*?)\n    \}/.exec(dictation)?.[1] ?? "";
    expect(load).not.toMatch(ASKS);
    expect(/@objc func start\(_ call: CAPPluginCall\) \{[^]*?requestAuthorization/.test(dictation)).toBe(true);
    const android = code(read("native/android/app/src/main/java/com/patrick/termtrail/AppDictationPlugin.java"));
    expect(/public void load\(\) \{[^}]*requestPermission/.test(android)).toBe(false);
  });

  it("iPhone speech recognition stays on the phone whenever the iPhone can", () => {
    expect(read("native/ios/App/App/AppDictation.swift")).toMatch(/request\.requiresOnDeviceRecognition = recognizer\.supportsOnDeviceRecognition/);
  });
});

describe("the page asks for location and notifications only from a feature", () => {
  it("location and notification prompts come only from the map, walking directions and the notification switches; never from start-up", () => {
    const PROMPTS = /navigator\.geolocation\.(getCurrentPosition|watchPosition)|Notification\.requestPermission|pushManager\.subscribe|getUserMedia/;
    const asking = files("client/src", /\.(ts|tsx)$/).filter((f) => PROMPTS.test(code(read(f)))).map((f) => f.replace("client/src/", "")).sort();
    expect(asking).toEqual(["components/Directions.tsx", "push.ts", "reminderAlerts.ts", "screens/CampusMap.tsx"]);
    for (const f of ["client/src/main.tsx", "client/src/App.tsx"]) expect(PROMPTS.test(code(read(f))), f).toBe(false);
  });
});
