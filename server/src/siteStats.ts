import { Router, type ErrorRequestHandler, type Request, type RequestHandler, type Response } from 'express';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHmac, randomBytes } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import type { DB } from './db.js';
import { POLICY_VERSION } from '../../client/src/legal/policy.js';
import { fetchCloudflareEdgeStats } from './cloudflareStats.js';
import type { SystemHealthMonitor } from './systemHealth.js';

const UNKNOWN = 'Unattributed';
const COURSE_CODE_RE = /^[A-Z]{2,4}\d{4}$/;
const MACHINE_CODE_RE = /^[A-Z0-9_:-]{2,48}$/i;
const VALID_SURFACES = new Set(['term_courses', 'passed_courses', 'study_notes'] as const);
const VALID_CRASH_KINDS = new Set(['react_boundary', 'window_error', 'unhandled_rejection'] as const);
const VALID_PLATFORMS = new Set(['web', 'ios', 'android'] as const);
export type SearchMissSurface = 'term_courses' | 'passed_courses' | 'study_notes';
export type CrashKind = 'react_boundary' | 'window_error' | 'unhandled_rejection';
export type CrashPlatform = 'web' | 'ios' | 'android';
export type GapKind =
  | 'missing_lecture_recordings'
  | 'missing_lecture_summary'
  | 'missing_ondemand_video'
  | 'missing_study_notes'
  | 'missing_retake_offering'
  | 'missing_exam_schedule'
  | 'missing_term_offerings'
  | 'missing_curriculum'
  | 'missing_lecture_quizzes'
  | 'missing_course_mock'
  | 'missing_course_lookup';

type Dimensions = { major: string; course: string; feature: string };
export const statsContext = new AsyncLocalStorage<Dimensions>();
export const statsEnabled = () => process.env.STATS_COLLECTION === 'on'
  && !!process.env.STATS_PRIVACY_VERSION && process.env.STATS_PRIVACY_VERSION === POLICY_VERSION
  && POLICY_VERSION > '2026-12-07';

export function recordAiDimensions(db: DB, usageId: number) {
  const context = statsContext.getStore();
  if (!statsEnabled() || !context) return;
  try { db.prepare('INSERT INTO ai_stat_dimensions VALUES (?,?,?,?)').run(usageId, context.major, context.course, context.feature); }
  catch { /* Metrics must never fail a student's AI request. */ }
}

export function featureOf(path: string) {
  const part = path.replace(/^\/api\//, '').split('/')[0];
  if (['notes', 'lecture-notes', 'lecture-annotations', 'sketches'].includes(part)) return 'Notes';
  if (['lectures', 'ondemand', 'on-demand', 'official-study-notes', 'study-notes'].includes(part)) return 'Lectures';
  if (['quiz', 'lecture-quizzes', 'flashcards'].includes(part)) return 'Quizzes';
  if (['mock', 'course-mocks'].includes(part)) return 'Mock exams';
  if (['trail', 'curriculum'].includes(part)) return 'Degree planner';
  if (['term-courses', 'schedule', 'exams', 'etesting', 'my-exams', 'retake-offerings', 'retake-exams', 'credit-transfers', 'passed-courses'].includes(part)) return 'Courses & exams';
  if (['study-plan', 'study-sessions', 'analytics', 'today', 'reminders'].includes(part)) return 'Study planning';
  if (['auth', 'profile', 'onboarding', 'privacy', 'ai', 'account'].includes(part)) return 'Account & settings';
  return path.startsWith('/api/') ? 'Other API' : 'Website';
}

/** Parameterized route template with no raw IDs, course codes, query strings, or user input. */
export function normalizeRoute(req: Pick<Request, 'baseUrl' | 'path' | 'route'>): string {
  const matched = req.route?.path;
  if (typeof matched === 'string') {
    const base = req.baseUrl || '';
    const combined = (base && (matched === base || matched.startsWith(base + '/')))
      ? matched
      : `${base}${matched === '/' ? '' : matched}` || '/';
    return combined.slice(0, 120);
  }
  const clean = (req.path || '/').split('?')[0].replace(/\/+$/, '') || '/';
  const normalized = clean
    .split('/')
    .map((seg) => {
      if (!seg) return '';
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seg)) return ':id';
      if (/^[A-Z]{2,4}\d{4}$/i.test(seg)) return ':code';
      if (/^\d+$/.test(seg)) return ':id';
      if (seg.length >= 16 && /^[A-Za-z0-9._-]+$/.test(seg)) return ':token';
      return seg;
    })
    .join('/') || '/';
  return normalized.slice(0, 120);
}

/** Extract only a short machine error code (never free-text error messages or payloads). */
export function sanitizeErrorCode(body: unknown, statusCode: number): string {
  if (body && typeof body === 'object') {
    const obj = body as Record<string, unknown>;
    const raw = obj.code ?? obj.error_code;
    if (typeof raw === 'string' && MACHINE_CODE_RE.test(raw.trim())) {
      return raw.trim().toUpperCase();
    }
  }
  return `HTTP_${statusCode}`;
}

/**
 * Sanitize a zero-result course-catalogue search query before aggregate storage.
 * Rejects emails, URLs, and 9+ digit sequences (phone/student IDs). Normalizes RU course codes.
 */
export function sanitizeCourseSearchQuery(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /@|:\/\/|www\./i.test(trimmed) || /\d{9,}/.test(trimmed.replace(/[\s-]/g, ''))) return null;
  const cleaned = trimmed
    .replace(/[^\p{L}\p{N}\s./()-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 2) return null;
  if (/^\d+$/.test(cleaned) && cleaned.length < 3) return null;
  const codeMatch = /^([A-Za-z]{2,4})[\s-]?(\d{3,4})$/.exec(cleaned);
  if (codeMatch) return `${codeMatch[1].toUpperCase()}${codeMatch[2]}`;
  return cleaned.slice(0, 48);
}

export function sanitizeCrashPayload(body: unknown): {
  kind: CrashKind; screen: string; errorName: string; location: string; platform: CrashPlatform;
} | null {
  if (!body || typeof body !== 'object') return null;
  const obj = body as Record<string, unknown>;
  const kind = obj.kind;
  const platform = obj.platform;
  if (typeof kind !== 'string' || !VALID_CRASH_KINDS.has(kind as CrashKind)) return null;
  if (typeof platform !== 'string' || !VALID_PLATFORMS.has(platform as CrashPlatform)) return null;
  const rawScreen = typeof obj.screen === 'string' ? obj.screen : '/';
  const screen = normalizeRoute({ baseUrl: '', path: rawScreen.startsWith('/') ? rawScreen : '/' + rawScreen, route: undefined }).slice(0, 80);
  const rawName = typeof obj.errorName === 'string' ? obj.errorName.trim() : 'Error';
  const cleanName = rawName.replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 48) || 'Error';
  const rawLoc = typeof obj.location === 'string' ? obj.location.trim() : '';
  const cleanLoc = (/@|:\/\/|www\./i.test(rawLoc)
    ? rawLoc.replace(/https?:\/\/[^/\s)]+/gi, '').replace(/[^\s@]+@[^\s@]+/g, '')
    : rawLoc)
    .replace(/\?[^\s)]*/g, '')
    .replace(/[^A-Za-z0-9_./:<>\-\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120) || 'unknown';
  return { kind: kind as CrashKind, screen, errorName: cleanName, location: cleanLoc, platform: platform as CrashPlatform };
}

function sanitizeStackTop(err: unknown): string | undefined {
  if (!(err instanceof Error) || !err.stack) return undefined;
  return err.stack
    .split('\n')
    .slice(1, 4)
    .map((line) => line.trim().replace(/(?:file:\/\/\/|\/)[^\s)]*\/((?:server|node_modules)\/[^\s)]+)/g, '$1'))
    .filter(Boolean)
    .join(' | ')
    .slice(0, 320) || undefined;
}

export function pruneSiteStats(db: DB, now = Date.now()) {
  const before = new Date(now - 90 * 86400000).toISOString();
  db.prepare('DELETE FROM site_stat_buckets WHERE hour<?').run(before);
  for (const table of ['site_stat_errors', 'site_stat_gaps', 'site_stat_search_misses', 'site_stat_crashes'] as const) {
    try { db.prepare(`DELETE FROM ${table} WHERE hour<?`).run(before); }
    catch { /* Older test databases before migrations 094/095 may not have diagnostic tables. */ }
  }
}

function recordErrorBucket(
  db: DB, hour: string, method: string, route: string, statusCode: number, errorCode: string,
  dims: Dimensions, nowIso: string, visitor: Buffer | null,
) {
  const prior = db.prepare(
    'SELECT visitor_sketch FROM site_stat_errors WHERE hour=? AND method=? AND route=? AND status_code=? AND error_code=? AND major=? AND course=? AND feature=?',
  ).get(hour, method, route, statusCode, errorCode, dims.major, dims.course, dims.feature) as { visitor_sketch: string } | undefined;
  const sketch = decodeSketch(prior?.visitor_sketch);
  if (visitor) addVisitor(sketch, visitor);
  db.prepare(
    `INSERT INTO site_stat_errors VALUES (?,?,?,?,?,?,?,?,1,?,?)
     ON CONFLICT(hour,method,route,status_code,error_code,major,course,feature) DO UPDATE SET
       occurrences=occurrences+1,
       last_seen_at=MAX(last_seen_at,excluded.last_seen_at),
       visitor_sketch=excluded.visitor_sketch`,
  ).run(hour, method, route, statusCode, errorCode, dims.major, dims.course, dims.feature, nowIso, Buffer.from(sketch).toString('base64'));
}

function recordGapBucket(
  db: DB, hour: string, gapKind: GapKind, route: string,
  dims: Dimensions, nowIso: string, visitor: Buffer | null,
) {
  const prior = db.prepare(
    'SELECT visitor_sketch FROM site_stat_gaps WHERE hour=? AND gap_kind=? AND route=? AND major=? AND course=? AND feature=?',
  ).get(hour, gapKind, route, dims.major, dims.course, dims.feature) as { visitor_sketch: string } | undefined;
  const sketch = decodeSketch(prior?.visitor_sketch);
  if (visitor) addVisitor(sketch, visitor);
  db.prepare(
    `INSERT INTO site_stat_gaps VALUES (?,?,?,?,?,?,1,?,?)
     ON CONFLICT(hour,gap_kind,route,major,course,feature) DO UPDATE SET
       occurrences=occurrences+1,
       last_seen_at=MAX(last_seen_at,excluded.last_seen_at),
       visitor_sketch=excluded.visitor_sketch`,
  ).run(hour, gapKind, route, dims.major, dims.course, dims.feature, nowIso, Buffer.from(sketch).toString('base64'));
}

function recordSearchMissBucket(
  db: DB, hour: string, surface: SearchMissSurface, queryNorm: string,
  major: string, nowIso: string, visitor: Buffer | null,
) {
  const prior = db.prepare(
    'SELECT visitor_sketch FROM site_stat_search_misses WHERE hour=? AND surface=? AND query_norm=? AND major=?',
  ).get(hour, surface, queryNorm, major) as { visitor_sketch: string } | undefined;
  const sketch = decodeSketch(prior?.visitor_sketch);
  if (visitor) addVisitor(sketch, visitor);
  db.prepare(
    `INSERT INTO site_stat_search_misses VALUES (?,?,?,?,1,?,?)
     ON CONFLICT(hour,surface,query_norm,major) DO UPDATE SET
       occurrences=occurrences+1,
       last_seen_at=MAX(last_seen_at,excluded.last_seen_at),
       visitor_sketch=excluded.visitor_sketch`,
  ).run(hour, surface, queryNorm, major, nowIso, Buffer.from(sketch).toString('base64'));
}

function recordCrashBucket(
  db: DB, hour: string, kind: CrashKind, screen: string, errorName: string, location: string,
  platform: CrashPlatform, major: string, nowIso: string, visitor: Buffer | null,
) {
  const prior = db.prepare(
    'SELECT visitor_sketch FROM site_stat_crashes WHERE hour=? AND kind=? AND screen=? AND error_name=? AND location=? AND platform=? AND major=?',
  ).get(hour, kind, screen, errorName, location, platform, major) as { visitor_sketch: string } | undefined;
  const sketch = decodeSketch(prior?.visitor_sketch);
  if (visitor) addVisitor(sketch, visitor);
  db.prepare(
    `INSERT INTO site_stat_crashes VALUES (?,?,?,?,?,?,?,1,?,?)
     ON CONFLICT(hour,kind,screen,error_name,location,platform,major) DO UPDATE SET
       occurrences=occurrences+1,
       last_seen_at=MAX(last_seen_at,excluded.last_seen_at),
       visitor_sketch=excluded.visitor_sketch`,
  ).run(hour, kind, screen, errorName, location, platform, major, nowIso, Buffer.from(sketch).toString('base64'));
}

function registeredTermCourses(db: DB, userId: string): string[] {
  const termRow = db.prepare("SELECT value FROM settings WHERE key='current_term_id'").get() as { value: string } | undefined;
  if (!termRow?.value) return [];
  return (db.prepare('SELECT course_code FROM term_courses WHERE user_id=? AND term_id=?').all(userId, termRow.value) as { course_code: string }[])
    .map((r) => r.course_code);
}

function extractCourseCandidate(req: Request): string | null {
  const raw = req.body?.course_code ?? req.body?.courseCode ?? req.query.course_code ?? req.query.course ?? req.query.code ?? req.path.match(/\b([A-Z]{2,4}\d{4})\b/i)?.[1];
  if (typeof raw !== 'string') return null;
  const up = raw.trim().toUpperCase();
  return COURSE_CODE_RE.test(up) ? up : null;
}

/** Detect empty or missing course/content/curriculum responses to prioritize fixes and content coverage. */
export function detectResponseGaps(
  db: DB,
  userId: string | undefined,
  req: Request,
  route: string,
  statusCode: number,
  body: unknown,
): Array<{ gapKind: GapKind; course: string }> {
  const gaps = new Map<string, { gapKind: GapKind; course: string }>();
  const add = (gapKind: GapKind, course = UNKNOWN) => {
    const cleanCourse = COURSE_CODE_RE.test(course) ? course : UNKNOWN;
    gaps.set(`${gapKind}:${cleanCourse}`, { gapKind, course: cleanCourse });
  };
  const obj = body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  const method = req.method.toUpperCase();

  if (method === 'GET' && statusCode === 200 && obj) {
    if (route === '/api/lectures') {
      if (Array.isArray(obj.unrecorded)) {
        for (const item of obj.unrecorded) {
          const code = typeof (item as { code?: unknown })?.code === 'string' ? (item as { code: string }).code : '';
          if (COURSE_CODE_RE.test(code)) add('missing_lecture_recordings', code);
        }
      }
      if (Array.isArray(obj.courses)) {
        for (const item of obj.courses) {
          const c = item as { code?: unknown; mine?: unknown; lectures?: Array<{ has_summary?: unknown }> };
          if (c?.mine && typeof c.code === 'string' && COURSE_CODE_RE.test(c.code) && Array.isArray(c.lectures) && c.lectures.length > 0 && c.lectures.every((l) => !l?.has_summary)) {
            add('missing_lecture_summary', c.code);
          }
        }
      }
    } else if (route === '/api/ondemand' && Array.isArray(obj.courses)) {
      for (const item of obj.courses) {
        const c = item as { code?: unknown; status?: unknown; links?: unknown[] };
        if (typeof c?.code === 'string' && COURSE_CODE_RE.test(c.code) && (c.status === 'not_found' || c.status === 'unverified' || (Array.isArray(c.links) && c.links.length === 0))) {
          add('missing_ondemand_video', c.code);
        }
      }
    } else if (route === '/api/retake-offerings') {
      const code = extractCourseCandidate(req);
      if (code && obj.offering === null) add('missing_retake_offering', code);
    } else if (route === '/api/exams') {
      if (obj.chosen === true && Array.isArray(obj.exams) && obj.exams.length === 0 && (!Array.isArray(obj.facultyArranged) || obj.facultyArranged.length === 0)) {
        add('missing_exam_schedule', UNKNOWN);
      }
    } else if (route === '/api/term-courses') {
      if (Array.isArray(obj.courses) && obj.courses.length === 0) add('missing_term_offerings', UNKNOWN);
    } else if (route === '/api/trail') {
      if (obj.available === false && obj.reason !== 'CHOOSE_TRACK') add('missing_curriculum', UNKNOWN);
    } else if (route === '/api/lecture-quizzes/catalog' && userId && Array.isArray(obj.courses)) {
      const have = new Set(obj.courses.map((c) => (c as { code?: string })?.code).filter(Boolean));
      for (const code of registeredTermCourses(db, userId)) {
        if (!have.has(code)) add('missing_lecture_quizzes', code);
      }
    } else if (route === '/api/course-mocks/catalog' && userId && Array.isArray(obj.courses)) {
      const have = new Set(obj.courses.map((c) => (c as { code?: string })?.code).filter(Boolean));
      for (const code of registeredTermCourses(db, userId)) {
        if (!have.has(code)) add('missing_course_mock', code);
      }
    }
  } else if (statusCode === 404) {
    const code = extractCourseCandidate(req);
    if (route === '/api/study-notes/:code' && code) add('missing_study_notes', code);
    else if (route === '/api/lecture-quizzes/start' && code) add('missing_lecture_quizzes', code);
    else if (route === '/api/course-mocks/start' && code) add('missing_course_mock', code);
    else if (method === 'GET' && code) add('missing_course_lookup', code);
  }

  return [...gaps.values()];
}

/** Final Express error handler for /api: records sanitized stack info and returns structured JSON. */
export const apiErrorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const reqId = (typeof res.locals.__reqId === 'string' && res.locals.__reqId) || randomBytes(4).toString('hex');
  res.locals.__reqId = reqId;
  if (err instanceof Error && /Unexpected end of form|Unexpected end of multipart|Missing end boundary|Malformed part header/i.test(err.message)) {
    return res.status(400).json({ error: 'การอัปโหลดถูกขัดจังหวะก่อนเสร็จ กรุณาลองใหม่อีกครั้ง', code: 'UPLOAD_INCOMPLETE', requestId: reqId });
  }
  const status = typeof (err as { status?: unknown })?.status === 'number' && (err as { status: number }).status >= 400 && (err as { status: number }).status < 600
    ? (err as { status: number }).status
    : 500;
  const code = sanitizeErrorCode(err, status === 500 ? 500 : status);
  res.locals.__apiError = {
    errName: err instanceof Error ? err.name.slice(0, 64) : 'Error',
    stackTop: sanitizeStackTop(err),
    code: status === 500 && code === 'HTTP_500' ? 'INTERNAL_ERROR' : code,
  };
  res.setHeader('X-Request-Id', reqId);
  return res.status(status).json({
    error: status >= 500 ? 'Internal server error' : 'Request failed',
    code: res.locals.__apiError.code,
    requestId: reqId,
  });
};

export function statsMiddleware(db: DB, secret: string, enabled = statsEnabled): RequestHandler {
  let lastPrune = 0;
  return (req, res, next) => {
    const isStatsInternal = req.path.startsWith('/stats') || req.path.startsWith('/api/owner-stats') || req.path.startsWith('/api/site-signals');
    const isIgnored = isStatsInternal
      || ['/api/health', '/api/auth/config', '/api/up'].includes(req.path)
      || (!req.path.startsWith('/api/') && req.path !== '/')
      || req.path.startsWith('/api/uploads');
    if (isIgnored) return next();

    const collect = enabled();
    const started = Date.now();
    const reqId = randomBytes(4).toString('hex');
    res.locals.__reqId = reqId;

    // Intercept res.json lightly so we can extract machine error codes (for 5xx logs + error hotspots)
    // and empty-course/content signals (only when stats collection is active).
    let responseBody: unknown;
    const origJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (collect || res.statusCode >= 500) responseBody = body;
      return origJson(body);
    }) as Response['json'];

    let major = UNKNOWN, course = UNKNOWN;
    const feature = featureOf(req.path);
    if (collect) {
      try {
        if (req.user) major = (db.prepare('SELECT program_id FROM user_profiles WHERE user_id=?').get(req.user.id) as { program_id: string } | undefined)?.program_id || UNKNOWN;
        const candidate = extractCourseCandidate(req);
        if (candidate && db.prepare('SELECT 1 FROM courses WHERE code=?').get(candidate)) course = candidate;
        if (course === UNKNOWN && req.user) {
          const noteId = req.path.match(/^\/api\/notes\/([^/]+)/)?.[1] ?? req.body?.note_id ?? req.body?.noteId;
          if (typeof noteId === 'string' || typeof noteId === 'number') {
            course = (db.prepare('SELECT course_code FROM notes WHERE id=? AND user_id=?').get(noteId, req.user.id) as { course_code: string } | undefined)?.course_code || UNKNOWN;
          }
          const lectureId = req.path.match(/^\/api\/lectures\/(\d+)/)?.[1];
          if (course === UNKNOWN && lectureId) {
            course = (db.prepare('SELECT course_code FROM course_lectures WHERE id=?').get(lectureId) as { course_code: string } | undefined)?.course_code || UNKNOWN;
          }
        }
      } catch { /* Unknown dimensions are explicit; never copy request content into metrics. */ }
    }

    // Only an aggregate cardinality sketch is stored: no account IDs, hashes or cookies.
    const visitor = collect && req.user?.id ? createHmac('sha256', secret).update('site-stats:' + req.user.id).digest() : null;
    const hour = new Date(started).toISOString().slice(0, 13) + ':00:00.000Z';

    res.once('finish', () => {
      const durationMs = Date.now() - started;
      const route = normalizeRoute(req);
      const errorCode = res.statusCode >= 400
        ? (res.locals.__apiError?.code || sanitizeErrorCode(responseBody, res.statusCode))
        : '';

      // Sanitized structured server error log (goes to termtrail.err.log, purged after 90 days by logRetention.ts).
      // Zero PII: no user ID, email, IP, cookie, query string or request body.
      if (res.statusCode >= 500) {
        try {
          const logEntry: Record<string, unknown> = {
            ts: new Date().toISOString(),
            reqId,
            method: req.method,
            route,
            status: res.statusCode,
            code: errorCode,
            feature,
            ms: durationMs,
          };
          if (collect) {
            if (major !== UNKNOWN) logEntry.major = major;
            if (course !== UNKNOWN) logEntry.course = course;
          }
          if (res.locals.__apiError?.errName) logEntry.errName = res.locals.__apiError.errName;
          if (res.locals.__apiError?.stackTop) logEntry.stackTop = res.locals.__apiError.stackTop;
          console.error('[StudyOS][API_ERROR] ' + JSON.stringify(logEntry));
        } catch { /* Logging must never throw. */ }
      }

      if (!collect) return;

      const nowIso = new Date().toISOString();
      try {
        db.transaction(() => {
          const prior = db.prepare('SELECT visitor_sketch FROM site_stat_buckets WHERE hour=? AND major=? AND course=? AND feature=?').get(hour, major, course, feature) as { visitor_sketch: string } | undefined;
          const sketch = decodeSketch(prior?.visitor_sketch);
          if (visitor) addVisitor(sketch, visitor);
          db.prepare(`INSERT INTO site_stat_buckets VALUES (?,?,?,?,1,?,?,?,?) ON CONFLICT(hour,major,course,feature) DO UPDATE SET
            requests=requests+1,errors=errors+excluded.errors,client_errors=client_errors+excluded.client_errors,duration_ms=duration_ms+excluded.duration_ms,visitor_sketch=excluded.visitor_sketch`)
            .run(hour, major, course, feature, res.statusCode >= 500 ? 1 : 0, res.statusCode >= 400 && res.statusCode < 500 ? 1 : 0, durationMs, Buffer.from(sketch).toString('base64'));

          if (res.statusCode >= 400) {
            try {
              recordErrorBucket(db, hour, req.method.toUpperCase(), route, res.statusCode, errorCode, { major, course, feature }, nowIso, visitor);
            } catch { /* Never fail a request if diagnostics table is unavailable. */ }
          }

          try {
            const gaps = detectResponseGaps(db, req.user?.id, req, route, res.statusCode, responseBody);
            for (const g of gaps) {
              recordGapBucket(db, hour, g.gapKind, route, { major, course: g.course, feature }, nowIso, visitor);
            }
          } catch { /* Never fail a request on gap detection. */ }

          if (Date.now() - lastPrune > 3600000) {
            pruneSiteStats(db);
            lastPrune = Date.now();
          }
          db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES('stats_collection_started',?)").run(nowIso);
        })();
      } catch { /* Observability is best effort, never a request failure. */ }
    });

    if (collect) {
      statsContext.run({ major, course, feature }, next);
    } else {
      next();
    }
  };
}

/** Receives debounced zero-result course-catalogue search signals from client pickers (gated by statsEnabled). */
export function createSiteSignalsRouter(db: DB, secret: string, enabled = statsEnabled) {
  const router = Router();
  router.post('/site-signals/course-search-miss', (req, res) => {
    if (!enabled()) return res.status(204).end();
    if (!req.user) return res.status(401).json({ error: 'Sign in required' });
    const surface = req.body?.surface;
    if (typeof surface !== 'string' || !VALID_SURFACES.has(surface as SearchMissSurface)) {
      return res.status(400).json({ error: 'Invalid surface', code: 'BAD_SURFACE' });
    }
    const queryNorm = sanitizeCourseSearchQuery(req.body?.query);
    if (!queryNorm) return res.status(204).end();
    try {
      const major = (db.prepare('SELECT program_id FROM user_profiles WHERE user_id=?').get(req.user.id) as { program_id: string } | undefined)?.program_id || UNKNOWN;
      const nowIso = new Date().toISOString();
      const hour = nowIso.slice(0, 13) + ':00:00.000Z';
      const visitor = createHmac('sha256', secret).update('site-stats:' + req.user.id).digest();
      db.transaction(() => {
        recordSearchMissBucket(db, hour, surface as SearchMissSurface, queryNorm, major, nowIso, visitor);
        db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES('stats_collection_started',?)").run(nowIso);
      })();
    } catch { /* Best effort; never fail student UX. */ }
    return res.status(204).end();
  });
  router.post('/site-signals/client-crash', (req, res) => {
    if (!enabled()) return res.status(204).end();
    if (!req.user) return res.status(401).json({ error: 'Sign in required' });
    const parsed = sanitizeCrashPayload(req.body);
    if (!parsed) return res.status(400).json({ error: 'Invalid crash payload', code: 'BAD_CRASH_PAYLOAD' });
    try {
      const major = (db.prepare('SELECT program_id FROM user_profiles WHERE user_id=?').get(req.user.id) as { program_id: string } | undefined)?.program_id || UNKNOWN;
      const nowIso = new Date().toISOString();
      const hour = nowIso.slice(0, 13) + ':00:00.000Z';
      const visitor = createHmac('sha256', secret).update('site-stats:' + req.user.id).digest();
      db.transaction(() => {
        recordCrashBucket(db, hour, parsed.kind, parsed.screen, parsed.errorName, parsed.location, parsed.platform, major, nowIso, visitor);
        db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES('stats_collection_started',?)").run(nowIso);
      })();
      console.error('[StudyOS][CLIENT_CRASH] ' + JSON.stringify({
        ts: nowIso,
        kind: parsed.kind,
        platform: parsed.platform,
        screen: parsed.screen,
        errorName: parsed.errorName,
        location: parsed.location,
        ...(major !== UNKNOWN ? { major } : {}),
      }));
    } catch { /* Best effort; never fail student UX. */ }
    return res.status(204).end();
  });
  return router;
}

export function decodeSketch(encoded?: string) { const bytes = encoded ? Buffer.from(encoded, 'base64') : null; return bytes?.length === 1024 ? new Uint8Array(bytes) : new Uint8Array(1024); }
export function addVisitor(sketch: Uint8Array, digest: Buffer) {
  const index = digest.readUInt16BE(0) >>> 6; let rank = 1;
  for (let bit = 10; bit < digest.length * 8; bit++) { if (digest[Math.floor(bit / 8)] & (1 << (7 - bit % 8))) break; rank++; }
  sketch[index] = Math.max(sketch[index], rank);
}
export function mergeSketch(target: Uint8Array, source: Uint8Array) { for (let i = 0; i < 1024; i++) target[i] = Math.max(target[i], source[i]); }
export function estimateVisitors(sketch: Uint8Array) {
  const m = 1024; let zeros = 0, sum = 0; for (const rank of sketch) { if (!rank) zeros++; sum += 2 ** (-rank); }
  const raw = (.7213 / (1 + 1.079 / m)) * m * m / sum;
  return Math.round(raw <= 2.5 * m && zeros ? m * Math.log(m / zeros) : raw);
}
export type Cadence = 'hourly' | 'daily' | 'weekly' | 'monthly';
export function periodOf(utc: string, cadence: Cadence) {
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(utc) ? utc.replace(' ', 'T') + 'Z' : utc;
  const date = new Date(new Date(normalized).getTime() + 7 * 3600000);
  if (cadence === 'weekly') date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  if (cadence === 'monthly') return date.toISOString().slice(0, 7) + '-01';
  return date.toISOString().slice(0, cadence === 'hourly' ? 13 : 10) + (cadence === 'hourly' ? ':00' : '');
}
// Current published USD rates: a range because old records omit cache/peak billing information.
export function costRange(model: string, input: number, output: number): [number, number] | null {
  const rates = ['deepseek-flash', 'deepseek-v4-flash', 'deepseek-v4-flash-vision-exp'].includes(model)
    ? [.003, .30, .60, 1.20] : model === 'deepseek-v4-pro' ? [.022, 1.32, 1.98, 3.96] : null;
  return rates ? [(input * rates[0] + output * rates[2]) / 1e6, (input * rates[1] + output * rates[3]) / 1e6] : null;
}
type Metric = { visitors: number | null; requests: number; errors: number; clientErrors: number; latencyMs: number | null; aiCalls: number; inputTokens: number; outputTokens: number; costLow: number; costHigh: number; unpricedCalls: number; errorRate: number | null };
function blank(): Metric { return { visitors: null, requests: 0, errors: 0, clientErrors: 0, latencyMs: null, aiCalls: 0, inputTokens: 0, outputTokens: 0, costLow: 0, costHigh: 0, unpricedCalls: 0, errorRate: null }; }

export type ErrorHotspot = {
  method: string; route: string; statusCode: number; errorCode: string;
  feature: string; major: string; course: string;
  occurrences: number; visitors: number; lastSeenAt: string;
};
export type MissingDataGap = {
  gapKind: GapKind; route: string; feature: string; major: string; course: string;
  occurrences: number; visitors: number; lastSeenAt: string;
};
export type SearchMiss = {
  surface: SearchMissSurface; query: string; major: string;
  occurrences: number; visitors: number; lastSeenAt: string;
};
export type ClientCrash = {
  kind: CrashKind; screen: string; errorName: string; location: string; platform: CrashPlatform; major: string;
  occurrences: number; visitors: number; lastSeenAt: string;
};

type SignInBucketKey = 'iosAppGoogle' | 'iosAppApple' | 'iosWeb' | 'androidApp' | 'androidWeb' | 'desktopWeb';
export type PlatformCounts = {
  total: number;
  iosApp: number;
  iosAppGoogle: number;
  iosAppApple: number;
  iosWeb: number;
  androidApp: number;
  androidWeb: number;
  desktopWeb: number;
};
export type DailyPlatformCounts = PlatformCounts & { date: string };
export type SignInPlatformsReport = {
  inRange: PlatformCounts;
  allTime: PlatformCounts;
  daily: DailyPlatformCounts[];
  linkedAccounts: { total: number; google: number; apple: number; both: number };
};

const SIGNIN_LOG_LINE_RE = /\[StudyOS\] sign-in (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z) (.+)$/;
const signInLogCache = new Map<string, { mtimeMs: number; size: number; events: { tsMs: number; bkkDate: string; bucket: SignInBucketKey }[] }>();

function emptyPlatformCounts(): PlatformCounts {
  return { total: 0, iosApp: 0, iosAppGoogle: 0, iosAppApple: 0, iosWeb: 0, androidApp: 0, androidWeb: 0, desktopWeb: 0 };
}

function addPlatformEvent(target: PlatformCounts, bucket: SignInBucketKey): void {
  target[bucket] += 1;
  if (bucket === 'iosAppGoogle' || bucket === 'iosAppApple') target.iosApp += 1;
  target.total += 1;
}

function classifySignInStep(step: string): SignInBucketKey | null {
  if (step === 'iOS app web view: app: code redeemed') return 'iosAppGoogle';
  if (step === 'iOS app web view: apple native: signed in' || step === 'iOS app web view: apple: code redeemed') return 'iosAppApple';
  if (step === 'iOS browser: web: back from Google, signed in' || step === 'iOS browser: apple: code redeemed') return 'iosWeb';
  if (step === 'Android: app: code redeemed' || step === 'Android: apple: code redeemed') return 'androidApp';
  if (step === 'Android: web: back from Google, signed in') return 'androidWeb';
  if (step === 'desktop: web: back from Google, signed in' || step === 'desktop: apple: code redeemed') return 'desktopWeb';
  return null;
}

/**
 * Aggregate completed sign-ins by platform from existing non-PII server sign-in logs (`LOG_DIR/termtrail.out*.log`).
 * Strictly aggregate counts only (no user IDs, emails, or IPs); cached per file `(mtimeMs, size)`.
 */
export function readSignInPlatformsFromLogs(logDir: string, fromMs: number, toMs: number): Omit<SignInPlatformsReport, 'linkedAccounts'> {
  const inRange = emptyPlatformCounts();
  const allTime = emptyPlatformCounts();
  const byDay = new Map<string, DailyPlatformCounts>();
  const dir = logDir.trim() ? resolve(logDir.trim()) : '';
  if (!dir) return { inRange, allTime, daily: [] };

  let files: string[];
  try {
    files = readdirSync(dir).filter((f) => /^termtrail\.out(?:\.\d{4}-\d{2}-\d{2})?\.log$/.test(f)).sort();
  } catch {
    return { inRange, allTime, daily: [] };
  }

  for (const name of files) {
    const full = join(dir, name);
    let st;
    try { st = statSync(full); } catch { continue; }
    let cached = signInLogCache.get(full);
    if (!cached || cached.mtimeMs !== st.mtimeMs || cached.size !== st.size) {
      const events: { tsMs: number; bkkDate: string; bucket: SignInBucketKey }[] = [];
      try {
        const text = readFileSync(full, 'utf8');
        for (const line of text.split('\n')) {
          if (!line.includes('[StudyOS] sign-in ')) continue;
          const m = SIGNIN_LOG_LINE_RE.exec(line.trim());
          if (!m) continue;
          const bucket = classifySignInStep(m[2].trim());
          if (!bucket) continue;
          const tsMs = Date.parse(m[1]);
          if (!Number.isFinite(tsMs)) continue;
          const bkkDate = new Date(tsMs + 7 * 3600000).toISOString().slice(0, 10);
          events.push({ tsMs, bkkDate, bucket });
        }
      } catch { /* ignore unreadable rotated log */ }
      cached = { mtimeMs: st.mtimeMs, size: st.size, events };
      signInLogCache.set(full, cached);
    }
    for (const ev of cached.events) {
      addPlatformEvent(allTime, ev.bucket);
      if (ev.tsMs >= fromMs && ev.tsMs < toMs) {
        addPlatformEvent(inRange, ev.bucket);
      }
      let dayRow = byDay.get(ev.bkkDate);
      if (!dayRow) {
        dayRow = { date: ev.bkkDate, ...emptyPlatformCounts() };
        byDay.set(ev.bkkDate, dayRow);
      }
      addPlatformEvent(dayRow, ev.bucket);
    }
  }

  const daily = [...byDay.values()]
    .filter((d) => d.total > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-30);
  return { inRange, allTime, daily };
}

export type SupportBucketCounts = {
  under1m: number;
  m1to5: number;
  m5to15: number;
  m15to60: number;
  over60m: number;
};
export type SupportMessageTypes = {
  text: number;
  image: number;
  sticker: number;
  video: number;
  other: number;
};
export type SupportDeploySummary = {
  total: number;
  pending: number;
  inProgress: number;
  done: number;
  needsReview: number;
  stuck: number;
  avgDeploySec: number | null;
  byKind: Record<string, number>;
};
export type SupportWindowStats = {
  contacts: number;
  open: number;
  replied: number;
  resolved: number;
  resolutionRate: number | null;
  handledRate: number | null;
  inboundMessages: number;
  outboundReplies: number;
  autoAcks: number;
  turnsResolved: number;
  avgResolutionSec: number | null;
  medianResolutionSec: number | null;
  avgFirstReplySec: number | null;
  medianFirstReplySec: number | null;
  slaUnder1mRate: number | null;
  slaUnder5mRate: number | null;
  singleTurnRate: number | null;
  multiTurnContacts: number;
  avgInboundPerContact: number | null;
  speedBuckets: SupportBucketCounts;
  messageTypes: SupportMessageTypes;
  hourlyBkk: number[];
  deployments: SupportDeploySummary;
  needsEscalation: number;
  staleOpen: number;
  awaitingFollowUp: number;
  queueNeedsReview: number;
  stuckTickets: number;
};
export type CustomerSupportReport = {
  inRange: SupportWindowStats;
  allTime: SupportWindowStats;
  series: {
    period: string;
    contacts: number;
    resolvedTurns: number;
    inboundMessages: number;
    avgFirstReplySec: number | null;
    avgResolutionSec: number | null;
  }[];
};

function medianNum(sorted: number[]): number | null {
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function emptySpeedBuckets(): SupportBucketCounts {
  return { under1m: 0, m1to5: 0, m5to15: 0, m15to60: 0, over60m: 0 };
}

function emptyMessageTypes(): SupportMessageTypes {
  return { text: 0, image: 0, sticker: 0, video: 0, other: 0 };
}

function emptyDeploySummary(): SupportDeploySummary {
  return { total: 0, pending: 0, inProgress: 0, done: 0, needsReview: 0, stuck: 0, avgDeploySec: null, byKind: {} };
}

function addSpeedBucket(b: SupportBucketCounts, sec: number): void {
  if (sec < 60) b.under1m += 1;
  else if (sec < 300) b.m1to5 += 1;
  else if (sec < 900) b.m5to15 += 1;
  else if (sec < 3600) b.m15to60 += 1;
  else b.over60m += 1;
}

function addMessageType(t: SupportMessageTypes, rawType: string): void {
  if (rawType === 'text') t.text += 1;
  else if (rawType === 'image') t.image += 1;
  else if (rawType === 'sticker') t.sticker += 1;
  else if (rawType === 'video') t.video += 1;
  else t.other += 1;
}

/**
 * Aggregate-only counts from Lane 2 Engineering build_queue.jsonl (zero PII: reads only status, kind, timestamps).
 */
export function readBuildQueueSummary(
  fromMs: number,
  toMs: number,
  queuePath = process.env.SUPPORT_BUILD_QUEUE_PATH ?? join(homedir(), '.gemini/antigravity/sidecar_data/line-support-triage/data/build_queue.jsonl'),
  nowMs = Date.now(),
): { inRange: SupportDeploySummary; allTime: SupportDeploySummary } {
  const STUCK_TICKET_MS = 45 * 60 * 1000;
  const makeAcc = () => ({ summary: emptyDeploySummary(), deploySecs: [] as number[] });
  const inAcc = makeAcc();
  const allAcc = makeAcc();
  const record = (acc: ReturnType<typeof makeAcc>, status: string, kind: string, deploySec: number | null, isStuck: boolean) => {
    acc.summary.total += 1;
    if (status === 'pending') acc.summary.pending += 1;
    else if (status === 'in_progress') acc.summary.inProgress += 1;
    else if (status === 'done') {
      acc.summary.done += 1;
      if (deploySec !== null) acc.deploySecs.push(deploySec);
    } else if (status === 'needs_review') acc.summary.needsReview += 1;
    if (isStuck) acc.summary.stuck += 1;
    const normKind = /^[a-z0-9_-]{1,24}$/i.test(kind) ? kind.toLowerCase() : 'other';
    acc.summary.byKind[normKind] = (acc.summary.byKind[normKind] ?? 0) + 1;
  };
  try {
    const raw = readFileSync(queuePath, 'utf8');
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      let item: { status?: unknown; kind?: unknown; created_at?: unknown; updated_at?: unknown };
      try { item = JSON.parse(trimmed); } catch { continue; }
      const status = typeof item.status === 'string' ? item.status : '';
      const kind = typeof item.kind === 'string' ? item.kind : 'other';
      const createdMs = typeof item.created_at === 'string' ? Date.parse(item.created_at) : NaN;
      const updatedMs = typeof item.updated_at === 'string' ? Date.parse(item.updated_at) : NaN;
      const deploySec = Number.isFinite(createdMs) && Number.isFinite(updatedMs) && updatedMs >= createdMs
        ? (updatedMs - createdMs) / 1000
        : null;
      const isStuck = (status === 'pending' || status === 'in_progress') && Number.isFinite(createdMs) && nowMs - createdMs >= STUCK_TICKET_MS;
      record(allAcc, status, kind, deploySec, isStuck);
      if (Number.isFinite(createdMs) && createdMs >= fromMs && createdMs < toMs) {
        record(inAcc, status, kind, deploySec, isStuck);
      }
    }
  } catch { /* Graceful fallback when build_queue.jsonl is not present on this host. */ }
  const finalize = (acc: ReturnType<typeof makeAcc>): SupportDeploySummary => ({
    ...acc.summary,
    avgDeploySec: acc.deploySecs.length
      ? Math.round(acc.deploySecs.reduce((a, b) => a + b, 0) / acc.deploySecs.length)
      : null,
  });
  return { inRange: finalize(inAcc), allTime: finalize(allAcc) };
}

function summarizeSupportWindow(params: {
  contactRows: { source_id: string; status: string; last_message_at: string }[];
  inboundMessages: number;
  outboundReplies: number;
  autoAcks: number;
  resolutionSecs: number[];
  firstReplySecs: number[];
  turnsBySource: Map<string, number>;
  messageTypes: SupportMessageTypes;
  hourlyBkk: number[];
  deployments: SupportDeploySummary;
  nowMs: number;
}): SupportWindowStats {
  const {
    contactRows,
    inboundMessages,
    outboundReplies,
    autoAcks,
    resolutionSecs,
    firstReplySecs,
    turnsBySource,
    messageTypes,
    hourlyBkk,
    deployments,
    nowMs,
  } = params;
  let open = 0, replied = 0, resolved = 0;
  let staleOpen = 0, awaitingFollowUp = 0;
  const STALE_OPEN_MS = 15 * 60 * 1000;
  const AWAITING_FOLLOWUP_MS = 30 * 60 * 1000;
  for (const c of contactRows) {
    const lastMs = Date.parse(c.last_message_at);
    const ageMs = Number.isFinite(lastMs) ? Math.max(0, nowMs - lastMs) : 0;
    if (c.status === 'resolved') {
      resolved += 1;
    } else if (c.status === 'replied') {
      replied += 1;
      if (ageMs >= AWAITING_FOLLOWUP_MS) awaitingFollowUp += 1;
    } else {
      open += 1;
      if (ageMs >= STALE_OPEN_MS) staleOpen += 1;
    }
  }
  const contacts = contactRows.length;
  const resSorted = [...resolutionSecs].sort((a, b) => a - b);
  const firstSorted = [...firstReplySecs].sort((a, b) => a - b);
  const speedBuckets = emptySpeedBuckets();
  for (const s of resSorted) addSpeedBucket(speedBuckets, s);
  const firstUnder1m = firstSorted.filter((s) => s < 60).length;
  const resUnder5m = resSorted.filter((s) => s < 300).length;

  const statusBySource = new Map(contactRows.map((c) => [c.source_id, c.status]));
  let contactsWithTurns = 0;
  let singleTurnResolved = 0;
  let multiTurnContacts = 0;
  for (const [sid, turns] of turnsBySource) {
    if (turns <= 0) continue;
    contactsWithTurns += 1;
    if (turns === 1 && statusBySource.get(sid) === 'resolved') singleTurnResolved += 1;
    if (turns >= 2) multiTurnContacts += 1;
  }

  const queueNeedsReview = deployments.needsReview;
  const stuckTickets = deployments.stuck;
  return {
    contacts,
    open,
    replied,
    resolved,
    resolutionRate: contacts > 0 ? resolved / contacts : null,
    handledRate: contacts > 0 ? (resolved + replied) / contacts : null,
    inboundMessages,
    outboundReplies,
    autoAcks,
    turnsResolved: resSorted.length,
    avgResolutionSec: resSorted.length ? Math.round(resSorted.reduce((a, b) => a + b, 0) / resSorted.length) : null,
    medianResolutionSec: resSorted.length ? Math.round(medianNum(resSorted)!) : null,
    avgFirstReplySec: firstSorted.length ? Math.round(firstSorted.reduce((a, b) => a + b, 0) / firstSorted.length) : null,
    medianFirstReplySec: firstSorted.length ? Math.round(medianNum(firstSorted)!) : null,
    slaUnder1mRate: firstSorted.length ? firstUnder1m / firstSorted.length : null,
    slaUnder5mRate: resSorted.length ? resUnder5m / resSorted.length : null,
    singleTurnRate: contactsWithTurns > 0 ? singleTurnResolved / contactsWithTurns : null,
    multiTurnContacts,
    avgInboundPerContact: contacts > 0 ? Number((inboundMessages / contacts).toFixed(1)) : null,
    speedBuckets,
    messageTypes,
    hourlyBkk,
    deployments,
    // Waiting-on-student (`replied`) threads are NOT escalations; count only stale unanswered chats,
    // Lane 2 `needs_review` items, and stuck (>45m) engineering tickets.
    needsEscalation: staleOpen + queueNeedsReview + stuckTickets,
    staleOpen,
    awaitingFollowUp,
    queueNeedsReview,
    stuckTickets,
  };
}

/**
 * Aggregate-only LINE customer support KPIs (contact count, resolution rate, avg & median time to resolution,
 * first-reply speed, escalation count, deployment queue, peak hours, and conversation diagnostics).
 * Strictly zero PII — never exposes source IDs, names, or message text.
 */
export function queryCustomerSupportStats(
  db: DB,
  fromMs: number,
  toMs: number,
  cadence: Cadence,
  periods: string[],
  nowMs = Date.now(),
  buildQueuePath?: string,
): CustomerSupportReport {
  const emptyWindow = summarizeSupportWindow({
    contactRows: [],
    inboundMessages: 0,
    outboundReplies: 0,
    autoAcks: 0,
    resolutionSecs: [],
    firstReplySecs: [],
    turnsBySource: new Map(),
    messageTypes: emptyMessageTypes(),
    hourlyBkk: Array(24).fill(0),
    deployments: emptyDeploySummary(),
    nowMs,
  });
  const emptySeries = periods.map((period) => ({
    period,
    contacts: 0,
    resolvedTurns: 0,
    inboundMessages: 0,
    avgFirstReplySec: null as number | null,
    avgResolutionSec: null as number | null,
  }));
  try {
    const contactRows = db
      .prepare(`SELECT source_id, status, last_message_at FROM line_support_contacts`)
      .all() as { source_id: string; status: string; last_message_at: string }[];
    const contactBySource = new Map(contactRows.map((c) => [c.source_id, c]));
    const msgRows = db
      .prepare(
        `SELECT source_id, direction, message_type, created_at
         FROM line_support_messages
         ORDER BY source_id ASC, created_at ASC, id ASC`,
      )
      .all() as { source_id: string; direction: string; message_type: string; created_at: string }[];

    const rangeContacts = new Set<string>();
    const periodContacts = new Map<string, Set<string>>();
    const periodInbound = new Map<string, number>();
    const periodResSecs = new Map<string, number[]>();
    const periodFirstSecs = new Map<string, number[]>();
    for (const p of periods) {
      periodContacts.set(p, new Set());
      periodInbound.set(p, 0);
      periodResSecs.set(p, []);
      periodFirstSecs.set(p, []);
    }

    let allInbound = 0, allOutbound = 0, allAutoAcks = 0;
    let rangeInbound = 0, rangeOutbound = 0, rangeAutoAcks = 0;
    const allResSecs: number[] = [];
    const allFirstSecs: number[] = [];
    const rangeResSecs: number[] = [];
    const rangeFirstSecs: number[] = [];
    const allMsgTypes = emptyMessageTypes();
    const rangeMsgTypes = emptyMessageTypes();
    const allHourlyBkk = Array<number>(24).fill(0);
    const rangeHourlyBkk = Array<number>(24).fill(0);
    const allTurnsBySource = new Map<string, number>();
    const rangeTurnsBySource = new Map<string, number>();

    const NEW_TURN_GAP_MS = 30 * 60 * 1000;
    let curSource: string | null = null;
    let turnStartMs: number | null = null;
    let firstReplyMs: number | null = null;
    let lastReplyMs: number | null = null;

    const flushTurn = () => {
      if (curSource && turnStartMs !== null) {
        allTurnsBySource.set(curSource, (allTurnsBySource.get(curSource) ?? 0) + 1);
        const turnInRange = turnStartMs >= fromMs && turnStartMs < toMs;
        if (turnInRange) {
          rangeTurnsBySource.set(curSource, (rangeTurnsBySource.get(curSource) ?? 0) + 1);
        }
        if (firstReplyMs !== null && lastReplyMs !== null) {
          const resSec = Math.max(0, (lastReplyMs - turnStartMs) / 1000);
          const firstSec = Math.max(0, (firstReplyMs - turnStartMs) / 1000);
          allResSecs.push(resSec);
          allFirstSecs.push(firstSec);
          if (turnInRange) {
            rangeResSecs.push(resSec);
            rangeFirstSecs.push(firstSec);
            const p = periodOf(new Date(turnStartMs).toISOString(), cadence);
            periodResSecs.get(p)?.push(resSec);
            periodFirstSecs.get(p)?.push(firstSec);
          }
        }
      }
      turnStartMs = null;
      firstReplyMs = null;
      lastReplyMs = null;
    };

    for (const m of msgRows) {
      if (m.source_id !== curSource) {
        flushTurn();
        curSource = m.source_id;
      }
      const tsMs = Date.parse(m.created_at);
      if (!Number.isFinite(tsMs)) continue;
      const inRange = tsMs >= fromMs && tsMs < toMs;
      if (inRange) {
        rangeContacts.add(m.source_id);
        const p = periodOf(m.created_at, cadence);
        periodContacts.get(p)?.add(m.source_id);
      }

      if (m.direction === 'inbound') {
        allInbound += 1;
        addMessageType(allMsgTypes, m.message_type);
        const bkkHour = new Date(tsMs + 7 * 3600000).getUTCHours();
        allHourlyBkk[bkkHour] += 1;
        if (inRange) {
          rangeInbound += 1;
          addMessageType(rangeMsgTypes, m.message_type);
          rangeHourlyBkk[bkkHour] += 1;
          const p = periodOf(m.created_at, cadence);
          if (periodInbound.has(p)) periodInbound.set(p, (periodInbound.get(p) ?? 0) + 1);
        }
        // Standalone stickers do not open a support turn.
        if (m.message_type === 'sticker' && turnStartMs === null) continue;
        if (turnStartMs === null) {
          turnStartMs = tsMs;
        } else if (lastReplyMs !== null && tsMs - lastReplyMs >= NEW_TURN_GAP_MS) {
          flushTurn();
          turnStartMs = tsMs;
        }
      } else if (m.direction === 'outbound') {
        if (m.message_type === 'auto_ack') {
          allAutoAcks += 1;
          if (inRange) rangeAutoAcks += 1;
          continue;
        }
        if (m.message_type === 'auto_welcome') {
          continue;
        }
        allOutbound += 1;
        if (inRange) rangeOutbound += 1;
        if (turnStartMs !== null && tsMs >= turnStartMs) {
          if (firstReplyMs === null) firstReplyMs = tsMs;
          lastReplyMs = tsMs;
        }
      }
    }
    flushTurn();

    for (const c of contactRows) {
      const tsMs = Date.parse(c.last_message_at);
      if (Number.isFinite(tsMs) && tsMs >= fromMs && tsMs < toMs) {
        rangeContacts.add(c.source_id);
      }
    }

    const rangeContactRows = [...rangeContacts].map(
      (id) => contactBySource.get(id) ?? { source_id: id, status: 'open', last_message_at: '' },
    );
    const deployments = readBuildQueueSummary(fromMs, toMs, buildQueuePath, nowMs);

    const series = periods.map((period) => {
      const resSecs = periodResSecs.get(period) ?? [];
      const firstSecs = periodFirstSecs.get(period) ?? [];
      return {
        period,
        contacts: periodContacts.get(period)?.size ?? 0,
        resolvedTurns: resSecs.length,
        inboundMessages: periodInbound.get(period) ?? 0,
        avgFirstReplySec: firstSecs.length ? Math.round(firstSecs.reduce((a, b) => a + b, 0) / firstSecs.length) : null,
        avgResolutionSec: resSecs.length ? Math.round(resSecs.reduce((a, b) => a + b, 0) / resSecs.length) : null,
      };
    });

    return {
      inRange: summarizeSupportWindow({
        contactRows: rangeContactRows,
        inboundMessages: rangeInbound,
        outboundReplies: rangeOutbound,
        autoAcks: rangeAutoAcks,
        resolutionSecs: rangeResSecs,
        firstReplySecs: rangeFirstSecs,
        turnsBySource: rangeTurnsBySource,
        messageTypes: rangeMsgTypes,
        hourlyBkk: rangeHourlyBkk,
        deployments: deployments.inRange,
        nowMs,
      }),
      allTime: summarizeSupportWindow({
        contactRows,
        inboundMessages: allInbound,
        outboundReplies: allOutbound,
        autoAcks: allAutoAcks,
        resolutionSecs: allResSecs,
        firstReplySecs: allFirstSecs,
        turnsBySource: allTurnsBySource,
        messageTypes: allMsgTypes,
        hourlyBkk: allHourlyBkk,
        deployments: deployments.allTime,
        nowMs,
      }),
      series,
    };
  } catch {
    return { inRange: emptyWindow, allTime: emptyWindow, series: emptySeries };
  }
}

export function statsReport(
  db: DB,
  start: string,
  end: string,
  cadence: Cadence,
  filters: Partial<Dimensions> = {},
  exactWindow?: { from: string; to: string },
) {
  const from = exactWindow?.from ?? new Date(start + 'T00:00:00+07:00').toISOString();
  const to = exactWindow?.to ?? new Date(new Date(end + 'T00:00:00+07:00').getTime() + 86400000).toISOString();
  const match = (d: Dimensions) => Object.entries(filters).every(([k, v]) => !v || d[k as keyof Dimensions] === v);
  const usage = db.prepare(`SELECT a.*,COALESCE(d.major,'Unattributed') major,COALESCE(d.course,'Unattributed') course,
    COALESCE(d.feature,a.purpose,'Unattributed') feature FROM ai_usage a LEFT JOIN ai_stat_dimensions d ON d.usage_id=a.id
    WHERE julianday(a.created_at)>=julianday(?) AND julianday(a.created_at)<julianday(?)`).all(from, to) as (Dimensions & { created_at: string; model: string; input_tokens: number; output_tokens: number })[];
  const buckets = db.prepare('SELECT * FROM site_stat_buckets WHERE hour>=? AND hour<?').all(from, to) as (Dimensions & { hour: string; requests: number; errors: number; client_errors: number; duration_ms: number; visitor_sketch: string })[];

  let errorRows: (Dimensions & { hour: string; method: string; route: string; status_code: number; error_code: string; occurrences: number; last_seen_at: string; visitor_sketch: string })[] = [];
  let gapRows: (Dimensions & { hour: string; gap_kind: GapKind; route: string; occurrences: number; last_seen_at: string; visitor_sketch: string })[] = [];
  let searchMissRows: { hour: string; surface: SearchMissSurface; query_norm: string; major: string; occurrences: number; last_seen_at: string; visitor_sketch: string }[] = [];
  let crashRows: { hour: string; kind: CrashKind; screen: string; error_name: string; location: string; platform: CrashPlatform; major: string; occurrences: number; last_seen_at: string; visitor_sketch: string }[] = [];
  try {
    errorRows = db.prepare('SELECT * FROM site_stat_errors WHERE hour>=? AND hour<?').all(from, to) as typeof errorRows;
    gapRows = db.prepare('SELECT * FROM site_stat_gaps WHERE hour>=? AND hour<?').all(from, to) as typeof gapRows;
    searchMissRows = db.prepare('SELECT * FROM site_stat_search_misses WHERE hour>=? AND hour<?').all(from, to) as typeof searchMissRows;
    crashRows = db.prepare('SELECT * FROM site_stat_crashes WHERE hour>=? AND hour<?').all(from, to) as typeof crashRows;
  } catch { /* Graceful fallback before migrations 094/095. */ }

  const options = Object.fromEntries((['major', 'course', 'feature'] as const).map((k) => [k, [...new Set([...usage, ...buckets, ...errorRows, ...gapRows].map((x) => x[k]))].sort()]));
  const total = blank(); const series = new Map<string, Metric & { loggedInUsers?: number; signups?: number; totalAccounts?: number; active24h?: number }>(); const groups = { major: new Map<string, Metric>(), course: new Map<string, Metric>(), feature: new Map<string, Metric>() };
  // Include empty periods so gaps never look like uninterrupted traffic.
  const bucketEndMs = new Map<string, number>();
  const toMs = new Date(to).getTime();
  for (let at = new Date(from).getTime(); at < toMs; at += 3600000) {
    const p = periodOf(new Date(at).toISOString(), cadence);
    if (!series.has(p)) series.set(p, { ...blank(), loggedInUsers: 0, signups: 0, totalAccounts: 0, active24h: 0 });
    bucketEndMs.set(p, Math.min(at + 3600000, toMs));
  }
  const targets = (d: Dimensions, at: string) => [total, series.get(periodOf(at, cadence))!, ...(['major', 'course', 'feature'] as const).map((k) => {
    if (!groups[k].has(d[k])) groups[k].set(d[k], blank()); return groups[k].get(d[k])!;
  })];
  const sketches = new Map<Metric, Uint8Array>(); const durations = new Map<Metric, number>();
  for (const b of buckets.filter(match)) for (const m of targets(b, b.hour)) {
    m.requests += b.requests; m.errors += b.errors; m.clientErrors += b.client_errors; durations.set(m, (durations.get(m) || 0) + b.duration_ms);
    if (!sketches.has(m)) sketches.set(m, new Uint8Array(1024)); mergeSketch(sketches.get(m)!, decodeSketch(b.visitor_sketch));
  }
  for (const a of usage.filter(match)) for (const m of targets(a, a.created_at)) {
    m.aiCalls++; m.inputTokens += a.input_tokens; m.outputTokens += a.output_tokens;
    const cost = costRange(a.model, a.input_tokens, a.output_tokens);
    if (cost) { m.costLow += cost[0]; m.costHigh += cost[1]; } else m.unpricedCalls++;
  }
  const begun = (db.prepare("SELECT value FROM settings WHERE key='stats_collection_started'").get() as { value: string } | undefined)?.value ?? null;
  for (const m of [total, ...series.values(), ...Object.values(groups).flatMap((g) => [...g.values()])]) {
    m.visitors = begun ? estimateVisitors(sketches.get(m) ?? new Uint8Array(1024)) : null;
    m.errorRate = m.requests ? m.errors / m.requests : null;
    m.latencyMs = m.requests ? (durations.get(m) || 0) / m.requests : null;
  }
  if (begun) for (const [period, metrics] of series) if (period < periodOf(begun, cadence)) metrics.visitors = null;

  // Aggregate error hotspots across hours, keeping route/status/error_code/major/course/feature.
  const errMap = new Map<string, { item: Omit<ErrorHotspot, 'visitors'>; sketch: Uint8Array }>();
  for (const r of errorRows.filter(match)) {
    const key = [r.method, r.route, r.status_code, r.error_code, r.feature, r.major, r.course].join('\0');
    let entry = errMap.get(key);
    if (!entry) {
      entry = {
        item: { method: r.method, route: r.route, statusCode: r.status_code, errorCode: r.error_code, feature: r.feature, major: r.major, course: r.course, occurrences: 0, lastSeenAt: r.last_seen_at },
        sketch: new Uint8Array(1024),
      };
      errMap.set(key, entry);
    }
    entry.item.occurrences += r.occurrences;
    if (r.last_seen_at > entry.item.lastSeenAt) entry.item.lastSeenAt = r.last_seen_at;
    mergeSketch(entry.sketch, decodeSketch(r.visitor_sketch));
  }
  const errorHotspots: ErrorHotspot[] = [...errMap.values()]
    .map(({ item, sketch }) => ({ ...item, visitors: estimateVisitors(sketch) }))
    .sort((a, b) => Number(b.statusCode >= 500) - Number(a.statusCode >= 500) || b.visitors - a.visitors || b.occurrences - a.occurrences)
    .slice(0, 100);

  // Aggregate missing course/content/curriculum gaps across hours.
  const gapMap = new Map<string, { item: Omit<MissingDataGap, 'visitors'>; sketch: Uint8Array }>();
  for (const r of gapRows.filter(match)) {
    const key = [r.gap_kind, r.route, r.feature, r.major, r.course].join('\0');
    let entry = gapMap.get(key);
    if (!entry) {
      entry = {
        item: { gapKind: r.gap_kind, route: r.route, feature: r.feature, major: r.major, course: r.course, occurrences: 0, lastSeenAt: r.last_seen_at },
        sketch: new Uint8Array(1024),
      };
      gapMap.set(key, entry);
    }
    entry.item.occurrences += r.occurrences;
    if (r.last_seen_at > entry.item.lastSeenAt) entry.item.lastSeenAt = r.last_seen_at;
    mergeSketch(entry.sketch, decodeSketch(r.visitor_sketch));
  }
  const missingData: MissingDataGap[] = [...gapMap.values()]
    .map(({ item, sketch }) => ({ ...item, visitors: estimateVisitors(sketch) }))
    .sort((a, b) => b.visitors - a.visitors || b.occurrences - a.occurrences)
    .slice(0, 100);

  // Aggregate zero-result course searches across hours (filtered by major/course if set).
  const searchMap = new Map<string, { item: Omit<SearchMiss, 'visitors'>; sketch: Uint8Array }>();
  for (const r of searchMissRows) {
    if (filters.major && r.major !== filters.major) continue;
    if (filters.course && r.query_norm !== filters.course) continue;
    const key = [r.surface, r.query_norm, r.major].join('\0');
    let entry = searchMap.get(key);
    if (!entry) {
      entry = {
        item: { surface: r.surface, query: r.query_norm, major: r.major, occurrences: 0, lastSeenAt: r.last_seen_at },
        sketch: new Uint8Array(1024),
      };
      searchMap.set(key, entry);
    }
    entry.item.occurrences += r.occurrences;
    if (r.last_seen_at > entry.item.lastSeenAt) entry.item.lastSeenAt = r.last_seen_at;
    mergeSketch(entry.sketch, decodeSketch(r.visitor_sketch));
  }
  const searchMisses: SearchMiss[] = [...searchMap.values()]
    .map(({ item, sketch }) => ({ ...item, visitors: estimateVisitors(sketch) }))
    .sort((a, b) => b.visitors - a.visitors || b.occurrences - a.occurrences)
    .slice(0, 100);

  // Aggregate client/app crashes across hours (filtered by major if set).
  const crashMap = new Map<string, { item: Omit<ClientCrash, 'visitors'>; sketch: Uint8Array }>();
  for (const r of crashRows) {
    if (filters.major && r.major !== filters.major) continue;
    const key = [r.kind, r.screen, r.error_name, r.location, r.platform, r.major].join('\0');
    let entry = crashMap.get(key);
    if (!entry) {
      entry = {
        item: { kind: r.kind, screen: r.screen, errorName: r.error_name, location: r.location, platform: r.platform, major: r.major, occurrences: 0, lastSeenAt: r.last_seen_at },
        sketch: new Uint8Array(1024),
      };
      crashMap.set(key, entry);
    }
    entry.item.occurrences += r.occurrences;
    if (r.last_seen_at > entry.item.lastSeenAt) entry.item.lastSeenAt = r.last_seen_at;
    mergeSketch(entry.sketch, decodeSketch(r.visitor_sketch));
  }
  const clientCrashes: ClientCrash[] = [...crashMap.values()]
    .map(({ item, sketch }) => ({ ...item, visitors: estimateVisitors(sketch) }))
    .sort((a, b) => b.visitors - a.visitors || b.occurrences - a.occurrences)
    .slice(0, 100);

  const majorFilter = filters.major && filters.major !== UNKNOWN ? filters.major : null;
  const parseTsMs = (ts: string) => {
    const norm = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(ts) ? ts.replace(' ', 'T') + 'Z' : ts;
    return Date.parse(norm);
  };
  const signins = majorFilter
    ? db.prepare(`SELECT COUNT(*) count FROM users u JOIN user_profiles up ON up.user_id=u.id WHERE up.program_id=? AND julianday(u.last_login_at)>=julianday(?) AND julianday(u.last_login_at)<julianday(?)`).get(majorFilter, from, to) as { count: number }
    : db.prepare(`SELECT COUNT(*) count FROM users WHERE julianday(last_login_at)>=julianday(?) AND julianday(last_login_at)<julianday(?)`).get(from, to) as { count: number };
  // Bucket aggregate logged-in users, new sign-ups, cumulative total accounts, and rolling 24h DAU into the time series (counts only).
  try {
    const loginRows = (majorFilter
      ? db.prepare(`SELECT u.last_login_at FROM users u JOIN user_profiles up ON up.user_id=u.id WHERE up.program_id=? AND julianday(u.last_login_at)>=julianday(?) AND julianday(u.last_login_at)<julianday(?)`).all(majorFilter, from, to)
      : db.prepare(`SELECT last_login_at FROM users WHERE julianday(last_login_at)>=julianday(?) AND julianday(last_login_at)<julianday(?)`).all(from, to)) as { last_login_at: string }[];
    for (const r of loginRows) {
      const bucket = series.get(periodOf(r.last_login_at, cadence));
      if (bucket) bucket.loggedInUsers = (bucket.loggedInUsers ?? 0) + 1;
    }
    const signupRows = (majorFilter
      ? db.prepare(`SELECT u.created_at FROM users u JOIN user_profiles up ON up.user_id=u.id WHERE up.program_id=? AND julianday(u.created_at)>=julianday(?) AND julianday(u.created_at)<julianday(?)`).all(majorFilter, from, to)
      : db.prepare(`SELECT created_at FROM users WHERE julianday(created_at)>=julianday(?) AND julianday(created_at)<julianday(?)`).all(from, to)) as { created_at: string }[];
    for (const r of signupRows) {
      const bucket = series.get(periodOf(r.created_at, cadence));
      if (bucket) bucket.signups = (bucket.signups ?? 0) + 1;
    }
    const usersBefore = (majorFilter
      ? db.prepare(`SELECT COUNT(*) count FROM users u JOIN user_profiles up ON up.user_id=u.id WHERE up.program_id=? AND julianday(u.created_at)<julianday(?)`).get(majorFilter, from)
      : db.prepare(`SELECT COUNT(*) count FROM users WHERE julianday(created_at)<julianday(?)`).get(from)) as { count: number };
    let runningTotal = usersBefore?.count ?? 0;
    const fromMinus24Iso = new Date(new Date(from).getTime() - 24 * 3600000).toISOString();
    const rollingLoginRows = (majorFilter
      ? db.prepare(`SELECT u.last_login_at FROM users u JOIN user_profiles up ON up.user_id=u.id WHERE up.program_id=? AND julianday(u.last_login_at)>=julianday(?) AND julianday(u.last_login_at)<julianday(?)`).all(majorFilter, fromMinus24Iso, to)
      : db.prepare(`SELECT last_login_at FROM users WHERE julianday(last_login_at)>=julianday(?) AND julianday(last_login_at)<julianday(?)`).all(fromMinus24Iso, to)) as { last_login_at: string }[];
    const loginTimes = rollingLoginRows.map((r) => parseTsMs(r.last_login_at)).filter(Number.isFinite).sort((a, b) => a - b);
    const upperBound = (arr: number[], x: number) => { let lo = 0, hi = arr.length; while (lo < hi) { const mid = (lo + hi) >>> 1; if (arr[mid] <= x) lo = mid + 1; else hi = mid; } return lo; };
    for (const [period, bucket] of series) {
      runningTotal += bucket.signups ?? 0;
      bucket.totalAccounts = runningTotal;
      const endMs = bucketEndMs.get(period) ?? toMs;
      const rolling24h = upperBound(loginTimes, endMs) - upperBound(loginTimes, endMs - 24 * 3600000);
      bucket.active24h = Math.max(rolling24h, bucket.visitors ?? 0);
    }
  } catch { /* Graceful fallback for minimal test schemas. */ }
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const h24Iso = new Date(nowMs - 24 * 3600000).toISOString();
  const d30Iso = new Date(nowMs - 30 * 86400000).toISOString();
  const safeCount = (sql: string, ...args: unknown[]) => {
    try { return (db.prepare(sql).get(...args) as { count: number } | undefined)?.count ?? 0; } catch { return 0; }
  };
  const sketchVisitorsSince = (sinceIso: string): number | null => {
    if (!begun) return null;
    try {
      const rows = db.prepare(`SELECT visitor_sketch FROM site_stat_buckets WHERE hour>=?`).all(sinceIso) as { visitor_sketch: string }[];
      if (!rows.length) return null;
      const merged = new Uint8Array(1024);
      for (const r of rows) mergeSketch(merged, decodeSketch(r.visitor_sketch));
      return estimateVisitors(merged);
    } catch { return null; }
  };
  const dauLogin = safeCount(`SELECT COUNT(*) count FROM users WHERE julianday(last_login_at)>=julianday(?) AND julianday(last_login_at)<=julianday(?)`, h24Iso, nowIso);
  const mauLogin = safeCount(`SELECT COUNT(*) count FROM users WHERE julianday(last_login_at)>=julianday(?) AND julianday(last_login_at)<=julianday(?)`, d30Iso, nowIso);
  const dauSketch = sketchVisitorsSince(h24Iso);
  const mauSketch = sketchVisitorsSince(d30Iso);
  const accounts = {
    total: safeCount(`SELECT COUNT(*) count FROM users`),
    onboarded: safeCount(`SELECT COUNT(*) count FROM user_profiles WHERE onboarded = 1`),
    newInRange: safeCount(`SELECT COUNT(*) count FROM users WHERE julianday(created_at)>=julianday(?) AND julianday(created_at)<julianday(?)`, from, to),
    newLast24h: safeCount(`SELECT COUNT(*) count FROM users WHERE julianday(created_at)>=julianday(?) AND julianday(created_at)<=julianday(?)`, h24Iso, nowIso),
    dau: dauSketch !== null ? Math.max(dauSketch, dauLogin) : dauLogin,
    mau: mauSketch !== null ? Math.max(mauSketch, mauLogin) : mauLogin,
    activeSessions: safeCount(`SELECT COUNT(*) count FROM sessions WHERE expires >= ?`, nowMs),
    withCourses: safeCount(`SELECT COUNT(DISTINCT user_id) count FROM plan_items`),
    withStudyPlan: safeCount(`SELECT COUNT(DISTINCT user_id) count FROM study_plans`),
    withCalendarSync: safeCount(`SELECT COUNT(DISTINCT user_id) count FROM calendar_feeds`),
  };

  // Aggregate-only major distribution, entry-year cohorts, feature adoption funnel, and top enrolled courses vs summary coverage.
  let majorDistribution: {
    totalProfiles: number;
    selectedTotal: number;
    unsetCount: number;
    majors: { id: string; name_th: string; name_en: string; faculty_th: string; faculty_en: string; campus: 'central' | 'regional'; users: number }[];
  } = { totalProfiles: 0, selectedTotal: 0, unsetCount: 0, majors: [] };
  let userInsights: {
    entryYears: { year: string; users: number }[];
    adoption: { totalUsers: number; onboarded: number; withCourses: number; withPassed: number; withStudyPlan: number; withCalendarSync: number; withPush: number; withRetakes: number; withEtesting: number };
    topCourses: { code: string; name_th: string; name_en: string; students: number; summaries: number; quizBanks: number }[];
  } = {
    entryYears: [],
    adoption: {
      totalUsers: accounts.total,
      onboarded: accounts.onboarded,
      withCourses: accounts.withCourses,
      withPassed: 0,
      withStudyPlan: accounts.withStudyPlan,
      withCalendarSync: accounts.withCalendarSync,
      withPush: 0,
      withRetakes: 0,
      withEtesting: 0,
    },
    topCourses: [],
  };
  try {
    const rawMajors = db.prepare(`
      SELECT
        COALESCE(NULLIF(up.program_id, ''), '__unset__') AS major_id,
        COALESCE(p.name_th, up.program_id, '') AS name_th,
        COALESCE(p.name_en, p.name_th, up.program_id, '') AS name_en,
        COALESCE(f.name_th, 'ไม่ระบุคณะ') AS faculty_th,
        COALESCE(f.name_en, f.name_th, 'Other') AS faculty_en,
        COALESCE(p.campus, 'central') AS campus,
        COUNT(*) AS users
      FROM user_profiles up
      LEFT JOIN programs p ON p.id = up.program_id
      LEFT JOIN faculties f ON f.id = COALESCE(p.faculty_id, up.faculty_id)
      GROUP BY major_id
      ORDER BY users DESC
    `).all() as { major_id: string; name_th: string; name_en: string; faculty_th: string; faculty_en: string; campus: string; users: number }[];
    const unsetRow = rawMajors.find((r) => r.major_id === '__unset__');
    const selected = rawMajors
      .filter((r) => r.major_id !== '__unset__')
      .map((r) => ({
        id: r.major_id,
        name_th: r.name_th,
        name_en: r.name_en,
        faculty_th: r.faculty_th,
        faculty_en: r.faculty_en,
        campus: (r.campus === 'regional' ? 'regional' : 'central') as 'central' | 'regional',
        users: r.users,
      }));
    const selectedTotal = selected.reduce((sum, r) => sum + r.users, 0);
    const unsetCount = unsetRow?.users ?? 0;
    majorDistribution = { totalProfiles: selectedTotal + unsetCount, selectedTotal, unsetCount, majors: selected };
    options.major = [...new Set([...options.major, ...selected.map((m) => m.id)])].sort();
  } catch { /* Graceful fallback for minimal test schemas. */ }
  try {
    const rawYears = db.prepare(`SELECT COALESCE(NULLIF(entry_year, ''), 'unset') AS yr, COUNT(*) AS users FROM user_profiles GROUP BY yr`).all() as { yr: string; users: number }[];
    const yearMap = new Map<string, number>();
    for (const r of rawYears) {
      let key = r.yr;
      if (/^25\d{2}$/.test(key)) key = key.slice(2);
      else if (/^20\d{2}$/.test(key)) key = String(Number(key) + 543).slice(2);
      yearMap.set(key, (yearMap.get(key) ?? 0) + r.users);
    }
    userInsights.entryYears = [...yearMap.entries()]
      .map(([year, users]) => ({ year, users }))
      .sort((a, b) => (a.year === 'unset' ? 1 : b.year === 'unset' ? -1 : b.year.localeCompare(a.year)));
    userInsights.adoption = {
      totalUsers: accounts.total,
      onboarded: accounts.onboarded,
      withCourses: accounts.withCourses,
      withPassed: safeCount(`SELECT COUNT(DISTINCT user_id) count FROM passed_courses`),
      withStudyPlan: accounts.withStudyPlan,
      withCalendarSync: accounts.withCalendarSync,
      withPush: safeCount(`SELECT COUNT(DISTINCT user_id) count FROM push_subscriptions`),
      withRetakes: safeCount(`SELECT COUNT(DISTINCT user_id) count FROM retake_exams`),
      withEtesting: safeCount(`SELECT COUNT(DISTINCT user_id) count FROM etesting_bookings`),
    };
    const courseRows = (majorFilter
      ? db.prepare(`
          SELECT
            pi.course_code AS code,
            COALESCE(c.name_th, '') AS name_th,
            COALESCE(c.name_en, '') AS name_en,
            COUNT(DISTINCT pi.user_id) AS students
          FROM plan_items pi
          JOIN user_profiles up ON up.user_id = pi.user_id
          LEFT JOIN courses c ON c.code = pi.course_code
          WHERE up.program_id = ? AND pi.course_code IS NOT NULL AND pi.course_code <> ''
          GROUP BY pi.course_code
          ORDER BY students DESC
          LIMIT 40
        `).all(majorFilter)
      : db.prepare(`
          SELECT
            pi.course_code AS code,
            COALESCE(c.name_th, '') AS name_th,
            COALESCE(c.name_en, '') AS name_en,
            COUNT(DISTINCT pi.user_id) AS students
          FROM plan_items pi
          LEFT JOIN courses c ON c.code = pi.course_code
          WHERE pi.course_code IS NOT NULL AND pi.course_code <> ''
          GROUP BY pi.course_code
          ORDER BY students DESC
          LIMIT 40
        `).all()) as { code: string; name_th: string; name_en: string; students: number }[];
    const sumStmt = db.prepare(`SELECT COUNT(DISTINCT sls.transcript_id) count FROM course_lectures cl JOIN shared_lecture_summaries sls ON sls.transcript_id = cl.shared_transcript_id WHERE cl.course_code = ?`);
    const quizStmt = db.prepare(`SELECT COUNT(DISTINCT qb.id) count FROM course_lectures cl JOIN lecture_quiz_banks qb ON qb.shared_transcript_id = cl.shared_transcript_id WHERE cl.course_code = ?`);
    userInsights.topCourses = courseRows.map((c) => {
      let summaries = 0, quizBanks = 0;
      try { summaries = (sumStmt.get(c.code) as { count: number } | undefined)?.count ?? 0; } catch {}
      try { quizBanks = (quizStmt.get(c.code) as { count: number } | undefined)?.count ?? 0; } catch {}
      return { ...c, summaries, quizBanks };
    });
  } catch { /* Graceful fallback for minimal test schemas. */ }

  const logPlatforms = readSignInPlatformsFromLogs(process.env.LOG_DIR ?? '', Date.parse(from), Date.parse(to));
  const signInPlatforms: SignInPlatformsReport = {
    ...logPlatforms,
    linkedAccounts: {
      total: accounts.total,
      google: safeCount(`SELECT COUNT(*) count FROM users WHERE google_id IS NOT NULL`),
      apple: safeCount(`SELECT COUNT(*) count FROM users WHERE apple_sub IS NOT NULL`),
      both: safeCount(`SELECT COUNT(*) count FROM users WHERE google_id IS NOT NULL AND apple_sub IS NOT NULL`),
    },
  };
  const customerSupport = queryCustomerSupportStats(db, Date.parse(from), Date.parse(to), cadence, [...series.keys()]);

  return {
    start, end, cadence, timezone: 'Asia/Bangkok', collectionEnabled: statsEnabled(), collectionStarted: begun, total,
    series: [...series].map(([period, metrics]) => ({ period, ...metrics })),
    breakdowns: Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, [...g].map(([name, metrics]) => ({ name, ...metrics })).sort((a, b) => b.requests + b.aiCalls - a.requests - a.aiCalls)])),
    errorHotspots,
    clientCrashes,
    missingData,
    searchMisses,
    options,
    labels: {
      major: Object.fromEntries((db.prepare('SELECT id,name_en FROM programs').all() as { id: string; name_en: string }[]).map((p) => [p.id, p.name_en || p.id])),
      course: Object.fromEntries((db.prepare('SELECT code,name_en FROM courses').all() as { code: string; name_en: string }[]).map((c) => [c.code, c.code + (c.name_en ? ' · ' + c.name_en : '')])),
    },
    labelsTh: {
      major: Object.fromEntries((db.prepare('SELECT id,name_th,name_en FROM programs').all() as { id: string; name_th: string | null; name_en: string | null }[]).map((p) => [p.id, p.name_th || p.name_en || p.id])),
      course: Object.fromEntries((db.prepare('SELECT code,name_th,name_en FROM courses').all() as { code: string; name_th: string | null; name_en: string | null }[]).map((c) => [c.code, c.code + ((c.name_th || c.name_en) ? ' · ' + (c.name_th || c.name_en) : '')])),
    },
    accounts,
    majorDistribution,
    userInsights,
    signInPlatforms,
    customerSupport,
    accountsLastSignedIn: signins.count,
    pricing: { checked: '2026-12-07', url: 'https://api-docs.deepseek.com/quick_start/pricing/', currency: 'USD' },
    generatedAt: new Date().toISOString(),
  };
}

export function createSiteStatsRouter(db: DB, ownerEmails = process.env.STATS_OWNER_EMAILS ?? '', systemHealth?: SystemHealthMonitor) {
  const owners = new Set(ownerEmails.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)); const router = Router();
  const parseRange = (req: Request) => {
    const nowMs = Date.now();
    const today = new Date(nowMs + 7 * 3600000).toISOString().slice(0, 10);
    const windowParam = req.query.window;
    if (windowParam !== undefined) {
      if (windowParam !== '24h') return null;
      const cadence = req.query.cadence ?? 'hourly';
      if (!['hourly', 'daily', 'weekly', 'monthly'].includes(String(cadence))) return null;
      const currentHourEnd = (Math.floor(nowMs / 3600000) + 1) * 3600000;
      const fromMs = currentHourEnd - 24 * 3600000;
      const start = new Date(fromMs + 7 * 3600000).toISOString().slice(0, 10);
      return {
        start,
        end: today,
        cadence: cadence as Cadence,
        exactWindow: { from: new Date(fromMs).toISOString(), to: new Date(currentHourEnd).toISOString() },
      };
    }
    const start = req.query.start ?? today, end = req.query.end ?? today, cadence = req.query.cadence ?? 'daily';
    const validDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
    if (!validDate(start) || !validDate(end) || start > end || end > today || Date.parse(end) - Date.parse(start) > 89 * 86400000 || !['hourly', 'daily', 'weekly', 'monthly'].includes(String(cadence))) {
      return null;
    }
    return { start, end, cadence: cadence as Cadence, exactWindow: undefined };
  };
  const checkOwner = (req: Request, res: Response): boolean => {
    res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' });
    if (!req.user) { res.status(401).json({ error: 'Sign in to view this dashboard.' }); return false; }
    const account = db.prepare('SELECT email FROM users WHERE id=?').get(req.user.id) as { email: string } | undefined;
    if (!account || !owners.has(account.email.toLowerCase())) { res.status(403).json({ error: 'This dashboard is restricted to its owners.' }); return false; }
    return true;
  };
  router.get('/owner-stats', (req, res) => {
    if (!checkOwner(req, res)) return;
    if (Object.keys(req.query).some((k) => !['start', 'end', 'cadence', 'window', 'major', 'course', 'feature'].includes(k))) return res.status(400).json({ error: 'Invalid filter' });
    const range = parseRange(req);
    if (!range) return res.status(400).json({ error: 'Choose a valid date range of up to 90 days, ending no later than today.' });
    const filters: Partial<Dimensions> = {}; for (const key of ['major', 'course', 'feature'] as const) { const value = req.query[key]; if (value !== undefined && (typeof value !== 'string' || value.length > 160)) return res.status(400).json({ error: 'Invalid filter' }); if (value) filters[key] = value as string; }
    return res.json(statsReport(db, range.start, range.end, range.cadence, filters, range.exactWindow));
  });
  router.get('/owner-stats/cloudflare', async (req, res) => {
    if (!checkOwner(req, res)) return;
    if (Object.keys(req.query).some((k) => !['start', 'end', 'cadence', 'window', 'refresh'].includes(k))) return res.status(400).json({ error: 'Invalid filter' });
    const range = parseRange(req);
    if (!range) return res.status(400).json({ error: 'Choose a valid date range of up to 90 days, ending no later than today.' });
    const report = await fetchCloudflareEdgeStats(range.start, range.end, range.cadence, {
      bypassCache: req.query.refresh === '1',
      exactWindow: range.exactWindow,
    });
    return res.json(report);
  });
  router.get('/owner-stats/system', (req, res) => {
    if (!checkOwner(req, res)) return;
    if (!systemHealth) return res.json({ available: false, reason: 'System health monitor is not attached.' });
    return res.json({ available: true, ...systemHealth.snapshot() });
  });
  return router;
}
