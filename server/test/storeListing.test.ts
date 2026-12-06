/**
 * The App Store Connect texts (native/ios/store/APP_STORE.md; store launch, 2026-12). Each text is
 * a `<!-- store:<locale>:<field> -->` marker followed by a fenced `text` block holding exactly what
 * the owner pastes. This test reads every block and checks Apple's limits (characters as code
 * points; keywords and review notes in UTF-8 bytes, where a Thai character is 3), the keyword rules
 * of guideline 2.3.7, that no text names another platform's store or calls the app unfinished
 * (guideline 2.2, decision D28), that both descriptions say the app is not affiliated with the
 * university, and that every address and email is Termtrail's own.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { APP_NAME } from "../src/brand.js";

const LISTING = new URL("../../native/ios/store/APP_STORE.md", import.meta.url);
const PLAY_LISTING = new URL("../../native/android/store/LISTING.md", import.meta.url);

const LOCALES = ["en-GB", "th"] as const;
type Locale = (typeof LOCALES)[number];
const FIELDS = ["name", "subtitle", "promotional", "description", "keywords", "whatsnew"] as const;
const EN_ONLY = ["review-notes"] as const;

type Block = { locale: string; field: string; text: string };

/** Every marked block, in file order. A marker must be followed (after blank lines only) by a ```text fence. */
function parseListing(source: string, platform = "store"): Block[] {
  const lines = source.split("\n");
  const blocks: Block[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = new RegExp(`^<!-- ${platform}:([A-Za-z-]+):([a-z-]+) -->\\s*$`).exec(lines[i]);
    if (!m) continue;
    let j = i + 1;
    while (j < lines.length && lines[j].trim() === "") j++;
    if (lines[j] !== "```text") throw new Error(`store:${m[1]}:${m[2]} is not followed by a \`\`\`text block (line ${i + 1})`);
    const body: string[] = [];
    let k = j + 1;
    while (k < lines.length && lines[k] !== "```") body.push(lines[k++]);
    if (k >= lines.length) throw new Error(`store:${m[1]}:${m[2]} has no closing fence (line ${i + 1})`);
    blocks.push({ locale: m[1], field: m[2], text: body.join("\n") });
    i = k;
  }
  return blocks;
}

const appleSource = readFileSync(LISTING, "utf8");
const playSource = readFileSync(PLAY_LISTING, "utf8");
const blocks = parseListing(appleSource);
const playBlocks = parseListing(playSource, "play");
const playGet = (locale: string, field: string): string => {
  const found = playBlocks.filter((b) => b.locale === locale && b.field === field);
  if (found.length !== 1) throw new Error(`expected one play:${locale}:${field} block, found ${found.length}`);
  return found[0].text;
};
const get = (locale: Locale, field: string): string => {
  const found = blocks.filter((b) => b.locale === locale && b.field === field);
  if (found.length !== 1) throw new Error(`expected one store:${locale}:${field} block, found ${found.length}`);
  return found[0].text;
};
const chars = (s: string) => [...s].length;
const bytes = (s: string) => Buffer.byteLength(s, "utf8");

describe("the App Store listing file", () => {
  it("has every field once for both locales, review notes in English only, and nothing else", () => {
    const expected = new Set<string>();
    for (const locale of LOCALES) for (const field of FIELDS) expected.add(`${locale}:${field}`);
    for (const field of EN_ONLY) expected.add(`en-GB:${field}`);
    const seen = blocks.map((b) => `${b.locale}:${b.field}`);
    expect(new Set(seen).size).toBe(seen.length); // no field twice
    expect(new Set(seen)).toEqual(expected);
    for (const b of blocks) expect(b.text.trim(), `${b.locale}:${b.field} is empty`).not.toBe("");
  });

  it("names the app by its name in both locales", () => {
    for (const locale of LOCALES) expect(get(locale, "name")).toBe(APP_NAME);
  });

  it("keeps to Apple's character limits", () => {
    for (const locale of LOCALES) {
      expect(chars(get(locale, "name"))).toBeLessThanOrEqual(30);
      expect(chars(get(locale, "subtitle"))).toBeLessThanOrEqual(30);
      expect(chars(get(locale, "promotional"))).toBeLessThanOrEqual(170);
      expect(chars(get(locale, "description"))).toBeLessThanOrEqual(4000);
      expect(chars(get(locale, "whatsnew"))).toBeLessThanOrEqual(4000);
    }
  });

  it("has the subtitles and keywords the spec fixes", () => {
    expect(get("en-GB", "subtitle")).toBe("Plan your degree, term by term");
    expect(get("th", "subtitle")).toBe("วางแผนเรียนจนจบ ทีละเทอม");
    expect(get("en-GB", "keywords")).toBe("study planner,timetable,exam,degree,student,university,flashcards,quiz,notes,semester,thai");
    expect(get("th", "keywords")).toBe("ตารางเรียน,ตารางสอบ,ปริญญา,วางแผน");
  });

  it("keeps keywords within 100 bytes, comma-separated without spaces, and free of names (guideline 2.3.7)", () => {
    for (const locale of LOCALES) {
      const kw = get(locale, "keywords");
      expect(bytes(kw), `${locale} keywords`).toBeLessThanOrEqual(100);
      expect(kw).not.toMatch(/,\s|\s,/);
      expect(kw).not.toMatch(/\n/);
      expect(kw.split(",").every((k) => k.trim() === k && k !== "")).toBe(true);
      expect(kw).not.toMatch(/ramkhamhaeng|รามคำแหง|apple|iphone|google/i);
    }
  });

  it("keeps the review notes within 4000 bytes and points to the review sign-in and the AI report button", () => {
    const notes = get("en-GB", "review-notes");
    expect(bytes(notes)).toBeLessThanOrEqual(4000);
    expect(notes).toContain("App Review sign-in");
    expect(notes).toContain("Report this AI result");
  });

  it("never names another platform's store, and never calls the app a beta or a trial (D28)", () => {
    for (const b of blocks) {
      expect(b.text, `${b.locale}:${b.field}`).not.toMatch(/android|google play|play store/i);
      expect(b.text, `${b.locale}:${b.field}`).not.toMatch(/\bbeta\b|\btrial\b|เบต้า|ทดลอง/i);
    }
  });

  it("says in both descriptions that the app is not affiliated with the university", () => {
    expect(get("en-GB", "description")).toContain("not affiliated with Ramkhamhaeng University");
    expect(get("th", "description")).toContain("ไม่มีส่วนเกี่ยวข้องกับมหาวิทยาลัยรามคำแหง");
  });

  it("gives only Termtrail's own email address and web addresses", () => {
    for (const b of blocks) {
      for (const email of b.text.match(/[^\s@<>()"'“”]+@[^\s@<>()"'“”]+/g) ?? []) {
        expect(email.replace(/[.,;:]+$/, ""), `${b.locale}:${b.field}`).toBe("hello@termtrail.com");
      }
      for (const link of b.text.match(/\b(?:https?|webcal):\/\/\S+|\bwww\.\S+/gi) ?? []) {
        expect(link, `${b.locale}:${b.field}`).toMatch(/^https:\/\/termtrail\.com\//);
      }
    }
  });

  it("writes the app's name, never the {app} placeholder the app's own texts use", () => {
    for (const b of blocks) expect(b.text, `${b.locale}:${b.field}`).not.toMatch(/\{app\}/);
  });

  it("uses British spelling in the en-GB texts", () => {
    // "Program" is left out: the review notes quote the app's own onboarding label.
    for (const field of [...FIELDS, ...EN_ONLY]) {
      expect(get("en-GB", field), `en-GB:${field}`).not.toMatch(/\b(summariz\w*|organiz\w*|personaliz\w*|color\w*|favorite\w*|centers?\b|licenses?\b|catalog\b)/i);
    }
  });
});

describe("Thai-primary public release copy for both stores", () => {
  it("puts Thai fields first and uses Thai support and privacy URLs by default", () => {
    expect(blocks[0].locale).toBe("th");
    expect(playBlocks[0].locale).toBe("th");
    expect(playSource).toContain("| Default language | Thai (`th`) |");
    expect(playSource).toContain("| Contact website | https://termtrail.com/support/ |");
    expect(playSource).toContain("| Privacy policy | https://termtrail.com/privacy/ |");
    expect(playSource).toContain("| Account deletion | https://termtrail.com/delete-account/ |");
    expect(get("en-GB", "review-notes")).toContain("https://termtrail.com/privacy/\n");
    expect(get("en-GB", "review-notes")).toContain("https://termtrail.com/support/\n");
  });

  it("provides each Play field exactly once in Thai and English within its character limit", () => {
    const limits = { name: 30, "short-description": 80, description: 4000, "release-notes": 500 };
    const expected: string[] = [];
    for (const locale of ["th", "en-US"]) {
      for (const [field, limit] of Object.entries(limits)) {
        expected.push(`${locale}:${field}`);
        const text = playGet(locale, field);
        expect(text.trim()).not.toBe("");
        expect(chars(text), `${locale}:${field}`).toBeLessThanOrEqual(limit);
      }
      expect(playGet(locale, "name")).toBe(APP_NAME);
    }
    expect(playBlocks.map((block) => `${block.locale}:${block.field}`).sort()).toEqual(expected.sort());
  });

  it("keeps combined Play release notes identical to the individual language fields", () => {
    for (const locale of ["th", "en-US"]) {
      const pasted = new RegExp(`<${locale}>\\n([\\s\\S]*?)\\n</${locale}>`).exec(playSource)?.[1];
      expect(pasted, locale).toBe(playGet(locale, "release-notes"));
    }
  });

  it("qualifies programme coverage by track and cohort and describes passed courses and per-term loads", () => {
    for (const text of [get("th", "description"), playGet("th", "description")]) {
      for (const phrase of ["57 หลักสูตร", "ส่วนกลาง", "ส่วนภูมิภาค", "แขนง", "ปีที่เข้าเรียน", "รองรับ", "สอบผ่าน", "ภาคฤดูร้อน", "หน่วยกิตแต่ละเทอมแยกกัน"]) expect(text).toContain(phrase);
      expect(text).toContain("ไม่ใช่การรับประกันวันจบ");
      expect(text).toContain("ยังเลือกวิชาที่เปิดในเทอม");
    }
    for (const text of [get("en-GB", "description"), playGet("en-US", "description")]) {
      for (const phrase of ["57 program", "central and regional", "track and entry year", "not yet supported", "passed courses", "summer terms", "each term independently", "not a guarantee of graduation"]) expect(text).toContain(phrase);
    }
  });

  it("describes personal notes and optional DeepSeek use, with availability-qualified external video links", () => {
    for (const text of [get("th", "description"), playGet("th", "description")]) {
      for (const phrase of ["โน้ตของคุณ", "AI เป็นทางเลือก", "DeepSeek", "ความยินยอม", "ลิงก์", "RU On Demand", "แตกต่างกันตามวิชาและภาคเรียน"]) expect(text).toContain(phrase);
    }
    for (const text of [get("en-GB", "description"), playGet("en-US", "description")]) {
      for (const phrase of ["your own notes", "AI help is optional", "DeepSeek", "consent", "RU On Demand link", "Availability varies by course and term"]) expect(text).toContain(phrase);
    }
  });

  it("does not publish old BBA-only, internal-test, provider-availability or background-notification promises", () => {
    const publicBlocks = [...blocks.filter((block) => block.field !== "review-notes"), ...playBlocks];
    for (const { locale, field, text } of publicBlocks) {
      expect(text, `${locale}:${field}`).not.toMatch(/Faculty of Business Administration|คณะบริหารธุรกิจ|first test build|internal test|รุ่นทดสอบ|invitation.only|ได้รับเชิญ|\bbeta\b|\btrial\b/i);
      expect(text, `${locale}:${field}`).not.toMatch(/sign in with (?:Google|Apple)|เข้าสู่ระบบด้วยบัญชี (?:Google|Apple)|notifications? while|เตือนคืนก่อนสอบ/i);
    }
    expect(appleSource).toContain("Release prerequisites for these review notes");
    expect(playGet("en-US", "description")).toContain("not affiliated with Ramkhamhaeng University");
    expect(playGet("th", "description")).toContain("ไม่มีส่วนเกี่ยวข้องกับมหาวิทยาลัยรามคำแหง");
    expect(playGet("en-US", "short-description")).toContain("unofficial");
    expect(playGet("th", "short-description")).toContain("ไม่ใช่แอปของมหาวิทยาลัย");
  });
});
