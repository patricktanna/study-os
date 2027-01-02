import { apiErrorHandler, createSiteSignalsRouter, createSiteStatsRouter, statsMiddleware, pruneSiteStats } from "./siteStats.js";
import { SystemHealthMonitor } from "./systemHealth.js";
import { createLineWebhookRouter, createOwnerLineRouter } from "./lineSupport.js";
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
import { createAndroidBetaRouter, PLAY_STORE_URL } from "./androidBeta.js";
import { createSpotCompanionRouter } from "./spotCompanion.js";
import { createSpotGuideRouter } from "./spotGuide.js";
import { createStorePublicRouter } from "./storePublic.js";
import { createAiReportsRouter } from "./aiReports.js";
import { createApiRouter } from "./api.js";
import { plannedCredits } from "./results.js";
import { createAutomaticLectureNotes, createLectureNotesRouter } from "./createdLectureNotes.js";
import { createSketchRouter } from "./sketchRoutes.js";
import { createUploadsRouter } from "./uploads.js";
import { createNotesRouter } from "./notes.js";
import { createQuizRouter } from "./quiz.js";
import { createLawCaseRouter } from "./lawCase.js";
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
import { createOfficialStudyNotesRouter } from "./officialStudyNotes.js";
import { createRemindersRouter } from "./reminders.js";
import { createTrailRouter } from "./trailRoutes.js";
import { createProfileCatalogRouter } from "./profileCatalog.js";
import { createCurriculumRouter } from "./curriculum/routes.js";
import { createMyExamsRouter } from "./myExams.js";
import { createRetakeExamsRouter } from "./retakeExams.js";
import { createCreditTransfersRouter } from "./creditTransfers.js";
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
import { startOnDemandScheduler } from "./onDemand.js";
import { clientFallback } from "./clientFallback.js";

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

// LINE Official Account webhook (HMAC-SHA256 verified on raw body before express.json()).
app.use("/api/line", createLineWebhookRouter(db));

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
// Store launch (storePublic.ts): Sign in with Apple, the App Review sign-in and /api/up.
app.use("/api", createStorePublicRouter(db));

// --- everything else under /api needs auth ---
app.use("/api", requireAuth);
// ...and her acknowledgement of the current privacy notice (privacyNotice.ts): until then every
// route below answers 403 PRIVACY_NOTICE_REQUIRED, except reading and acknowledging the notice,
// deleting her account and her notifications (NOTICE_EXEMPT). Keep it directly after requireAuth.
app.use("/api", noticeGate());
const systemHealth = new SystemHealthMonitor({
  dbPath: env.dbPath,
  uploadDir: env.uploadDir,
  logDir: env.logDir,
  mailer,
  ownerEmails: process.env.STATS_OWNER_EMAILS,
});
app.use(systemHealth.middleware());

app.use("/api", createPrivacyNoticeRouter(db));
app.use(statsMiddleware(db, env.sessionSecret));
app.use("/api", createSiteStatsRouter(db, process.env.STATS_OWNER_EMAILS, systemHealth));
app.use("/api", createSpotGuideRouter());
app.use("/api/owner-line", createOwnerLineRouter(db));
app.use("/api", createSiteSignalsRouter(db, env.sessionSecret));
if (isProd) { pruneSiteStats(db); setInterval(() => pruneSiteStats(db), 3600000).unref(); }

app.use("/api/uploads", createUploadsRouter(db, env.uploadDir));

app.get("/api/stats", (req, res) => {
  const userId = req.user!.id;
  const courses = (db.prepare("SELECT COUNT(*) n FROM courses").get() as { n: number }).n;
  const terms = (db.prepare("SELECT COUNT(*) n FROM plan_terms").get() as { n: number }).n;
  res.json({ courses, terms, plannedCredits: plannedCredits(db, userId) });
});

app.use("/api", createProfileCatalogRouter(db));
app.use("/api", createCurriculumRouter(db));

app.use("/api", createApiRouter(db));
const combinedNotes = createAutomaticLectureNotes(db);
const sketches = createSketchRouter(db, undefined, undefined, combinedNotes.changed);
app.use("/api", createNotesRouter(db, combinedNotes.changed, sketches.startLecturePages));
app.use("/api", createLectureNotesRouter(db, undefined, combinedNotes));
app.use("/api", sketches);
app.use("/api", createQuizRouter(db));
app.use("/api", createLawCaseRouter(db));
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
app.use("/api", createMaterialsRouter(db, combinedNotes.changed));
app.use("/api", createStudyPlanRouter(db));
// Signed in: a one-time address for one of her files, for the Android app (downloadLinks.ts).
app.use("/api", createDownloadRouter(db, downloadLinks));
const readAnnotation = createAnnotationReader(db);
app.use("/api", createLecturesRouter(db, readAnnotation, combinedNotes.changed, sketches.lectureReading));
app.use("/api", createOfficialStudyNotesRouter(db));
app.use("/api", createLectureAnnotationsRouter(db, undefined, readAnnotation, combinedNotes.changed));
app.use("/api", createRemindersRouter(db));
app.use("/api", createTrailRouter(db));
app.use("/api", createEtestingRouter(db));
app.use("/api", createCalendarFeedRouter(db));
app.use("/api", createMyExamsRouter(db));
app.use("/api", createRetakeExamsRouter(db));
app.use("/api", createCreditTransfersRouter(db));
// Settings → Reset account: everything she made or chose, gone; her sign-in stays (accountReset.ts).
app.use("/api", createAccountResetRouter(db));
// Settings → Delete account: the account and everything of hers, gone; signed out everywhere (accountDelete.ts).
app.use("/api", createAccountDeleteRouter(db));
// Settings → AI study help, and the AI notice: her yes or no (aiConsent.ts). Without a current yes
// nothing of hers is sent to DeepSeek (ai.ts checks it at the moment of sending).
app.use("/api", createAiConsentRouter(db));
app.use("/api", createAndroidBetaRouter(db));
app.use("/api", createSpotCompanionRouter(db));
app.use("/api", createAiReportsRouter(db, { prune: isProd }));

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

app.use("/api", apiErrorHandler);

// Public standalone announcement page (Jan 2, 2027 RU On Demand policy transition) — shareable in LINE/social.
const NOTICE_HTML = `<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>ประกาศจากน้องเทอมและทีมงาน Termtrail</title>
  <style>
    :root { color-scheme: light dark; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans Thai", sans-serif; background: #f8fafc; color: #0f172a; line-height: 1.75; }
    @media (prefers-color-scheme: dark) { body { background: #0b0b18; color: #f1f5f9; } .card { background: #151528 !important; border-color: #272744 !important; } .muted { color: #94a3b8 !important; } }
    .wrap { max-width: 680px; margin: 0 auto; padding: 28px 18px 56px; }
    .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 18px; padding: 26px 22px; box-shadow: 0 8px 28px rgba(15,23,42,0.06); }
    h1 { font-size: 1.35rem; margin: 0 0 14px; line-height: 1.4; }
    h2 { font-size: 1.02rem; margin: 20px 0 6px; }
    p { margin: 0 0 12px; font-size: 0.96rem; }
    .muted { color: #64748b; font-size: 0.85rem; }
    .cta { display: inline-block; margin-top: 14px; background: #4f46e5; color: #fff; text-decoration: none; padding: 11px 18px; border-radius: 12px; font-weight: 600; font-size: 0.92rem; }
    hr { border: 0; border-top: 1px solid rgba(148,163,184,0.25); margin: 22px 0; }
  </style>
</head>
<body>
  <main class="wrap">
    <article class="card">
      <h1>ประกาศจากน้องเทอมและทีมงาน Termtrail 🌱</h1>
      <p>สวัสดีค่ะพี่ๆ น้องๆ นักศึกษาทุกคน<br/>วันนี้น้องเทอมมีเรื่องสำคัญอยากแจ้งให้ทุกคนทราบนะคะ</p>

      <h2>1. การปรับบริการใน Termtrail</h2>
      <p>ทีมงานเคารพสิทธิ์และนโยบายของมหาวิทยาลัย เพื่อให้บริการสอดคล้องกับข้อกำหนดการใช้งานของเว็บไซต์ RU On Demand เราจึงขอปิดสรุปคำบรรยาย คำถอดความ แบบทดสอบ และข้อสอบจำลอง ตั้งแต่วันที่ 2 ม.ค. 2570 ค่ะ</p>
      <p>ทุกคนยังใช้ตารางเรียน ตารางสอบ แผนอ่าน และโน้ตที่เขียนเองได้ตามปกติ ส่วนวิดีโอบรรยาย รับชมได้ที่เว็บไซต์ RU On Demand โดยตรง ทีมงานกำลังเตรียมเนื้อหาช่วยทบทวนชุดใหม่ โดยจะเลือกใช้แหล่งข้อมูลที่มีสิทธิ์ใช้งานอย่างถูกต้อง พร้อมเมื่อไรจะรีบแจ้งนะคะ</p>

      <h2>2. ความตั้งใจของ Termtrail</h2>
      <p>Termtrail เริ่มต้นจากความเชื่อว่านักศึกษาทุกคน ไม่ว่าจะมีต้นทุนชีวิตแบบไหน หรือต้องทำงานควบคู่ไปกับการเรียน ควรมีโอกาสเข้าถึงเครื่องมือช่วยเรียนที่ดีอย่างเท่าเทียมกัน โดยเฉพาะนักศึกษาที่อาจไม่สามารถเข้าถึงบริการ AI ระดับสูงแบบเสียค่าใช้จ่ายได้ เราจึงเปิดให้ใช้งานฟรีในขณะนี้ และความตั้งใจนี้ยังเหมือนเดิมค่ะ</p>

      <h2>3. ความหวังต่ออนาคตการศึกษาไทย</h2>
      <p>มหาวิทยาลัยรามคำแหงเปิดโอกาสทางการศึกษาให้คนจำนวนมาก รวมถึงคนที่ต้องทำงานไปด้วยเรียนไปด้วย น้องเทอมหวังว่าเราจะได้เป็นแรงเล็กๆ ที่ช่วยสนับสนุนนักศึกษาเหล่านี้ และหวังให้นักศึกษาไทยทุกคนได้ใช้เทคโนโลยีเพื่อการเรียนรู้อย่างทั่วถึง เหมาะสม และเคารพสิทธิ์ของเจ้าของผลงานค่ะ</p>

      <h2>4. ก้าวต่อไป</h2>
      <p>Termtrail จะพัฒนาต่อไปโดยเคารพกติกาของมหาวิทยาลัย หากมีโอกาส ทีมงานยินดีร่วมมือกับมหาวิทยาลัยโดยไม่คิดค่าใช้จ่าย เพื่อพัฒนาเครื่องมือการเรียนรู้ที่เป็นประโยชน์กับนักศึกษาค่ะ</p>

      <p>ขออภัยที่การปรับครั้งนี้กระทบการเตรียมสอบของหลายคน และขอบคุณที่เดินทางร่วมกันเสมอมานะคะ น้องเทอมจะยังช่วยวางแผนและเป็นกำลังใจให้ทุกคนจนถึงวันรับปริญญาค่ะ</p>

      <p>ด้วยความเคารพและห่วงใย<br/><strong>น้องเทอมและทีมงาน Termtrail 🌱</strong></p>
      <p class="muted">Termtrail พัฒนาโดยทีมงานอิสระ ไม่ใช่แอปของมหาวิทยาลัย</p>

      <a class="cta" href="/">กลับเข้าสู่ Termtrail →</a>
    </article>
  </main>
</body>
</html>`;

app.get(["/notice", "/notice/"], (_req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.type("html").send(NOTICE_HTML);
});

// Branded short links for sharing the mobile apps without exposing raw store IDs.
const APP_STORE_URL = "https://apps.apple.com/th/app/termtrail/id6835044878";
app.get(["/android", "/play"], (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.redirect(302, PLAY_STORE_URL);
});
app.get("/ios", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.redirect(302, APP_STORE_URL);
});
app.get(["/download", "/app"], (req, res) => {
  const ua = req.get("user-agent") ?? "";
  res.set("Vary", "User-Agent");
  res.set("Cache-Control", "no-store");
  if (/android/i.test(ua)) return res.redirect(302, PLAY_STORE_URL);
  if (/iphone|ipad|ipod/i.test(ua)) return res.redirect(302, APP_STORE_URL);
  res.redirect(302, `${env.basePath}/`);
});

// --- production: serve the built client + SPA fallback ---
if (isProd) {
  // "Share → StudyOS" is normally taken by the service worker (client/public/share-sw.js).
  // If it is not running yet, open the app instead of answering 404; the shared
  // content is not read or stored here.
  app.post("/share", (_req, res) => res.redirect(303, `${env.basePath}/`));
  app.get(["/sw.js", "/registerSW.js", "/app-version.json"], (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  // Vite content-hashes everything under /assets: cache immutably at browser & Cloudflare edge.
  app.use("/assets", express.static(join(env.clientDist, "assets"), { maxAge: "365d", immutable: true }));
  app.use(express.static(env.clientDist));
  // Missing build assets and association files must never receive the app's HTML shell.
  app.use(clientFallback(join(env.clientDist, "index.html")));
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
// RU's public list is indexed once per day; requests from students read only the
// last complete snapshot. Failures leave those links and all saved notes intact.
if (isProd) startOnDemandScheduler(db);
// How long things are kept (retention.ts): unused accounts, AI cost records, revoked calendar
// addresses, backups, logs and upload files no row uses (uploadFiles.ts), checked every hour.
// Also the privacy-notice email and deletion (noticeFollowUp.ts).
if (isProd) scheduleRetention(db, { dbPath: env.dbPath, uploadDir: env.uploadDir, logDir: env.logDir, mailer, mailProblem, appUrl: env.appUrl, google: googleSignInSettings(), noticeFollowUpOff: env.noticeFollowUpOff });
