/**
 * StudyOS backend entry point.
 * Public: /api/health, /api/auth/*.
 * Everything else under /api requires a valid session (Google OAuth or dev login).
 * In production the built client (client/dist) is served from here too.
 */
import express from "express";
import cookieParser from "cookie-parser";
import session from "express-session";
import { SqliteSessionStore, SESSION_COOKIE, sessionCookie } from "./sessionStore.js";
import passport from "passport";
import { join } from "node:path";
import { env, isProd, signInMethods, aiLocalStandin } from "./env.js";
import { openDb } from "./db.js";
import { seedDatabase, needsSeed } from "./seed.js";
import { setupAuth, requireAuth, googleSignInSettings } from "./auth.js";
import { onlyInvited } from "./allowlist.js";
import { markAccount } from "./accountHeader.js";
import { scheduleDailyBackups } from "./backup.js";
import { AI_IS_FREE } from "./ai.js";
import { createAiConsentRouter } from "./aiConsent.js";
import { createApiRouter } from "./api.js";
import { createAutomaticLectureNotes, createLectureNotesRouter } from "./createdLectureNotes.js";
import { createSketchRouter } from "./sketchRoutes.js";
import { createUploadsRouter } from "./uploads.js";
import { createNotesRouter } from "./notes.js";
import { createQuizRouter } from "./quiz.js";
import { createCourseMockRouter, expireCourseMocks } from "./courseMocks.js";
import { createLectureQuizRouter, privateTranscriptBankWarning } from "./lectureQuizzes.js";
import { createFlashcardsRouter } from "./flashcards.js";
import { createAnalyticsRouter } from "./analytics.js";
import { createPlannerRouter } from "./planner.js";
import { createMockRouter } from "./mock.js";
import { createMaterialsRouter } from "./materials.js";
import { createStudyPlanRouter } from "./studyplan.js";
import { createDownloadLinks, createDownloadRouter, serveDownload } from "./downloadLinks.js";
import { createAnnotationReader, createLectureAnnotationsRouter } from "./lectureAnnotations.js";
import { createLecturesRouter } from "./lectures.js";
import { createRemindersRouter } from "./reminders.js";
import { createTrailRouter, entryYearOf } from "./trailRoutes.js";
import { createMyExamsRouter } from "./myExams.js";
import { createEtestingRouter } from "./etestingBookings.js";
import { createCalendarFeedRouter, serveFeed } from "./calendarFeed.js";
import { createAccountResetRouter } from "./accountReset.js";
import { createAccountDeleteRouter, deleteAccount, envListWarning } from "./accountDelete.js";
import { journalFile, replayJournal, setJournalPath } from "./deletionJournal.js";
import { createPrivacyNoticeRouter, noticeGate, noticeState, setNoticeState } from "./privacyNotice.js";
import { scheduleRetention } from "./retention.js";
import { mailerFromEnv, type Mailer } from "./mail.js";
import { vacuumOnce } from "./dbMaintenance.js";
import { imageCleanWarning } from "./storedImages.js";
import { createPushRouter, loadVapidKeys, startPushScheduler } from "./push.js";
import { parseOldAddresses, movedMiddleware } from "./moved.js";
import { httpsOnly } from "./transport.js";

const app = express();
const db = openDb(env.dbPath);
// Is the privacy notice asked for here? In production only with the FINAL text, and only when the
// app being served shows exactly that text (privacyNotice.ts noticeState): never an interim text
// recorded as acknowledged, never every student locked behind a notice their app cannot show.
const notice = noticeState({ production: isProd, clientDist: env.clientDist });
setNoticeState(notice);
// The privacy-notice email (mail.ts, noticeFollowUp.ts): none without the owner's Cloudflare settings.
let mailer: Mailer | null = null;
let mailProblem = "";
try {
  mailer = mailerFromEnv({ accountId: env.mailAccountId, token: env.mailToken, from: env.mailFrom });
} catch (err) {
  mailProblem = (err as Error).message; // never the token: the messages name the setting only
}

if (needsSeed(db)) {
  seedDatabase(db, { reset: false });
  console.log("[StudyOS] new database — seeded curriculum data.");
}
// Deletions, AI withdrawals, reading the privacy notice and the notice email are also written beside
// the database; an older copy of it (a restored backup) has them done again here, before anyone is
// answered and before anything below copies the database (deletionJournal.ts). A copy the journal
// cannot fully put right holds the privacy-notice job until the owner checks (noticeFollowUpCli.ts resume).
if (env.dbPath !== ":memory:") {
  const journal = journalFile(env.dbPath);
  setJournalPath(journal);
  const replayed = await replayJournal(db, journal, (id) => deleteAccount(db, id, { journal: false }));
  if (replayed.accounts || replayed.aiOff || replayed.noticeAcks || replayed.noticeMails || replayed.feedsOff) {
    console.warn(`[StudyOS] restored data: deleted again ${replayed.accounts} account(s) deleted since that copy, AI turned off again for ${replayed.aiOff}, notice reads put back ${replayed.noticeAcks}, notice emails put back ${replayed.noticeMails}, calendar links turned off again ${replayed.feedsOff} (deletionJournal.ts)`);
  }
  if (replayed.held) {
    console.warn(`[StudyOS] WARNING: ${replayed.held}. The privacy-notice emails and deletions are HELD until you check and run noticeFollowUpCli.ts resume, which then keeps every account this copy shows was emailed; before it, run noticeFollowUpCli.ts kept <address> for each address Cloudflare's Email Sending activity shows the notice email was sent to after the copy was made, or that student gets it again (or, if you restored no older database, resume --nothing-restored, which keeps nobody; docs/DEPLOY_SUBPATH.md "Restoring an older database").`);
  }
}
// Once, before anyone is answered: rebuild the database file so rows deleted before secure_delete
// was on leave it too, with a checked copy in backups/ first (dbMaintenance.ts, decision 4(d)).
vacuumOnce(db, env.dbPath);

// In production the app sits behind Cloudflare's tunnel, which says how the visitor connected
// (X-Forwarded-Proto). Without this, Express sees every request as plain HTTP, refuses to send the
// "secure" session cookie, and nobody can stay signed in.
if (isProd) app.set("trust proxy", 1);
// Every connection is encrypted (privacy policy section 9): HSTS on every answer, and a request that
// reached Cloudflare over plain http is sent on to https (transport.ts). Before everything else.
const encryptedOnly = httpsOnly({ production: isProd, appUrl: env.appUrl });
app.use(encryptedOnly);

app.use(express.json({ limit: "50mb" }));
app.use(cookieParser(env.sessionSecret));
app.use(
  session({
    store: new SqliteSessionStore(db),
    name: SESSION_COOKIE, // the default name, said out loud: Delete account clears this cookie
    secret: env.sessionSecret,
    resave: false,
    saveUninitialized: false,
    // Secure in production, HttpOnly, 30 days, SameSite=Lax; under a sub-path, kept to this app
    // (other apps may share the site). sessionStore.ts sessionCookie; signInPromises.test.ts.
    cookie: sessionCookie(isProd, env.basePath),
  }),
);
app.use(passport.initialize());
app.use(passport.session());
// Every signed-in answer says whose it is, so an offline copy kept for another account on the same
// device is never shown (accountHeader.ts, client/src/offlineCopy.ts).
app.use("/api", markAccount);
// Invite-only trial: accounts not in ALLOWED_EMAILS are signed out (allowlist.ts).
app.use("/api", onlyInvited());

// --- public routes ---
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, app: "StudyOS", phase: 78, tz: env.tz, time: new Date().toISOString() });
});
// A student's private calendar feed, for Google or iPhone Calendar to subscribe to (calendarFeed.ts).
// Public: a calendar app cannot sign in; the random token in the address is the key.
app.get("/cal/:token.ics", serveFeed(db));
// Every answer from the API is about now: never kept by a browser or the iOS app's web view, so
// a screen that saves and then asks again (the trail after a change to its goal) gets the new answer.
// (Uploaded note photos and documents never change once stored, so they may be kept.)
app.use("/api", (req, res, next) => { if (!req.path.startsWith("/uploads/")) res.set("Cache-Control", "no-store"); next(); });
// A file saved in the Android app (the study plan's calendar file) is fetched by Android's download
// manager, another app, with no session: from a one-time address the page asked for, which is the
// key (downloadLinks.ts, owner 2026-12-02, decision 4(m)). Public, like the calendar feed.
const downloadLinks = createDownloadLinks();
app.get("/api/dl/:token", serveDownload(db, downloadLinks));
// A fresh entry point for shared lecture links. Even earlier offline workers send
// /api/ navigations to the server. This only serves the public app shell; study
// content is loaded through the same authenticated lecture routes as usual.
if (isProd) app.get("/api/open/lectures", (_req, res) => {
  res.sendFile(join(env.clientDist, "index.html"), { cacheControl: false });
});
app.use("/api", setupAuth(db));

// --- everything else under /api needs auth ---
app.use("/api", requireAuth);
// ...and her acknowledgement of the current privacy notice (privacyNotice.ts): until then every
// route below answers 403 PRIVACY_NOTICE_REQUIRED, except reading and acknowledging the notice,
// deleting her account and her notifications (NOTICE_EXEMPT). Keep it directly after requireAuth.
app.use("/api", noticeGate());
app.use("/api", createPrivacyNoticeRouter(db));

app.use("/api/uploads", createUploadsRouter(db, env.uploadDir));

app.get("/api/stats", (req, res) => {
  const userId = req.user!.id;
  const courses = (db.prepare("SELECT COUNT(*) n FROM courses").get() as { n: number }).n;
  const terms = (db.prepare("SELECT COUNT(*) n FROM plan_terms").get() as { n: number }).n;
  const plannedCredits = (
    db
      .prepare(
        `SELECT COALESCE(SUM(COALESCE(c.credits, 3)), 0) AS credits
         FROM plan_items pi LEFT JOIN courses c ON c.code = pi.course_code
         WHERE pi.user_id = ?`,
      )
      .get(userId) as { credits: number }
  ).credits;
  res.json({ courses, terms, plannedCredits });
});

// --- catalog (read-only) ---
app.get("/api/catalog/faculties", (_req, res) => {
  const rows = db.prepare("SELECT id, code, name_th, name_en FROM faculties ORDER BY name_th").all();
  res.json(rows);
});

app.get("/api/catalog/programs", (req, res) => {
  const facultyId = req.query.faculty_id as string | undefined;
  const rows = facultyId
    ? db.prepare("SELECT id, faculty_id, code, name_th, name_en, degree, total_credits FROM programs WHERE faculty_id = ? ORDER BY rowid").all(facultyId)
    : db.prepare("SELECT id, faculty_id, code, name_th, name_en, degree, total_credits FROM programs ORDER BY rowid").all();
  res.json(rows);
});

app.get("/api/catalog/courses", (req, res) => {
  const userId = req.user!.id;
  const programId = (req.query.program_id as string | undefined) ??
    (db.prepare("SELECT program_id FROM user_profiles WHERE user_id = ?").get(userId) as
      { program_id: string | null } | undefined)?.program_id;
  if (!programId) return res.json([]);
  const rows = db.prepare(
    `SELECT c.code, c.name_th, c.name_en, c.credits, pc.category, c.choose_group
     FROM program_courses pc JOIN courses c ON c.code = pc.course_code
     WHERE pc.program_id = ? ORDER BY pc.category, c.code`,
  ).all(programId);
  res.json(rows);
});

// --- e-Testing ---
app.get("/api/etesting", (req, res) => {
  const userId = req.user!.id;
  const termId = (req.query.term_id as string | undefined) ?? "2/69";
  const programId = (db.prepare("SELECT program_id FROM user_profiles WHERE user_id = ?").get(userId) as
    { program_id: string | null } | undefined)?.program_id;

  const schedule = db.prepare("SELECT * FROM etesting_schedule WHERE term_id = ?").get(termId);
  const courses = programId
    ? db.prepare(
        `SELECT ec.course_code, ec.fee_central, ec.fee_regional, ec.has_essay,
                c.name_th, c.name_en, c.credits
         FROM etesting_courses ec
         LEFT JOIN courses c ON c.code = ec.course_code
         INNER JOIN program_courses pc ON pc.course_code = ec.course_code AND pc.program_id = ?
         WHERE ec.term_id = ?
         ORDER BY ec.course_code`,
      ).all(programId, termId)
    : db.prepare(
        `SELECT ec.course_code, ec.fee_central, ec.fee_regional, ec.has_essay,
                c.name_th, c.name_en, c.credits
         FROM etesting_courses ec
         LEFT JOIN courses c ON c.code = ec.course_code
         WHERE ec.term_id = ?
         ORDER BY ec.course_code`,
      ).all(termId);
  res.json({ schedule, courses });
});

// --- user profile ---
app.get("/api/profile", (req, res) => {
  const userId = req.user!.id;
  const profile = db.prepare(
    `SELECT up.*, p.name_th AS program_name, p.name_en AS program_name_en, p.degree,
            f.name_th AS faculty_name, f.name_en AS faculty_name_en
     FROM user_profiles up
     LEFT JOIN programs p ON p.id = up.program_id
     LEFT JOIN faculties f ON f.id = up.faculty_id
     WHERE up.user_id = ?`,
  ).get(userId);
  res.json(profile ?? { user_id: userId });
});

app.put("/api/profile", (req, res) => {
  const userId = req.user!.id;
  const { university_id, faculty_id, program_id, entry_year, entry_term, target_years } = req.body as {
    university_id?: string;
    faculty_id?: string;
    program_id?: string;
    entry_year?: string;
    entry_term?: string;
    target_years?: number;
  };
  // university_id is a short slug from the client's university list.
  if (university_id !== undefined && !/^[a-z]{2,12}$/.test(university_id)) {
    return res.status(400).json({ error: "Invalid university_id" });
  }
  // Kept as two digits ("69") however it was typed ("2569", "69"); unreadable is not stored.
  const entry = entry_year === undefined || entry_year === "" ? null : entryYearOf(entry_year);
  db.prepare(
    `UPDATE user_profiles SET
       university_id = COALESCE(?, university_id),
       faculty_id = COALESCE(?, faculty_id),
       program_id = COALESCE(?, program_id),
       entry_year = COALESCE(?, entry_year),
       entry_term = COALESCE(?, entry_term),
       target_years = COALESCE(?, target_years),
       onboarded = 1
     WHERE user_id = ?`,
  ).run(university_id ?? null, faculty_id ?? null, program_id ?? null, entry, entry_term ?? null, target_years ?? null, userId);
  res.json({ ok: true });
});

app.use("/api", createApiRouter(db));
const combinedNotes = createAutomaticLectureNotes(db);
const sketches = createSketchRouter(db, undefined, undefined, combinedNotes.changed);
app.use("/api", createNotesRouter(db, combinedNotes.changed, sketches.startLecturePages));
app.use("/api", createLectureNotesRouter(db, undefined, combinedNotes));
app.use("/api", sketches);
app.use("/api", createQuizRouter(db));
app.use("/api/lecture-quizzes", createLectureQuizRouter(db));
app.use("/api/course-mocks", createCourseMockRouter(db));
setInterval(() => {
  try { expireCourseMocks(db); }
  catch (error) { console.error("Could not finalize expired course mocks", error); }
}, 30000).unref();
app.use("/api", createFlashcardsRouter(db));
app.use("/api", createAnalyticsRouter(db));
app.use("/api", createPlannerRouter(db));
app.use("/api", createMockRouter(db));
app.use("/api", createMaterialsRouter(db));
app.use("/api", createStudyPlanRouter(db));
// Signed in: a one-time address for one of her files, for the Android app (downloadLinks.ts).
app.use("/api", createDownloadRouter(db, downloadLinks));
const readAnnotation = createAnnotationReader(db);
app.use("/api", createLecturesRouter(db, readAnnotation, combinedNotes.changed, sketches.lectureReading));
app.use("/api", createLectureAnnotationsRouter(db, undefined, readAnnotation, combinedNotes.changed));
app.use("/api", createRemindersRouter(db));
app.use("/api", createTrailRouter(db));
app.use("/api", createEtestingRouter(db));
app.use("/api", createCalendarFeedRouter(db));
app.use("/api", createMyExamsRouter(db));
// Settings → Reset account: everything she made or chose, gone; her sign-in stays (accountReset.ts).
app.use("/api", createAccountResetRouter(db));
// Settings → Delete account: the account and everything of hers, gone; signed out everywhere (accountDelete.ts).
app.use("/api", createAccountDeleteRouter(db));
// Settings → AI study help, and the AI notice: her yes or no (aiConsent.ts). Without a current yes
// nothing of hers is sent to DeepSeek (ai.ts checks it at the moment of sending).
app.use("/api", createAiConsentRouter(db));

// Notifications when the app is closed: routes for devices, and the half-minute check for due items.
const vapidKeys = loadVapidKeys(db);
app.use("/api", createPushRouter(db, vapidKeys));
startPushScheduler(db, vapidKeys);

// --- subscription ---
app.get("/api/subscription", (req, res) => {
  const userId = req.user!.id;
  const sub = db.prepare(
    "SELECT * FROM subscriptions WHERE user_id = ? AND status = 'active' AND expires_at > datetime('now') ORDER BY expires_at DESC LIMIT 1",
  ).get(userId) as any;
  const user = db.prepare("SELECT plan FROM users WHERE id = ?").get(userId) as { plan: string };
  // While AI is free (ai.ts AI_IS_FREE) everyone counts as Premium, so no paywall shows.
  res.json({ plan: user.plan, subscription: sub ?? null, isPremium: AI_IS_FREE || user.plan === "premium" || !!sub });
});

app.post("/api/subscription/activate", (req, res) => {
  const userId = req.user!.id;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    "INSERT INTO subscriptions (user_id, plan, status, price, expires_at) VALUES (?, 'premium', 'active', 99, ?)",
  ).run(userId, expiresAt);
  db.prepare("UPDATE users SET plan = 'premium' WHERE id = ?").run(userId);
  res.json({ ok: true, expires_at: expiresAt });
});

app.get("/api/ai/usage", (req, res) => {
  const userId = req.user!.id;
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(input_tokens),0) AS input_tokens,
              COALESCE(SUM(output_tokens),0) AS output_tokens,
              COUNT(*) AS calls FROM ai_usage WHERE user_id = ?`,
    )
    .get(userId);
  res.json(row);
});

// --- production: serve the built client + SPA fallback ---
if (isProd) {
  // "Share → StudyOS" is normally taken by the service worker (client/public/share-sw.js).
  // If it is not running yet, open the app instead of answering 404; the shared
  // content is not read or stored here.
  app.post("/share", (_req, res) => res.redirect(303, `${env.basePath}/`));
  app.get(["/sw.js", "/registerSW.js"], (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use(express.static(env.clientDist));
  app.use((req, res) => {
    // A file of the build that is not here (an old page asking for a part of its own, older build)
    // is "not found", never the app's page: the page then knows to load again (PrivacyNotice.tsx).
    if (req.method === "GET" && !req.path.startsWith("/api") && !req.path.startsWith("/assets/")) {
      res.sendFile(join(env.clientDist, "index.html"));
    } else {
      res.status(404).json({ error: "not found" });
    }
  });
}

// Under a sub-path (BASE_PATH=/termtrail) the whole app is mounted there: every route
// above keeps its own address, and anything outside the sub-path is "not found".
// In front of it: a request that still arrives at an old address of the site (MOVED_FROM)
// is sent on to the new one.
const oldAddresses = parseOldAddresses(env.movedFrom);
const wrapped = !!env.basePath || oldAddresses.length > 0;
const site = wrapped ? express() : app;
if (wrapped) {
  if (isProd) site.set("trust proxy", 1);
  site.use(encryptedOnly);
  if (oldAddresses.length > 0) site.use(movedMiddleware(oldAddresses, env.appUrl));
  site.use(env.basePath || "/", app);
}
const onListening = () => {
  console.log(`[StudyOS] server listening on http://${env.host ?? "localhost"}:${env.port}${env.basePath} (${env.nodeEnv})`);
  if (isProd) {
    const methods = signInMethods(env);
    if (methods.devLogin && methods.needsCode) {
      console.warn("[StudyOS] Trial sign-in is on: anyone holding DEV_LOGIN_CODE can sign in as any email address. Configure Google sign-in before real students use this.");
    } else if (methods.devLogin) {
      console.warn("[StudyOS] WARNING: ALLOW_DEV_LOGIN is on in production with no DEV_LOGIN_CODE. Anyone can sign in as any email address, with no password. Set DEV_LOGIN_CODE, or configure Google sign-in and remove it, before this is on the internet.");
    } else if (!methods.google) {
      console.warn("[StudyOS] WARNING: no way to sign in is configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (see docs/DEPLOY.md).");
    }
    if (env.aiApiKey && !env.aiBaseUrl) {
      console.error("[StudyOS] AI is OFF: DEEPSEEK_BASE_URL is not DeepSeek's own address (https://api.deepseek.com). Remove it or fix it (env.ts deepSeekBaseUrl).");
    } else if (env.aiBaseUrl && aiLocalStandin && !/^https:\/\/api\.deepseek\.com(\/|$)/.test(env.aiBaseUrl)) {
      console.error("[StudyOS] WARNING: AI_LOCAL_STANDIN=1: students' AI requests go to a LOCAL address, not DeepSeek. Whatever listens there receives their notes. Remove AI_LOCAL_STANDIN and DEEPSEEK_BASE_URL before real students use this.");
    }
    if (!notice.live) {
      console.error(`[StudyOS] WARNING: the privacy notice is OFF: ${notice.reason}. Students are not asked to read it and no acknowledgement is recorded.`);
    }
    if (!env.logDir) {
      console.warn("[StudyOS] WARNING: LOG_DIR is not set: server logs are not deleted after 90 days (docs/DEPLOY_SUBPATH.md).");
    }
    if (env.noticeFollowUpOff) {
      console.warn("[StudyOS] WARNING: NOTICE_FOLLOW_UP=off: accounts that never read the privacy notice are neither emailed nor deleted, as the privacy policy says they are.");
    } else if (mailProblem) {
      console.error(`[StudyOS] WARNING: mail is not set up right (${mailProblem}): no privacy-notice email is sent, so no account is deleted for an unread notice (docs/DEPLOY_SUBPATH.md).`);
    } else if (!mailer) {
      console.warn("[StudyOS] WARNING: no mail is set up (CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_EMAIL_TOKEN): accounts that never read the privacy notice are not emailed on day 60, so none of them is deleted (docs/DEPLOY_SUBPATH.md).");
    }
    const lists = envListWarning(db);
    if (lists) console.warn(`[StudyOS] WARNING: ${lists}`);
    const pictures = imageCleanWarning(db);
    if (pictures) console.warn(`[StudyOS] WARNING: ${pictures}`);
    const privateBanks = privateTranscriptBankWarning(db);
    if (privateBanks) console.warn(`[StudyOS] WARNING: ${privateBanks}`);
    if (process.env.UPLOAD_SWEEP === "off") {
      console.warn("[StudyOS] WARNING: UPLOAD_SWEEP=off: uploaded files no note or document uses are NOT being deleted. Remove it once the restore is done (docs/DEPLOY_SUBPATH.md).");
    }
  }
};
if (env.host) site.listen(env.port, env.host, onListening);
else site.listen(env.port, onListening);

if (isProd) scheduleDailyBackups(db, env.dbPath);
// How long things are kept (retention.ts): unused accounts, AI cost records, revoked calendar
// addresses, backups, logs and upload files no row uses (uploadFiles.ts), checked every hour.
// Also the privacy-notice email and deletion (noticeFollowUp.ts).
if (isProd) scheduleRetention(db, { dbPath: env.dbPath, uploadDir: env.uploadDir, logDir: env.logDir, mailer, mailProblem, appUrl: env.appUrl, google: googleSignInSettings(), noticeFollowUpOff: env.noticeFollowUpOff });
