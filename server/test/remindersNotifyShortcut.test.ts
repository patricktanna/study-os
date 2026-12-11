import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

describe("Reminders notification shortcut discoverability", () => {
  it("keeps Thai and English i18n parity for rem.notify.shortcut* keys without literal Termtrail", () => {
    const src = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    for (const key of [
      "rem.notify.shortcutSetup",
      "rem.notify.shortcutBlocked",
      "rem.notify.shortcutInstall",
      "rem.notify.shortcutApp",
    ]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"([^"]+)"`, "g"))];
      expect(matches, key).toHaveLength(2);
      for (const [, text] of matches) expect(text).not.toContain("Termtrail");
    }
  });

  it("shows the 1-tap notification shortcut pill only when notifications/push need setup (TH & EN)", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { NotifyShortcutPill, notifyShortcutKey } = await import(
      new URL("../../client/src/screens/Reminders.tsx", import.meta.url).href
    );

    expect(notifyShortcutKey("on", "on", false)).toBeNull();
    expect(notifyShortcutKey("on", null, false)).toBeNull();
    expect(notifyShortcutKey("on", "no-worker", false)).toBeNull();
    expect(notifyShortcutKey("on", "off", false)).toBe("rem.notify.shortcutSetup");
    expect(notifyShortcutKey("off", "off", false)).toBe("rem.notify.shortcutSetup");
    expect(notifyShortcutKey("blocked", "off", false)).toBe("rem.notify.shortcutBlocked");
    expect(notifyShortcutKey("off", "needs-install", false)).toBe("rem.notify.shortcutInstall");
    expect(notifyShortcutKey("unsupported", "native-app", true)).toBe("rem.notify.shortcutApp");

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    expect(renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(NotifyShortcutPill, { notify: "on", push: "on", appNoNotify: false, onJump: () => {} }),
    ))).toBe("");

    const thSetup = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(NotifyShortcutPill, { notify: "off", push: "off", appNoNotify: false, onJump: () => {} }),
    ));
    expect(thSetup).toContain("ยังไม่เปิดแจ้งเตือนบนอุปกรณ์นี้ · แตะเพื่อตั้งค่า");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const enInstall = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(NotifyShortcutPill, { notify: "off", push: "needs-install", appNoNotify: false, onJump: () => {} }),
    ));
    expect(enInstall).toContain("Add to Home Screen for alerts · See how");

    const remindersSrc = readFileSync(new URL("../../client/src/screens/Reminders.tsx", import.meta.url), "utf8");
    expect(remindersSrc).toContain('id="reminders-notify-card"');
    expect(remindersSrc).toContain('getElementById("reminders-notify-card")?.scrollIntoView');
  });
});
