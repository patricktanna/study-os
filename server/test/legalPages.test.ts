/**
 * The privacy policy, the delete-account page and the privacy notice (client/src/legal/; owner
 * 2026-12-02, decisions 1, 4(h), 11, 13, 14, 15): the texts are complete (no placeholder can reach
 * a student), Thai and English say the same thing, every number they promise is the number the code
 * keeps to, a change of wording is always a deliberate decision (a new version, announced 7 days
 * ahead, or a typo update of the fingerprint), the public pages load nothing from another site, and
 * every place the owner asked for a link has one.
 *
 * Client modules are imported at run time and typed by hand (as in clockFormat.test.ts): they import
 * each other with .ts extensions, which the server's typecheck does not take.
 */
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const url = (rel: string) => new URL(`../../${rel}`, import.meta.url);
const read = (rel: string) => readFileSync(url(rel), "utf8");
const readLegal = (name: string) => read(`client/src/legal/${name}`);

type Inline = { t: "text" | "b"; v: string } | { t: "a"; v: string; href: string };
type Block = { t: "h1" | "h2" | "h3"; id: string; inl: Inline[] } | { t: "p"; inl: Inline[] } | { t: "ul" | "ol"; items: Inline[][] };
type Lang = "th" | "en";
type Doc = "privacy" | "delete-account";

const { parseLegal, docTitle, legalPath, legalDocOfPath, sitePathIn } = (await import(url("client/src/legal/legalDoc.ts").href)) as {
  parseLegal: (source: string, vars: { app: string; version: string }) => Block[];
  docTitle: (blocks: Block[]) => string;
  legalPath: (doc: Doc, lang: Lang) => string;
  legalDocOfPath: (href: string) => Doc | null;
  sitePathIn: (href: string, lang: Lang) => string;
};
const policy = (await import(url("client/src/legal/policy.ts").href)) as {
  POLICY_STATUS: "interim" | "final";
  POLICY_SHA256: string;
  POLICY_HISTORY: readonly { version: string; announced: string | null; sha256: string }[];
  POLICY_VERSION: string;
  UPCOMING_CHANGE: { version: string; announced: string } | null;
  CONTACT_EMAIL: string;
  POLICY_FILES: readonly string[];
  formatPolicyDate: (iso: string, lang: Lang) => string;
  bangkokToday: (now?: Date) => string;
  policyBannerDue: (today: string, upcoming?: { version: string; announced: string } | null, dismissed?: boolean) => boolean;
};
const { renderLegalPage, legalPageFiles, noscriptLinks, PAGE_COLOURS } = (await import(url("client/src/legal/legalHtml.ts").href)) as {
  renderLegalPage: (a: { doc: Doc; lang: Lang; base: string; appName: string; source: string }) => string;
  legalPageFiles: (a: { base: string; read: (n: string) => string; appName: (l: Lang) => string }) => { fileName: string; html: string }[];
  noscriptLinks: (a: { base: string; read: (n: string) => string; appName: (l: Lang) => string }) => string;
  PAGE_COLOURS: Record<"light" | "dark", Record<"bg" | "fg" | "link", string>>;
};
const { appName } = (await import(url("client/src/brand.ts").href)) as { appName: (l: Lang) => string };
const { POLICY_VERSION: SERVER_POLICY_VERSION, POLICY_STATUS: SERVER_POLICY_STATUS, POLICY_SHA256: SERVER_POLICY_SHA256 } = await import("../src/privacyNotice.js");
const { RETENTION } = await import("../src/retention.js");
const { FOLLOW_UP } = await import("../src/noticeFollowUp.js");

const LANGS: Lang[] = ["th", "en"];
const DOCS = ["privacy", "delete-account", "notice"] as const;
const vars = (lang: Lang) => ({ app: appName(lang), version: policy.formatPolicyDate(policy.POLICY_VERSION, lang) });

// i18n.tsx, read as text the way brand.test.ts and aiGateway.test.ts read it.
const i18n = read("client/src/i18n.tsx");
const values = (key: string) => i18n.split("\n").flatMap((line) => {
  const m = /^\s+"([\w.-]+)": (".*"),\s*$/.exec(line);
  return m && m[1] === key ? [JSON.parse(m[2]!) as string] : [];
});
const th = (key: string) => values(key)[0]!;
const en = (key: string) => values(key)[1]!;
const inLang = (key: string, lang: Lang) => (lang === "th" ? th(key) : en(key));

describe("the legal texts are complete", () => {
  it("exist in Thai and English (and 'what changed' whenever a change is announced or in force)", () => {
    for (const doc of DOCS) for (const lang of LANGS) expect(existsSync(url(`client/src/legal/${doc}.${lang}.md`)), `${doc}.${lang}`).toBe(true);
    if (policy.UPCOMING_CHANGE || policy.POLICY_HISTORY.length > 1) {
      for (const lang of LANGS) expect(existsSync(url(`client/src/legal/changes.${lang}.md`)), `changes.${lang}`).toBe(true);
    }
  });

  it("hold no placeholder, no unfinished text, no unknown {name}: nothing a student could read as a draft", () => {
    const files = readdirSync(url("client/src/legal")).filter((f) => f.endsWith(".md"));
    expect(files.length).toBeGreaterThanOrEqual(6);
    for (const f of files) {
      const text = readLegal(f);
      const stripped = text.replace(/\[[^\][]+\]\((https:\/\/[^\s()]+|mailto:[^\s()]+|\/[A-Za-z0-9/_#.-]*)\)/g, "");
      expect(/[[\]]/.test(stripped), `${f}: a [ or ] outside a link`).toBe(false);
      expect(/\b(TODO|TBD|FIXME|XXX)\b|lorem/i.test(text), `${f}: unfinished`).toBe(false);
      expect(text.replace(/\{(app|version)\}/g, "").match(/[{}]/), `${f}: a {placeholder}`).toBeNull();
      const lang = f.endsWith(".th.md") ? "th" : "en";
      expect(() => parseLegal(text, vars(lang)), f).not.toThrow();
    }
  });

  it("never spell the product's name (only {app}; the address termtrail.com is fine)", () => {
    for (const f of readdirSync(url("client/src/legal")).filter((n) => n.endsWith(".md"))) {
      for (const name of new Set([appName("th"), appName("en"), "StudyOS"])) expect(readLegal(f).includes(name), `${f}: ${name}`).toBe(false);
    }
  });

  it("say the same thing in both languages: the same headings, lists and links, in the same order", () => {
    const shape = (blocks: Block[]) => blocks.map((b) => (b.t === "ul" || b.t === "ol" ? `${b.t}${b.items.length}` : b.t));
    const hrefs = (blocks: Block[]) => blocks.flatMap((b) => ("inl" in b ? [b.inl] : b.items)).flat().flatMap((p) => (p.t === "a" ? [p.href] : []));
    const bolds = (blocks: Block[]) => blocks.flatMap((b) => ("inl" in b ? [b.inl] : b.items)).flat().filter((p) => p.t === "b").length;
    for (const doc of DOCS) {
      const [t, e] = LANGS.map((lang) => parseLegal(readLegal(`${doc}.${lang}.md`), vars(lang)));
      expect(shape(t!), doc).toEqual(shape(e!));
      expect(hrefs(t!), doc).toEqual(hrefs(e!));
      expect(bolds(t!), doc).toBe(bolds(e!));
    }
  });
});

describe("what the texts promise is what the code does", () => {
  it("the policy and AI Settings name app-added content and the full set of existing AI uses", () => {
    for (const lang of LANGS) {
      const settings = ["ai.settings.body", "ai.settings.purposes"].map((key) => inLang(key, lang)).join("\n");
      const text = readLegal(`privacy.${lang}.md`).split("## 4.")[1]!.split("## 5.")[0]!;
      const concepts = lang === "en"
        ? [/create, add or select/, /photos/, /documents/, /handwriting/, /scanned pages/, /mind maps/, /handwritten diagrams/, /chapters/, /old exams/, /questions/, /explanations/, /written answers/]
        : [/สร้าง เพิ่ม หรือเลือกใช้/, /รูป/, /เอกสาร/, /ลายมือ/, /หน้าที่สแกน/, /แผนผังความคิด/, /วาดแผนภาพ/, /แบ่งบท/, /ข้อสอบเก่า/, /คำถาม/, /คำอธิบาย/, /คำตอบแบบเขียน/];
      for (const concept of concepts) {
        expect(settings, `${lang} Settings: ${concept}`).toMatch(concept);
        expect(text, `${lang} policy: ${concept}`).toMatch(concept);
      }
    }
  });
  const raw = (doc: string, lang: Lang) => readLegal(`${doc}.${lang}.md`);
  const mail = `[${policy.CONTACT_EMAIL}](mailto:${policy.CONTACT_EMAIL})`;

  it("the contact address is the owner's (decision 13), the same everywhere", () => {
    expect(policy.CONTACT_EMAIL).toBe("hello@termtrail.com");
    for (const doc of DOCS) for (const lang of LANGS) expect(raw(doc, lang), `${doc}.${lang}`).toContain(mail);
  });

  it("the privacy policy: its version, who is responsible, the independence line, the way to delete", () => {
    for (const lang of LANGS) {
      const text = raw("privacy", lang);
      expect(text).toContain("{version}");
      expect(text).toContain("Patrick Tanna");
      expect(text).toContain(inLang("legal.independent", lang));
      expect(text).toContain("](/delete-account)");
      // Decision 11 (interim wording): under 20, a parent or guardian; 10 or under, deleted.
      expect(text).toMatch(/20/);
      expect(text).toMatch(/10/);
    }
  });

  it("the delete-account page: the real button names, who makes the app, and every period the code keeps to", () => {
    for (const lang of LANGS) {
      const text = raw("delete-account", lang);
      // The steps name the real controls: Settings, then the card's red button.
      expect(text).toContain(`**${inLang("nav.settings", lang)}**`);
      expect(text).toContain(`**${inLang("delete.button", lang)}**`);
      expect(text).toContain("Patrick Tanna"); // Google Play: the developer's name on the page
      expect(text).toContain(inLang("legal.independent", lang));
      expect(text).toContain("](/privacy)");
      // Each period is the one server/src/retention.ts deletes at (decision 1: by email within 30 days).
      for (const n of [RETENTION.backupDays, RETENTION.logDays, RETENTION.aiUsageDays, RETENTION.revokedFeedDays, 30]) {
        expect(text, `${lang}: ${n}`).toMatch(new RegExp(`(^|\\D)${n}(\\D|$)`));
      }
      expect(text).toContain("DeepSeek");
    }
    expect(RETENTION).toMatchObject({ backupDays: 14, logDays: 90, aiUsageDays: 90, revokedFeedDays: 180, unusedAccountYears: 2 });
  });

  it("the notice: DeepSeek outside Thailand, optional; the server in Thailand; how long; the rights; under 20; independence", () => {
    for (const lang of LANGS) {
      const text = raw("notice", lang);
      expect(text).toContain("DeepSeek");
      expect(text).toMatch(lang === "th" ? /นอกประเทศไทย/ : /outside Thailand/);
      expect(text).toMatch(lang === "th" ? /ในประเทศไทย/ : /in Thailand/);
      expect(text).toContain(inLang("legal.independent", lang));
      expect(text).toContain(inLang("nav.settings", lang) === "ตั้งค่า" ? "หน้าตั้งค่า" : "Settings");
      for (const n of [RETENTION.unusedAccountYears, RETENTION.backupDays]) expect(text, `${lang}: ${n}`).toMatch(new RegExp(`(^|\\D)${n}(\\D|$)`));
      expect(text).toMatch(/20/);
    }
    // The privacy policy says the same periods.
    for (const lang of LANGS) for (const n of [RETENTION.unusedAccountYears, RETENTION.backupDays]) expect(raw("privacy", lang)).toMatch(new RegExp(`(^|\\D)${n}(\\D|$)`));
  });
});

describe("every number the texts state is the constant the code keeps to (privacy findings, 2026-12-03)", () => {
  const DAY = 86_400_000;
  const MIN = 60_000;
  const legal = (doc: string, lang: Lang) => readLegal(`${doc}.${lang}.md`);
  /** The one number a sentence states (fails when the sentence is gone or says no number). */
  const stated = (text: string, re: RegExp, what: string) => {
    const m = re.exec(text);
    expect(m, `${what}: the sentence is missing`).not.toBeNull();
    return Number(m![1]);
  };

  it("the privacy policy, section 6 and the sections it refers to", async () => {
    const { SESSION_MAX_AGE_MS } = await import("../src/sessionStore.js");
    const { DOWNLOAD_TTL_MS } = await import("../src/downloadLinks.js");
    const { HANDOFF_TTL_MS } = await import("../src/appSignIn.js");
    const { PUSH_RECORD_DAYS } = await import("../src/push.js");
    const { JOURNAL_DAYS } = await import("../src/deletionJournal.js");
    const { CLOCK_GUARD_DAYS } = await import("../src/retention.js");
    const { SWEEP_MIN_AGE_MS } = await import("../src/uploadFiles.js");
    expect(DOWNLOAD_TTL_MS).toBe(HANDOFF_TTL_MS);
    const rules: { what: string; en: RegExp; th: RegExp; is: (n: number) => boolean }[] = [
      { what: "sign-in cookie", en: /the cookie lasts (\d+) days/, th: /คุกกี้ใช้ได้ (\d+) วัน/, is: (n) => n * DAY === SESSION_MAX_AGE_MS },
      { what: "one-time codes and download addresses", en: /work once, within (\d+) minutes/, th: /ใช้ได้ครั้งเดียวภายใน (\d+) นาที/, is: (n) => n * MIN === HANDOFF_TTL_MS && n * MIN === DOWNLOAD_TTL_MS },
      { what: "records of sent notifications", en: /notifications were sent \(website only\): deleted after (\d+) days/, th: /ส่งการแจ้งเตือนอะไรไปแล้ว \(เฉพาะบนเว็บ\): ถูกลบเมื่อครบ (\d+) วัน/, is: (n) => n === PUSH_RECORD_DAYS },
      { what: "the deletions journal", en: /beside the database for (\d+) days/, th: /ไว้ข้างฐานข้อมูล (\d+) วัน/, is: (n) => n === JOURNAL_DAYS },
      { what: "the pause of the 2-year deletion", en: /signs in to \{app\} for (\d+) days, this waits/, th: /เข้าสู่ระบบ \{app\} เลย (\d+) วัน การลบนี้จะรอ/, is: (n) => n === CLOCK_GUARD_DAYS },
      // The sweep deletes a file unused for a day, and runs every hour.
      { what: "upload files nothing uses", en: /nothing uses any more is deleted within (\d+) days/, th: /ไม่มีอะไรใช้แล้วจะถูกลบภายใน (\d+) วัน/, is: (n) => n * DAY >= SWEEP_MIN_AGE_MS + 60 * MIN },
      { what: "revoked calendar links", en: /is kept for (\d+) days so the old link/, th: /ไม่ผูกกับใคร ไว้ (\d+) วัน/, is: (n) => n === RETENTION.revokedFeedDays },
      { what: "backups", en: /Every backup and every copy is deleted after (\d+) days/, th: /ข้อมูลสำรองและสำเนาทุกชุดถูกลบเมื่อครบ (\d+) วัน/, is: (n) => n === RETENTION.backupDays },
      { what: "server logs", en: /Server logs: deleted after (\d+) days/, th: /บันทึกการทำงานของเซิร์ฟเวอร์: ถูกลบเมื่อครบ (\d+) วัน/, is: (n) => n === RETENTION.logDays },
      { what: "AI cost records", en: /AI cost records: deleted after (\d+) days/, th: /บันทึกค่าใช้จ่าย AI: ถูกลบเมื่อครบ (\d+) วัน/, is: (n) => n === RETENTION.aiUsageDays },
      { what: "unused accounts", en: /signed in to for (\d+) years is deleted/, th: /เข้าสู่ระบบเลย (\d+) ปีจะถูกลบ/, is: (n) => n === RETENTION.unusedAccountYears },
      // An unread privacy notice (noticeFollowUp.ts): the one email, the date it gives, the least warning.
      { what: "unread notice: the email", en: /On day (\d+) we send one email to the account's email address/, th: /เมื่อครบ (\d+) วัน เราส่งอีเมลหนึ่งฉบับ/, is: (n) => n === FOLLOW_UP.emailDay && n === RETENTION.unreadNoticeEmailDay },
      { what: "unread notice: the date", en: /read the notice by: day (\d+),/, th: /ซึ่งคือเมื่อครบ (\d+) วัน/, is: (n) => n === FOLLOW_UP.deleteDay && n === RETENTION.unreadNoticeDeleteDay },
      { what: "unread notice: the least warning", en: /never less than (\d+) days after the email/, th: /ไม่น้อยกว่า (\d+) วันหลังส่งอีเมล/, is: (n) => n === FOLLOW_UP.warningDays },
    ];
    // Day 0 is never before FOLLOW_UP.from, and the policy names that day.
    expect(FOLLOW_UP.from).toBe("2026-12-07");
    expect(legal("privacy", "en")).toContain("(not before 7 December 2026)");
    expect(legal("privacy", "th")).toContain("(ไม่ก่อนวันที่ 7 ธันวาคม 2569)");
    for (const r of rules) {
      for (const lang of LANGS) {
        const n = stated(legal("privacy", lang), lang === "en" ? r.en : r.th, `${lang} ${r.what}`);
        expect(r.is(n), `${lang} ${r.what}: the policy says ${n}`).toBe(true);
      }
    }
  });

  it("the delete-account page and the notice", async () => {
    const { JOURNAL_DAYS } = await import("../src/deletionJournal.js");
    const { CLOCK_GUARD_DAYS } = await import("../src/retention.js");
    expect(stated(legal("delete-account", "en"), /account ID is kept for (\d+) days/, "en journal")).toBe(JOURNAL_DAYS);
    expect(stated(legal("delete-account", "th"), /ในรูปที่แปลงแล้วทางเดียวไว้ (\d+) วัน/, "th journal")).toBe(JOURNAL_DAYS);
    expect(stated(legal("delete-account", "en"), /for up to (\d+) days, so the old link/, "en revoked")).toBe(RETENTION.revokedFeedDays);
    expect(stated(legal("delete-account", "th"), /ไว้ไม่เกิน (\d+) วัน/, "th revoked")).toBe(RETENTION.revokedFeedDays);
    expect(stated(legal("notice", "en"), /signs in for (\d+) days, this waits/, "en notice pause")).toBe(CLOCK_GUARD_DAYS);
    expect(stated(legal("notice", "th"), /เข้าสู่ระบบเลย (\d+) วัน การลบนี้จะรอ/, "th notice pause")).toBe(CLOCK_GUARD_DAYS);
    expect(stated(legal("notice", "en"), /the account is deleted after (\d+) days, with an email/, "en notice unread")).toBe(FOLLOW_UP.deleteDay);
    expect(stated(legal("notice", "en"), /with an email on day (\d+) first/, "en notice email")).toBe(FOLLOW_UP.emailDay);
    expect(stated(legal("notice", "th"), /ไม่เคยกดผ่านประกาศนี้จะถูกลบเมื่อครบ (\d+) วัน/, "th notice unread")).toBe(FOLLOW_UP.deleteDay);
    expect(stated(legal("notice", "th"), /ส่งอีเมลแจ้งก่อนเมื่อครบ (\d+) วัน/, "th notice email")).toBe(FOLLOW_UP.emailDay);
  });
});

describe("a change of wording is always a deliberate decision", () => {
  const DAY = 86_400_000;
  const days = (a: string, b: string) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY;

  it("versions are dates, in order; each after the first was announced at least 7 days before", () => {
    const history = policy.POLICY_HISTORY;
    expect(history.length).toBeGreaterThan(0);
    history.forEach((h, i) => {
      expect(h.version).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      if (i > 0) {
        expect(h.version > history[i - 1]!.version, h.version).toBe(true);
        expect(h.announced, `${h.version} was never announced`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(days(h.announced!, h.version), `${h.version}: announced only ${days(h.announced!, h.version)} days ahead`).toBeGreaterThanOrEqual(7);
      }
    });
    expect(policy.POLICY_VERSION).toBe(history[history.length - 1]!.version);
  });

  it("the text is the text of the version in force (its fingerprint)", () => {
    const text = policy.POLICY_FILES.map((f) => `${f}\n${readLegal(f).replace(/\r\n?/g, "\n").trimEnd()}`).join("\n\0\n");
    const sha = createHash("sha256").update(text, "utf8").digest("hex");
    const current = policy.POLICY_HISTORY[policy.POLICY_HISTORY.length - 1]!.sha256;
    expect(sha, [
      "The privacy texts changed (client/src/legal/: the policy, the notice or the delete-account page).",
      "Decide which it is (client/src/legal/policy.ts explains each):",
      "- a change a student would read differently: announce it 7 days ahead (UPCOMING_CHANGE + changes.*.md), then add a NEW version to POLICY_HISTORY on the day;",
      "- a typo only, or POLICY_STATUS is still \"interim\": set the current version's sha256 to",
      `  ${sha}`,
    ].join("\n")).toBe(current);
  });

  it("an announced change is in the future and at least 7 days after its announcement", () => {
    const up = policy.UPCOMING_CHANGE;
    if (!up) return;
    expect(up.version > policy.POLICY_VERSION).toBe(true);
    expect(days(up.announced, up.version)).toBeGreaterThanOrEqual(7);
  });

  it("the server knows the same version, text fingerprint and status as the app", () => {
    expect(SERVER_POLICY_VERSION).toBe(policy.POLICY_VERSION);
    expect(SERVER_POLICY_SHA256, "set POLICY_SHA256 in server/src/privacyNotice.ts to the last POLICY_HISTORY sha256").toBe(policy.POLICY_HISTORY[policy.POLICY_HISTORY.length - 1]!.sha256);
    expect(SERVER_POLICY_STATUS).toBe(policy.POLICY_STATUS);
    expect(read("server/src/privacyNotice.ts")).toMatch(/export const POLICY_SHA256 = "[0-9a-f]{64}"; \/\/ @policy-sha256/);
    expect(read("server/src/privacyNotice.ts")).toMatch(/export const POLICY_VERSION = "[\d-]+"; \/\/ @policy-version/);
  });

  it("an interim policy is never deployed: deploy/update.sh refuses it before building", () => {
    const update = read("deploy/update.sh");
    const guard = update.indexOf('POLICY_STATUS: "interim" | "final" = "final"');
    expect(guard, "deploy/update.sh must check POLICY_STATUS").toBeGreaterThan(0);
    expect(update.indexOf("\nnpm ci\n")).toBeGreaterThan(0);
    expect(guard).toBeLessThan(update.indexOf("\nnpm ci\n"));
    // Checked on what was fetched, BEFORE the checkout moves (server/test/deployUpdate.test.ts runs it).
    expect(update.indexOf("git show '@{u}:client/src/legal/policy.ts'")).toBeGreaterThan(0);
    expect(update.indexOf("git show '@{u}:client/src/legal/policy.ts'")).toBeLessThan(update.indexOf("git merge --ff-only"));
    expect(read("client/src/legal/policy.ts")).toMatch(/export const POLICY_STATUS: "interim" \| "final" = "(interim|final)";/);
  });

  it("dates read as people write them, in Bangkok time", () => {
    expect(policy.formatPolicyDate("2026-12-07", "th")).toBe("7 ธันวาคม 2569");
    expect(policy.formatPolicyDate("2026-12-07", "en")).toBe("7 December 2026");
    expect(policy.bangkokToday(new Date("2026-12-06T17:30:00Z"))).toBe("2026-12-07");
    expect(policy.bangkokToday(new Date("2026-12-06T16:59:00Z"))).toBe("2026-12-06");
  });

  it("the banner shows from the announcement to the day before the change, unless she said OK", () => {
    const up = { version: "2027-03-01", announced: "2027-02-20" };
    expect(policy.policyBannerDue("2027-02-25", null)).toBe(false);
    expect(policy.policyBannerDue("2027-02-19", up)).toBe(false);
    expect(policy.policyBannerDue("2027-02-20", up)).toBe(true);
    expect(policy.policyBannerDue("2027-02-28", up)).toBe(true);
    expect(policy.policyBannerDue("2027-03-01", up)).toBe(false);
    expect(policy.policyBannerDue("2027-02-25", up, true)).toBe(false);
  });
});

describe("the public pages", () => {
  const disk = (name: string) => readLegal(name);
  const pages = legalPageFiles({ base: "", read: disk, appName });

  it("are exactly /privacy/, /privacy/en/, /delete-account/ and /delete-account/en/", () => {
    expect(pages.map((p) => p.fileName).sort()).toEqual(["delete-account/en/index.html", "delete-account/index.html", "privacy/en/index.html", "privacy/index.html"]);
    expect(legalPath("privacy", "th")).toBe("/privacy/");
    expect(legalPath("delete-account", "en")).toBe("/delete-account/en/");
    expect(legalDocOfPath("/privacy")).toBe("privacy");
    expect(legalDocOfPath("/delete-account/en/")).toBe("delete-account");
    expect(legalDocOfPath("/privacy-tips")).toBeNull();
  });

  it("send an English reader to the English help page (a legal text links the Thai /support/ in both languages)", () => {
    expect(sitePathIn("/support/", "en")).toBe("/support/en/");
    expect(sitePathIn("/support/en/", "th")).toBe("/support/");
    expect(sitePathIn("/support/#report", "en")).toBe("/support/en/#report");
    // Written without the closing slash, as the legal texts write /privacy: still the English page.
    expect(sitePathIn("/support", "en")).toBe("/support/en/");
    expect(sitePathIn("/support#report", "en")).toBe("/support/en/#report");
    expect(sitePathIn("/support/en", "th")).toBe("/support/");
    for (const other of ["/", "/supportive/", "/supportive", "/privacy", "/support/faq/", "/support/en/faq", "/api/up"]) expect(sitePathIn(other, "en"), other).toBe(other);
    const source = "# T\n\n[Help](/support/) and [home](/).";
    expect(renderLegalPage({ doc: "privacy", lang: "en", base: "/b", appName: "App", source })).toContain('<a href="/b/support/en/">Help</a> and <a href="/b/">home</a>');
    expect(renderLegalPage({ doc: "privacy", lang: "th", base: "/b", appName: "App", source })).toContain('<a href="/b/support/">Help</a>');
    expect(renderLegalPage({ doc: "privacy", lang: "en", base: "/b", appName: "App", source: "# T\n\n[Help](/support)." })).toContain('<a href="/b/support/en/">Help</a>');
  });

  it("each has its language, its title, a way home and the other language", () => {
    for (const p of pages) {
      const lang = p.fileName.includes("/en/") ? "en" : "th";
      const doc = p.fileName.startsWith("privacy") ? "privacy" : "delete-account";
      expect(p.html.startsWith("<!doctype html>")).toBe(true);
      expect(p.html).toContain(`<html lang="${lang}"`);
      const title = /<title>([^<]+)<\/title>/.exec(p.html)?.[1];
      expect(title, p.fileName).toBe(docTitle(parseLegal(disk(`${doc}.${lang}.md`), vars(lang))));
      expect(p.html).toContain('href="/"');
      expect(p.html).toContain(`href="${legalPath(doc, lang === "th" ? "en" : "th")}"`);
      expect(p.html).toContain(lang === "th" ? ">English</a>" : ">ภาษาไทย</a>");
    }
  });

  it("load nothing from another site: no script, no image, no web font, no outside stylesheet", () => {
    for (const p of pages) {
      expect(p.html).not.toMatch(/<script|<img|<iframe|<object|<embed|@import|url\(/i);
      expect(p.html).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
      for (const m of p.html.matchAll(/\b(src|href)="([^"]*)"/g)) {
        const [, attr, value] = m;
        expect(attr, p.fileName).toBe("href");
        // Same site, an email address, or a plain link out that the reader chooses to follow.
        expect(/^\/|^mailto:|^https:/.test(value!), `${p.fileName}: ${value}`).toBe(true);
      }
      for (const m of p.html.matchAll(/<link [^>]*href="([^"]*)"/g)) expect(m[1]!.startsWith("/"), m[1]).toBe(true);
    }
  });

  it("keep every address inside a sub-path when the site is served under one", () => {
    for (const p of legalPageFiles({ base: "/termtrail", read: disk, appName })) {
      for (const m of p.html.matchAll(/href="(\/[^"]*)"/g)) expect(m[1]!.startsWith("/termtrail/"), `${p.fileName}: ${m[1]}`).toBe(true);
    }
  });

  it("link the policy to the delete page and back, in the page's own language", () => {
    const byName = Object.fromEntries(pages.map((p) => [p.fileName, p.html]));
    expect(byName["privacy/index.html"]).toContain('href="/delete-account/"');
    expect(byName["privacy/en/index.html"]).toContain('href="/delete-account/en/"');
    expect(byName["delete-account/index.html"]).toContain('href="/privacy/"');
    expect(byName["delete-account/en/index.html"]).toContain('href="/privacy/en/"');
  });

  it("are listed in index.html for visitors without JavaScript, named by their own titles", () => {
    const html = noscriptLinks({ base: "", read: disk, appName });
    expect(html.startsWith("<noscript>")).toBe(true);
    expect([...html.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]).sort()).toEqual(["/delete-account/", "/delete-account/en/", "/privacy/", "/privacy/en/"]);
  });

  it("escape the text, and refuse anything unsafe or unfinished at build time", () => {
    const page = renderLegalPage({ doc: "privacy", lang: "en", base: "", appName: "App", source: "# Title\n\nA <script>alert(1)</script> & \"quotes\"" });
    expect(page).toContain("A &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;quotes&quot;");
    expect(page).not.toContain("<script>");
    const v = { app: "App", version: "1" };
    for (const bad of [
      "[x](javascript:alert(1))", "[x](http://example.com)", "[x](data:text/html,hi)", "[x](//evil.example)",
      "[placeholder]", "Fill in [the address]", "{name}", "TODO: write this", "<div>raw</div>", "> a quote", "| a | table |",
      "**unclosed bold", "* a star list", "## ok\n# a second title", "- item\ntext straight after a list",
    ]) expect(() => parseLegal(bad, v), bad).toThrow();
    expect(parseLegal("# {app}\n\nVersion {version}. [Mail](mailto:a@b.c), [page](/delete-account), [out](https://example.com).", v)).toHaveLength(2);
  });

  it("read at least 4.5:1, light and dark", () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
    for (const mode of ["light", "dark"] as const) {
      const c = PAGE_COLOURS[mode];
      expect(ratio(c.fg, c.bg), `${mode} text`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(c.link, c.bg), `${mode} links`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("the links are where the owner asked for them (decision 4(h))", () => {
  const src = (rel: string) => read(`client/src/${rel}`);

  it("keeps the policy beside sign-in without the removed Google-data sentence", () => {
    const login = src("screens/Login.tsx");
    expect(login).toContain('legalPath("privacy"');
    expect(login).not.toContain('t("land.signinData")');
    expect(i18n).not.toContain('"land.signinData":');
  });

  it("in the front page's footer, with the independence line, the delete page and the contact address", () => {
    const footer = src("components/Landing.tsx").slice(src("components/Landing.tsx").indexOf("<footer"));
    for (const s of ['legalPath("privacy"', 'legalPath("delete-account"', 't("legal.independent")', "mailto:${SUPPORT_EMAIL}"]) expect(footer, s).toContain(s);
  });

  it("in the account menu, in Settings, in onboarding and on the notice", () => {
    const account = src("components/Account.tsx");
    expect(account).toContain('<LegalSheet doc="privacy"');
    expect(account).toContain('t("legal.privacy")');
    expect(src("screens/Settings.tsx")).toContain("<PrivacySettings />");
    const settings = src("components/PrivacySettings.tsx");
    expect(settings).toContain('<PolicyLink doc="privacy"');
    expect(settings).toContain('<PolicyLink doc="delete-account"');
    expect(src("screens/Onboarding.tsx")).toContain('<PolicyLink doc="privacy"');
    const notice = src("components/PrivacyNotice.tsx");
    expect(notice).toContain('<PolicyLink doc="privacy"');
    expect(notice).toContain('useLegalText("notice")');
    // Leaving instead of accepting: sign out, or delete the account (the route the server leaves open).
    expect(notice).toContain("signOut()");
    expect(notice).toContain("deleteAccount(user.id)");
  });

  it("the notice comes before onboarding and before the app, and covers the app if the version changes", () => {
    const app = src("App.tsx");
    const notice = app.indexOf("return <PrivacyNotice ");
    expect(notice).toBeGreaterThan(0);
    expect(notice).toBeLessThan(app.indexOf("<Onboarding"));
    expect(notice).toBeLessThan(app.indexOf("<Shell />"));
    expect(app).toContain("<PrivacyNotice layer ");
    expect(app).toContain("NOTICE_REQUIRED");
    expect(src("api.ts")).toContain('"PRIVACY_NOTICE_REQUIRED"');
  });

  it("the build makes the pages, before the offline worker lists what to keep", () => {
    const config = read("client/vite.config.ts");
    expect(config.indexOf("legalPages(),")).toBeGreaterThan(0);
    expect(config.indexOf("legalPages(),")).toBeLessThan(config.indexOf("VitePWA({"));
  });

  it("every new text is there in Thai and English, with {app} for the name", () => {
    const keys = [...new Set([...i18n.matchAll(/"((?:legal|notice|privacy|policy)\.[\w.]+)":/g)].map((m) => m[1]!))];
    expect(keys.length).toBeGreaterThanOrEqual(20);
    for (const k of keys) {
      expect(i18n.split(`"${k}":`).length - 1, k).toBe(2);
      expect(values(k).every((v) => v.trim().length > 0), k).toBe(true);
    }
    for (const k of ["legal.independent", "notice.title", "notice.titleChanged"]) for (const v of values(k)) expect(v, k).toContain("{app}");
    // Every key the legal components use exists.
    const used = ["components/LegalDoc.tsx", "components/PrivacyNotice.tsx", "components/PrivacySettings.tsx", "components/PolicyBanner.tsx"]
      .flatMap((f) => [...src(f).matchAll(/\bt\("([\w.]+)"/g)].map((m) => m[1]!));
    for (const k of used) expect(values(k).length, k).toBe(2);
  });
});
