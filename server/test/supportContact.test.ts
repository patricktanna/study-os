import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const moduleUrl = new URL("../../client/src/support/supportContact.ts", import.meta.url).href;
const { SUPPORT_LINKS, supportContactHtml } = await import(moduleUrl) as {
  SUPPORT_LINKS: Record<string, string>;
  supportContactHtml: (lang: "th" | "en", base?: string, more?: boolean) => string;
};
const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
describe("LINE-first support", () => {
  it("uses the supplied LINE account and preserves each Thai draft message", () => {
    expect(SUPPORT_LINKS.friend).toBe("https://line.me/R/ti/p/@199vdfya");
    expect(SUPPORT_LINKS.ideas).toBe("https://line.me/ti/g2/RCEm9CLwDvm4qwHn4jRjL2BaH5rkGbR43lZnLQ");
    for (const [key, message] of [["problem", "แจ้งปัญหา"], ["help", "ถามวิธีใช้"]]) {
      const u = new URL(SUPPORT_LINKS[key!]!);
      expect(u.origin + u.pathname).toBe("https://line.me/R/oaMessage/@199vdfya/");
      expect(decodeURIComponent(u.search.slice(1))).toBe(message);
    }
  });
  it("opens every LINE link externally, keeps email secondary, and does not publish the private forwarding inbox", () => {
    for (const lang of ["th", "en"] as const) {
      const html = supportContactHtml(lang);
      const links = [...html.matchAll(/<a\b[^>]*href="https:\/\/line\.me\/[^>]+>/g)];
      expect(links).toHaveLength(5);
      for (const [a] of links) { expect(a).toContain('target="_blank"'); expect(a).toContain('rel="noopener noreferrer"'); }
      expect(html.indexOf("https://line.me/")).toBeLessThan(html.indexOf("mailto:support@termtrail.com"));
      expect(html).not.toContain("termtrail.support@gmail.com");
      expect(html).toContain("OTP");
      expect(html).toContain(lang === "en" ? "volunteers" : "อาสาสมัคร");
      expect(html).toContain(lang === "en" ? "24 hours" : "24 ชั่วโมง");
      expect(html).toContain(lang === "en" ? "not guaranteed" : "ไม่สามารถรับประกัน");
      expect(html).not.toMatch(/9:00|21:00|We reply daily/);
    }
  });
  it("serves the QR locally and respects deployments beneath a path", () => {
    const html = supportContactHtml("th", "/termtrail");
    expect(html).toContain('src="/termtrail/support/line-qr.png"');
    expect(html.match(/class="support-line-logo"/g)).toHaveLength(4);
    expect(html).toContain('src="/termtrail/support/line-brand.png"');
    expect(html).toContain('href="/termtrail/support/"');
    expect(supportContactHtml("en", "", false)).not.toContain('href="/support/en/"');
    const qr = readFileSync(new URL("../../client/public/support/line-qr.png", import.meta.url));
    expect(qr.subarray(1,4).toString()).toBe("PNG");
    expect([qr.readUInt32BE(16),qr.readUInt32BE(20)]).toEqual([360,360]);
  });
  it("uses the same section in Settings and on the landing page", () => {
    expect(read("client/src/screens/Settings.tsx")).toContain("<SupportContact />");
    expect(read("client/src/components/Landing.tsx")).toContain("<SupportContact landing />");
  });
});
