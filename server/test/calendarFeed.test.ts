/**
 * The private calendar feed (server/src/calendarFeed.ts): what it holds, that it follows the
 * iCalendar rules calendar apps rely on, and that only its secret address opens it.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { readFileSync } from "node:fs";
import { createCalendarFeedRouter, serveFeed, buildFeed, fold } from "../src/calendarFeed.js";

let db: DB;
let server: Server;
let base = "";
let as = "";
beforeAll(async () => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  const app = express();
  app.use(express.json());
  app.get("/cal/:token.ics", serveFeed(db));
  app.use((req, _res, next) => { (req as unknown as { user: { id: string } }).user = { id: as }; next(); });
  app.use("/api", createCalendarFeedRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server?.close());

const student = (email: string, registered: string[], lang: "th" | "en" = "en") => {
  const id = findOrCreateUser(db, { email });
  db.prepare("UPDATE user_profiles SET university_id = 'ru', program_id = 'bus-mkt', onboarded = 1, ui_lang = ? WHERE user_id = ?").run(lang, id);
  for (const c of registered) db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', ?)").run(id, c);
  return id;
};
const pathOf = (url: string) => new URL(url).pathname;

describe("folding long lines", () => {
  it("keeps every line within 75 octets and never splits a Thai character", () => {
    const line = "SUMMARY:" + "ภาษาอังกฤษในชีวิตประจำวัน ".repeat(6);
    const folded = fold(line).split("\r\n");
    for (const l of folded) expect(Buffer.byteLength(l, "utf8")).toBeLessThanOrEqual(75);
    expect(folded.map((l, i) => (i ? l.slice(1) : l)).join("")).toBe(line);
  });
});

describe("what the feed holds (term 2/2569)", () => {
  const ics = () => {
    const u = student("feed@test", ["ACC1101", "MKT2101"]);
    db.prepare("INSERT INTO etesting_bookings (user_id, term_id, course_code, centre, date, period) VALUES (?, '2/69', 'MKT2101', 'central', '2027-01-14', 3)").run(u);
    return buildFeed(db, u, new Date("2026-11-15T12:00:00Z"));
  };
  let text = "", unfolded = "";
  beforeAll(() => { text = ics(); unfolded = text.replace(/\r\n /g, ""); });
  it("is a calendar with Bangkok's time zone, CRLF lines of at most 75 octets", () => {
    expect(text.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(text).toContain("BEGIN:VTIMEZONE\r\nTZID:Asia/Bangkok");
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
    for (const l of text.split("\r\n")) expect(Buffer.byteLength(l, "utf8")).toBeLessThanOrEqual(75);
  });
  it("has each class weekly, from the first class day to the day before the finals", () => {
    // ACC1101 on page 1 of the ม.ร.30: Thursday 08:30-11:00, KTB 201. Classes start Monday 16 Nov 2569.
    expect(unfolded).toContain("DTSTART;TZID=Asia/Bangkok:20261119T083000\r\nDTEND;TZID=Asia/Bangkok:20261119T110000\r\nRRULE:FREQ=WEEKLY;BYDAY=TH;UNTIL=20270308T165959Z");
    expect(unfolded).toContain("SUMMARY:ACC1101 Principles of Accounting 1");
    expect(unfolded).toContain("LOCATION:KTB 201");
  });
  it("has each final at its period's time", () => {
    expect(unfolded).toContain("DTSTART;TZID=Asia/Bangkok:20270315T093000\r\nDTEND;TZID=Asia/Bangkok:20270315T120000\r\nSUMMARY:Final ACC1101 Principles of Accounting 1 (period A)");
  });
  it("has the e-Testing registration days and her booking", () => {
    expect(unfolded).toContain("DTSTART;VALUE=DATE:20261221\r\nDTEND;VALUE=DATE:20261226\r\nSUMMARY:e-Testing registration (E-SERVICE) · opens 10:00\\, closes on the last day 21:30");
    expect(unfolded).toContain("DTSTART;TZID=Asia/Bangkok:20270114T150000\r\nDTEND;TZID=Asia/Bangkok:20270114T173000\r\nSUMMARY:e-Testing MKT2101");
  });
  it("marks every event with the site's address (so the phone does not read them back as busy)", () => {
    const events = unfolded.split("BEGIN:VEVENT").length - 1;
    expect((unfolded.match(/^URL:/gm) ?? []).length).toBe(events);
  });
  it("says where the exam room and seat are given", () => {
    expect(unfolded).toMatch(/SUMMARY:Final ACC1101[^\r]*\r\nDESCRIPTION:Room and seat: your exam timetable in e-Service https:\/\/beta-e-service\.ru\.ac\.th\//);
  });
  it("shows a course's sections as free time, each named as one of them", () => {
    const u = student("sections@test", ["LAW2116"]);
    const law = buildFeed(db, u).replace(/\r\n /g, "");
    expect(law).toContain("(SEC. 1\\, one of 2 sections)");
    const regCount = (db.prepare("SELECT COUNT(*) AS n FROM ru_registration_windows WHERE campus IN ('central', 'both')").get() as { n: number }).n;
    expect((law.match(/TRANSP:TRANSPARENT/g) ?? []).length).toBe(3 + regCount); // two sections + e-Testing registration + RU central registration windows
  });
  it("gives every event a stable UID, the same on every fetch", () => {
    const uids = (s: string) => [...s.matchAll(/^UID:(.+)$/gm)].map((m) => m[1]);
    const u2 = student("feed2@test", ["ACC1101"]);
    expect(uids(buildFeed(db, u2, new Date("2026-11-15T00:00:00Z")))).toEqual(uids(buildFeed(db, u2, new Date("2026-12-01T00:00:00Z"))));
    expect(new Set(uids(unfolded)).size).toBe(uids(unfolded).length);
  });
  it("is written in Thai for a student who reads the app in Thai", () => {
    const u = student("feed-th@test", ["ACC1101"], "th");
    expect(buildFeed(db, u).replace(/\r\n /g, "")).toContain("SUMMARY:สอบไล่ ACC1101");
  });
});

describe("the secret address", () => {
  it("opens only with its token; turning it on again keeps it; a reset or turning it off empties the old one", async () => {
    as = student("addr@test", ["ACC1101"]);
    const on = (await (await fetch(`${base}/api/calendar-feed`, { method: "POST" })).json()) as { url: string };
    expect(on.url).toMatch(/\/cal\/[A-Za-z0-9_-]{32}\.ics$/);
    const first = await fetch(base + pathOf(on.url));
    expect(first.status).toBe(200);
    expect(first.headers.get("content-type")).toContain("text/calendar");
    expect(await first.text()).toContain("ACC1101");
    expect((await fetch(`${base}/cal/notarealtokennotarealtoken.ics`)).status).toBe(404);
    // "Turn on" again (say, after a failed check) never replaces a working address.
    const again = (await (await fetch(`${base}/api/calendar-feed`, { method: "POST" })).json()) as { url: string };
    expect(again.url).toBe(on.url);
    // Reset: a new address; the old one now answers an EMPTY calendar, so subscribed apps clear it.
    const reset = (await (await fetch(`${base}/api/calendar-feed/reset`, { method: "POST" })).json()) as { url: string };
    expect(reset.url).not.toBe(on.url);
    const old = await fetch(base + pathOf(on.url));
    expect(old.status).toBe(200);
    const oldBody = await old.text();
    expect(oldBody).toContain("BEGIN:VCALENDAR");
    expect(oldBody).not.toContain("BEGIN:VEVENT");
    expect(await (await fetch(base + pathOf(reset.url))).text()).toContain("ACC1101");
    await fetch(`${base}/api/calendar-feed`, { method: "DELETE" });
    expect(await (await fetch(base + pathOf(reset.url))).text()).not.toContain("BEGIN:VEVENT");
    expect(((await (await fetch(`${base}/api/calendar-feed`)).json()) as { url: string | null }).url).toBeNull();
    // The revoked addresses are kept only as hashes.
    const kept = db.prepare("SELECT token_hash FROM calendar_feeds_revoked").all() as { token_hash: string }[];
    expect(kept.some((k) => k.token_hash.includes(pathOf(on.url).slice(5, 15)))).toBe(false);
  });
  it("shows each student only her own courses", async () => {
    as = student("mine@test", ["MKT2101"]);
    const url = ((await (await fetch(`${base}/api/calendar-feed`, { method: "POST" })).json()) as { url: string }).url;
    const body = await (await fetch(base + pathOf(url))).text();
    expect(body).toContain("MKT2101");
    expect(body).not.toContain("ACC1101");
  });
});

describe("exams-only feed (?only=exams)", () => {
  it("omits weekly classes while keeping finals, custom exams, pending retakes, and e-Testing", () => {
    const u = student("exams-only@test", ["ACC1101", "MKT2101", "ACC3250"], "th");
    db.prepare("INSERT INTO my_exams (user_id, term_id, course_code, exam_date, start_time, end_time, seat) VALUES (?, '2/69', 'ACC3250', '2027-03-20', '13:00', '15:30', 'KLB 101')").run(u);
    db.prepare("INSERT INTO retake_exams (user_id, course_code, original_term_id, retake_cycle, campus, exam_date, start_time, end_time, status) VALUES (?, 'ACC1101', '1/69', 'ซ่อม 1/69', 'central', '2027-01-25', '09:30', '12:00', 'PENDING')").run(u);
    db.prepare("INSERT INTO etesting_bookings (user_id, term_id, course_code, centre, date, period) VALUES (?, '2/69', 'MKT2101', 'central', '2027-01-14', 3)").run(u);

    const full = buildFeed(db, u, new Date("2026-11-15T12:00:00Z")).replace(/\r\n /g, "");
    const exams = buildFeed(db, u, new Date("2026-11-15T12:00:00Z"), { examsOnly: true }).replace(/\r\n /g, "");

    expect(full).toContain("X-WR-CALNAME:Termtrail · ภาคเรียน");
    expect(full).toContain("UID:class-2-69-ACC1101-");
    expect(full).toContain("RRULE:FREQ=WEEKLY");

    expect(exams).toContain("X-WR-CALNAME:Termtrail · วันสอบ");
    expect(exams).not.toContain("UID:class-");
    expect(exams).not.toContain("RRULE:FREQ=WEEKLY");
    expect(exams).toContain("UID:final-2-69-ACC1101@termtrail");
    expect(exams).toContain("UID:own-2-69-ACC3250@termtrail");
    expect(exams).toMatch(/UID:retake-\d+-ACC1101@termtrail/);
    expect(exams).toContain("UID:etesting-registration-2-69@termtrail");
    expect(exams).toContain("UID:etesting-2-69-MKT2101@termtrail");

    const enExams = buildFeed(db, student("exams-only-en@test", ["ACC1101"], "en"), new Date("2026-11-15T12:00:00Z"), { examsOnly: true }).replace(/\r\n /g, "");
    expect(enExams).toContain("X-WR-CALNAME:Termtrail · exams");
    expect(enExams).not.toContain("UID:class-");
    expect(enExams).toContain("UID:final-2-69-ACC1101@termtrail");
  });

  it("serves exams-only over HTTP with ?only=exams while keeping the default feed backwards-compatible", async () => {
    as = student("exams-http@test", ["ACC1101", "MKT2101", "ACC3250"]);
    db.prepare("INSERT INTO my_exams (user_id, term_id, course_code, exam_date) VALUES (?, '2/69', 'ACC3250', '2027-03-22')").run(as);
    db.prepare("INSERT INTO retake_exams (user_id, course_code, original_term_id, retake_cycle, campus, exam_date, status) VALUES (?, 'ACC1101', '1/69', 'ซ่อม 1/69', 'central', '2027-01-26', 'PENDING')").run(as);
    db.prepare("INSERT INTO etesting_bookings (user_id, term_id, course_code, centre, date, period) VALUES (?, '2/69', 'MKT2101', 'central', '2027-01-14', 2)").run(as);

    const { url } = (await (await fetch(`${base}/api/calendar-feed`, { method: "POST" })).json()) as { url: string };
    const defaultRes = await fetch(base + pathOf(url));
    expect(defaultRes.status).toBe(200);
    const defaultBody = (await defaultRes.text()).replace(/\r\n /g, "");
    expect(defaultBody).toContain("UID:class-");
    expect(defaultBody).toContain("UID:final-2-69-ACC1101@termtrail");

    const examsRes = await fetch(`${base}${pathOf(url)}?only=exams`);
    expect(examsRes.status).toBe(200);
    expect(examsRes.headers.get("content-type")).toContain("text/calendar");
    const examsBody = (await examsRes.text()).replace(/\r\n /g, "");
    expect(examsBody).not.toContain("UID:class-");
    expect(examsBody).not.toContain("RRULE:FREQ=WEEKLY");
    expect(examsBody).toContain("UID:final-2-69-ACC1101@termtrail");
    expect(examsBody).toContain("UID:own-2-69-ACC3250@termtrail");
    expect(examsBody).toMatch(/UID:retake-\d+-ACC1101@termtrail/);
    expect(examsBody).toContain("UID:etesting-registration-2-69@termtrail");
    expect(examsBody).toContain("UID:etesting-2-69-MKT2101@termtrail");

    // Revoked token still answers empty calendar even with ?only=exams.
    await fetch(`${base}/api/calendar-feed`, { method: "DELETE" });
    const revokedExams = await (await fetch(`${base}${pathOf(url)}?only=exams`)).text();
    expect(revokedExams).toContain("BEGIN:VCALENDAR");
    expect(revokedExams).not.toContain("BEGIN:VEVENT");
  });

  it("builds client feed URLs for all vs exams-only and keeps TH/EN i18n parity", async () => {
    vi.stubGlobal("window", { addEventListener: () => {} });
    try {
      const { feedHrefFor } = await import(new URL("../../client/src/components/CalendarLinks.tsx", import.meta.url).href) as {
        feedHrefFor: (url: string, scope: "all" | "exams") => string;
      };
      expect(feedHrefFor("https://termtrail.com/cal/abc.ics", "all")).toBe("https://termtrail.com/cal/abc.ics");
      expect(feedHrefFor("https://termtrail.com/cal/abc.ics", "exams")).toBe("https://termtrail.com/cal/abc.ics?only=exams");
    } finally {
      vi.unstubAllGlobals();
    }

    const i18n = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    for (const key of ["feed.scopeLabel", "feed.scopeAll", "feed.scopeExams", "feed.scopeExamsHint", "feed.googleMobileHelpBodyExams"]) {
      expect(i18n.split(`"${key}":`).length - 1, key).toBe(2);
    }
  });
});

describe("RU registration, add/drop, retake, and summer dates in ICS feed", () => {
  it("includes verified Central dates with VALARM alerts and omits Regional-only dates", () => {
    const u = student("reg-central@test", ["ACC1101"], "th");
    const feed = buildFeed(db, u, new Date("2026-12-12T00:00:00Z")).replace(/\r\n /g, "");
    expect(feed).toContain("UID:reg-re1-69-central-retake@termtrail");
    expect(feed).toContain("DTSTART;VALUE=DATE:20261214\r\nDTEND;VALUE=DATE:20261219\r\nSUMMARY:ลงทะเบียนสอบซ่อม ภาค 1/2569 (ส่วนกลาง)");
    expect(feed).toContain("UID:reg-re1-69-central-retake_late@termtrail");
    expect(feed).toContain("DTSTART;VALUE=DATE:20261223\r\nDTEND;VALUE=DATE:20261224");
    expect(feed).toContain("UID:reg-2-69-central-late@termtrail");
    expect(feed).toContain("DTSTART;VALUE=DATE:20270105\r\nDTEND;VALUE=DATE:20270107");
    expect(feed).toContain("UID:reg-2-69-central-add_drop@termtrail");
    expect(feed).toContain("DTSTART;VALUE=DATE:20270125\r\nDTEND;VALUE=DATE:20270130");
    expect(feed).toContain("UID:reg-S-69-central-summer@termtrail");
    expect(feed).toContain("DTSTART;VALUE=DATE:20270315\r\nDTEND;VALUE=DATE:20270321");
    expect(feed).toContain("UID:reg-S-69-central-summer_add_drop@termtrail");
    expect(feed).toContain("BEGIN:VALARM\r\nACTION:DISPLAY");
    expect(feed).toContain("TRIGGER:-PT15H");
    expect(feed).toContain("TRIGGER:PT9H");
    expect(feed).not.toContain("UID:reg-re1-69-regional-retake@termtrail");
    expect(feed).not.toContain("UID:reg-2-69-regional-add_drop@termtrail");
  });

  it("includes Regional-only dates for Regional students and filters ?only=exams to exam registrations", () => {
    const id = findOrCreateUser(db, { email: "reg-regional@test" });
    db.prepare("UPDATE user_profiles SET university_id = 'ru', program_id = 'reg-mgt', onboarded = 1, ui_lang = 'en' WHERE user_id = ?").run(id);
    const full = buildFeed(db, id, new Date("2026-12-12T00:00:00Z")).replace(/\r\n /g, "");
    expect(full).toContain("UID:reg-re1-69-regional-retake@termtrail");
    expect(full).toContain("DTSTART;VALUE=DATE:20261224\r\nDTEND;VALUE=DATE:20261229\r\nSUMMARY:Retake registration\\, term 1/2569 (Regional)");
    expect(full).toContain("UID:reg-re1-69-regional-retake_late@termtrail");
    expect(full).toContain("UID:reg-2-69-regional-add_drop@termtrail");
    expect(full).toContain("DTSTART;VALUE=DATE:20270111\r\nDTEND;VALUE=DATE:20270115");
    expect(full).toContain("UID:reg-S-69-regional-summer@termtrail");
    expect(full).toContain("DTSTART;VALUE=DATE:20270326\r\nDTEND;VALUE=DATE:20270401");
    expect(full).not.toContain("UID:reg-2-69-central-late@termtrail");

    const exams = buildFeed(db, id, new Date("2026-12-12T00:00:00Z"), { examsOnly: true }).replace(/\r\n /g, "");
    expect(exams).toContain("UID:reg-re1-69-regional-retake@termtrail");
    expect(exams).toContain("UID:reg-re1-69-regional-retake_late@termtrail");
    expect(exams).toContain("UID:etesting-registration-2-69@termtrail");
    expect(exams).not.toContain("UID:reg-2-69-regional-add_drop@termtrail");
    expect(exams).not.toContain("UID:reg-S-69-regional-summer@termtrail");
  });

  it("omits open-admission MR30 registration dates for closed-faculty/special programmes and non-RU students", () => {
    const special = findOrCreateUser(db, { email: "reg-special@test" });
    db.prepare("UPDATE user_profiles SET university_id = 'ru', program_id = 'central-pol-government-special', onboarded = 1, ui_lang = 'th' WHERE user_id = ?").run(special);
    expect(buildFeed(db, special)).not.toContain("UID:reg-");

    const cu = findOrCreateUser(db, { email: "reg-cu@test" });
    db.prepare("UPDATE user_profiles SET university_id = 'cu', onboarded = 1, ui_lang = 'th' WHERE user_id = ?").run(cu);
    expect(buildFeed(db, cu)).not.toContain("UID:reg-");
  });
});

describe("regional campus finals and classes in ICS feed", () => {
  it("uses regional final exam dates and times (09:00-11:30 / 13:00-15:30) and omits central class_sessions", () => {
    const id = findOrCreateUser(db, { email: "regional-finals@test" });
    db.prepare("UPDATE user_profiles SET university_id = 'ru', program_id = 'reg-mgt', onboarded = 1, ui_lang = 'th' WHERE user_id = ?").run(id);
    for (const c of ["ACC1104", "ACC1101"]) {
      db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', ?)").run(id, c);
    }
    const feed = buildFeed(db, id, new Date("2026-12-12T00:00:00Z")).replace(/\r\n /g, "");
    // No central weekly class_sessions should leak for regional campus.
    expect(feed).not.toContain("UID:class-");
    expect(feed).not.toContain("RRULE:FREQ=WEEKLY");
    // Period A regional exam: ACC1104 on 2027-03-27 09:00-11:30.
    expect(feed).toContain("DTSTART;TZID=Asia/Bangkok:20270327T090000\r\nDTEND;TZID=Asia/Bangkok:20270327T113000\r\nSUMMARY:สอบไล่ ACC1104");
    // Period B regional exam: ACC1101 on 2027-04-03 13:00-15:30 (not central 2027-03-15 09:30-12:00).
    expect(feed).toContain("DTSTART;TZID=Asia/Bangkok:20270403T130000\r\nDTEND;TZID=Asia/Bangkok:20270403T153000\r\nSUMMARY:สอบไล่ ACC1101");
    expect(feed).not.toContain("20270315T093000");
  });
});
