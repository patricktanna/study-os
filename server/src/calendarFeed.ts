/**
 * A student's private calendar feed (iCalendar, RFC 5545), for Google Calendar or the iPhone's
 * Calendar to subscribe to, so her term sits beside her work and family calendars:
 * - her classes this term, weekly, from the first day of classes to the day before the finals
 *   (a course taught in sections: each section, named);
 * - her finals (date and period as the registrar prints them; a faculty-arranged exam has no date);
 * - the e-Testing registration days, and the e-Testing exams she recorded as booked.
 * Only what the university published for her courses and her own bookings: no notes, no
 * reminders. The address carries a random token (a calendar app cannot sign in); she can reset it
 * or turn it off. Written in the language she reads the app in (user_profiles.ui_lang).
 */
import { createHash, randomBytes } from "node:crypto";
import { Router } from "express";
import type { DB } from "./db.js";
import { env } from "./env.js";
import { getSetting, termCourses, termCourseSections } from "./api.js";
import { courseExams, termExamWindows } from "./termExams.js";
import { myExams } from "./myExams.js";
import { pendingDatedRetakes } from "./retakeExams.js";
import { ETESTING_PERIODS } from "./etestingBookings.js";
import { assignSections, examPeriods } from "./termSchedule.js";
import { recordFeedOff } from "./deletionJournal.js";
import { APP_NAME, APP_NAME_TH } from "./brand.js";
import { campusOf, usesOpenRegistrarCalendar, usesSeparateSchedule } from "./curriculum/service.js";

type Lang = "th" | "en";

/** Text as iCalendar wants it: backslash, semicolon, comma and newline escaped. */
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** Lines longer than 75 octets are folded: a CRLF and one space (RFC 5545 3.1), never inside a UTF-8 character. */
export function fold(line: string): string {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let cur = "", size = 0, limit = 75;
  for (const ch of line) {
    const n = Buffer.byteLength(ch, "utf8");
    if (size + n > limit) { parts.push(cur); cur = ""; size = 0; limit = 74; } // later lines start with a space
    cur += ch; size += n;
  }
  parts.push(cur);
  return parts.join("\r\n ");
}
const ymd = (iso: string) => iso.replace(/-/g, "");
const hms = (hhmm: string) => `${hhmm.replace(":", "")}00`;
const addDays = (iso: string, n: number) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const weekdayOf = (iso: string) => ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7) + 1; // 1 = Monday
const RRULE_DAY = ["", "MO", "TU", "WE", "TH", "FR", "SA", "SU"];

/** Where her own exam timetable (rooms and seats) is: the registrar's e-Service (client/src/ruLinks.ts). */
// The old HTTP exam-search URL redirects to this official HTTPS portal (6 Dec 2569).
const EXAM_TIMETABLE = "https://beta-e-service.ru.ac.th/";
const WORDS = {
  th: { calendar: `${APP_NAME_TH} · ภาคเรียน`, calendarExams: `${APP_NAME_TH} · วันสอบ`, finalNote: `ห้องและที่นั่งสอบ: ตารางสอบไล่ของคุณใน e-Service ${EXAM_TIMETABLE}`, oneOf: "ตอนเรียนหนึ่งใน {n} ตอน", final: "สอบไล่", period: "ช่วง", seat: "ห้องและที่นั่ง", own: "สอบ (วันที่คุณบันทึก)", etBooked: "สอบ e-Testing", etPeriod: "คาบ", etReg: "ลงทะเบียนสอบ e-Testing (E-SERVICE)", opens: "เปิด", closes: "ปิดวันสุดท้าย", huamak: "หัวหมาก", regional: "ศูนย์ส่วนภูมิภาค" },
  en: { calendar: `${APP_NAME} · this term`, calendarExams: `${APP_NAME} · exams`, finalNote: `Room and seat: your exam timetable in e-Service ${EXAM_TIMETABLE}`, oneOf: "one of {n} sections", final: "Final", period: "period", seat: "Room and seat", own: "Exam (the date you entered)", etBooked: "e-Testing", etPeriod: "period", etReg: "e-Testing registration (E-SERVICE)", opens: "opens", closes: "closes on the last day", huamak: "Hua Mak", regional: "regional centre" },
};

/** The feed for one student, as iCalendar text. `now` stamps it (DTSTAMP). */
export function buildFeed(db: DB, userId: string, now = new Date(), opts: { examsOnly?: boolean } = {}): string {
  const examsOnly = Boolean(opts.examsOnly);
  const term = getSetting(db, "current_term_id", "2/69");
  const lang: Lang = ((db.prepare("SELECT ui_lang FROM user_profiles WHERE user_id = ?").get(userId) as { ui_lang: Lang | null } | undefined)?.ui_lang) ?? "th";
  const w = WORDS[lang];
  const ru = (db.prepare("SELECT university_id FROM user_profiles WHERE user_id = ?").get(userId) as { university_id: string | null } | undefined)?.university_id === "ru";
  const stamp = `${now.toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`;
  const codes = termCourses(db, userId, term);
  const campus = campusOf(db, userId);
  const separate = usesSeparateSchedule(db, userId);
  const names = new Map((codes.length ? db.prepare(`SELECT code, name_th, name_en FROM courses WHERE code IN (${codes.map(() => "?").join(",")})`).all(...codes) as { code: string; name_th: string; name_en: string | null }[] : [])
    .map((c) => [c.code, lang === "en" && c.name_en ? c.name_en : c.name_th || c.name_en]));
  const title = (code: string) => `${code} ${names.get(code) ?? ""}`.trim();
  const windows = termExamWindows(db, term, campus);
  const termId = term.replace("/", "-");
  const events: string[][] = [];
  // Every event carries the site's address: the iPhone app's busy-time reader leaves out events
  // that do (AppCalendar.swift), so her classes are never read back as her own busy time.
  const site = `${env.appUrl.replace(/\/$/, "")}/`;
  const event = (uid: string, lines: string[]) => events.push(["BEGIN:VEVENT", `UID:${uid}@termtrail`, `DTSTAMP:${stamp}`, ...lines, `URL:${site}`, "END:VEVENT"]);
  const short = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 8);

  // Classes: weekly, inside the teaching weeks (omitted for separate-schedule programmes and regional campus, which has no fixed weekly timetable).
  const lastClassDay = windows.finals ? addDays(windows.finals.from, -1) : null;
  if (!examsOnly && !separate && campus !== "regional" && windows.term_start && lastClassDay && codes.length) {
    type RawFeedSession = { course_code: string; weekday: number; start_time: string; end_time: string; room: string | null; kind: string | null };
    const rawSessions = db.prepare(
      `SELECT course_code, weekday, start_time, end_time, room, kind FROM class_sessions
       WHERE term_id = ? AND course_code IN (${codes.map(() => "?").join(",")}) AND weekday IS NOT NULL ORDER BY course_code, id`,
    ).all(term, ...codes) as RawFeedSession[];
    const chosenSections = termCourseSections(db, userId, term);
    const byCourse = new Map<string, RawFeedSession[]>();
    for (const r of rawSessions) {
      let list = byCourse.get(r.course_code);
      if (!list) { list = []; byCourse.set(r.course_code, list); }
      list.push(r);
    }
    // A course taught in sections ("SEC. 1", "SEC. 2"): when she has picked a section, emit only
    // that section as normal busy time; otherwise show all sections as free time ("one of N sections").
    for (const [code, rows] of byCourse) {
      const tagged = assignSections(rows);
      const distinctSections = new Set(tagged.filter((x) => x.section).map((x) => x.section!));
      const wanted = chosenSections[code];
      const hasChosen = !!wanted && tagged.some((x) => x.section === wanted);
      const activeRows = hasChosen ? tagged.filter((x) => x.section === wanted) : tagged;
      for (const s of activeRows) {
        // The first day on or after the first day of classes that falls on this weekday.
        let first = windows.term_start;
        while (weekdayOf(first) !== s.weekday) first = addDays(first, 1);
        if (first > lastClassDay) continue;
        const n = distinctSections.size;
        const secLabel = s.section ?? (s.kind && /^SEC\b/i.test(s.kind) ? s.kind.trim() : null);
        const section = secLabel ? (!hasChosen && n > 1 ? ` (${secLabel}, ${w.oneOf.replace("{n}", String(n))})` : ` (${secLabel})`) : "";
        // Stable, and unique even for two meetings of a course on the same day and time (sections, rooms).
        event(`class-${termId}-${s.course_code}-${s.weekday}-${s.start_time.replace(":", "")}-${short(`${s.kind ?? ""}|${s.room ?? ""}|${s.end_time}`)}`, [
          `DTSTART;TZID=Asia/Bangkok:${ymd(first)}T${hms(s.start_time)}`,
          `DTEND;TZID=Asia/Bangkok:${ymd(first)}T${hms(s.end_time)}`,
          // UNTIL in UTC: the end of the last class day in Bangkok (16:59:59 UTC).
          `RRULE:FREQ=WEEKLY;BYDAY=${RRULE_DAY[s.weekday]};UNTIL=${ymd(lastClassDay)}T165959Z`,
          `SUMMARY:${esc(title(s.course_code) + section)}`,
          ...(s.room ? [`LOCATION:${esc(s.room)}`] : []),
          ...(!hasChosen && n > 1 ? ["TRANSP:TRANSPARENT"] : []),
        ]);
      }
    }
  }

  // Finals, as printed; a faculty-arranged exam only once she has entered its date (myExams.ts).
  const exams = courseExams(db, term, codes, campus);
  const mine = new Map(myExams(db, userId, term).map((m) => [m.course_code, m]));
  for (const m of mine.values()) {
    if (!m.own || m.booking?.status === "PASSED") continue;
    const timed = m.own.start && m.own.end;
    event(`own-${termId}-${m.course_code}`, [
      ...(timed
        ? [`DTSTART;TZID=Asia/Bangkok:${ymd(m.own.date)}T${hms(m.own.start!)}`, `DTEND;TZID=Asia/Bangkok:${ymd(m.own.date)}T${hms(m.own.end!)}`]
        : [`DTSTART;VALUE=DATE:${ymd(m.own.date)}`, `DTEND;VALUE=DATE:${ymd(addDays(m.own.date, 1))}`]),
      `SUMMARY:${esc(`${w.own} ${title(m.course_code)}`)}`,
      ...(m.seat ? [`DESCRIPTION:${esc(`${w.seat}: ${m.seat}`)}`] : []),
    ]);
  }
  for (const r of pendingDatedRetakes(db, userId)) {
    const timed = r.start_time && r.end_time;
    const retakePrefix = lang === "en" ? "Retake exam" : "สอบซ่อม";
    const desc = [
      lang === "en" ? `Retake cycle ${r.retake_cycle} (original term ${r.original_term_id})` : `สอบซ่อมรอบ ${r.retake_cycle} (จากภาคเรียน ${r.original_term_id})`,
      ...(r.seat ? [`${w.seat}: ${r.seat}`] : []),
    ].join(" · ");
    event(`retake-${r.id}-${r.course_code}`, [
      ...(timed
        ? [`DTSTART;TZID=Asia/Bangkok:${ymd(r.exam_date)}T${hms(r.start_time!)}`, `DTEND;TZID=Asia/Bangkok:${ymd(r.exam_date)}T${hms(r.end_time!)}`]
        : [`DTSTART;VALUE=DATE:${ymd(r.exam_date)}`, `DTEND;VALUE=DATE:${ymd(addDays(r.exam_date, 1))}`]),
      `SUMMARY:${esc(`${retakePrefix} ${r.course_code} ${lang === "en" ? (r.name_en ?? r.name_th) : r.name_th}`)}`,
      `DESCRIPTION:${esc(desc)}`,
    ]);
  }
  const periods = examPeriods(campus);
  for (const code of codes) {
    if (separate) continue;
    if (mine.get(code)?.booking?.status === "PASSED") continue;
    const e = exams[code];
    if (!e?.exam_date) continue;
    const p = e.exam_slot ? periods[e.exam_slot] : undefined;
    const start = e.exam_start ?? p?.start;
    const end = e.exam_end ?? p?.end;
    if (!start || !end) continue;
    const slotLabel = e.exam_slot ? ` (${w.period} ${e.exam_slot})` : "";
    event(`final-${termId}-${code}`, [
      `DTSTART;TZID=Asia/Bangkok:${ymd(e.exam_date)}T${hms(start)}`,
      `DTEND;TZID=Asia/Bangkok:${ymd(e.exam_date)}T${hms(end)}`,
      `SUMMARY:${esc(`${w.final} ${title(code)}${slotLabel}`)}`,
      `DESCRIPTION:${esc(mine.get(code)?.seat ? `${w.seat}: ${mine.get(code)!.seat}` : w.finalNote)}`,
    ]);
  }

  if (ru) {
    const registrationAlarms = (summary: string): string[] => [
      // 09:00 Bangkok the day before (-15h from 00:00) and 09:00 on opening day (+9h from 00:00).
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(summary)}`, "TRIGGER:-PT15H", "END:VALARM",
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(summary)}`, "TRIGGER:PT9H", "END:VALARM",
    ];
    // Official RU regular, late, add/drop, retake, and summer registration windows (campus-specific).
    const hasRegTable = !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='ru_registration_windows'").get();
    if (hasRegTable && usesOpenRegistrarCalendar(db, userId)) {
      type RegWindow = {
        id: string; kind: string; start_date: string; end_date: string;
        title_th: string; title_en: string; note_th: string; note_en: string;
      };
      const regRows = db.prepare(
        `SELECT id, kind, start_date, end_date, title_th, title_en, note_th, note_en
         FROM ru_registration_windows WHERE campus IN (?, 'both') ORDER BY start_date, id`,
      ).all(campus) as RegWindow[];
      const examRegKinds = new Set(["retake", "retake_late", "etesting_reg"]);
      for (const r of regRows) {
        if (examsOnly && !examRegKinds.has(r.kind)) continue;
        const summary = lang === "en" ? r.title_en : r.title_th;
        const note = lang === "en" ? r.note_en : r.note_th;
        event(`reg-${r.id.replace(/[^A-Za-z0-9_-]/g, "-")}`, [
          `DTSTART;VALUE=DATE:${ymd(r.start_date)}`,
          `DTEND;VALUE=DATE:${ymd(addDays(r.end_date, 1))}`,
          `SUMMARY:${esc(summary)}`,
          `DESCRIPTION:${esc(note)}`,
          "TRANSP:TRANSPARENT",
          ...registrationAlarms(summary),
        ]);
      }
    }
    // e-Testing registration, as all-day events over the days it is open.
    const et = windows.etesting;
    if (et) {
      const hours = [et.registration_opens ? `${w.opens} ${et.registration_opens}` : "", et.registration_closes ? `${w.closes} ${et.registration_closes}` : ""].filter(Boolean).join(", ");
      const summary = w.etReg + (hours ? ` · ${hours}` : "");
      event(`etesting-registration-${termId}`, [
        `DTSTART;VALUE=DATE:${ymd(et.registration_start)}`,
        `DTEND;VALUE=DATE:${ymd(addDays(et.registration_end, 1))}`,
        `SUMMARY:${esc(summary)}`,
        "TRANSP:TRANSPARENT",
        ...registrationAlarms(summary),
      ]);
    }
    // Her own e-Testing bookings, for courses she is still registered in.
    const booked = db.prepare(
      `SELECT b.course_code, b.date, b.period, b.centre, b.location FROM etesting_bookings b
       JOIN plan_items pi ON pi.user_id = b.user_id AND pi.term_id = b.term_id AND pi.course_code = b.course_code
       WHERE b.user_id = ? AND b.term_id = ?`,
    ).all(userId, term) as { course_code: string; date: string; period: 1 | 2 | 3 | 4; centre: string; location: string | null }[];
    for (const b of booked) {
      const [from, to] = ETESTING_PERIODS[b.period];
      const baseCentre = b.centre === "central" ? w.huamak : w.regional;
      const loc = b.location ? `${baseCentre} · ${b.location}` : baseCentre;
      event(`etesting-${termId}-${b.course_code}`, [
        `DTSTART;TZID=Asia/Bangkok:${ymd(b.date)}T${hms(from)}`,
        `DTEND;TZID=Asia/Bangkok:${ymd(b.date)}T${hms(to)}`,
        `SUMMARY:${esc(`${w.etBooked} ${title(b.course_code)} (${w.etPeriod} ${b.period})`)}`,
        `LOCATION:${esc(loc)}`,
      ]);
    }
  }

  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Termtrail//Term feed//TH", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(examsOnly ? w.calendarExams : w.calendar)}`, "X-WR-TIMEZONE:Asia/Bangkok",
    // Bangkok keeps +07:00 all year.
    "BEGIN:VTIMEZONE", "TZID:Asia/Bangkok", "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:+0700", "TZOFFSETTO:+0700", "TZNAME:ICT", "END:STANDARD", "END:VTIMEZONE",
    ...events.flat(),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/**
 * How long a revoked address (kept only as a SHA-256, linked to nobody) still answers an empty
 * calendar, so subscribed calendars clear their copy. After that the hash is deleted (owner
 * 2026-12-02, decision 4(f)) and the address answers "not found". serveFeed and the prune use
 * this one number, so what is served and what is kept never differ.
 */
export const REVOKED_FEED_DAYS = 180;

/** Delete revoked-address hashes older than REVOKED_FEED_DAYS (and any with an unreadable date). Returns how many. */
export function pruneRevokedFeeds(db: DB, now = new Date()): number {
  return db.prepare(
    "DELETE FROM calendar_feeds_revoked WHERE julianday(revoked_at) IS NULL OR julianday(revoked_at) <= julianday(?) - ?",
  ).run(now.toISOString(), REVOKED_FEED_DAYS).changes;
}

const feedUrl = (token: string) => `${env.appUrl.replace(/\/$/, "")}/cal/${token}.ics`;
const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");
/** An empty calendar, for an address she reset or turned off: subscribed apps clear their copy. */
export function emptyFeed(): string {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Termtrail//Term feed//TH", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(APP_NAME)}`, "END:VCALENDAR"].join("\r\n") + "\r\n";
}

/**
 * Her current address answers with an empty calendar from now on (subscribed apps clear their copy).
 * Also written to the deletions journal (its hash only), so a restored older database turns it off
 * again (deletionJournal.ts). Written inside the caller's transaction: if that fails, the line stays,
 * and a restore would turn off an address that was not: the safe side.
 */
function revokeFeedToken(db: DB, userId: string, journal = true): void {
  const old = (db.prepare("SELECT token FROM calendar_feeds WHERE user_id = ?").get(userId) as { token: string } | undefined)?.token;
  if (!old) return;
  db.prepare("INSERT OR REPLACE INTO calendar_feeds_revoked (token_hash, revoked_at) VALUES (?, datetime('now'))").run(hashOf(old));
  if (journal) recordFeedOff(hashOf(old));
}

/**
 * "Turn off" (and Reset and Delete account): the address is revoked and she has no feed.
 * `journal: false` only when the start redoes a journalled deletion (deletionJournal.ts): the
 * journal already holds it, and the replay adds no line.
 */
export function turnOffCalendarFeed(db: DB, userId: string, opts: { journal?: boolean } = {}): void {
  db.transaction(() => {
    revokeFeedToken(db, userId, opts.journal !== false);
    db.prepare("DELETE FROM calendar_feeds WHERE user_id = ?").run(userId);
  })();
}

/** The routes she manages her feed with (signed in). */
export function createCalendarFeedRouter(db: DB): Router {
  const router = Router();
  const current = (userId: string) => (db.prepare("SELECT token FROM calendar_feeds WHERE user_id = ?").get(userId) as { token: string } | undefined)?.token ?? null;
  router.get("/calendar-feed", (req, res) => {
    const t = current(req.user!.id);
    res.json({ url: t ? feedUrl(t) : null });
  });
  const revoke = (userId: string) => revokeFeedToken(db, userId);
  // Turn it on. If it is on already, the same address: a tap here never breaks a subscription.
  router.post("/calendar-feed", (req, res) => {
    const existing = current(req.user!.id);
    if (existing) return res.json({ url: feedUrl(existing) });
    const token = randomBytes(24).toString("base64url");
    db.prepare("INSERT INTO calendar_feeds (user_id, token) VALUES (?, ?)").run(req.user!.id, token);
    res.json({ url: feedUrl(token) });
  });
  // A new address; the old one answers with an empty calendar from now on.
  router.post("/calendar-feed/reset", (req, res) => {
    const token = randomBytes(24).toString("base64url");
    db.transaction(() => {
      revoke(req.user!.id);
      db.prepare("INSERT INTO calendar_feeds (user_id, token) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET token = excluded.token, created_at = datetime('now')").run(req.user!.id, token);
    })();
    res.json({ url: feedUrl(token) });
  });
  router.delete("/calendar-feed", (req, res) => {
    turnOffCalendarFeed(db, req.user!.id);
    res.json({ url: null });
  });
  return router;
}

/** The feed itself, for calendar apps (no sign-in: the token is the key). */
export function serveFeed(db: DB) {
  return (req: import("express").Request, res: import("express").Response) => {
    const token = String(req.params.token ?? "");
    const examsOnly = req.query.only === "exams";
    // Calendar apps turn webcal:// into http://. Send them on to https, so later refreshes carry
    // the secret address encrypted (the site's own https address, APP_URL).
    if (env.nodeEnv === "production" && req.protocol === "http" && env.appUrl.startsWith("https://")) {
      const qs = examsOnly ? "?only=exams" : "";
      return res.redirect(301, `${env.appUrl.replace(/\/$/, "")}/cal/${encodeURIComponent(token)}.ics${qs}`);
    }
    const row = /^[A-Za-z0-9_-]{20,64}$/.test(token)
      ? (db.prepare("SELECT user_id FROM calendar_feeds WHERE token = ?").get(token) as { user_id: string } | undefined)
      : undefined;
    if (!row) {
      // An address she reset or turned off (in the last REVOKED_FEED_DAYS): empty, so calendars clear it.
      const revoked = /^[A-Za-z0-9_-]{20,64}$/.test(token) && db.prepare("SELECT 1 FROM calendar_feeds_revoked WHERE token_hash = ? AND julianday(revoked_at) > julianday('now') - ?").get(hashOf(token), REVOKED_FEED_DAYS);
      if (!revoked) return res.status(404).type("text/plain").send("not found");
      res.set("Content-Type", "text/calendar; charset=utf-8");
      return res.send(emptyFeed());
    }
    res.set("Content-Type", "text/calendar; charset=utf-8");
    res.set("Cache-Control", "private, max-age=900");
    res.send(buildFeed(db, row.user_id, new Date(), { examsOnly }));
  };
}
