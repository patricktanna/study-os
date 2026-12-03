/**
 * The busy-times wording says exactly what is read on the phone (owner 2026-12-02, decision 4(k)).
 * Every field each calendar plugin reads is tied to a phrase in the words shown before she connects
 * (client/src/i18n.tsx busy.reads*), so a plugin that starts reading more fails here until the
 * words say so too. The times stay in the page's memory and never reach the server.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../../", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");

/** "key": "value" pairs of one language in client/src/i18n.tsx. */
function strings(lang: "th" | "en"): Map<string, string> {
  const i18n = read("client/src/i18n.tsx");
  const enAt = i18n.indexOf("\n  en: {");
  const part = lang === "th" ? i18n.slice(0, enAt) : i18n.slice(enAt);
  return new Map([...part.matchAll(/^\s+"([\w.-]+)": ("(?:[^"\\]|\\.)*"),?$/gm)].map((m) => [m[1]!, JSON.parse(m[2]!) as string]));
}
const th = strings("th"), en = strings("en");
const both = (key: string) => [["th", th.get(key) ?? ""], ["en", en.get(key) ?? ""]] as const;
/** The phrase that says a field is read, per language. null: used inside the plugin only (an id). */
type Phrase = { th: string; en: string } | null;
const said = (key: string, field: string, phrase: Phrase) => {
  if (!phrase) return;
  expect(th.get(key), `${field} in ${key} (Thai)`).toContain(phrase.th);
  expect(en.get(key), `${field} in ${key} (English)`).toContain(phrase.en);
};

describe("Android: what the phone's calendars give the app", () => {
  const java = read("native/android/app/src/main/java/com/patrick/termtrail/AppCalendarPlugin.java");
  const READS: Record<string, Phrase> = {
    "Calendars._ID": null,
    "Calendars.CALENDAR_DISPLAY_NAME": { en: "each calendar's name", th: "ชื่อของแต่ละปฏิทิน" },
    "Calendars.OWNER_ACCOUNT": { en: "the account it belongs to", th: "บัญชีที่ปฏิทินนั้นอยู่" },
    "Instances.BEGIN": { en: "start and end", th: "เวลาเริ่มและเวลาสิ้นสุด" },
    "Instances.END": { en: "start and end", th: "เวลาเริ่มและเวลาสิ้นสุด" },
    "Instances.ALL_DAY": { en: "all-day", th: "ทั้งวัน" },
    "Instances.AVAILABILITY": { en: "free or busy", th: "ว่างหรือไม่ว่าง" },
    "Instances.STATUS": { en: "cancelled", th: "ยกเลิก" },
    "Instances.SELF_ATTENDEE_STATUS": { en: "your own reply", th: "คำตอบของคุณ" },
    "Instances.CALENDAR_ID": null,
  };

  it("reads only the columns the words list", () => {
    const projections = [...java.matchAll(/String\[\] columns = \{([\s\S]*?)\};/g)].map((m) => m[1]!);
    expect(projections.length).toBe(2);
    const read = new Set(projections.flatMap((p) => [...p.matchAll(/CalendarContract\.(\w+\.\w+)/g)].map((m) => m[1]!)));
    expect([...read].sort(), "update busy.readsAndroid, then this list").toEqual(Object.keys(READS).sort());
    for (const [field, phrase] of Object.entries(READS)) said("busy.readsAndroid", field, phrase);
  });

  it("asks the phone with those columns only (a null projection would read every column)", () => {
    const queries = [...java.matchAll(/resolver\.query\(([^;]*)\)/g)].map((m) => m[1]!);
    expect(queries.length).toBe(2);
    for (const q of queries) expect(q.split(",")[1]!.trim()).toBe("columns");
    expect(java).not.toMatch(/Events\.(TITLE|EVENT_LOCATION|DESCRIPTION|ORGANIZER)|Attendees\.ATTENDEE_(NAME|EMAIL)|Reminders\./);
  });

  it("says what it never reads", () => {
    expect(en.get("busy.readsAndroid")).toContain("never reads event titles, places, notes or guests");
    expect(th.get("busy.readsAndroid")).toContain("ไม่อ่านชื่อนัด สถานที่ บันทึก หรือผู้ได้รับเชิญ");
  });
});

describe("iPhone: what the phone's calendars give the app", () => {
  const swift = read("native/ios/App/App/AppCalendar.swift");
  const props = (who: string) => new Set([...swift.matchAll(new RegExp(`\\b${who.replace("$", "\\$")}\\??\\.(\\w+)`, "g"))].map((m) => m[1]!));
  const EVENT: Record<string, Phrase> = {
    startDate: { en: "start and end", th: "เวลาเริ่มและเวลาสิ้นสุด" },
    endDate: { en: "start and end", th: "เวลาเริ่มและเวลาสิ้นสุด" },
    isAllDay: { en: "all-day", th: "ทั้งวัน" },
    availability: { en: "free or busy", th: "ว่างหรือไม่ว่าง" },
    status: { en: "cancelled", th: "ยกเลิก" },
    url: { en: "its web address", th: "ที่อยู่เว็บของนัด" },
    attendees: { en: "your own reply", th: "คำตอบของคุณ" },
  };
  const CALENDAR: Record<string, Phrase> = {
    type: { en: "each calendar's type and name", th: "ประเภทและชื่อของแต่ละปฏิทิน" },
    title: { en: "each calendar's type and name", th: "ประเภทและชื่อของแต่ละปฏิทิน" },
  };
  const ATTENDEE: Record<string, Phrase> = {
    isCurrentUser: { en: "your own reply", th: "คำตอบของคุณ" },
    participantStatus: { en: "your own reply", th: "คำตอบของคุณ" },
  };

  it("looks only at the event fields the words list", () => {
    expect([...props("event")].sort(), "update busy.readsIphone, then this list").toEqual(Object.keys(EVENT).sort());
    for (const [field, phrase] of Object.entries(EVENT)) said("busy.readsIphone", `event.${field}`, phrase);
  });

  it("looks only at each calendar's type and name, and at the guest list only to find her own reply", () => {
    expect([...props("calendar")].sort()).toEqual(Object.keys(CALENDAR).sort());
    for (const [field, phrase] of Object.entries(CALENDAR)) said("busy.readsIphone", `calendar.${field}`, phrase);
    const guests = new Set([...props("$0"), ...props("me")]);
    expect(guests.size).toBeGreaterThan(0);
    for (const field of guests) expect(Object.keys(ATTENDEE), `attendee.${field}: update the wording`).toContain(field);
    for (const [field, phrase] of Object.entries(ATTENDEE)) said("busy.readsIphone", `attendee.${field}`, phrase);
    // Nothing else of an event or a guest: no title, place, notes, organizer, alarms or names.
    expect(swift).not.toMatch(/\.(location|structuredLocation|notes|organizer|alarms|name|emailAddress|URL)\b/);
    expect([...swift.matchAll(/\.title\b/g)].length).toBe(1); // calendar.title only
  });

  it("says what it never looks at, and why the iPhone asks for Full Access", () => {
    expect(en.get("busy.readsIphone")).toContain("never looks at event titles, places, notes or other guests' names");
    expect(th.get("busy.readsIphone")).toContain("ไม่ดูชื่อนัด สถานที่ บันทึก หรือชื่อของผู้ได้รับเชิญคนอื่น");
    expect(en.get("busy.readsIphone")).toContain("Full Access");
    expect(swift).toContain("requestFullAccessToEvents");
  });

  it("asks with words that match (Info.plist, shown by iOS itself)", () => {
    const plist = read("native/ios/App/App/Info.plist");
    const text = (key: string) => new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`).exec(plist)?.[1];
    const full = text("NSCalendarsFullAccessUsageDescription"), old = text("NSCalendarsUsageDescription");
    expect(full).toBeDefined();
    expect(old).toBe(full);
    expect(full).toContain("start and end times");
    expect(full).toContain("เวลาเริ่มและเวลาสิ้นสุด");
    expect(full).not.toContain("Reads only");
  });
});

describe("a browser: Google Calendar", () => {
  const busy = read("client/src/busyTimes.ts");
  it("asks Google for free/busy of her main calendar only, and keeps the permission in the page only", () => {
    expect(/const SCOPE = "([^"]+)"/.exec(busy)![1]).toBe("https://www.googleapis.com/auth/calendar.freebusy");
    expect(busy).toContain('items: [{ id: "primary" }]');
    expect(en.get("busy.readsGoogle")).toContain("main Google Calendar");
    expect(th.get("busy.readsGoogle")).toContain("ปฏิทินหลัก");
    expect(en.get("busy.readsGoogle")).toContain("start and end times only");
    // The token lives in a variable: only her choice and whose it is are stored.
    expect([...busy.matchAll(/localStorage\.setItem\((\w+)/g)].map((m) => m[1]).sort()).toEqual(["KEY", "OWNER"]);
    expect(busy).not.toMatch(/sessionStorage|indexedDB|caches\./);
  });
});

describe("the times never leave the device", () => {
  it("are fetched from the phone or Google only, never sent to the server", () => {
    const busy = read("client/src/busyTimes.ts");
    expect(/import \{([^}]+)\} from "\.\/api\.ts"/.exec(busy)![1]!.split(",").map((s) => s.trim()).sort()).toEqual(["SIGNED_OUT", "getJSON"]);
    expect([...busy.matchAll(/getJSON<[^>]*>\("([^"]+)"\)/g)].map((m) => m[1])).toEqual(["/api/auth/config", "/api/auth/config"]);
    expect([...busy.matchAll(/fetch\("([^"]+)"/g)].map((m) => m[1])).toEqual(["https://www.googleapis.com/calendar/v3/freeBusy"]);
  });

  it("are used only by the term preview, which stores nothing and sends none of them", () => {
    const preview = read("client/src/components/TermPreview.tsx");
    expect(preview).toContain("busyBetween(");
    expect(preview).not.toMatch(/localStorage|sessionStorage|indexedDB/);
    for (const line of preview.split("\n").filter((l) => /(postJSON|putJSON|deleteJSON)\(/.test(l))) expect(line).not.toMatch(/busy|byDay|blocks|result/i);
    const fit = read("client/src/termFit.ts");
    expect(fit).not.toMatch(/from "\.\/api\.ts"|localStorage|sessionStorage|indexedDB|fetch\(/);
  });
});

describe("the words are read before she connects", () => {
  it("shows what is read, and that it is never saved or sent, above the button that asks", () => {
    const links = read("client/src/components/CalendarLinks.tsx");
    const settings = links.slice(links.indexOf("function BusySettings"), links.indexOf("export default function CalendarLinks"));
    const reads = settings.indexOf("{readsKey && <p");
    const privacy = settings.indexOf('t("busy.privacy")');
    const button = settings.indexOf("busy.connectAndroid");
    expect(reads).toBeGreaterThan(0);
    expect(reads).toBeLessThan(button);
    expect(privacy).toBeLessThan(button);
    expect(settings).toMatch(/"busy\.readsAndroid" : "busy\.readsIphone"\) : shown === "google" \? "busy\.readsGoogle"/);
    expect(settings).toContain('chosen === "google" && <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("busy.googleRevoke")}');
  });

  it("has every new or changed text in Thai and English, with {app} for the name", () => {
    const i18n = read("client/src/i18n.tsx");
    for (const key of ["busy.readsIphone", "busy.readsAndroid", "busy.readsGoogle", "busy.googleRevoke", "busy.privacy"]) {
      expect(i18n.split(`"${key}":`).length - 1, key).toBe(2);
      for (const [lang, text] of both(key)) expect(text.length, `${key} ${lang}`).toBeGreaterThan(20);
    }
    for (const key of ["busy.readsIphone", "busy.readsAndroid", "busy.googleRevoke", "busy.privacy"]) for (const [lang, text] of both(key)) expect(text, `${key} ${lang}`).toContain("{app}");
    expect(en.get("busy.privacy")).toContain("never saved, never sent to {app}'s server");
    expect(th.get("busy.privacy")).toContain("ไม่บันทึก และไม่ส่งไปยังเซิร์ฟเวอร์ของ {app}");
  });
});
